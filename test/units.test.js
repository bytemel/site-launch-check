import { test } from "node:test";
import assert from "node:assert/strict";
import { tokenize, parsePage, decodeEntities } from "../lib/html.js";
import * as J from "../lib/judge.js";

test("tokenizer reads attributes in every quoting style and skips comments", () => {
  const tags = tokenize(`<!doctype html><!-- <img src=hidden.png> --><IMG SRC=/a.png alt='A "b"' data-x="1 &amp; 2" hidden>`);
  assert.equal(tags.length, 1);
  assert.deepEqual(tags[0], { name: "img", attrs: { src: "/a.png", alt: 'A "b"', "data-x": "1 & 2", hidden: "" } });
});

test("tokenizer keeps script text whole and does not read tags inside it", () => {
  const tags = tokenize(`<script>var s = "<img src=x>"; if (a<b) {}</script><p class=x>`);
  assert.equal(tags[0].text, 'var s = "<img src=x>"; if (a<b) {}');
  assert.deepEqual(tags.map((t) => t.name), ["script", "p"]);
});

test("tokenizer survives broken HTML without hanging", () => {
  assert.doesNotThrow(() => tokenize(`<a href="unclosed <div <<< <img src= > <title>never closed`));
  assert.deepEqual(tokenize(""), []);
});

test("parsePage finds title, lang, meta by name or property, and link rel tokens", () => {
  const p = parsePage(`<html lang="en-KE"><title>\n Mkate &amp; Co </title><meta property="og:image" content=" /og.png "><meta NAME="Description" content="Hi"><link rel="shortcut icon" href="/f.ico">`);
  assert.equal(p.title, "Mkate & Co");
  assert.equal(p.lang, "en-KE");
  assert.equal(p.meta("og:image"), "/og.png");
  assert.equal(p.meta("description"), "Hi");
  assert.equal(p.links("icon")[0].attrs.href, "/f.ico");
  assert.equal(decodeEntities("&#8217;&#x41;&nope;"), "’A&nope;");
});

test("HTTPS: https, http 301s and www redirects to the main host passes", () => {
  const out = J.judgeHttps({ final: "https://mkate.co.ke/", httpProbe: { status: 301, location: "https://mkate.co.ke/" }, altHost: "www.mkate.co.ke", altFinal: "https://mkate.co.ke/" });
  assert.equal(out.status, "PASS");
  assert.match(out.detail, /www\.mkate\.co\.ke redirects to mkate\.co\.ke/);
});

test("HTTPS: a temporary redirect warns, http serving the page fails", () => {
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", httpProbe: { status: 302, location: "https://a.co.ke/" }, altHost: null }).status, "WARN");
  const out = J.judgeHttps({ final: "https://a.co.ke/", httpProbe: { status: 200, location: null }, altHost: null });
  assert.equal(out.status, "FAIL");
  assert.match(out.detail, /instead of redirecting/);
});

test("HTTPS: two hosts serving the site fails, a www that does not resolve warns", () => {
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", altHost: "www.a.co.ke", altFinal: "https://www.a.co.ke/" }).status, "FAIL");
  assert.match(J.judgeHttps({ final: "https://a.co.ke/", altHost: "www.a.co.ke", altError: "ENOTFOUND" }).detail, /does not load \(ENOTFOUND\)/);
  assert.equal(J.judgeHttps({ final: "https://a.co.ke/", altHost: null, hops: [{}, {}, {}] }).status, "WARN");
});

test("title and description length rules", () => {
  assert.equal(J.judgeTitle("").status, "FAIL");
  assert.equal(J.judgeTitle("Home").status, "FAIL");
  assert.equal(J.judgeTitle("x".repeat(61)).status, "WARN");
  assert.equal(J.judgeTitle("Mkate Bakery: fresh bread").status, "PASS");
  assert.equal(J.judgeDescription(null).status, "FAIL");
  assert.equal(J.judgeDescription("Short.").status, "WARN");
  assert.equal(J.judgeDescription("x".repeat(150)).status, "PASS");
  assert.equal(J.judgeDescription("x".repeat(80)).status, "PASS"); // Google sets no minimum; only very short ones warn
  assert.equal(J.judgeDescription("x".repeat(69)).status, "WARN");
  assert.equal(J.judgeDescription("x".repeat(161)).status, "WARN");
});

test("robots parsing understands groups, comments and Allow: /", () => {
  assert.equal(J.parseRobots("User-agent: *\nDisallow: /").blocksAll, true);
  assert.equal(J.parseRobots("User-agent: *\nDisallow: /admin\nDisallow:").blocksAll, false);
  assert.equal(J.parseRobots("User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nAllow: /").blocksAll, false);
  assert.equal(J.parseRobots("User-agent: *\nDisallow: / # everything\nAllow: /").blocksAll, false);
  assert.deepEqual(J.parseRobots("Sitemap: https://a.co.ke/sitemap.xml").sitemaps, ["https://a.co.ke/sitemap.xml"]);
  assert.equal(J.judgeRobots({ status: 200, type: "text/html", text: "<!doctype html><html>" }).status, "FAIL");
});

