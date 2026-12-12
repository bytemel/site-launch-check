# site-launch-check

Run 26 pre-launch checks against any URL: Google, link previews on WhatsApp and LinkedIn, AI search, speed on mobile data and security. Each problem comes with a fix for plain HTML, Next.js, WordPress, Wix and Squarespace, and the web version adds a scored report with a one line verdict, a before and after view, share links that preview with the site's score, and a launch playbook of practical tips with a checklist. For developers and agencies shipping small business sites, and for anyone who wants a quick "is this ready?" before telling a client it is live.

**Try it in the browser: [site-launch-check.vercel.app](https://site-launch-check.vercel.app)** (paste any public address; reports get a share link for 30 days). **Launch playbook: [site-launch-check.vercel.app/playbook](https://site-launch-check.vercel.app/playbook)**.

```sh
node bin/site-launch-check.mjs https://example.com
```

## Why I built this

I ship sites for Kenyan clients and community programmes, usually alone, and the bugs that embarrass you after launch are rarely hard ones. A `noindex` left on from staging. A social preview with no picture. `http://` serving a second copy of the site. A 404 page that answers 200. A 2 MB hero photo on a phone with three bars of signal.

I kept a launch checklist and a script that walks it in a headless browser. This repo is the part of that script that needs nothing but Node: one command, no install, no browser, safe to run in CI.

## Quick start

```sh
git clone https://github.com/bytemel/site-launch-check.git
cd site-launch-check
node bin/site-launch-check.mjs https://your-site.co.ke
node bin/site-launch-check.mjs https://your-site.co.ke --json   # for scripts and CI
npm test                                                        # node --test, no internet needed
```

Needs Node 20 or newer. No dependencies. A bare domain like `your-site.co.ke` is treated as `https://your-site.co.ke`.

Exit codes:

| Code | When |
|---|---|
| `0` | nothing FAILs (WARN and SKIP do not count) |
| `1` | any check FAILs |
| `2` | the URL is invalid, the site cannot be reached, or the site's firewall blocked the checker |

So `node bin/site-launch-check.mjs "$URL" || exit 1` blocks a deploy pipeline on a real problem, and WARNs do not. With `--json`, a run that ends with code 2 prints `{ "ok": false, "code": "UNREACHABLE" | "FIREWALL", "error": "..." }`.

When the site cannot be reached, the message says why in plain words. Certificate problems get their own text (an incomplete chain, an expired or self-signed certificate, a certificate for another address) instead of "Is the site up?".

## Sample output

Run against `https://example.com` on 12 December 2026 (exit code 1):

```
$ node bin/site-launch-check.mjs https://example.com
Site launch check: https://example.com  2026-12-12
PASS 11  WARN 10  FAIL 5  SCORE 62/100  Not ready: fix 5 things first

 1  FAIL  HTTPS and one canonical host  http:// serves the page instead of redirecting to https://
                                        - www.example.com ends at www.example.com, not example.com: two hosts serve the site
 2  PASS  Home page returns 200         200 OK
 3  PASS  Page title                    14 chars: "Example Domain"
 4  FAIL  Meta description              no meta description
 5  WARN  Canonical tag                 no <link rel="canonical">
 6  FAIL  Open Graph and Twitter image  no og:image, so shared links show no picture
                                        - add <meta property="og:image" content="https://.../og.png"> (1200 x 630)
 7  WARN  Favicon and apple-touch-icon  1 icon link(s), no apple-touch-icon for iPhone home screens
 8  WARN  robots.txt                    /robots.txt answers 404; add one that points to your sitemap
 9  FAIL  sitemap.xml                   no sitemap at https://example.com/sitemap.xml (404)
10  PASS  No stray noindex              no noindex in meta tags or headers
11  PASS  Viewport meta                 width=device-width,initial-scale=1
12  PASS  lang attribute                lang="en"
13  WARN  404 page returns 404          404 status is right, but the page has no link back to the home page
14  PASS  Mixed content                 no http:// resources on the HTTPS page
15  PASS  Heavy images                  no images on the home page
16  PASS  Alt text                      no images on the home page
17  WARN  Broken internal links         no internal links found on the home page
18  FAIL  Security headers              none of HSTS, nosniff or frame protection is set
                                        - Strict-Transport-Security: max-age=63072000; includeSubDomains
                                        - X-Content-Type-Options: nosniff
                                        - X-Frame-Options: DENY (or CSP frame-ancestors)
19  WARN  Structured data               no JSON-LD; add Organization or WebSite data so search engines know who you are
20  PASS  Page weight                   2 KB across the HTML and 1 file(s)
21  WARN  One clear H1                  no <h1>; give the page one main heading that says what you do
22  PASS  AI search crawlers            no robots.txt, so AI search crawlers are allowed by default
23  WARN  llms.txt                      no /llms.txt; a short Markdown summary helps AI assistants describe you correctly
24  PASS  Compression                   HTML is sent compressed (br)
25  WARN  A way to reach you            no phone, WhatsApp, email or contact link on the home page; make it one tap to reach you
26  WARN  Analytics                     no known analytics in the page HTML; without it you will not know if the launch brought anyone
```

## The 26 checks

| # | Check | FAIL when | WARN when |
|---|---|---|---|
| 1 | HTTPS and one canonical host | served over plain HTTP, `http://` serves the page, or `www` and the bare domain both serve it | redirect is temporary (302 or 307), `www` does not resolve, more than 2 redirects, the certificate runs out within 14 days |
| 2 | Home page returns 200 | any other status | not served as HTML |
| 3 | Page title | missing or a framework default ("Create Next App") | over 60 or under 10 characters |
| 4 | Meta description | missing or a default | under 70 or over 160 characters |
| 5 | Canonical tag | points to another host or a URL that is not 200 | missing or relative |
| 6 | Open Graph and Twitter image | no `og:image`, or it does not load | relative URL, not an image, no `twitter:card`, over 300 KB (WhatsApp drops big images), smaller than 600 x 315, `og:url` on another site |
| 7 | Favicon and apple-touch-icon | no icon at all, or an icon link is broken | only `/favicon.ico`, or no apple-touch-icon |
| 8 | robots.txt | blocks every crawler, or returns an HTML page | missing, or no `Sitemap:` line |
| 9 | sitemap.xml | missing, empty, not a sitemap, or its page list (`<urlset>`) has URLs on another host or scheme | the robots `Sitemap:` line uses another scheme on the same host. A sitemap on another host is fine when the site's own robots.txt names it ([sitemaps.org cross submits](https://www.sitemaps.org/protocol.html#sitemaps_cross_submits)) |
| 10 | No stray noindex | `noindex` in a robots meta tag or the `X-Robots-Tag` header | |
| 11 | Viewport meta | missing, or no `width=device-width` | pinch zoom blocked |
| 12 | lang attribute | `<html>` has no `lang` | value does not look like a language code |
| 13 | 404 page returns 404 | a made up URL answers 200 (a soft 404) | other status, or no link back home |
| 14 | Mixed content | `http://` scripts, stylesheets, frames or form actions on an HTTPS page | `http://` images or media |
| 15 | Heavy images | an image over 500 KB, or a broken image | an image over 200 KB. It weighs what a phone loads: the `<picture>` source it would pick, the lazy-load file in `data-src` or `data-srcset`, and image CDNs asked for AVIF or WebP |
| 16 | Alt text | an `<img>` with no `alt` attribute (`alt=""` is fine for decoration) | |
| 17 | Broken internal links | a link on the home page answers 404, 410, 5xx or nothing (first 30 links) | links answer 401, 403, 429 or time out, or there are no links at all. A one page site whose links all jump to sections passes |
| 18 | Security headers | none of HSTS, `X-Content-Type-Options: nosniff`, frame protection | one or two missing; no `Referrer-Policy` or `Content-Security-Policy`; `Server` or `X-Powered-By` shows a version number |
| 19 | Structured data | a JSON-LD block that is not valid JSON | no JSON-LD or microdata |
| 20 | Page weight | HTML, CSS, JS and images over 4 MB | over 2 MB, or the HTML alone over 500 KB |
| 21 | One clear H1 | | no `<h1>`, or three or more (two pass with a note) |
| 22 | AI search crawlers | robots.txt blocks every AI crawler (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and others) | some of them are blocked |
| 23 | llms.txt | | no `/llms.txt`, an HTML page there, or no `# Name` heading |
| 24 | Compression | | HTML over 4 KB sent without gzip, Brotli or zstd |
| 25 | A way to reach you | | no `tel:`, WhatsApp (`wa.me`, `wa.link`, `web.whatsapp.com`), `mailto:` or contact link (`/contact`, `/contacts`, `/contact.html`, `/contact-us`, `#contact`) on the home page |
| 26 | Analytics | | no known analytics script (Google Analytics, Tag Manager, Vercel, Plausible, Umami, Fathom, PostHog, Cloudflare, Meta Pixel, Clarity). Vercel Web Analytics loads in the browser, so on a Vercel site it asks `/_vercel/insights/script.js` |

The web report puts the checks in seven groups (Found on Google, Found by AI search, Looks right when shared, Safe and trusted, Works for everyone, Fast on mobile data, Measured) and scores the site out of 100: a pass counts 1, a warning half, a fail nothing, and SKIP is left out.

Some FAILs mean the site is not ready whatever else passes: the home page does not load, `noindex` is on, robots.txt blocks every crawler, the site is not on HTTPS, or there is no viewport tag. Any of these caps the score at 49. The score is worked out each time a report is read. Reports saved before the cap existed have no blocker flag, so for them only a FAIL on check 2 (home page) or 10 (noindex) caps the score.

Under the score is a one line verdict: "Ready to share" (no FAILs, 90 or more), "Almost ready: fix 2 things first" (up to 3 FAILs, 70 or more), or "Not ready: ..." naming the blocker. The CLI prints it on the summary line and `--json` adds it as `verdict`.

### SKIP and the cases with no result

A check shows SKIP (not checked) when it cannot apply or could not run fairly. SKIP never counts against the score.

- Mixed content on a page that is not HTTPS.
- The home page answers an error (404, 500 and so on). Check 2 FAILs and every check that reads the page itself is skipped, so the error page is not graded as if it were the site.
- One run makes at most 200 requests on the web version. Single files (robots.txt, the sitemap, llms.txt, the 404 test) go first; if the limit cuts the image, link or file lists, the rest is "not checked", never "broken".

When a firewall or bot check answers instead of the site (HTTP 429, Cloudflare's "Just a moment...", CloudFront, Akamai or Imperva block pages), there is no report at all: no score, nothing saved, and the CLI exits 2. The checker never changes its user agent to get past a firewall. Run the CLI from your own computer, or ask the site owner to allow it.

The www check is skipped on free hosting addresses such as `*.vercel.app` or `*.github.io`.

## How it works

- `lib/http.js` fetches with redirects followed by hand, so every hop is visible. Resources get a HEAD request first and a GET when the server refuses HEAD. Nothing is fetched twice.
- `lib/html.js` is a small tokenizer, about 100 lines. It reads start tags and their attributes, keeps the text of `<title>` and `<script>`, and skips comments. It does not build a DOM.
- `lib/judge.js` has one pure function per check. They take facts and return a status, so each rule is tested without a network.
- `lib/run.js` gathers the facts for one URL and calls the judges in order. `lib/report.js` prints the table or JSON.
- Tests run local `node:http` sites (one built right, one with every mistake on the list, a firewall challenge, a rate limit, a server error and a modern image site), plus unit tests for the tokenizer, the judges, the score and the share page. No internet needed.

## The web version

The same `runChecks` runs behind [site-launch-check.vercel.app](https://site-launch-check.vercel.app), on Vercel Functions with [Neon](https://neon.tech) Postgres for share links and rate limits.

- `web/` is the page: `index.html` and `app.js` (check and report), `playbook.html` and `playbook.js` (the launch playbook, ticks kept in the browser), `guide.js` (why each check matters and how to fix it, per platform), `tips.js` (the playbook tips). `api/check.js` runs a check, `api/report.js` reads a saved one, and both return the previous report for the same address so the page can show what changed. `api/page.js` serves `/r/<id>` with the site, score and verdict in the title and share preview (one read only query, `noindex`, a real 404 for a bad or expired id); its preview images are `web/og-ready.png`, `og-almost.png` and `og-not.png`.
- A server that fetches any URL you give it can be pointed at its own network. `lib/guard.js` wraps `fetch` and refuses other schemes, ports other than 80 and 443, and any host that resolves to a private, loopback, link-local or cloud metadata address. It runs on every redirect hop, and caps one run at 200 requests. The certificate expiry check opens a TLS connection only to an address it has resolved and checked the same way. The CLI does not use it: on your own machine, checking `localhost` is the point.
- Limits: 20 checks per 10 minutes per visitor, 400 a day for the whole demo, reports deleted after 30 days.
- `@neondatabase/serverless` is a dev dependency, used only by the web routes, so the CLI still installs with no dependencies.

To run your own: import the repo on Vercel, add Neon from the Marketplace (it sets `DATABASE_URL`), deploy. The app creates its `site_launch_check` tables on first request.

## Limits

- It checks the home page only (plus robots, sitemap, a made up 404 URL, and the links and files the home page uses). It does not crawl the whole site.
- It reads the HTML the server sends. A site that renders everything in the browser with JavaScript will look empty to it, and that is also roughly what many crawlers and link previews see.
- Page weight is approximate: it uses `Content-Length` where the server sends it, and the downloaded size otherwise. It counts up to 40 stylesheets and scripts and 40 images, and nothing loaded later by scripts.
- Image sizes come from the file a phone would download: the `<picture>` source it would pick, the `srcset` candidate nearest 1080 px wide, or the lazy-load file in `data-src` or `data-srcset`, asked for with a browser's image `Accept` header so image CDNs send AVIF or WebP.
- It cannot see layout problems (horizontal scroll, tap target size, a mobile menu that does not open). Those need a real browser.
- Some hosts block bots or rate limit. Those links show as WARN, not FAIL. Open them by hand. If the home page itself is a firewall page, there is no report (see SKIP above).
- No Core Web Vitals or real render timings (that needs the PageSpeed API and a key), and no crawl past the home page.

## License

MIT. Copyright 2026 Timothy Mwangi.
