// Gives /r/<id> report links their own title and share preview, so a report pasted in WhatsApp
// names the site, its score and the verdict instead of the generic home card. Pure, so it is tested offline.
import { score, verdict } from "./report.js";

export const SITE = "https://site-launch-check.vercel.app";
export const REPORT_ID = /^[A-Za-z0-9_-]{12}$/;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Function replacers, so a "$" in a host name is never read as a replacement pattern.
export function withMeta(html, { title, description, url, image }) {
  const t = esc(title), d = esc(description), u = esc(url), i = esc(image);
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + d)
    .replace(/(<meta property="og:title" content=")[^"]*/, (_, a) => a + t)
    .replace(/(<meta property="og:description" content=")[^"]*/, (_, a) => a + d)
    .replace(/(<meta property="og:url" content=")[^"]*/, (_, a) => a + u)
    .replace(/(<meta property="og:image" content=")[^"]*/, (_, a) => a + i)
    .replace(/(<meta name="twitter:image" content=")[^"]*/, (_, a) => a + i)
    .replace(/(<link rel="canonical" href=")[^"]*/, (_, a) => a + u)
    .replace("</head>", () => '  <meta name="robots" content="noindex">\n</head>');
}

export function metaFor(id, row) {
  const results = row.report?.results || [];
  let host = "";
  try { host = new URL(row.final_url).host.replace(/^www\./, ""); } catch { host = "This site"; }
  const v = verdict(results);
  return {
    title: `${host} scored ${score(results)} on Site Launch Check`,
    description: `${v.text}. ${results.length} launch checks: Google, link previews, AI search, speed and security.`,
    url: `${SITE}/r/${id}`,
    image: `${SITE}/og-${v.band}.png`,
  };
}

// The report id from the rewrite's query, or from the path itself.
export function reportIdOf(url) {
  const u = new URL(url);
  return u.searchParams.get("id") || (u.pathname.match(/^\/r\/([^/]+)\/?$/) || [])[1] || "";
}
