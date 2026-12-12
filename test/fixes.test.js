// Tests for the December 2026 accuracy fixes: firewall pages, error pages, SKIP, lazy and <picture>
// images, the score cap, the request limit, TLS messages, Vercel Analytics, contact, one page sites,
// cross host sitemaps, entities, the looser rules and the share page. No internet needed.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runChecks, phoneSrc, imageSources } from "../lib/run.js";
import { score, verdict, counts, formatText, previousOf, blockers } from "../lib/report.js";
import { withBudget, certExpiry } from "../lib/guard.js";
import { tokenize, parsePage } from "../lib/html.js";
import { withMeta, metaFor, reportIdOf } from "../lib/page.js";
import * as J from "../lib/judge.js";
import { startFixture } from "../fixtures/sites.js";

const BIN = fileURLToPath(new URL("../bin/site-launch-check.mjs", import.meta.url));
const cli = (args) => new Promise((resolve) => execFile(process.execPath, [BIN, ...args], { timeout: 30000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
const byN = (report, n) => report.results.find((x) => x.n === n);
const row = (n, status, extra = {}) => ({ n, check: `c${n}`, status, detail: "d", items: [], ...extra });
const sites = {};
before(async () => { for (const k of ["challenge", "ratelimit", "error500", "media", "good"]) sites[k] = await startFixture(k); });
after(async () => { for (const s of Object.values(sites)) await s.close(); });

test("a firewall challenge page gives no report and the CLI exits 2", async () => {
  await assert.rejects(runChecks(sites.challenge.url), (e) => e.code === "FIREWALL" && /firewall blocked the checker/.test(e.message) && /Cloudflare/.test(e.message));
  await assert.rejects(runChecks(sites.ratelimit.url), (e) => e.code === "FIREWALL" && /429/.test(e.message));
  const r = await cli([sites.challenge.url, "--json"]);
  assert.equal(r.code, 2);
  assert.equal(JSON.parse(r.stdout).code, "FIREWALL");
  assert.match(r.stderr, /firewall/);
});

test("challenge detection: known block pages, not ordinary errors", () => {
  const h = (o = {}) => ({ get: (k) => o[k] ?? null });
  assert.ok(J.challengeOf({ status: 403, headers: h(), text: "<html><title>Just a moment...</title>" }));
  assert.ok(J.challengeOf({ status: 403, headers: h(), text: "<TITLE>ERROR: The request could not be satisfied</TITLE>" }));
  assert.ok(J.challengeOf({ status: 403, headers: h(), text: "<h1>Access Denied</h1>You don't have permission. Reference #18.6f2" }));
  assert.ok(J.challengeOf({ status: 503, headers: h(), text: "Request unsuccessful. Incapsula incident ID: 123" }));
  assert.ok(J.challengeOf({ status: 200, headers: h({ "cf-mitigated": "challenge" }), text: "" }));
  assert.equal(J.challengeOf({ status: 403, headers: h(), text: "<title>Forbidden</title>" }), null);
  assert.equal(J.challengeOf({ status: 404, headers: h(), text: "<title>Just a moment...</title>" }), null);
  assert.equal(J.challengeOf({ status: 200, headers: h(), text: "<title>Just a moment of calm: our spa</title>" }), null);
});

test("a plain error home page fails check 2 and skips the checks that read its HTML", async () => {
  const report = await runChecks(sites.error500.url);
  assert.equal(report.results.length, 26);
  assert.equal(byN(report, 2).status, "FAIL");
  for (const n of [3, 4, 5, 6, 7, 10, 11, 12, 14, 15, 16, 17, 19, 20, 21, 24, 25, 26]) assert.equal(byN(report, n).status, "SKIP", `${n} ${byN(report, n).detail}`);
  assert.match(byN(report, 10).detail, /HTTP 500/);
  assert.equal(report.meta, null);
  assert.ok(score(report.results) <= 49);
  assert.match(verdict(report.results).text, /^Not ready: the home page answers HTTP 500/);
});

test("SKIP is left out of the score, shown in the table and counted in --json", async () => {
  assert.equal(score([row(1, "PASS"), row(2, "SKIP"), row(3, "SKIP")]), 100);
  assert.deepEqual(counts([row(1, "PASS"), row(2, "SKIP")]), { PASS: 1, WARN: 0, FAIL: 0, SKIP: 1 });
  const text = formatText({ url: "x", finalUrl: "x", date: "d", results: [row(1, "PASS"), row(2, "SKIP")].map((x) => ({ ...x, check: "Check" })) });
  assert.match(text, /SKIP 1/);
  assert.match(text, /\n 2 {2}SKIP/);
  const r = await cli([sites.error500.url, "--json"]);
  assert.equal(r.code, 1);
  const json = JSON.parse(r.stdout);
  assert.ok(json.counts.SKIP >= 18);
  assert.equal(json.verdict.band, "not");
});

test("a blocker FAIL caps the score at 49; old reports without the flag still cap on 2 and 10", () => {
  const passes = Array.from({ length: 25 }, (_, i) => row(i + 1, "PASS"));
  const noindex = [...passes.filter((x) => x.n !== 10), row(10, "FAIL", { blocker: "Google is told to ignore this site" })];
  assert.equal(score(noindex), 49);
  assert.deepEqual(verdict(noindex), { band: "not", text: "Not ready: Google is told to ignore this site" });
  const old = [...passes.filter((x) => x.n !== 10), row(10, "FAIL")];
  assert.equal(score(old), 49);
  const softFail = [...passes.filter((x) => x.n !== 19), row(19, "FAIL")];
  assert.equal(score(softFail), 96);
  assert.equal(verdict(softFail).text, "Almost ready: fix 1 thing first");
  assert.equal(verdict(passes).text, "Ready to share");
  assert.equal(blockers([row(1, "FAIL", { blocker: null })]).length, 0);
  assert.equal(J.judgeNoindex({ metaRobots: ["noindex"] }).blocker, "Google is told to ignore this site");
  assert.equal(J.judgeHttps({ final: "http://127.0.0.1:3000/", altHost: null }).blocker, undefined, "plain http on localhost is no blocker");
  assert.ok(J.judgeHttps({ final: "http://a.co.ke/", altHost: null }).blocker);
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", altHost: "www.a.co.ke", altFinal: "https://www.a.co.ke/" }).blocker, undefined, "two hosts is a FAIL but not a blocker");
});

test("an old saved report (no SKIP, no blocker, no meta) still scores, and a failed home is no baseline", () => {
  const legacy = { id: "HjqYcifJJRFw", created_at: "2026-12-10T08:00:00Z", report: { url: "https://a.co.ke", finalUrl: "https://a.co.ke/", date: "2026-12-10", results: Array.from({ length: 20 }, (_, i) => row(i + 1, i === 4 ? "WARN" : "PASS")) } };
  assert.equal(score(legacy.report.results), 98);
  assert.equal(verdict(legacy.report.results).band, "ready");
  assert.equal(previousOf(legacy).score, 98);
  const walled = { ...legacy, report: { ...legacy.report, results: [row(2, "FAIL"), row(3, "PASS")] } };
  assert.equal(previousOf(walled), null);
});

test("lazy images, <picture> sources and the image Accept header weigh what a phone loads", async () => {
  assert.equal(phoneSrc({ attrs: { src: "data:image/gif;base64,AA", "data-src": "/real.jpg" } }), "/real.jpg");
  assert.equal(phoneSrc({ attrs: { src: "data:image/svg+xml,x", "data-srcset": "/a-400.jpg 400w, /a-1200.jpg 1200w" } }), "/a-1200.jpg");
  assert.equal(phoneSrc({ attrs: { "data-lazy-src": "/l.png" } }), "/l.png");
  assert.equal(phoneSrc({ attrs: { srcset: "/x1.webp 1x, /x2.webp 2x" } }), "/x1.webp");
  assert.deepEqual(imageSources(tokenize(`<picture><source type="image/webp" srcset="/a.webp"><img src="/a.png"></picture><img src="/b.png">`)), ["/a.webp", "/b.png"]);
  assert.deepEqual(imageSources(tokenize(`<picture><source type="image/jxl" srcset="/a.jxl"><source media="(min-width: 900px)" srcset="/wide.jpg"><img src="/a.png"></picture>`)), ["/a.png"]);
  const report = await runChecks(sites.media.url);
  const images = byN(report, 15);
  assert.equal(images.status, "PASS", images.detail + images.items.join(" "));
  assert.match(images.detail, /^3 image\(s\), 90 KB total/);
});

test("media site: Vercel Analytics, wa.link and #contact, one page links, a sitemap index on another host", async () => {
  const report = await runChecks(sites.media.url);
  assert.equal(byN(report, 26).status, "PASS");
  assert.match(byN(report, 26).detail, /Vercel Web Analytics/);
  assert.equal(byN(report, 25).status, "PASS");
  assert.match(byN(report, 25).detail, /WhatsApp, contact page/);
  assert.equal(byN(report, 17).status, "PASS");
  assert.match(byN(report, 17).detail, /one page site/);
  assert.equal(byN(report, 9).status, "PASS", byN(report, 9).detail);
  assert.equal(byN(report, 9).items.length, 0);
  assert.equal(J.judgeAnalytics([]).status, "WARN");
});

test("the request limit never makes a link look broken; single checks run before the lists", async () => {
  const links = Array.from({ length: 40 }, (_, i) => `<a href="/p${i}">p</a>`).join("");
  const imgs = Array.from({ length: 40 }, (_, i) => `<img src="/i${i}.png" alt="">`).join("");
  const site = await new Promise((resolve) => {
    import("node:http").then(({ createServer }) => {
      const server = createServer((req, res) => {
        const p = new URL(req.url, "http://x").pathname;
        const body = p === "/" ? `<!doctype html><title>Budget test site page</title>${links}${imgs}` : p === "/llms.txt" ? "# Budget\n" : p.startsWith("/i") ? "img" : "ok";
        res.writeHead(p === "/" || p === "/llms.txt" || /^\/(p|i)\d/.test(p) ? 200 : 404, { "content-type": p === "/llms.txt" ? "text/plain" : "text/html", "content-length": Buffer.byteLength(body) });
        res.end(req.method === "HEAD" ? undefined : body);
      });
      server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) }));
    });
  });
  try {
    const report = await runChecks(site.url, { fetch: withBudget(globalThis.fetch, 30) });
    assert.equal(byN(report, 23).status, "PASS", "llms.txt is fetched before the crawl");
    assert.notEqual(byN(report, 17).status, "FAIL", byN(report, 17).detail);
    assert.notEqual(byN(report, 15).status, "FAIL", byN(report, 15).detail);
    assert.match(byN(report, 15).detail, /request limit/, "the note shows even on a PASS row");
  } finally { await site.close(); }
  const judged = J.judgeLinks([{ url: "/a", status: 0, error: "BUDGET" }, { url: "/b", status: 0, error: "BUDGET" }], { checked: 2, total: 2 });
  assert.equal(judged.status, "SKIP");
});

