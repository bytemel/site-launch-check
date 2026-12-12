// One pure function per check. Each takes facts already gathered and returns
// { status: "PASS" | "WARN" | "FAIL" | "SKIP", detail, items }. No network here, so each rule is easy to test.

const r = (status, detail, items = []) => ({ status, detail, items });
// A FAIL that means the site is not ready at all. The reason is shown as the verdict ("Not ready: ...").
const block = (out, reason) => ({ ...out, blocker: reason });
export const skip = (why) => r("SKIP", `not checked: ${why}`);
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
export const isLocalHost = (host) => /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|\d+\.\d+\.\d+\.\d+)$/.test(host) || !host.includes(".");
export const bareHost = (host) => host.replace(/^www\./, "");
// Free hosting subdomains: www.<name>.vercel.app never exists, so the www check does not apply.
const PLATFORM = /\.(vercel\.app|netlify\.app|github\.io|pages\.dev|workers\.dev|onrender\.com|herokuapp\.com|web\.app|firebaseapp\.com|fly\.dev|railway\.app|surge\.sh|glitch\.me|wixsite\.com|wordpress\.com|blogspot\.com|webflow\.io|framer\.website|carrd\.co)$/i;
export const isPlatformHost = (host) => PLATFORM.test(host);

// A firewall or bot challenge page instead of the site. Grading it would give wrong results
// (Cloudflare "Just a moment...", CloudFront, Akamai and Imperva block pages, rate limits).
const CHALLENGE = [
  /<title>\s*(just a moment|attention required|access denied|please wait|one moment, please|ddos-guard)/i,
  /challenges\.cloudflare\.com|cf-browser-verification|cf_chl_|__cf_chl/i,
  /the request could not be satisfied/i,
  /access denied[\s\S]{0,600}reference\s*#/i,
  /incapsula incident id|_incapsula_resource|request unsuccessful\. incapsula/i,
  /pardon our interruption|sucuri website firewall/i,
];
export function challengeOf({ status, headers, text = "" }) {
  const get = (h) => (typeof headers?.get === "function" ? headers.get(h) : headers?.[h]);
  if (status === 429) return `HTTP 429, too many requests`;
  if (get("cf-mitigated")) return `HTTP ${status}, Cloudflare challenge`;
  if ([401, 403, 503].includes(status) && CHALLENGE.some((re) => re.test(String(text).slice(0, 30000)))) return `HTTP ${status}, a firewall or bot check page`;
  return null;
}

// Network error codes in words a site owner can act on. TLS problems are the common ones.
const ERRORS = {
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "The certificate chain is incomplete: the server sends only its own certificate, not the intermediate one. Some phones, apps and link previews will show a security warning. Ask your host to install the full chain.",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "The certificate chain is incomplete: the intermediate certificate is missing. Some phones, apps and link previews will show a security warning. Ask your host to install the full chain.",
  UNABLE_TO_GET_ISSUER_CERT: "The certificate chain is incomplete: the intermediate certificate is missing. Ask your host to install the full chain.",
  CERT_HAS_EXPIRED: "The HTTPS certificate has expired, so browsers show a security warning. Renew it on your host.",
  CERT_NOT_YET_VALID: "The HTTPS certificate is not valid yet. Check the server clock or the certificate dates.",
  DEPTH_ZERO_SELF_SIGNED_CERT: "The site uses a self-signed certificate, so browsers show a security warning. Get a free one from Let's Encrypt or your host.",
  SELF_SIGNED_CERT_IN_CHAIN: "The certificate chain includes a self-signed certificate, so browsers show a security warning. Install one from a trusted provider.",
  ERR_TLS_CERT_ALTNAME_INVALID: "The HTTPS certificate is for a different address, so browsers show a security warning. Add this domain to the certificate.",
  CERT_REVOKED: "The HTTPS certificate has been revoked. Get a new one from your host.",
  EPROTO: "The secure connection failed (HTTPS handshake error). Check the certificate setup on your host.",
  ERR_SSL_WRONG_VERSION_NUMBER: "The server does not speak HTTPS on this address. Check the certificate setup on your host.",
  ENOTFOUND: "That address has no DNS record. Check the spelling, or that the domain points to your host.",
  EAI_AGAIN: "The address could not be looked up right now. Try again in a minute.",
  ECONNREFUSED: "The server refused the connection. Is the site up?",
  ECONNRESET: "The server cut the connection. Is the site up?",
  timeout: "The site took too long to answer.",
  "too many redirects": "The address redirects in a loop.",
};
export const explainError = (code) => ERRORS[code] || "Is the site up?";

