#!/usr/bin/env node
// Usage: node bin/site-launch-check.mjs https://example.com [--json]
// Exit code: 0 when nothing fails, 1 when any check FAILs, 2 on a usage error, when the site cannot be
// reached, or when its firewall blocked the checker (then there is no fair result to give).
import { runChecks } from "../lib/run.js";
import { formatText, counts, score, verdict } from "../lib/report.js";
import { certExpiry } from "../lib/guard.js";

const args = process.argv.slice(2);
const json = args.includes("--json");
let target = args.find((a) => !a.startsWith("--"));

if (!target || args.includes("--help") || args.includes("-h")) {
  console.error("usage: site-launch-check <url> [--json]\n\nRuns 26 pre-launch checks and prints PASS, WARN or FAIL for each.\nExit code 1 if any check fails, 2 if the site cannot be reached or its firewall blocks the checker.");
  process.exit(target ? 0 : 2);
}
if (!/^https?:\/\//i.test(target)) target = `https://${target}`;
try { new URL(target); } catch {
  console.error(`site-launch-check: "${target}" is not a valid URL`);
  process.exit(2);
}

try {
  const report = await runChecks(target, { certExpiry });
  if (json) console.log(JSON.stringify({ ...report, counts: counts(report.results), score: score(report.results), verdict: verdict(report.results) }, null, 2));
  else console.log(formatText(report, { color: process.stdout.isTTY && !process.env.NO_COLOR }));
  process.exit(report.results.some((x) => x.status === "FAIL") ? 1 : 0);
} catch (e) {
  if (json && e.code) console.log(JSON.stringify({ url: target, ok: false, code: e.code, error: e.message }, null, 2));
  console.error(`site-launch-check: ${e.message}`);
  process.exit(2);
}