test("TLS and network errors read as plain advice, not 'Is the site up?'", async () => {
  const tlsFail = (code) => async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code } }); };
  await assert.rejects(runChecks("https://a.test/", { fetch: tlsFail("UNABLE_TO_VERIFY_LEAF_SIGNATURE") }), (e) => e.code === "UNREACHABLE" && /chain is incomplete/.test(e.message) && e.reason === "UNABLE_TO_VERIFY_LEAF_SIGNATURE");
  assert.match(J.explainError("CERT_HAS_EXPIRED"), /expired/);
  assert.match(J.explainError("DEPTH_ZERO_SELF_SIGNED_CERT"), /self-signed/);
  assert.match(J.explainError("ERR_TLS_CERT_ALTNAME_INVALID"), /different address/);
  assert.equal(J.explainError("SOMETHING_ELSE"), "Is the site up?");
  const api = await readFile(new URL("../api/check.js", import.meta.url), "utf8");
  assert.match(api, /explainError/);
});

test("contact links: wa.link, web.whatsapp.com, #contact and contact pages", () => {
  const c = (href) => J.judgeContact(tokenize(`<a href="${href}">x</a>`)).status;
  for (const h of ["https://wa.link/x1", "https://web.whatsapp.com/send?phone=254700000000", "#contact", "/#contact", "/contact.html", "/contacts", "/contact-us/", "https://a.co.ke/contactus"]) assert.equal(c(h), "PASS", h);
  for (const h of ["/about", "#top", "https://wa.linkedin.example/"]) assert.equal(c(h), "WARN", h);
});