// 1. HTTPS and one canonical host
export function judgeHttps({ final, hops = [], httpProbe, altHost, altFinal, altError, certDays }) {
  const u = new URL(final);
  const fails = []; const warns = []; const good = [];
  let blocker = null;
  if (u.protocol === "https:") good.push("served over HTTPS");
  else {
    fails.push(`the site is served over plain HTTP (${u.origin})`);
    if (!isLocalHost(u.hostname)) blocker = "the site is not on HTTPS, so browsers mark it Not secure";
  }
  if (typeof certDays === "number") {
    if (certDays < 14) warns.push(`the HTTPS certificate runs out in ${Math.max(0, Math.floor(certDays))} day(s); renew it or check auto renewal`);
    else good.push(`certificate valid for ${Math.floor(certDays)} more days`);
  }
  if (httpProbe) {
    const toHttps = httpProbe.status >= 300 && httpProbe.status < 400 && httpProbe.location?.startsWith("https://");
    if (toHttps && [301, 308].includes(httpProbe.status)) good.push(`http:// ${httpProbe.status}s to https://`);
    else if (toHttps) warns.push(`http:// redirects with ${httpProbe.status}; use a permanent 301 or 308`);
    else if (httpProbe.status === 200) fails.push("http:// serves the page instead of redirecting to https://");
    else if (httpProbe.status) warns.push(`http:// answers ${httpProbe.status} without redirecting to https://`);
  }
  if (altHost === null) good.push("www check skipped (local or free hosting address)");
  else if (altError) warns.push(`${altHost} does not load (${altError}); people who type it get an error`);
  else if (altFinal && new URL(altFinal).host !== u.host) fails.push(`${altHost} ends at ${new URL(altFinal).host}, not ${u.host}: two hosts serve the site`);
  else if (altFinal) good.push(`${altHost} redirects to ${u.host}`);
  if (hops.length > 2) warns.push(`${hops.length} redirects before the home page loads; aim for one`);
  const notes = [...fails, ...warns];
  if (fails.length) return blocker ? block(r("FAIL", fails[0], notes), blocker) : r("FAIL", fails[0], notes);
  if (warns.length) return r("WARN", warns[0], notes);
  return r("PASS", good.join(", "));
}

// 2. Home page returns 200
export function judgeStatus({ status, error, type = "" }) {
  if (!status) return block(r("FAIL", `the page did not load (${error || "no response"})`), "the home page does not load");
  if (status !== 200) return block(r("FAIL", `the home page answers HTTP ${status}, not 200`), `the home page answers HTTP ${status} instead of loading`);
  if (type && !/html/i.test(type)) return r("WARN", `200, but the content type is ${type}`);
  return r("PASS", "200 OK");
}

// 3. Title
const DEFAULT_TITLE = /^(create next app|react app|vite \+ react|vite app|home|document|untitled|my app|next\.js|new project|index)$/i;
export function judgeTitle(title) {
  if (!title) return r("FAIL", "no <title>");
  if (DEFAULT_TITLE.test(title)) return r("FAIL", `default title "${title}"`);
  if (title.length > 60) return r("WARN", `${title.length} chars, keep it under 60 so it is not cut off in search results`, [title]);
  if (title.length < 10) return r("WARN", `${title.length} chars, too short to say what the page is`, [title]);
  return r("PASS", `${title.length} chars: "${title}"`);
}

// 4. Meta description
export function judgeDescription(desc) {
  if (desc === null || desc === "") return r("FAIL", "no meta description");
  if (/generated by create next app|^description$|lorem ipsum/i.test(desc)) return r("FAIL", `default description "${desc.slice(0, 50)}"`);
  if (desc.length > 160) return r("WARN", `${desc.length} chars, Google cuts it off after about 160`, [desc]);
  if (desc.length < 70) return r("WARN", `${desc.length} chars, too short to sell the page; aim for 70 to 160`, [desc]);
  return r("PASS", `${desc.length} chars`);
}

