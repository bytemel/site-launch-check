// POST { url }: run the 26 checks from a server, save the report for 30 days, return it with a share id.
// A firewall page or an unreachable site gives no report: nothing is saved, so it is never a baseline.
import { randomBytes } from "node:crypto";
import { runChecks } from "../lib/run.js";
import { counts, score, verdict, previousOf } from "../lib/report.js";
import { assertPublicUrl, guardedFetch, certExpiry, BlockedError } from "../lib/guard.js";
import { explainError } from "../lib/judge.js";
import { db, migrate, allow } from "../lib/web-db.js";
import { json, readJson, route, fail } from "../lib/web-http.js";

export const POST = route(async (request) => {
  await migrate();
  const body = await readJson(request, 2048);
  let input = String(body.url || "").trim();
  if (!input) throw fail(400, "Paste a website address.");
  if (!/^https?:\/\//i.test(input)) input = `https://${input}`;
  try {
    await assertPublicUrl(input);
  } catch (e) {
    throw fail(400, e instanceof BlockedError ? `Cannot check that address: ${e.message}.` : "Cannot find that website. Check the address.");
  }
  const gate = await allow(request, "check", 20, 10);
  if (!gate.ok) throw fail(429, `You have run 20 checks in ten minutes, the limit here. Try again in ${gate.waitMin} minute${gate.waitMin === 1 ? "" : "s"}.`);
  // A ceiling for the whole demo, so a busy day cannot run up the bill.
  const [day] = await db()`select count(*)::int as n from site_launch_check.reports where created_at > now() - interval '1 day'`;
  if (day.n >= 400) throw fail(429, "The demo has run its daily share of checks. Try tomorrow, or run the CLI.");

  let report;
  try {
    report = await runChecks(input, { fetch: guardedFetch(), timeoutMs: 8000, certExpiry: (host, o) => certExpiry(host, { ...o, guard: true }) });
  } catch (e) {
    if (e.code === "FIREWALL") {
      return json({ ok: false, blocked: true, message: `The site's firewall blocked the checker, so these results would be wrong. Check it from your own computer with the command line version: npx github:bytemel/site-launch-check ${new URL(input).host}` }, 422);
    }
    if (e.code === "UNREACHABLE") {
      throw fail(422, `Could not load ${input}. ${e.reason === "BLOCKED" ? "It redirects to a private address." : explainError(e.reason)}`);
    }
    throw e;
  }
  const c = counts(report.results);
  const id = randomBytes(9).toString("base64url");
  const sql = db();
  await sql`delete from site_launch_check.reports where created_at < now() - interval '30 days'`;
  const [prev] = await sql`select id, report, created_at from site_launch_check.reports where final_url = ${report.finalUrl} order by created_at desc limit 1`;
  await sql`
    insert into site_launch_check.reports (id, url, final_url, pass, warn, fail, report)
    values (${id}, ${report.url}, ${report.finalUrl}, ${c.PASS}, ${c.WARN}, ${c.FAIL}, ${JSON.stringify(report)}::jsonb)`;
  return json({ ok: true, id, report, counts: c, score: score(report.results), verdict: verdict(report.results), checkedAt: new Date().toISOString(), previous: previousOf(prev) });
});
