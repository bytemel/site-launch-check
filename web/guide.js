// Why each check matters and how to fix it, by platform. Shown under a check in the web report.
// "html" is plain HTML or any static host, "next" is Next.js (App Router), "wp" is WordPress, "wix" and "sq" below.
export const GUIDE = {
  1: {
    why: "Two copies of a site (http and https, or www and no www) split your Google ranking and can show a 'Not secure' warning.",
    fix: {
      html: "Pick one address, for example https://yoursite.co.ke. On your host, add a permanent (301) redirect from http:// and from the www version to it. Netlify, Vercel and Cloudflare all have a one-click setting for this.",
      next: "On Vercel: Settings > Domains, add both yoursite.co.ke and www.yoursite.co.ke, then set one to redirect to the other (308). HTTPS is automatic.",
      wp: "Settings > General: set both WordPress Address and Site Address to https://. Then turn on 'Force HTTPS' in your host's panel, or add a 301 rule with a plugin like Really Simple SSL.",
    },
  },
  2: {
    why: "If the home page does not load properly, Google drops it and every shared link looks broken.",
    fix: {
      html: "Open the address in a private window. If you see an error, check the deploy log on your host and that index.html sits at the root.",
      next: "Run `next build` locally to see the error, or open the failed deployment in Vercel and read the build and function logs.",
      wp: "Turn on WP_DEBUG in wp-config.php on a staging copy, or ask your host for the PHP error log. A recent plugin update is the usual cause.",
    },
  },
  3: {
    why: "The title is the blue link in Google and the tab name. A default title like 'Create Next App' looks unfinished.",
    fix: {
      html: "<title>Mkate Bakery: fresh bread in Nairobi</title>\n\nBrand name plus what you do and where, under 60 characters.",
      next: "// app/layout.tsx\nexport const metadata = {\n  title: { default: \"Mkate Bakery: fresh bread in Nairobi\", template: \"%s | Mkate Bakery\" },\n};",
      wp: "Settings > General > Site Title and Tagline. With Yoast or Rank Math, set the home page SEO title in the plugin.",
    },
  },
  4: {
    why: "The description is the grey text under your link in Google and in many link previews. Without one, Google picks random text.",
    fix: {
      html: "<meta name=\"description\" content=\"Sourdough, chapati and birthday cakes baked every morning in Nairobi. Order by 10am for same day delivery in Westlands and Kilimani.\">\n\n70 to 160 characters: what you offer, for whom, and the next step.",
      next: "// app/layout.tsx (or any page)\nexport const metadata = {\n  description: \"Sourdough, chapati and birthday cakes baked every morning in Nairobi...\",\n};",
      wp: "Yoast or Rank Math: edit the home page, open the SEO box and fill in the meta description.",
    },
  },
  5: {
    why: "This tag tells Google which address is the real one, so copies of the link (with tracking added) do not compete with it.",
    fix: {
      html: "<link rel=\"canonical\" href=\"https://yoursite.co.ke/\">\n\nUse the full address, on the same host as the site.",
      next: "// app/layout.tsx\nexport const metadata = {\n  metadataBase: new URL(\"https://yoursite.co.ke\"),\n  alternates: { canonical: \"/\" },\n};",
      wp: "Yoast and Rank Math add it for you. If it points to an old domain, fix Settings > General first.",
    },
  },
  6: {
    why: "This is the picture people see when your link is shared on WhatsApp, LinkedIn or X. No image means fewer taps.",
    fix: {
      html: "<meta property=\"og:title\" content=\"Mkate Bakery\">\n<meta property=\"og:description\" content=\"Fresh bread in Nairobi, every morning.\">\n<meta property=\"og:image\" content=\"https://yoursite.co.ke/og.png\">\n<meta name=\"twitter:card\" content=\"summary_large_image\">\n\nImage: 1200 x 630 px, under 300 KB, text large enough to read on a phone.",
      next: "Put a 1200 x 630 opengraph-image.png in app/. Next.js adds the og:image and twitter:image tags. Set metadataBase so the URL is absolute.",
      wp: "Yoast > Social, or Rank Math > Titles & Meta: upload a default 1200 x 630 sharing image, then set one per page.",
    },
  },
  7: {
    why: "The icon shows in the browser tab, Google results on mobile and when someone saves your site to their home screen.",
    fix: {
      html: "<link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">\n<link rel=\"icon\" href=\"/favicon.ico\" sizes=\"32x32\">\n<link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\">\n\napple-touch-icon: 180 x 180 PNG with a solid background.",
      next: "Put icon.svg (or icon.png) and apple-icon.png in app/. Next.js writes the tags.",
      wp: "Appearance > Customize > Site Identity > Site Icon: upload a 512 x 512 PNG.",
    },
  },
  8: {
    why: "This small file tells search engines what they may read and where your page list is. A test setting left on can hide the whole site.",
    fix: {
      html: "User-agent: *\nAllow: /\n\nSitemap: https://yoursite.co.ke/sitemap.xml\n\nSave it as /robots.txt at the root of the site.",
      next: "// app/robots.ts\nexport default function robots() {\n  return { rules: { userAgent: \"*\", allow: \"/\" }, sitemap: \"https://yoursite.co.ke/sitemap.xml\" };\n}",
      wp: "Settings > Reading: untick 'Discourage search engines'. Yoast and Rank Math let you edit robots.txt under Tools.",
    },
  },
  9: {
    why: "The sitemap lists every page you want found. It is the fastest way to get a new site into Google.",
    fix: {
      html: "Generate sitemap.xml with every public page on the final https address, upload it to the root, then submit it in Google Search Console > Sitemaps.",
      next: "// app/sitemap.ts\nexport default function sitemap() {\n  return [{ url: \"https://yoursite.co.ke/\", lastModified: new Date() }];\n}",
      wp: "Yoast and Rank Math make /sitemap_index.xml. Submit that address in Google Search Console.",
    },
  },
  10: {
    why: "A 'noindex' setting tells Google to leave the page out of results. Left on from testing, it makes a finished site invisible.",
    fix: {
      html: "Remove <meta name=\"robots\" content=\"noindex\"> from the page, and any X-Robots-Tag: noindex header in your host config.",
      next: "Look for `robots: { index: false }` in metadata and for X-Robots-Tag in next.config or vercel.json. Preview deployments add noindex on purpose: check the production address.",
      wp: "Settings > Reading: untick 'Discourage search engines from indexing this site'.",
    },
  },
  11: {
    why: "Without the viewport tag, phones show a tiny zoomed-out desktop page. Most visitors in Kenya are on a phone.",
    fix: {
      html: "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\nDo not add maximum-scale=1 or user-scalable=no: people need to zoom.",
      next: "Next.js adds it by default. If you set `viewport` in metadata, keep width: \"device-width\" and do not block zoom.",
      wp: "Every modern theme has it. If it is missing, the theme is very old: switch themes.",
    },
  },
  12: {
    why: "The lang attribute tells screen readers and translators which language the page is in.",
    fix: {
      html: "<html lang=\"en\">\n\nUse lang=\"sw\" for a Kiswahili page, lang=\"en-KE\" if you want to be specific.",
      next: "// app/layout.tsx\n<html lang=\"en\">",
      wp: "Settings > General > Site Language. The theme prints it on <html>.",
    },
  },
  13: {
    why: "When a page that does not exist looks like a normal page, Google wastes time on junk pages and visitors get confused.",
    fix: {
      html: "Add a 404.html with a short message and a link home. Make sure the host serves it with status 404, not a redirect to the home page.",
      next: "Add app/not-found.tsx with a link to /. Call notFound() for unknown slugs instead of rendering an empty page.",
      wp: "The theme's 404.php handles this. Turn off any plugin that redirects every missing page to the home page.",
    },
  },
  14: {
    why: "A secure page that loads parts over an insecure link gets those parts blocked by the browser, and the padlock disappears.",
    fix: {
      html: "Change every http:// link to https:// (or to a path starting with /). Search your files for \"http://\".",
      next: "Search the codebase and your CMS content for http:// URLs. Images from a CMS are the usual cause.",
      wp: "Run a search and replace for http://yoursite to https://yoursite with the Better Search Replace plugin (back up first).",
    },
  },
  15: {
    why: "Large images are the main reason a site is slow on mobile data. A 2 MB photo costs a visitor real bundles.",
    fix: {
      html: "Resize photos to the size they are shown (rarely wider than 1600 px), save as WebP or AVIF at quality 75, and add loading=\"lazy\" below the fold. Squoosh.app does this in the browser.",
      next: "Use next/image: it resizes and serves WebP or AVIF for you. Give hero images `priority` and a `sizes` value.",
      wp: "Install an image optimiser (ShortPixel, Imagify or EWWW) and let it convert existing uploads to WebP.",
    },
  },
  16: {
    why: "Alt text is read aloud by screen readers and shown when an image fails to load. Google uses it to understand images.",
    fix: {
      html: "<img src=\"cake.jpg\" alt=\"Chocolate birthday cake with candles\">\n<img src=\"swirl.svg\" alt=\"\">\n\nDescribe what matters in the picture. Use alt=\"\" for pure decoration.",
      next: "next/image requires an alt prop. Pass a real description, or \"\" for decoration.",
      wp: "Media Library: open each image and fill in Alternative Text.",
    },
  },
  17: {
    why: "Broken links on the home page are the first thing a visitor or a client notices.",
    fix: {
      html: "Open each link listed above. Fix the address, or redirect the old page to its new home with a 301.",
      next: "Use <Link href> with paths that exist. Add redirects for moved pages in next.config.js.",
      wp: "Update the menu under Appearance > Menus. The Redirection plugin handles moved pages.",
    },
  },
  18: {
    why: "These server settings stop other sites from showing yours inside theirs, and keep visitors on the secure address.",
    fix: {
      html: "Strict-Transport-Security: max-age=63072000; includeSubDomains\nX-Content-Type-Options: nosniff\nX-Frame-Options: DENY\n\nSet them in your host's headers file (Netlify _headers, Vercel vercel.json, Cloudflare Rules).",
      next: "// next.config.js\nasync headers() {\n  return [{ source: \"/(.*)\", headers: [\n    { key: \"X-Content-Type-Options\", value: \"nosniff\" },\n    { key: \"X-Frame-Options\", value: \"DENY\" },\n    { key: \"Strict-Transport-Security\", value: \"max-age=63072000; includeSubDomains\" },\n  ] }];\n}",
      wp: "Ask your host to add them, or use a security plugin that sets headers (for example Headers Security Advanced & HSTS WP).",
    },
  },
  19: {
    why: "Structured data tells Google and AI assistants who you are: your name, logo, address and opening hours.",
    fix: {
      html: "<script type=\"application/ld+json\">\n{\"@context\":\"https://schema.org\",\"@type\":\"LocalBusiness\",\"name\":\"Mkate Bakery\",\"url\":\"https://yoursite.co.ke\",\"telephone\":\"+254 700 000 000\",\"address\":{\"@type\":\"PostalAddress\",\"addressLocality\":\"Nairobi\",\"addressCountry\":\"KE\"}}\n</script>",
      next: "Render the same JSON-LD in app/page.tsx with <script type=\"application/ld+json\" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />.",
      wp: "Yoast and Rank Math add Organization data: fill in Settings > Site Representation (Yoast) or Local SEO (Rank Math).",
    },
  },
  20: {
    why: "Every megabyte is money and seconds for a visitor on mobile data. Under 2 MB loads well on a mid-range phone.",
    fix: {
      html: "Start with the biggest files listed above. Compress images, drop unused fonts and scripts, and avoid autoplay video on the home page.",
      next: "Run `next build` and read the route sizes. Load heavy components with next/dynamic, and drop libraries you use for one function.",
      wp: "Remove plugins you do not use, turn on a cache plugin (WP Super Cache or LiteSpeed Cache), and optimise images.",
    },
  },
  21: {
    why: "One clear H1 tells visitors and search engines what the page is about in a single line.",
    fix: {
      html: "<h1>Fresh bread in Nairobi, every morning</h1>\n\nOne per page. Use <h2> for sections below it.",
      next: "Make sure the hero heading is an <h1> and section headings are <h2>. Check components that also render an <h1>.",
      wp: "The page title usually becomes the H1. In the block editor, set other big headings to H2.",
    },
  },
  22: {
    why: "More people now ask ChatGPT, Claude, Perplexity or Gemini instead of searching. If their crawlers are blocked, you cannot be cited in the answer.",
    fix: {
      html: "Remove the Disallow lines for GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended from robots.txt, unless you block them on purpose.",
      next: "Check app/robots.ts or public/robots.txt for rules naming these bots. Some hosts and CDNs (Cloudflare) also block AI bots in their dashboard.",
      wp: "Check robots.txt in your SEO plugin and any 'block AI bots' setting in security or CDN plugins.",
    },
  },
  23: {
    why: "llms.txt is a short plain text summary of your site for AI assistants. It is new and optional, and cheap to add.",
    fix: {
      html: "# Mkate Bakery\n\n> Sourdough, chapati and cakes baked every morning in Nairobi. Same day delivery in Westlands and Kilimani.\n\n## Pages\n- [Menu](https://yoursite.co.ke/menu): prices and cakes\n- [Order](https://yoursite.co.ke/order): how to order\n\nSave as /llms.txt at the root.",
      next: "Put llms.txt in public/. Keep it to who you are, what you offer and links to the key pages.",
      wp: "Upload llms.txt to the site root over SFTP or your host's file manager, or use an llms.txt plugin.",
    },
  },
  24: {
    why: "Compression shrinks the page to a fraction of its size on the way to the visitor, for free.",
    fix: {
      html: "Most hosts compress by default. On your own server, turn on gzip or Brotli (nginx: gzip on; Apache: mod_deflate).",
      next: "Vercel compresses automatically. On a self-hosted server, compression is on in next start; behind nginx, turn on gzip there.",
      wp: "Turn on compression in your cache plugin, or ask your host. Cloudflare compresses for you.",
    },
  },
  25: {
    why: "A visitor who wants to buy should reach you in one tap. In Kenya that usually means WhatsApp or a phone call.",
    fix: {
      html: "<a href=\"https://wa.me/254700000000?text=Hi%2C%20I%20saw%20your%20website\">Chat on WhatsApp</a>\n<a href=\"tel:+254700000000\">Call us</a>\n\nUse the full number with 254 and no leading zero.",
      next: "Add the same links to the header or a sticky button on mobile.",
      wp: "Add a WhatsApp and a call button to the header menu (custom links), or a click-to-chat plugin.",
    },
  },
  26: {
    why: "Without analytics you cannot tell if the launch worked, which channel sent people, or where they gave up.",
    fix: {
      html: "Add Google Analytics, or a lighter cookie-free option like Plausible, Umami or Cloudflare Web Analytics. Then link Google Search Console.",
      next: "On Vercel, turn on Web Analytics and add <Analytics /> from @vercel/analytics to app/layout.tsx.",
      wp: "Install Site Kit by Google: it connects Analytics and Search Console in one place.",
    },
  },
};