// 5. Canonical tag
export function judgeCanonical({ href, pageUrl, status }) {
  if (!href) return r("WARN", 'no <link rel="canonical">');
  let abs;
  try { abs = new URL(href, pageUrl); } catch { return r("FAIL", `canonical "${href}" is not a valid URL`); }
  if (new URL(pageUrl).host !== abs.host) return r("FAIL", `canonical points to another host: ${abs.href}`);
  if (status && status !== 200) return r("FAIL", `canonical URL answers HTTP ${status}: ${abs.href}`);
  if (!/^https?:\/\//i.test(href)) return r("WARN", `canonical is relative ("${href}"); use the full URL`);
  return r("PASS", abs.href);
}

// Width and height from the first bytes of a PNG, GIF, WebP or JPEG. Null when it cannot tell.
export function imageSize(buf) {
  const b = Buffer.from(buf || []);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length >= 10 && b.toString("latin1", 0, 3) === "GIF") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.length >= 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return { width: 1 + (v & 0x3fff), height: 1 + ((v >> 14) & 0x3fff) }; }
    if (kind === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

// 6. Open Graph and Twitter image
export function judgeSocial({ ogImage, ogStatus, ogType = "", ogBytes = 0, ogSize = null, ogUrl = null, pageUrl, twitterCard, twitterImage, twStatus }) {
  const items = [];
  if (!ogImage) return r("FAIL", "no og:image, so shared links show no picture", ["add <meta property=\"og:image\" content=\"https://.../og.png\"> (1200 x 630)"]);
  let status = "PASS";
  if (!/^https?:\/\//i.test(ogImage)) { status = "WARN"; items.push(`og:image is relative ("${ogImage}"); most crawlers need a full URL`); }
  if (ogStatus !== 200) return r("FAIL", `og:image does not load (${ogStatus || "no response"})`, [ogImage]);
  if (ogType && !/^image\//i.test(ogType)) { status = "WARN"; items.push(`og:image is served as ${ogType}, not an image`); }
  if (ogBytes > 300 * 1024) { status = "WARN"; items.push(`og:image is ${kb(ogBytes)}; WhatsApp often shows no picture for images over 300 KB`); }
  if (ogSize && (ogSize.width < 600 || ogSize.height < 315)) { status = "WARN"; items.push(`og:image is ${ogSize.width} x ${ogSize.height} px; use at least 600 x 315 (1200 x 630 is best) for a large preview`); }
  if (ogUrl && pageUrl) {
    try { if (bareHost(new URL(ogUrl, pageUrl).host) !== bareHost(new URL(pageUrl).host)) { status = "WARN"; items.push(`og:url points to another site (${new URL(ogUrl, pageUrl).host}), so shares may credit that address`); } } catch { /* a bad og:url is ignored */ }
  }
  if (!twitterCard) { status = "WARN"; items.push('no twitter:card; add <meta name="twitter:card" content="summary_large_image">'); }
  if (twitterImage && twStatus !== 200) return r("FAIL", `twitter:image does not load (${twStatus || "no response"})`, [twitterImage]);
  const detail = status === "PASS" ? `og:image loads${twitterImage ? ", twitter:image loads" : ", X falls back to og:image"}` : items[0];
  return r(status, detail, items);
}

// 7. Favicon and apple-touch-icon
export function judgeIcons({ icons, fallback }) {
  if (!icons.length) {
    if (fallback?.status === 200) return r("WARN", "only /favicon.ico; add <link rel=\"icon\"> and an apple-touch-icon");
    return r("FAIL", "no favicon at all");
  }
  const bad = icons.filter((i) => i.status !== 200).map((i) => `${i.status || "no response"} ${i.href}`);
  if (bad.length) return r("FAIL", "an icon link returns an error", bad);
  if (!icons.some((i) => /apple-touch-icon/i.test(i.rel))) return r("WARN", `${icons.length} icon link(s), no apple-touch-icon for iPhone home screens`);
  return r("PASS", `${icons.length} icon links incl. apple-touch-icon`);
}

// 8. robots.txt
export function parseRobots(text) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  const sitemaps = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(); const value = m[2].trim();
    if (key === "sitemap") { sitemaps.push(value); continue; }
    if (key === "user-agent") {
      if (!lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (current && (key === "disallow" || key === "allow")) current.rules.push({ key, value });
  }
  const star = groups.filter((g) => g.agents.includes("*"));
  const blocksAll = star.some((g) => g.rules.some((x) => x.key === "disallow" && x.value === "/") && !g.rules.some((x) => x.key === "allow" && x.value === "/"));
  return { sitemaps, blocksAll };
}

export function judgeRobots({ status, type = "", text = "" }) {
  if (status !== 200) return r("WARN", `/robots.txt answers ${status || "no response"}; add one that points to your sitemap`);
  if (/html/i.test(type) || /^\s*<(!doctype|html)/i.test(text)) return r("FAIL", "/robots.txt returns an HTML page, not a robots file");
  const robots = parseRobots(text);
  if (robots.blocksAll) return block(r("FAIL", "robots.txt blocks every crawler (User-agent: * / Disallow: /)"), "robots.txt tells every search engine to stay out");
  if (!robots.sitemaps.length) return r("WARN", "robots.txt has no Sitemap: line");
  return r("PASS", `present, allows crawling, points to ${robots.sitemaps.join(", ")}`);
}

// 9. sitemap.xml
export const sitemapLocs = (xml) => [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
// A sitemap on another host is fine when the site's own robots.txt points to it (sitemaps.org "cross submits").
// A sitemap index on that host lists child sitemaps there, so only page lists (<urlset>) must stay on the site.
export function judgeSitemap({ url, status, text = "", pageUrl, robotsSitemaps = [] }) {
  if (status !== 200) return r("FAIL", `no sitemap at ${url} (${status || "no response"})`);
  if (!/<(urlset|sitemapindex)[\s>]/i.test(text)) return r("FAIL", `${url} is not a sitemap (no <urlset> or <sitemapindex>)`);
  const locs = sitemapLocs(text);
  if (!locs.length) return r("FAIL", "the sitemap lists no URLs");
  const page = new URL(pageUrl);
  const origin = page.origin;
  const isIndex = !/<urlset[\s>]/i.test(text);
  const off = isIndex ? [] : locs.filter((l) => { try { return new URL(l).origin !== origin; } catch { return true; } });
  const items = off.slice(0, 5).map((l) => `listed on another host or scheme: ${l}`);
  for (const s of robotsSitemaps) {
    try {
      const u = new URL(s);
      if (bareHost(u.hostname) === bareHost(page.hostname) && u.origin !== origin) items.push(`robots.txt Sitemap: line uses ${u.origin}, the site is ${origin}`);
    } catch { items.push(`robots.txt Sitemap: "${s}" is not a full URL`); }
  }
  if (off.length) return r("FAIL", `${off.length} of ${locs.length} sitemap URLs are not on ${origin}`, items);
  if (items.length) return r("WARN", items[0], items);
  return r("PASS", `${locs.length} URL(s), all on ${origin}`);
}

// 10. noindex left on by mistake
export function judgeNoindex({ metaRobots = [], header = "" }) {
  const hits = [...metaRobots.filter((c) => /noindex|\bnone\b/i.test(c)).map((c) => `<meta name="robots" content="${c}">`)];
  if (/noindex|\bnone\b/i.test(header || "")) hits.push(`X-Robots-Tag: ${header}`);
  return hits.length ? block(r("FAIL", "the home page tells search engines not to index it", hits), "Google is told to ignore this site") : r("PASS", "no noindex in meta tags or headers");
}

// 11. Viewport meta
export function judgeViewport(content) {
  const phone = "phones show a tiny zoomed out page";
  if (!content) return block(r("FAIL", 'no <meta name="viewport">; phones will show a zoomed out desktop page'), phone);
  if (!/width\s*=\s*device-width/i.test(content)) return block(r("FAIL", `viewport "${content}" is missing width=device-width`), phone);
  if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(content)) return r("WARN", "viewport blocks pinch zoom, which hurts people with low vision", [content]);
  return r("PASS", content);
}

// 12. lang attribute
export function judgeLang(lang) {
  if (lang === null || !lang.trim()) return r("FAIL", "<html> has no lang attribute; screen readers guess the language");
  if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang.trim())) return r("WARN", `lang="${lang}" does not look like a language code`);
  return r("PASS", `lang="${lang}"`);
}

// 13. A missing page returns 404
export function judge404({ status, hops = [], homeLink = false, error }) {
  if (!status) return r("WARN", `could not load a made up URL (${error || "no response"})`);
  if (hops.length && status === 200) return r("FAIL", `a missing page redirects to ${hops[hops.length - 1].location} and answers 200; search engines see a soft 404`);
  if (status === 200) return r("FAIL", "a missing page answers 200 (a soft 404); it should answer 404");
  if (status !== 404 && status !== 410) return r("WARN", `a missing page answers ${status}, expected 404`);
  if (!homeLink) return r("WARN", "404 status is right, but the page has no link back to the home page");
  return r("PASS", "a missing page answers 404 and links home");
}

// 14. Mixed content
const ACTIVE = { script: "src", iframe: "src", embed: "src", object: "data" };
const PASSIVE = { img: "src", audio: "src", video: "src", source: "src", track: "src" };
export function judgeMixed(pageUrl, tags) {
  if (new URL(pageUrl).protocol !== "https:") return r("SKIP", "not checked: the page itself is not HTTPS (see check 1)");
  const active = []; const passive = [];
  const insecure = (v) => /^\s*http:\/\//i.test(v || "");
  for (const t of tags) {
    if (ACTIVE[t.name] && insecure(t.attrs[ACTIVE[t.name]])) active.push(`<${t.name}> ${t.attrs[ACTIVE[t.name]]}`);
    if (t.name === "link" && /stylesheet|preload|modulepreload/i.test(t.attrs.rel || "") && insecure(t.attrs.href)) active.push(`<link rel="${t.attrs.rel}"> ${t.attrs.href}`);
    if (t.name === "form" && insecure(t.attrs.action)) active.push(`<form action> ${t.attrs.action}`);
    if (PASSIVE[t.name] && insecure(t.attrs[PASSIVE[t.name]])) passive.push(`<${t.name}> ${t.attrs[PASSIVE[t.name]]}`);
    if ((t.name === "img" || t.name === "source") && /(^|,)\s*http:\/\//i.test(t.attrs.srcset || "")) passive.push(`<${t.name} srcset> ${t.attrs.srcset.slice(0, 80)}`);
  }
  if (active.length) return r("FAIL", `${active.length} script, style, frame or form URL(s) use http://; browsers block them`, [...active, ...passive]);
  if (passive.length) return r("WARN", `${passive.length} image or media URL(s) use http://`, passive);
  return r("PASS", "no http:// resources on the HTTPS page");
}

// 15. Heavy images
// A file the run's request limit refused was not checked; it is neither broken nor fine.
const unchecked = (list) => list.filter((x) => x.error === "BUDGET");
const checkedOnly = (list) => list.filter((x) => x.error !== "BUDGET");
const limitNote = (n, what) => (n ? [`${n} ${what} not checked: this run hit its request limit`] : []);

export function judgeImages(all) {
  const images = checkedOnly(all); const later = limitNote(unchecked(all).length, "image(s)");
  if (!images.length) return later.length ? r("SKIP", later[0]) : r("PASS", "no images on the home page");
  const broken = images.filter((i) => i.status !== 200).map((i) => `${i.status || i.error || "no response"} ${i.url}`);
  const heavy = images.filter((i) => i.status === 200 && i.bytes > 500 * 1024).map((i) => `${kb(i.bytes)} ${i.url}`);
  const big = images.filter((i) => i.status === 200 && i.bytes > 200 * 1024 && i.bytes <= 500 * 1024).map((i) => `${kb(i.bytes)} ${i.url}`);
  if (broken.length || heavy.length) return r("FAIL", `${heavy.length} image(s) over 500 KB, ${broken.length} broken`, [...broken, ...heavy, ...big, ...later]);
  if (big.length) return r("WARN", `${big.length} image(s) over 200 KB`, [...big, ...later]);
  const total = images.reduce((a, i) => a + i.bytes, 0);
  return r("PASS", `${images.length} image(s), ${kb(total)} total, none over 200 KB${later.length ? `; ${later[0]}` : ""}`, later);
}

// 16. Missing alt text
export function judgeAlt(tags) {
  const imgs = tags.filter((t) => t.name === "img" || (t.name === "input" && (t.attrs.type || "").toLowerCase() === "image"));
  const missing = imgs.filter((t) => !("alt" in t.attrs) && t.attrs["aria-hidden"] !== "true" && !/presentation|none/i.test(t.attrs.role || "") && !t.attrs["aria-label"] && !t.attrs["aria-labelledby"]);
  if (missing.length) return r("FAIL", `${missing.length} of ${imgs.length} image(s) have no alt attribute (use alt="" for decoration)`, missing.map((t) => t.attrs.src || t.attrs["data-src"] || "(no src)"));
  return r("PASS", imgs.length ? `all ${imgs.length} image(s) have alt text or alt=""` : "no images on the home page");
}

// 17. Broken internal links
export function judgeLinks(all, { checked, total, anchors = 0 }) {
  if (!total) return anchors ? r("PASS", `a one page site: ${anchors} link(s) jump to sections of this page, no other pages to test`) : r("WARN", "no internal links found on the home page");
  const links = checkedOnly(all); const later = limitNote(unchecked(all).length, "link(s)");
  if (!links.length) return r("SKIP", later[0]);
  const broken = links.filter((l) => (l.status === 0 && l.error !== "timeout") || l.status === 404 || l.status === 410 || l.status >= 500).map((l) => `${l.status || l.error} ${l.url}`);
  const blocked = links.filter((l) => [401, 403, 429].includes(l.status) || l.error === "timeout").map((l) => `${l.status || l.error} ${l.url}`);
  const scope = checked < total ? `first ${links.length} of ${total}` : links.length < total ? `${links.length} of ${total}` : `${total}`;
  if (broken.length) return r("FAIL", `${broken.length} of ${scope} internal link(s) broken`, [...broken, ...blocked, ...later]);
  if (blocked.length) return r("WARN", `${blocked.length} link(s) refused or timed out; open them by hand`, [...blocked, ...later]);
  return r("PASS", `${scope} internal link(s) all resolve${later.length ? `; ${later[0]}` : ""}`, later);
}

// 18. Security headers
export function judgeHeaders(get, isHttps) {
  const hsts = get("strict-transport-security") || "";
  const nosniff = /nosniff/i.test(get("x-content-type-options") || "");
  const xfo = /^(deny|sameorigin)$/i.test((get("x-frame-options") || "").trim());
  const fa = /frame-ancestors/i.test(get("content-security-policy") || "");
  const missing = [];
  if (!isHttps) missing.push("Strict-Transport-Security (needs HTTPS first)");
  else if (!/max-age\s*=\s*[1-9]/i.test(hsts)) missing.push("Strict-Transport-Security: max-age=63072000; includeSubDomains");
  if (!nosniff) missing.push("X-Content-Type-Options: nosniff");
  if (!xfo && !fa) missing.push("X-Frame-Options: DENY (or CSP frame-ancestors)");
  if (missing.length === 3) return r("FAIL", "none of HSTS, nosniff or frame protection is set", missing);
  // Softer extras: they only ever warn.
  const extra = [];
  if (!get("referrer-policy")) extra.push("Referrer-Policy: strict-origin-when-cross-origin");
  if (!get("content-security-policy")) extra.push("Content-Security-Policy (even a basic one limits what an injected script can do)");
  for (const h of ["x-powered-by", "server"]) {
    const v = get(h) || "";
    if (/\d+\.\d+/.test(v)) extra.push(`${h === "server" ? "Server" : "X-Powered-By"}: ${v} shows the software version; hide it so attackers cannot look up its known holes`);
  }
  if (missing.length) return r("WARN", `${missing.length} header(s) missing`, [...missing, ...extra]);
  if (extra.length) return r("WARN", `HSTS, nosniff and frame protection set; ${extra.length} smaller gap(s)`, extra);
  return r("PASS", "HSTS, nosniff, frame protection, Referrer-Policy and CSP set");
}

// 19. Structured data
export function judgeStructured(tags) {
  const blocks = tags.filter((t) => t.name === "script" && (t.attrs.type || "").toLowerCase() === "application/ld+json");
  const types = []; const bad = [];
  blocks.forEach((b, i) => {
    try {
      const data = JSON.parse(b.text || "");
      const nodes = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const n of nodes) if (n && n["@type"]) types.push([].concat(n["@type"]).join("/"));
    } catch (e) { bad.push(`JSON-LD block ${i + 1} is not valid JSON: ${e.message.slice(0, 80)}`); }
  });
  if (bad.length) return r("FAIL", `${bad.length} JSON-LD block(s) do not parse`, bad);
  if (!blocks.length) {
    if (tags.some((t) => "itemscope" in t.attrs)) return r("PASS", "microdata found (itemscope)");
    return r("WARN", "no JSON-LD; add Organization or WebSite data so search engines know who you are");
  }
  return r("PASS", `${blocks.length} JSON-LD block(s): ${types.join(", ") || "no @type"}`);
}

// 20. Page weight
export function judgePageWeight({ htmlBytes, resources: all }) {
  const resources = checkedOnly(all); const later = limitNote(unchecked(all).length, "file(s)");
  const total = htmlBytes + resources.reduce((a, x) => a + (x.bytes || 0), 0);
  const top = [...[...resources].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((x) => `${kb(x.bytes)} ${x.url}`), ...later];
  const detail = `${kb(total)} across the HTML and ${resources.length} file(s)${later.length ? ", some files not weighed" : ""}`;
  if (total > 4 * 1024 * 1024) return r("FAIL", `${detail}; over 4 MB is slow on mobile data`, top);
  if (total > 2 * 1024 * 1024 || htmlBytes > 500 * 1024) return r("WARN", `${detail}; aim for under 2 MB${htmlBytes > 500 * 1024 ? ` (the HTML alone is ${kb(htmlBytes)})` : ""}`, top);
  return r("PASS", detail, later);
}

// 21. One clear H1
export function judgeH1(tags) {
  const h1s = tags.filter((t) => t.name === "h1");
  if (!h1s.length) return r("WARN", "no <h1>; give the page one main heading that says what you do");
  if (h1s.length > 2) return r("WARN", `${h1s.length} <h1> tags; keep one main heading and use <h2> below it`);
  if (h1s.length === 2) return r("PASS", "two <h1> tags; fine for Google, though one main heading reads clearer");
  return r("PASS", "one <h1>");
}

// 22. AI search crawlers. Blocking them keeps the site out of ChatGPT, Claude, Perplexity and Gemini answers.
export const AI_BOTS = ["gptbot", "oai-searchbot", "chatgpt-user", "claudebot", "claude-searchbot", "perplexitybot", "google-extended", "applebot-extended", "ccbot"];
export function aiBlocked(text) {
  const groups = [];
  let current = null; let lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const m = raw.replace(/#.*/, "").trim().match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(); const value = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase()); lastWasAgent = true; continue;
    }
    lastWasAgent = false;
    if (current && (key === "disallow" || key === "allow")) current.rules.push({ key, value });
  }
  const blocksRoot = (g) => g.rules.some((x) => x.key === "disallow" && x.value === "/") && !g.rules.some((x) => x.key === "allow" && x.value === "/");
  const star = groups.find((g) => g.agents.includes("*"));
  return AI_BOTS.filter((bot) => {
    const own = groups.find((g) => g.agents.includes(bot));
    return own ? blocksRoot(own) : !!star && blocksRoot(star);
  });
}
export function judgeAiCrawlers({ status, text = "" }) {
  if (status !== 200) return r("PASS", "no robots.txt, so AI search crawlers are allowed by default");
  const blocked = aiBlocked(text);
  if (blocked.length === AI_BOTS.length) return r("FAIL", "robots.txt blocks every AI search crawler; the site cannot be cited in AI answers", blocked);
  if (blocked.length) return r("WARN", `robots.txt blocks ${blocked.length} AI crawler(s); check this is on purpose`, blocked);
  return r("PASS", "GPTBot, ClaudeBot, PerplexityBot and Google-Extended can read the site");
}

