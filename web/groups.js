// Same names and groups as lib/run.js (the web folder is served on its own, so it keeps a copy).
export const CHECK_NAMES = [
  "HTTPS and one canonical host", "Home page returns 200", "Page title", "Meta description", "Canonical tag",
  "Open Graph and Twitter image", "Favicon and apple-touch-icon", "robots.txt", "sitemap.xml", "No stray noindex",
  "Viewport meta", "lang attribute", "404 page returns 404", "Mixed content", "Heavy images",
  "Alt text", "Broken internal links", "Security headers", "Structured data", "Page weight",
  "One clear H1", "AI search crawlers", "llms.txt", "Compression", "A way to reach you", "Analytics",
];

export const GROUPS = [
  { id: "search", name: "Found on Google", checks: [3, 4, 5, 8, 9, 10, 19, 21] },
  { id: "ai", name: "Found by AI search", checks: [22, 23] },
  { id: "share", name: "Looks right when shared", checks: [6, 7] },
  { id: "trust", name: "Safe and trusted", checks: [1, 14, 18] },
  { id: "works", name: "Works for everyone", checks: [2, 11, 12, 13, 16, 17, 25] },
  { id: "speed", name: "Fast on mobile data", checks: [15, 20, 24] },
  { id: "measure", name: "Measured", checks: [26] },
];