// Wix and Squarespace: menus move often, so these name the setting rather than every click.
const HOSTED = {
  wix: {
    1: "Wix adds HTTPS for you. In Settings > Domains, check your own domain is connected and set as the primary one, so www and the plain domain lead to one address.",
    2: "Check the site is published (Publish in the editor) and the home page is not hidden or behind a password.",
    3: "In the editor, open the home page's settings, then SEO basics, and write the title tag: brand name plus what you do and where.",
    4: "In the editor, open the home page's settings, then SEO basics, and write the meta description: 70 to 160 characters.",
    5: "Wix adds the canonical tag for you. If it points to the wrong address, set your own domain as primary in Settings > Domains.",
    6: "In the page's settings, open Social share and upload a 1200 x 630 image under 300 KB.",
    7: "Settings > Favicon: upload a square PNG. It needs a paid plan with your own domain.",
    8: "Wix writes robots.txt for you. To change it, use the Robots.txt editor in the SEO settings in your dashboard.",
    9: "Wix makes /sitemap.xml for you once the site is published. Submit it in Google Search Console.",
    10: "In the page's settings, under SEO basics, turn on 'Let search engines index this page'. Also check the site wide setting in the SEO settings.",
    11: "Wix sets this for you. If it fails, contact Wix support.",
    12: "Settings > Language and region: set the site language.",
    13: "Wix answers 404 for missing pages. Edit the 404 error page in the editor and add a button back to the home page.",
    14: "Replace http:// with https:// in any HTML embed or custom code you added.",
    15: "Wix compresses images it hosts. Heavy files usually come from embeds or background videos. Upload photos under 2,500 px wide.",
    16: "Click the image, open its settings and fill in 'What's in the image?' with a short description.",
    17: "Click each button or text link and pick the page again from the link panel. Delete links to pages you removed.",
    18: "Wix sets the security headers and you cannot change them. A warning here is not yours to fix.",
    19: "In the page's settings, open Advanced SEO and add structured data markup (JSON-LD), for example LocalBusiness.",
    20: "Remove apps and embeds you do not use: each one adds scripts to every page.",
    21: "Select the main heading text and set it to Heading 1. Set the other section headings to Heading 2.",
    22: "Open the Robots.txt editor in the SEO settings and remove lines that block GPTBot, ClaudeBot or PerplexityBot.",
    23: "Wix does not let you upload files to the site root, so you cannot add llms.txt yourself. This one is safe to leave.",
    24: "Wix compresses pages for you. Nothing to change.",
    25: "Add a button linked to https://wa.me/2547XXXXXXXX (your number with 254, no leading zero) and one linked to tel:+2547XXXXXXXX.",
    26: "Connect Google Analytics under Marketing Integrations in your dashboard, and link Google Search Console in the SEO settings.",
  },
  sq: {
    1: "Squarespace adds HTTPS for you. In Settings > Domains, set your own domain as primary, and in the SSL setting choose the secure option.",
    2: "Check the site is not set to private or behind a password (Site availability in Settings), and that your plan is active.",
    3: "In the Pages panel, open the home page's settings (gear icon), then SEO, and fill in the SEO title.",
    4: "In the Pages panel, open the home page's settings (gear icon), then SEO, and fill in the SEO description: 70 to 160 characters.",
    5: "Squarespace adds the canonical tag for you, pointing at your primary domain. Set the primary domain in Settings > Domains.",
    6: "In the page's settings, open Social Image and upload a 1200 x 630 image under 300 KB.",
    7: "Search the settings for 'favicon' (Squarespace calls it the browser icon) and upload a square PNG of at least 300 x 300 px.",
    8: "Squarespace writes robots.txt for you and you cannot edit it. If it blocks everything, check the site is not hidden from search engines in the SEO settings.",
    9: "Squarespace makes /sitemap.xml for you. Submit it in Google Search Console.",
    10: "In the page's settings, under SEO, untick 'Hide page from search results'. Also check the site is not hidden in the SEO settings.",
    11: "Squarespace sets this for you. Remove any viewport tag you added in Code Injection.",
    12: "Settings > Language and region: set the site language.",
    13: "Squarespace answers 404 for missing pages. Pick a custom 404 page in Settings and add a link back home.",
    14: "Replace http:// with https:// in Code Injection and in any code blocks.",
    15: "Squarespace resizes images for you. Upload JPGs under 500 KB and 2,500 px wide, not large PNG photos.",
    16: "Edit the image block and fill in the image alt text (some blocks use the image description).",
    17: "Click each link and pick the page again. For pages you moved, add a 301 redirect in URL mappings.",
    18: "Squarespace sets the security headers and you cannot change them. A warning here is not yours to fix.",
    19: "Paste a JSON-LD script into the header Code Injection (paid plans). Use the 'Any site' example and change the details.",
    20: "Remove code blocks and third party embeds you do not use, and keep home page galleries short.",
    21: "In the text editor, make the main heading Heading 1 and the rest Heading 2 or 3.",
    22: "Squarespace has a setting to block AI crawlers (under Crawlers in Settings). Turn it off if you want to be named in AI answers.",
    23: "Squarespace does not let you upload files to the site root, so you cannot add llms.txt yourself. This one is safe to leave.",
    24: "Squarespace compresses pages for you. Nothing to change.",
    25: "Add a button block linked to https://wa.me/2547XXXXXXXX (your number with 254, no leading zero) and a tel:+2547XXXXXXXX link.",
    26: "Squarespace Analytics is built in. For Google Analytics, use the Google Analytics option under External API keys or Integrations.",
  },
};
for (const [platform, steps] of Object.entries(HOSTED)) for (const [n, text] of Object.entries(steps)) if (GUIDE[n]) GUIDE[n].fix[platform] = text;

export const PLATFORMS = [["html", "Any site"], ["next", "Next.js"], ["wp", "WordPress"], ["wix", "Wix"], ["sq", "Squarespace"]];
