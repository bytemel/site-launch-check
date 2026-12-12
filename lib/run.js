// Gathers the facts for one URL and runs the 26 checks.
import { randomBytes } from "node:crypto";
import { parsePage } from "./html.js";
import { createHttp, pool, IMAGE_ACCEPT } from "./http.js";
import * as J from "./judge.js";

export const CHECKS = [
  "HTTPS and one canonical host", "Home page returns 200", "Page title", "Meta description", "Canonical tag",
  "Open Graph and Twitter image", "Favicon and apple-touch-icon", "robots.txt", "sitemap.xml", "No stray noindex",
  "Viewport meta", "lang attribute", "404 page returns 404", "Mixed content", "Heavy images",
  "Alt text", "Broken internal links", "Security headers", "Structured data", "Page weight",
  "One clear H1", "AI search crawlers", "llms.txt", "Compression", "A way to reach you", "Analytics",
];

// Each check belongs to one group in the web report.
export const GROUPS = [
  { id: "search", name: "Found on Google", checks: [3, 4, 5, 8, 9, 10, 19, 21] },
  { id: "ai", name: "Found by AI search", checks: [22, 23] },
  { id: "share", name: "Looks right when shared", checks: [6, 7] },
  { id: "trust", name: "Safe and trusted", checks: [1, 14, 18] },
  { id: "works", name: "Works for everyone", checks: [2, 11, 12, 13, 16, 17, 25] },
  { id: "speed", name: "Fast on mobile data", checks: [15, 20, 24] },
  { id: "measure", name: "Measured", checks: [26] },
];

const MAX_LINKS = 30;
const MAX_IMAGES = 40;
const MAX_ASSETS = 40;

const real = (v) => (v && !/^\s*data:/i.test(v) ? v : "");

// The image a phone would actually download. Lazy loaders put a data: placeholder in src and the real
// file in data-src or data-srcset; with a width-based srcset, the candidate nearest 1080 px wide
// (a 390 px screen at about 2.75x), not the biggest one that next/image puts in src.
export function phoneSrc(tag) {
  const a = tag.attrs;
  const srcset = real(a.srcset) || real(a["data-srcset"]) || real(a["data-lazy-srcset"]);
  const src = real(a.src) || real(a["data-src"]) || real(a["data-lazy-src"]) || real(a["data-original"]);
  const all = String(srcset).split(/,\s+(?=\S)/).map((c) => c.trim().split(/\s+/)).filter((c) => c[0]);
  const set = all.filter((c) => /^\d+w$/.test(c[1] || ""));
  if (!set.length) return src || (all[0] && all[0][0]) || undefined;
  const target = 1080;
  set.sort((a, b) => parseInt(a[1], 10) - parseInt(b[1], 10));
  return (set.find((c) => parseInt(c[1], 10) >= target) || set[set.length - 1])[0];
}

// Does a <source media="..."> match a 390 px wide phone? Unknown queries count as a match.
const PHONE_WIDTH = 390;
function mediaMatchesPhone(media) {
  if (!media) return true;
  const min = media.match(/min-width\s*:\s*(\d+)/i); const max = media.match(/max-width\s*:\s*(\d+)/i);
  return !(min && PHONE_WIDTH < Number(min[1])) && !(max && PHONE_WIDTH > Number(max[1]));
}
const SUPPORTED = /^(image\/(avif|webp|jpeg|jpg|png|gif|svg\+xml|apng))?$/i;

// The file each <img> loads on a phone. Inside <picture>, the browser takes the first <source> whose
// type it supports and whose media matches, so the AVIF or WebP version is weighed, not the fallback.
// The tokenizer has no end tags, so a <picture> runs until its <img>.
export function imageSources(tags) {
  const out = [];
  let sources = null;
  for (const t of tags) {
    if (t.name === "picture") sources = [];
    else if (t.name === "source" && sources) sources.push(t);
    else if (t.name === "img") {
      const pick = (sources || []).find((s) => SUPPORTED.test((s.attrs.type || "").trim()) && mediaMatchesPhone(s.attrs.media) && phoneSrc(s));
      out.push((pick && phoneSrc(pick)) || phoneSrc(t));
      sources = null;
    }
  }
  return out;
}