test("sitemap must be on the same scheme and host as the site", () => {
  const xml = `<urlset><url><loc>https://a.co.ke/</loc></url><url><loc>http://a.co.ke/about</loc></url></urlset>`;
  const out = J.judgeSitemap({ url: "https://a.co.ke/sitemap.xml", status: 200, text: xml, pageUrl: "https://a.co.ke/" });
  assert.equal(out.status, "FAIL");
  assert.match(out.items[0], /http:\/\/a\.co\.ke\/about/);
  const warn = J.judgeSitemap({ url: "https://a.co.ke/sitemap.xml", status: 200, text: `<urlset><url><loc>https://a.co.ke/</loc></url></urlset>`, pageUrl: "https://a.co.ke/", robotsSitemaps: ["https://www.a.co.ke/sitemap.xml"] });
  assert.equal(warn.status, "WARN");
});

test("mixed content: scripts fail, images warn, http pages are skipped", () => {
  const page = (html) => J.judgeMixed("https://a.co.ke/", tokenize(html));
  assert.equal(page(`<script src="http://cdn.test/x.js"></script>`).status, "FAIL");
  assert.equal(page(`<link rel="stylesheet" href="http://cdn.test/x.css">`).status, "FAIL");
  assert.equal(page(`<img src="http://cdn.test/x.png" alt="">`).status, "WARN");
  assert.equal(page(`<img src="https://cdn.test/x.png" alt=""><a href="http://old.test/">ok to link</a>`).status, "PASS");
  assert.equal(J.judgeMixed("http://a.co.ke/", []).status, "SKIP");
});

test("viewport, lang, noindex and alt text", () => {
  assert.equal(J.judgeViewport("width=device-width, initial-scale=1, maximum-scale=1").status, "WARN");
  assert.equal(J.judgeViewport("initial-scale=1").status, "FAIL");
  assert.equal(J.judgeLang("sw").status, "PASS");
  assert.equal(J.judgeLang(null).status, "FAIL");
  assert.equal(J.judgeNoindex({ header: "noindex" }).status, "FAIL");
  assert.equal(J.judgeNoindex({ metaRobots: ["index, follow"] }).status, "PASS");
  assert.equal(J.judgeAlt(tokenize(`<img src=a alt=""><img src=b aria-hidden="true"><img src=c role="presentation">`)).status, "PASS");
  assert.equal(J.judgeAlt(tokenize(`<img src=a><input type=image src=b>`)).items.length, 2);
});

test("404, links, headers, structured data and weight", () => {
  assert.equal(J.judge404({ status: 404, homeLink: true }).status, "PASS");
  assert.equal(J.judge404({ status: 200, hops: [{ location: "https://a.co.ke/" }] }).status, "FAIL");
  assert.equal(J.judgeLinks([{ url: "/x", status: 403 }], { checked: 1, total: 1 }).status, "WARN");
  assert.equal(J.judgeLinks([{ url: "/x", status: 0, error: "ECONNRESET" }], { checked: 1, total: 1 }).status, "FAIL");
  const h = { "strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff", "content-security-policy": "frame-ancestors 'none'", "referrer-policy": "no-referrer" };
  assert.equal(J.judgeHeaders((k) => h[k], true).status, "PASS");
  assert.equal(J.judgeHeaders((k) => ({ ...h, "strict-transport-security": "max-age=0" })[k], true).status, "WARN");
  assert.equal(J.judgeStructured(tokenize(`<div itemscope itemtype="https://schema.org/Organization">`)).status, "PASS");
  assert.match(J.judgeStructured(tokenize(`<script type="application/ld+json">{"@graph":[{"@type":"WebSite"},{"@type":["Organization","Bakery"]}]}</script>`)).detail, /WebSite, Organization\/Bakery/);
  assert.equal(J.judgePageWeight({ htmlBytes: 1000, resources: [{ url: "/big.js", bytes: 5 * 1024 * 1024 }] }).status, "FAIL");
  assert.equal(J.judgePageWeight({ htmlBytes: 600 * 1024, resources: [] }).status, "WARN");
});

test("AI crawlers: named blocks warn, blocking all fails, a named allow beats the star group", () => {
  assert.equal(J.judgeAiCrawlers({ status: 404 }).status, "PASS");
  assert.equal(J.judgeAiCrawlers({ status: 200, text: "User-agent: *\nAllow: /\n" }).status, "PASS");
  const named = J.judgeAiCrawlers({ status: 200, text: "User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n" });
  assert.equal(named.status, "WARN");
  assert.deepEqual(named.items, ["gptbot", "ccbot"]);
  assert.equal(J.judgeAiCrawlers({ status: 200, text: "User-agent: *\nDisallow: /\n" }).status, "FAIL");
  assert.equal(J.aiBlocked("User-agent: *\nDisallow: /\n\nUser-agent: ClaudeBot\nAllow: /\n").includes("claudebot"), false);
});

