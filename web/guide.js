// Why each check matters and how to fix it, by platform. Shown under a check in the web report.
// "html" is plain HTML or any static host, "next" is Next.js (App Router), "wp" is WordPress.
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
    why: "If the home page does not answer 200, Google drops it and every shared link looks broken.",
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
      html: "<meta name=\"description\" content=\"Sourdough, chapati and birthday cakes baked every morning in Nairobi. Order by 10am for same day delivery in Westlands and Kilimani.\">\n\n110 to 160 characters: what you offer, for whom, and the next step.",
      next: "// app/layout.tsx (or any page)\nexport const metadata = {\n  description: \"Sourdough, chapati and birthday cakes baked every morning in Nairobi...\",\n};",
      wp: "Yoast or Rank Math: edit the home page, open the SEO box and fill in the meta description.",
    },
  },
  5: {
    why: "The canonical tag tells Google which address is the real one, so copies with tracking links do not compete with it.",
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
    why: "robots.txt tells search engines what they may read and where your sitemap is. A staging rule left in can hide the whole site.",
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
    why: "noindex tells Google to leave the page out of results. Left on from staging, it makes a finished site invisible.",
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
    why: "A missing page that answers 200 (a 'soft 404') wastes Google's time on junk pages and confuses visitors.",
    fix: {
      html: "Add a 404.html with a short message and a link home. Make sure the host serves it with status 404, not a redirect to the home page.",
      next: "Add app/not-found.tsx with a link to /. Call notFound() for unknown slugs instead of rendering an empty page.",
      wp: "The theme's 404.php handles this. Turn off any plugin that redirects every missing page to the home page.",
    },
  },
  14: {
    why: "An https page that loads http:// scripts or styles gets them blocked by the browser, and the padlock disappears.",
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
    why: "These headers stop other sites from framing yours, stop browsers guessing file types and keep visitors on https.",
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
    why: "llms.txt is a short Markdown summary of your site for AI assistants. It is new and optional, and cheap to add.",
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

export const PLATFORMS = [["html", "Any site"], ["next", "Next.js"], ["wp", "WordPress"]];