// 23. llms.txt: a plain summary of the site for AI assistants. Emerging, so missing only warns.
export function judgeLlmsTxt({ status, type = "", text = "" }) {
  if (status !== 200) return r("WARN", "no /llms.txt; a short Markdown summary helps AI assistants describe you correctly");
  if (/html/i.test(type) || /^\s*<(!doctype|html)/i.test(text)) return r("WARN", "/llms.txt returns an HTML page, not a text file");
  if (!/^#\s+\S/m.test(text)) return r("WARN", "/llms.txt has no '# Name' heading at the top");
  return r("PASS", `${text.split(/\r?\n/).filter(Boolean).length} lines, starts with a heading`);
}

// 24. Compression
export function judgeCompression({ encoding = "", htmlBytes = 0 }) {
  if (/br|gzip|zstd|deflate/i.test(encoding)) return r("PASS", `HTML is sent compressed (${encoding})`);
  if (htmlBytes < 4 * 1024) return r("PASS", "HTML is tiny, compression would not matter");
  return r("WARN", `HTML (${kb(htmlBytes)}) is sent uncompressed; turn on gzip or Brotli on the server`);
}

// 25. A way to reach you
export function judgeContact(tags) {
  const hrefs = tags.filter((t) => t.name === "a").map((t) => (t.attrs.href || "").trim().toLowerCase());
  const found = [];
  if (hrefs.some((h) => h.startsWith("tel:"))) found.push("phone");
  if (hrefs.some((h) => /^(https?:\/\/)?(www\.)?(wa\.me|wa\.link|api\.whatsapp\.com|chat\.whatsapp\.com|web\.whatsapp\.com)\b|^whatsapp:/.test(h))) found.push("WhatsApp");
  if (hrefs.some((h) => h.startsWith("mailto:"))) found.push("email");
  if (hrefs.some((h) => /(^|\/|#)(contacts?|contact-us|contactus|book|booking|get-in-touch)(\.html?|\.php)?(\/|$|\?|#)/.test(h))) found.push("contact page");
  if (!found.length) return r("WARN", "no phone, WhatsApp, email or contact link on the home page; make it one tap to reach you");
  return r("PASS", `reachable by ${found.join(", ")}`);
}

// 26. Analytics
const ANALYTICS = [
  ["Google Analytics", /googletagmanager\.com\/gtag|google-analytics\.com|gtag\(/i],
  ["Google Tag Manager", /googletagmanager\.com\/gtm|GTM-[A-Z0-9]+/],
  ["Vercel Analytics", /\/_vercel\/insights|@vercel\/analytics|va\.vercel-scripts\.com/i],
  ["Plausible", /plausible\.io\/js/i],
  ["Umami", /umami/i],
  ["Fathom", /usefathom\.com/i],
  ["PostHog", /posthog/i],
  ["Cloudflare Web Analytics", /static\.cloudflareinsights\.com/i],
  ["Meta Pixel", /connect\.facebook\.net\/[^"']*fbevents/i],
  ["Microsoft Clarity", /clarity\.ms/i],
  ["Simple Analytics", /simpleanalytics/i],
];
export function analyticsIn(tags) {
  const blob = tags.filter((t) => t.name === "script").map((t) => `${t.attrs.src || ""} ${t.text || ""}`).join("\n");
  return ANALYTICS.filter(([, re]) => re.test(blob)).map(([name]) => name);
}
// Vercel Web Analytics adds its script in the browser, so it is never in the server HTML.
// On a Vercel site, /_vercel/insights/script.js answering with JavaScript means it is on.
export function judgeAnalytics(tags, { vercelInsights } = {}) {
  const found = analyticsIn(tags);
  if (!found.length && vercelInsights) found.push("Vercel Web Analytics (turned on for this project)");
  if (!found.length) return r("WARN", "no known analytics in the page HTML; without it you will not know if the launch brought anyone");
  return r("PASS", found.join(", "));
}

// The facts a link preview is built from: WhatsApp, LinkedIn, X and Google all read these.
export function pageMeta(page, finalUrl) {
  const abs = (h) => { try { return h ? new URL(h, finalUrl).href : null; } catch { return null; } };
  const icon = [...page.links("icon"), ...page.links("shortcut"), ...page.links("apple-touch-icon")].map((l) => l.attrs.href).find(Boolean);
  const clip = (s, n) => (s ? String(s).replace(/\s+/g, " ").trim().slice(0, n) : null);
  return {
    title: clip(page.title, 200),
    description: clip(page.meta("description"), 400),
    ogTitle: clip(page.meta("og:title"), 200),
    ogDescription: clip(page.meta("og:description"), 400),
    ogImage: abs(page.meta("og:image") || page.meta("og:image:url")),
    siteName: clip(page.meta("og:site_name"), 100),
    twitterCard: clip(page.meta("twitter:card"), 40),
    icon: abs(icon) || abs("/favicon.ico"),
  };
}