test("one page sites: anchors only is PASS; no links at all still warns", () => {
  assert.equal(J.judgeLinks([], { checked: 0, total: 0, anchors: 3 }).status, "PASS");
  assert.equal(J.judgeLinks([], { checked: 0, total: 0, anchors: 0 }).status, "WARN");
});

test("sitemap on another host is fine when robots.txt names it; scheme mismatch on the same host still warns", () => {
  const urlset = `<urlset><url><loc>https://www.jumia.co.ke/</loc></url></urlset>`;
  assert.equal(J.judgeSitemap({ url: "https://static.jumia.co.ke/sitemap.xml", status: 200, text: urlset, pageUrl: "https://www.jumia.co.ke/", robotsSitemaps: ["https://static.jumia.co.ke/sitemap.xml"] }).status, "PASS");
  const index = `<sitemapindex><sitemap><loc>https://static.jumia.co.ke/s1.xml</loc></sitemap></sitemapindex>`;
  assert.equal(J.judgeSitemap({ url: "https://static.jumia.co.ke/sitemap.xml", status: 200, text: index, pageUrl: "https://www.jumia.co.ke/", robotsSitemaps: ["https://static.jumia.co.ke/sitemap.xml"] }).status, "PASS");
  assert.equal(J.judgeSitemap({ url: "http://a.co.ke/sitemap.xml", status: 200, text: `<urlset><url><loc>https://a.co.ke/</loc></url></urlset>`, pageUrl: "https://a.co.ke/", robotsSitemaps: ["http://a.co.ke/sitemap.xml"] }).status, "WARN");
});