const abs = (href, base) => { try { return new URL(href, base).href; } catch { return null; } };
const sameSite = (url, host) => { try { return J.bareHost(new URL(url).host) === J.bareHost(host); } catch { return false; } };
const isVercel = (headers) => /vercel/i.test(headers.get("server") || "") || !!headers.get("x-vercel-id");

// Thrown when the run cannot give a fair result. code is UNREACHABLE or FIREWALL; both mean "no report".
function stop(code, message, reason) { return Object.assign(new Error(message), { code, reason }); }

export async function runChecks(input, { fetch = globalThis.fetch, timeoutMs, certExpiry = null } = {}) {
  const http = createHttp({ fetch, timeoutMs });
  const home = await http.page(input);
  if (!home.ok) throw stop("UNREACHABLE", `could not load ${input}: ${J.explainError(home.error)} (${home.error})`, home.error);
  const challenge = J.challengeOf({ status: home.status, headers: home.headers, text: home.text });
  if (challenge) throw stop("FIREWALL", `the site's firewall blocked the checker (${challenge}), so these results would be wrong. Open the site in a browser to see it, or ask the owner to allow the checker.`);

  const finalUrl = home.url;
  const final = new URL(finalUrl);
  const page = parsePage(home.text);
  // An error page is not the home page: checks that read the HTML are skipped instead of grading it.
  const htmlOk = home.status === 200;
  const results = [];
  const BUDGET_SKIP = J.skip("this run hit its request limit");
  const add = (n, out, ...facts) => {
    const res = facts.some((f) => f?.error === "BUDGET") ? BUDGET_SKIP : out;
    results.push({ n, check: CHECKS[n - 1], ...res, items: (res.items || []).slice(0, 15) });
  };
  const html = (n, judge) => add(n, htmlOk ? judge() : J.skip(`the home page answered HTTP ${home.status}, so there is no real page to read`));

  // Single requests first, so the request limit can only ever cut the image, link and file lists.
  const httpProbe = final.protocol === "https:" ? await http.probe(`http://${final.host}${final.pathname}`) : null;
  let altHost = null; let altFinal = null; let altError = null;
  if (!J.isLocalHost(final.hostname) && !J.isPlatformHost(final.hostname)) {
    altHost = final.hostname.startsWith("www.") ? final.hostname.slice(4) : `www.${final.hostname}`;
    const alt = await http.page(`${final.protocol}//${altHost}${final.port ? `:${final.port}` : ""}/`);
    if (alt.ok) altFinal = alt.url; else altError = alt.error;
  }
  let certDays;
  if (certExpiry && final.protocol === "https:") {
    try { certDays = ((await certExpiry(final.hostname, { port: final.port || 443 })) - Date.now()) / 86400000; } catch { /* not readable: say nothing */ }
  }
  const canonicalHref = page.links("canonical")[0]?.attrs.href || null;
  const canonicalUrl = canonicalHref ? abs(canonicalHref, finalUrl) : null;
  const canonical = htmlOk && canonicalUrl && sameSite(canonicalUrl, final.host) ? await http.page(canonicalUrl) : null;
  const ogImage = page.meta("og:image") || page.meta("og:image:url");
  const twitterImage = page.meta("twitter:image") || page.meta("twitter:image:src");
  let og = htmlOk && ogImage ? await http.sniff(abs(ogImage, finalUrl)) : null;
  // A server that refuses Range requests gets a plain request before the image is called broken.
  if (og && og.status !== 200 && og.error !== "BUDGET") og = { ...(await http.resource(abs(ogImage, finalUrl), { accept: IMAGE_ACCEPT })), head: null };
  const tw = htmlOk && twitterImage && abs(twitterImage, finalUrl) !== abs(ogImage || "", finalUrl) ? await http.resource(abs(twitterImage, finalUrl), { accept: IMAGE_ACCEPT }) : og;
  const iconLinks = [...page.links("icon"), ...page.links("shortcut"), ...page.links("apple-touch-icon"), ...page.links("apple-touch-icon-precomposed")];
  const uniqueIcons = htmlOk ? [...new Map(iconLinks.filter((l) => l.attrs.href).map((l) => [abs(l.attrs.href, finalUrl), l])).entries()] : [];
  // Inline data: icons need no request (and the web version's network guard refuses non-http schemes).
  const icons = await pool(uniqueIcons, 4, async ([href, l]) => {
    if (/^data:/i.test(href)) return { href: "data: URI", rel: l.attrs.rel, status: 200 };
    const res = await http.resource(href, { accept: IMAGE_ACCEPT });
    return { href, rel: l.attrs.rel, status: res.status, error: res.error };
  });
  const fallback = htmlOk && !icons.length ? await http.resource(`${final.origin}/favicon.ico`, { accept: IMAGE_ACCEPT }) : null;
  const robots = await http.page(`${final.origin}/robots.txt`);
  const robotsSitemaps = robots.status === 200 ? J.parseRobots(robots.text).sitemaps : [];
  // A Sitemap: line in the site's own robots.txt may point to another host (sitemaps.org cross submits).
  const sitemapUrl = robotsSitemaps.find((s) => sameSite(s, final.host)) || robotsSitemaps.find((s) => /^https?:\/\//i.test(s)) || `${final.origin}/sitemap.xml`;
  const sitemap = await http.page(sitemapUrl);
  const missing = await http.page(`${final.origin}/site-launch-check-${randomBytes(6).toString("hex")}`);
  const llms = await http.page(`${final.origin}/llms.txt`);
  const insights = htmlOk && !J.analyticsIn(page.tags).length && isVercel(home.headers) ? await http.page(`${final.origin}/_vercel/insights/script.js`) : null;

  // 1 to 5
  add(1, J.judgeHttps({ final: finalUrl, hops: home.hops, httpProbe, altHost, altFinal, altError, certDays }));
  add(2, J.judgeStatus({ status: home.status, type: home.headers.get("content-type") || "" }));
  html(3, () => J.judgeTitle(page.title));
  html(4, () => J.judgeDescription(page.meta("description")));
  html(5, () => (canonical?.error === "BUDGET" ? BUDGET_SKIP : J.judgeCanonical({ href: canonicalHref, pageUrl: finalUrl, status: canonical?.status ?? null })));

  // 6 and 7. Social image and icons
  html(6, () => {
    const out = J.judgeSocial({ ogImage, ogStatus: og?.status, ogType: og?.type, ogBytes: og?.bytes, ogSize: og?.head ? J.imageSize(og.head) : null, ogUrl: page.meta("og:url"), pageUrl: finalUrl, twitterCard: page.meta("twitter:card"), twitterImage, twStatus: tw?.status });
    return og?.error === "BUDGET" || tw?.error === "BUDGET" ? BUDGET_SKIP : out;
  });
  html(7, () => (icons.some((i) => i.error === "BUDGET") || fallback?.error === "BUDGET" ? BUDGET_SKIP : J.judgeIcons({ icons, fallback })));

  // 8 and 9. robots.txt and sitemap.xml
  add(8, J.judgeRobots({ status: robots.status, type: robots.headers?.get("content-type") || "", text: robots.text || "" }), robots);
  add(9, J.judgeSitemap({ url: sitemapUrl, status: sitemap.status, text: sitemap.text || "", pageUrl: finalUrl, robotsSitemaps }), sitemap);

  // 10 to 12. noindex, viewport, lang
  const metaRobots = page.all("meta").filter((m) => /^(robots|googlebot)$/i.test(m.attrs.name || "")).map((m) => m.attrs.content || "");
  html(10, () => J.judgeNoindex({ metaRobots, header: home.headers.get("x-robots-tag") || "" }));
  html(11, () => J.judgeViewport(page.meta("viewport")));
  html(12, () => J.judgeLang(page.lang));

  // 13. 404
  const missingPage = missing.ok ? parsePage(missing.text) : null;
  const homeLink = !!missingPage?.all("a").some((a) => { const u = abs(a.attrs.href || "", missing.url); return u && sameSite(u, final.host) && new URL(u).pathname === "/"; });
  add(13, J.judge404({ status: missing.status, hops: missing.hops, homeLink, error: missing.error }), missing);

  // 14. Mixed content
  html(14, () => J.judgeMixed(finalUrl, page.tags));

  // 15 to 17 and 20: the lists, last, because they are what the request limit may cut.
  const imgUrls = htmlOk ? [...new Set(imageSources(page.tags).filter(Boolean).map((s) => abs(s, finalUrl)).filter(Boolean))].slice(0, MAX_IMAGES) : [];
  const images = await pool(imgUrls, 6, async (url) => ({ url, ...(await http.resource(url, { accept: IMAGE_ACCEPT })) }));
  html(15, () => J.judgeImages(images));
  html(16, () => J.judgeAlt(page.tags));

  const hrefs = page.all("a").map((a) => (a.attrs.href || "").trim()).filter((h) => h && !/^(#|mailto:|tel:|javascript:|sms:|whatsapp:)/i.test(h));
  const anchors = page.all("a").filter((a) => /^#[^#\s]+/.test((a.attrs.href || "").trim())).length;
  const internal = [...new Set(hrefs.map((h) => abs(h, finalUrl)).filter((u) => u && /^https?:/.test(u) && sameSite(u, final.host)).map((u) => u.split("#")[0]))];
  const toCheck = htmlOk ? internal.slice(0, MAX_LINKS) : [];
  const links = await pool(toCheck, 6, async (url) => ({ url, ...(await http.resource(url, { headOnly: true })) }));
  html(17, () => J.judgeLinks(links, { checked: toCheck.length, total: internal.length, anchors }));

  // 18 and 19. Headers and structured data
  add(18, J.judgeHeaders((h) => home.headers.get(h), final.protocol === "https:"));
  html(19, () => J.judgeStructured(page.tags));

  // 20. Page weight: HTML plus stylesheets, scripts and the images already measured
  const assetUrls = htmlOk ? [
    ...page.links("stylesheet").map((l) => l.attrs.href),
    ...page.all("script").map((s) => s.attrs.src),
  ].filter(Boolean).map((h) => abs(h, finalUrl)).filter(Boolean) : [];
  const assets = await pool([...new Set(assetUrls)].slice(0, MAX_ASSETS), 6, async (url) => ({ url, ...(await http.resource(url)) }));
  html(20, () => J.judgePageWeight({ htmlBytes: home.bytes, resources: [...assets, ...images.filter((i) => i.status === 200 || i.error === "BUDGET")] }));

  // 21 to 26: heading, AI search, llms.txt, compression, contact, analytics
  html(21, () => J.judgeH1(page.tags));
  add(22, J.judgeAiCrawlers({ status: robots.status, text: robots.text || "" }), robots);
  add(23, J.judgeLlmsTxt({ status: llms.status, type: llms.headers?.get("content-type") || "", text: llms.text || "" }), llms);
  html(24, () => J.judgeCompression({ encoding: home.headers.get("content-encoding") || "", htmlBytes: home.bytes }));
  html(25, () => J.judgeContact(page.tags));
  html(26, () => J.judgeAnalytics(page.tags, { vercelInsights: insights?.status === 200 && /javascript/i.test(insights.headers?.get("content-type") || "") }));

  return { url: input, finalUrl, date: new Date().toLocaleDateString("en-CA"), meta: htmlOk ? J.pageMeta(page, finalUrl) : null, results: results.sort((a, b) => a.n - b.n) };
}
