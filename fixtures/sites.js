// Two local sites for the tests: one built right, one with every common launch mistake.
import { createServer } from "node:http";

const DESCRIPTION = "Nairobi bakery baking sourdough, chapati and birthday cakes every morning. Order online by 10am for same day delivery across Westlands and Kilimani.";
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
const OG_PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000004b0000002760806000000", "hex"); // 1200 x 630

function goodHome(origin) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mkate Bakery: fresh bread in Nairobi</title>
  <meta name="description" content="${DESCRIPTION}">
  <link rel="canonical" href="${origin}/">
  <meta property="og:title" content="Mkate Bakery">
  <meta property="og:image" content="${origin}/og.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/icon.png" type="image/png">
  <link rel="apple-touch-icon" href="/apple-icon.png">
  <link rel="stylesheet" href="/style.css">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Bakery","name":"Mkate Bakery"}</script>
  <script>window.dataLayer = []; function gtag(){ dataLayer.push(arguments); } gtag("js", new Date());</script>
</head>
<body>
  <header><a href="/"><img src="/logo.png" alt="Mkate Bakery"></a></header>
  <h1>Fresh bread in Nairobi, every morning</h1>
  <main>
    <img src="/bread.png" alt="">
    <a href="/about">About</a> <a href="/menu#cakes">Cakes</a> <a href="mailto:hi@mkate.test">Email</a> <a href="#top">Top</a>
    <a href="https://elsewhere.test/">Partner</a>
  </main>
  <script src="/app.js" defer></script>
</body>
</html>`;
}

const badHome = `<html>
<head>
  <title>Create Next App</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="canonical" href="https://another-host.test/">
  <meta property="og:image" content="/missing-og.png">
  <link rel="icon" href="/broken-icon.png">
  <script type="application/ld+json">{"@type": "Organization",}</script>
</head>
<body>
  <img src="/huge.jpg">
  <img src="/ok.png" alt="fine">
  <a href="/gone">Old page</a>
  <a href="/about">About</a>
</body>
</html>`;

// A one page Vercel site with modern images: lazy loading, <picture> with WebP, an image CDN that
// sends AVIF only when asked, Vercel Web Analytics, and a sitemap on another host named in robots.txt.
const GIF = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
function media(req, path, send, origin) {
  const vercel = { server: "Vercel", "x-vercel-id": "fra1::abc" };
  const accept = req.headers.accept || "";
  if (path === "/") return send(200, `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Media test site for lazy images</title>
<meta name="description" content="${DESCRIPTION}"><meta name="robots" content="index, follow">
</head><body><h1>Media</h1>
<img src="${GIF}" data-src="/lazy.jpg" alt="">
<picture><source type="image/avif" media="(min-width: 1200px)" srcset="/desk.avif"><source type="image/webp" srcset="/small.webp 1x, /small@2x.webp 2x"><img src="/huge-fallback.png" alt=""></picture>
<img src="/cdn/photo" alt="">
<a href="#services">Services</a> <a href="#contact">Contact</a> <a href="https://wa.link/abc123">WhatsApp</a>
<section id="services"></section><section id="contact"></section></body></html>`, undefined, vercel);
  if (path === "/lazy.jpg") return send(200, Buffer.alloc(20 * 1024, 1), "image/jpeg", vercel);
  if (path === "/small.webp") return send(200, Buffer.alloc(30 * 1024, 1), "image/webp", vercel);
  if (path === "/huge-fallback.png" || path === "/desk.avif" || path === "/small@2x.webp") return send(200, Buffer.alloc(900 * 1024, 1), "image/png", vercel);
  if (path === "/cdn/photo") return /image\/avif/.test(accept) ? send(200, Buffer.alloc(40 * 1024, 1), "image/avif", vercel) : send(200, Buffer.alloc(700 * 1024, 1), "image/png", vercel);
  if (path === "/_vercel/insights/script.js") return send(200, "(()=>{})()", "application/javascript", vercel);
  if (path === "/robots.txt") return send(200, `User-agent: *\nAllow: /\nSitemap: http://localhost:${new URL(origin).port}/sitemap.xml\n`, "text/plain", vercel);
  if (path === "/sitemap.xml") return send(200, `<sitemapindex><sitemap><loc>http://localhost:${new URL(origin).port}/pages.xml</loc></sitemap></sitemapindex>`, "application/xml", vercel);
  return send(404, "Not found", "text/plain", vercel);
}

export function startFixture(kind) {
  const server = createServer((req, res) => {
    const origin = `http://${req.headers.host}`;
    const path = new URL(req.url, origin).pathname;
    const send = (status, body, type = "text/html; charset=utf-8", extra = {}) => {
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
      res.writeHead(status, { "content-type": type, "content-length": buf.length, ...extra });
      res.end(req.method === "HEAD" ? undefined : buf);
    };
    if (kind === "good") {
      const sec = { "x-content-type-options": "nosniff", "x-frame-options": "DENY", "strict-transport-security": "max-age=63072000" };
      if (path === "/") return send(200, goodHome(origin), undefined, sec);
      if (path === "/about" || path === "/menu") return send(200, "<!doctype html><title>About</title>");
      if (path === "/og.png") return send(200, OG_PNG, "image/png");
      if (["/icon.png", "/apple-icon.png", "/logo.png", "/bread.png"].includes(path)) return send(200, PNG, "image/png");
      if (path === "/style.css") return send(200, "body{margin:0}", "text/css");
      if (path === "/llms.txt") return send(200, "# Mkate Bakery\n\n> Sourdough, chapati and cakes in Nairobi.\n", "text/plain");
      if (path === "/app.js") return send(200, "console.log(1)", "text/javascript");
      if (path === "/robots.txt") return send(200, `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, "text/plain");
      if (path === "/sitemap.xml") return send(200, `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/about</loc></url></urlset>`, "application/xml");
      return send(404, `<!doctype html><title>Not found</title><p>That page is not here. <a href="/">Go home</a></p>`);
    }
    if (kind === "challenge") return send(403, "<!doctype html><html><head><title>Just a moment...</title><meta name=\"robots\" content=\"noindex,nofollow\"></head><body>Checking your browser</body></html>", undefined, { "cf-mitigated": "challenge", server: "cloudflare" });
    if (kind === "ratelimit") return send(429, "Too many requests", "text/plain");
    if (kind === "error500") return path === "/" ? send(500, "<!doctype html><title>Server error</title><meta name=\"robots\" content=\"noindex\"><h1>Oops</h1>") : send(404, "Not found", "text/plain");
    if (kind === "media") return media(req, path, send, origin);
    // The bad site: a soft 404 SPA fallback, noindex, a robots file that blocks everyone, and more.
    if (path === "/") return send(200, badHome);
    if (path === "/huge.jpg") return send(200, Buffer.alloc(600 * 1024, 1), "image/jpeg");
    if (path === "/ok.png") return send(200, PNG, "image/png");
    if (path === "/about") return send(200, "<title>About</title>");
    if (path === "/robots.txt") return send(200, "User-agent: *\nDisallow: /\n", "text/plain");
    if (path === "/sitemap.xml") return send(200, `<urlset><url><loc>https://another-host.test/</loc></url></urlset>`, "application/xml");
    if (path === "/gone" || path.endsWith(".png")) return send(404, "Not found", "text/plain");
    return send(200, badHome); // everything else falls back to the home page
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) })));
}