test("named and numeric entities are decoded in titles and descriptions", () => {
  const p = parsePage(`<title>Squarespace &mdash; Websites &amp; Domains</title><meta name="description" content="We&rsquo;re here &hellip; caf&eacute; &#8212; &#x2013;">`);
  assert.equal(p.title, "Squarespace \u2014 Websites & Domains");
  assert.equal(p.meta("description"), "We\u2019re here \u2026 caf\u00e9 \u2014 \u2013");
});

test("og:image weight, size and og:url; security header extras", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d494844520000012c0000009c0806000000", "hex"); // 300 x 156
  assert.deepEqual(J.imageSize(png), { width: 300, height: 156 });
  const base = { ogImage: "https://a.co.ke/og.png", ogStatus: 200, ogType: "image/png", twitterCard: "summary_large_image", pageUrl: "https://a.co.ke/" };
  assert.equal(J.judgeSocial({ ...base, ogBytes: 100 * 1024, ogSize: { width: 1200, height: 630 }, ogUrl: "https://www.a.co.ke/" }).status, "PASS");
  assert.match(J.judgeSocial({ ...base, ogBytes: 400 * 1024 }).detail, /300 KB/);
  assert.match(J.judgeSocial({ ...base, ogSize: { width: 300, height: 156 } }).detail, /300 x 156/);
  assert.match(J.judgeSocial({ ...base, ogUrl: "https://old-site.com/" }).detail, /another site/);
  const jpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffc0001108027604b003012200021101031101", "hex");
  assert.deepEqual(J.imageSize(jpeg), { width: 1200, height: 630 });
  const good = { "strict-transport-security": "max-age=1", "x-content-type-options": "nosniff", "x-frame-options": "DENY" };
  const out = J.judgeHeaders((k) => ({ ...good, server: "Apache/2.4.41 (Ubuntu)" })[k], true);
  assert.equal(out.status, "WARN");
  assert.ok(out.items.some((i) => /Referrer-Policy/.test(i)) && out.items.some((i) => /Content-Security-Policy/.test(i)) && out.items.some((i) => /Apache\/2\.4\.41/.test(i)));
  assert.equal(J.judgeHeaders((k) => ({ ...good, server: "cloudflare", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'" })[k], true).status, "PASS");
});

test("certificate expiry: under 14 days warns, and the guarded probe refuses private addresses", async () => {
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", altHost: null, certDays: 5 }).status, "WARN");
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", altHost: null, certDays: 60 }).status, "PASS");
  await assert.rejects(certExpiry("evil.example", { guard: true, resolve: async () => [{ address: "10.0.0.1" }] }), /private/);
  await assert.rejects(certExpiry("a.example", { guard: true, port: 8443, resolve: async () => [{ address: "8.8.8.8" }] }), /443/);
});

test("share page: report meta, escaping and ids", async () => {
  const shell = await readFile(new URL("../web/index.html", import.meta.url), "utf8");
  const results = Array.from({ length: 26 }, (_, i) => row(i + 1, "PASS"));
  const meta = metaFor("abcdefghijkl", { final_url: "https://www.stripe.com/", report: { results } });
  assert.equal(meta.title, "stripe.com scored 100 on Site Launch Check");
  assert.match(meta.description, /^Ready to share\./);
  assert.match(meta.image, /\/og-ready\.png$/);
  const html = withMeta(shell, { ...meta, title: `<x>"$&` });
  assert.match(html, /<title>&lt;x&gt;&quot;\$&amp;<\/title>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/site-launch-check\.vercel\.app\/og-ready\.png">/);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.equal(reportIdOf("https://x/api/page?id=abcdefghijkl"), "abcdefghijkl");
  assert.equal(reportIdOf("https://x/r/abcdefghijkl"), "abcdefghijkl");
});

test("share page: a bad id is a real 404; with no database the plain page loads", async () => {
  const { GET, HEAD } = await import("../api/page.js");
  const saved = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const bad = await GET(new Request("https://x/api/page?id=..%2Fetc"));
    assert.equal(bad.status, 404);
    assert.match(await bad.text(), /Page not found/);
    assert.equal((await HEAD(new Request("https://x/api/page?id=nope"))).status, 404);
    const ok = await GET(new Request("https://x/api/page?id=abcdefghijkl"));
    assert.equal(ok.status, 200);
    assert.match(await ok.text(), /Is your site ready to share/);
  } finally { if (saved !== undefined) process.env.DATABASE_URL = saved; }
});

test("no message points at the unregistered npm name", async () => {
  for (const f of ["../api/check.js", "../README.md", "../web/index.html", "../bin/site-launch-check.mjs"]) {
    const text = await readFile(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(text, /npx site-launch-check/, f);
  }
});