test("H1, llms.txt, compression, contact and analytics", () => {
  assert.equal(J.judgeH1(tokenize("<h1>A</h1>")).status, "PASS");
  assert.equal(J.judgeH1(tokenize("<h1>A</h1><h1>B</h1>")).status, "PASS");
  assert.match(J.judgeH1(tokenize("<h1>A</h1><h1>B</h1>")).detail, /two <h1>/);
  assert.equal(J.judgeH1(tokenize("<h1>A</h1><h1>B</h1><h1>C</h1>")).status, "WARN");
  assert.equal(J.judgeH1(tokenize("<h2>A</h2>")).status, "WARN");
  assert.equal(J.judgeLlmsTxt({ status: 200, type: "text/plain", text: "# Mkate\n> bread" }).status, "PASS");
  assert.equal(J.judgeLlmsTxt({ status: 200, type: "text/html", text: "<!doctype html>" }).status, "WARN");
  assert.equal(J.judgeLlmsTxt({ status: 404 }).status, "WARN");
  assert.equal(J.judgeCompression({ encoding: "br", htmlBytes: 90000 }).status, "PASS");
  assert.equal(J.judgeCompression({ encoding: "", htmlBytes: 90000 }).status, "WARN");
  assert.match(J.judgeContact(tokenize(`<a href="https://wa.me/254700000000">Chat</a><a href="tel:+254700000000">Call</a>`)).detail, /phone, WhatsApp/);
  assert.equal(J.judgeContact(tokenize(`<a href="/about">About</a>`)).status, "WARN");
  assert.match(J.judgeAnalytics(tokenize(`<script defer src="/_vercel/insights/script.js"></script>`)).detail, /Vercel Analytics/);
  assert.equal(J.judgeAnalytics(tokenize(`<script src="/app.js"></script>`)).status, "WARN");
});

test("heavy images are weighed at the size a phone downloads, not the biggest srcset candidate", async () => {
  const { phoneSrc } = await import("../lib/run.js");
  const tag = tokenize(`<img src="/_next/image?url=a.jpg&w=3840&q=75" srcset="/_next/image?url=a.jpg&w=640&q=75 640w, /_next/image?url=a.jpg&w=1080&q=75 1080w, /_next/image?url=a.jpg&w=3840&q=75 3840w">`)[0];
  assert.match(phoneSrc(tag), /w=1080/);
  assert.equal(phoneSrc(tokenize(`<img src="/a.jpg">`)[0]), "/a.jpg");
  assert.equal(phoneSrc(tokenize(`<img src="/a.jpg" srcset="/a.jpg 1x, /a@2x.jpg 2x">`)[0]), "/a.jpg");
});

test("free hosting subdomains skip the www check", () => {
  assert.equal(J.isPlatformHost("mentor-hours.vercel.app"), true);
  assert.equal(J.isPlatformHost("bytemel.github.io"), true);
  assert.equal(J.isPlatformHost("mkate.co.ke"), false);
});

test("the web copy of the check names and groups matches the engine, and every check has a fix guide", async () => {
  const run = await import("../lib/run.js");
  const web = await import("../web/groups.js");
  const { GUIDE } = await import("../web/guide.js");
  assert.deepEqual(web.CHECK_NAMES, run.CHECKS);
  assert.deepEqual(web.GROUPS, run.GROUPS);
  for (let n = 1; n <= run.CHECKS.length; n++) {
    assert.ok(GUIDE[n]?.why && GUIDE[n].fix.html && GUIDE[n].fix.next && GUIDE[n].fix.wp, `guide for check ${n}`);
  }
});

test("inline data: icons count as working without a request", async () => {
  const { runChecks } = await import("../lib/run.js");
  const html = `<!doctype html><html lang="en"><head><title>Data icon test page</title><link rel="icon" href="data:image/svg+xml,%3Csvg%3E%3C/svg%3E"><link rel="apple-touch-icon" href="/a.png"></head><body></body></html>`;
  const fetch = async (url) => {
    if (/^data:/i.test(url)) throw new Error("refused: data: scheme");
    const u = new URL(url);
    if (u.pathname === "/") return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    if (u.pathname === "/a.png") return new Response("x", { status: 200, headers: { "content-type": "image/png", "content-length": "1" } });
    return new Response("nope", { status: 404 });
  };
  const report = await runChecks("http://localhost/", { fetch });
  assert.equal(report.results.find((x) => x.n === 7).status, "PASS");
});
