// Serves /r/<id> with the report's site, score and verdict in the title and share preview.
// Read only: one select by id, no table setup, so a link preview never writes.
// A bad or expired id gets a real 404 page. A database error falls back to the plain page,
// which loads the report in the browser as before.
import { readFile } from "node:fs/promises";
import { withMeta, metaFor, reportIdOf, REPORT_ID } from "../lib/page.js";

const files = {};
const read = (name) => (files[name] ??= readFile(new URL(`../web/${name}`, import.meta.url), "utf8").catch(() => null));
const html = (body, status, cache) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache } });
const NO_STORE = "no-store";

async function notFound(request) {
  return html((await read("404.html")) ?? "<!doctype html><title>Page not found</title><p>That report link does not exist or has expired.</p>", 404, NO_STORE);
}

export async function GET(request) {
  const id = reportIdOf(request.url);
  if (!REPORT_ID.test(id)) return notFound(request);
  const shell = await read("index.html");
  if (!shell) return html(await (await fetch(new URL("/", request.url))).text(), 200, NO_STORE);
  try {
    if (!process.env.DATABASE_URL) return html(shell, 200, NO_STORE);
    const { db } = await import("../lib/web-db.js");
    const [row] = await db()`select final_url, report from site_launch_check.reports where id = ${id} and created_at > now() - interval '30 days'`;
    if (!row) return notFound(request);
    return html(withMeta(shell, metaFor(id, row)), 200, "public, max-age=0, s-maxage=300, stale-while-revalidate=86400");
  } catch (e) {
    console.error(e);
    return html(shell, 200, NO_STORE);
  }
}

// Link checkers and some preview bots send HEAD first.
export async function HEAD(request) {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
