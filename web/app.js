// Site Launch Check web front end. / runs a check, /r/<id> shows a saved report.
import { GUIDE, PLATFORMS } from "./guide.js";
import { GROUPS, CHECK_NAMES } from "./groups.js";
import { TIPS } from "./tips.js";

const $ = (id) => document.getElementById(id);
const parts = location.pathname.split("/").filter(Boolean);
const reportId = parts[0] === "r" ? parts[1] : "";
const LABEL = { PASS: "Pass", WARN: "Warn", FAIL: "Fail", SKIP: "Skip" };
const ORDER = { FAIL: 0, WARN: 1, PASS: 2, SKIP: 3 };
const PLATFORM_KEY = "slc-platform";
let current = null;

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("data-") || k.startsWith("aria-") || k === "role" || k === "for") node.setAttribute(k, v);
    else node[k] = v;
  }
  node.append(...kids.flat().filter((k) => k != null && k !== false));
  return node;
}
const dot = (status) => el("span", { class: `st st-${status}` }, el("span", { class: "st-dot", "aria-hidden": "true" }), LABEL[status]);

function status(message, kind = "") {
  $("status").hidden = !message;
  $("status").textContent = message || "";
  $("status").className = `notice ${kind}`;
}

// Home: what gets checked
$("group-list").replaceChildren(...GROUPS.map((g) => el("li", {},
  el("span", { class: "gl-name", text: g.name }),
  el("span", { class: "gl-checks", text: g.checks.map((n) => CHECK_NAMES[n - 1]).join(", ") }))));

// Progress while a check runs (10 to 40 seconds): honest stages, timed to roughly match the real order.
const STEPS = ["Loading the home page and following redirects", "Checking http, www and HTTPS", "Reading the title, description and social tags", "Testing icons and the preview image", "Reading robots.txt, the sitemap and llms.txt", "Asking for a page that does not exist", "Weighing images, scripts and styles", "Following up to 30 internal links", "Reading security headers", "Scoring and writing the report"];
let stepTimer = null;
function showProgress(url) {
  $("progress").hidden = false;
  $("progress-host").textContent = `Checking ${url.replace(/^https?:\/\//, "")}`;
  const lis = STEPS.map((s) => el("li", { text: s }));
  $("progress-steps").replaceChildren(...lis);
  let i = 0;
  const tick = () => {
    lis.forEach((li, k) => { li.className = k < i ? "done" : k === i ? "now" : ""; });
    $("progress-step").textContent = STEPS[i];
    if (i < STEPS.length - 1) i++;
  };
  tick();
  stepTimer = setInterval(tick, 2600);
}
function hideProgress() { clearInterval(stepTimer); $("progress").hidden = true; }

// Platform picker for the fixes, remembered on this device.
const platform = () => localStorage.getItem(PLATFORM_KEY) || "html";

function fixBlock(n) {
  const g = GUIDE[n];
  if (!g) return null;
  const box = el("div", { class: "fix" });
  const code = el("pre", { class: "fix-code" }, el("code"));
  const copy = el("button", { type: "button", class: "btn btn-link copy", text: "Copy" });
  const tabs = el("div", { class: "fix-tabs", role: "tablist", "aria-label": "Your platform" });
  const render = (key) => {
    code.firstChild.textContent = g.fix[key];
    for (const b of tabs.children) { const on = b.dataset.p === key; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
  };
  for (const [key, name] of PLATFORMS) {
    tabs.append(el("button", { type: "button", role: "tab", "data-p": key, text: name, onclick: () => { localStorage.setItem(PLATFORM_KEY, key); renderAll(key); } }));
  }
  copy.addEventListener("click", async () => { await copyText(code.textContent); flash(copy, "Copied"); });
  box.render = render;
  box.append(el("p", { class: "why" }, el("strong", { text: "Why it matters. " }), g.why), el("div", { class: "fix-head" }, el("strong", { text: "How to fix" }), tabs), el("div", { class: "fix-body" }, code, copy));
  render(platform());
  return box;
}
function renderAll(key) { document.querySelectorAll(".fix").forEach((f) => f.render(key)); }

function relatedTips(n) {
  const tips = TIPS.filter((t) => (t.checks || []).includes(n)).slice(0, 3);
  if (!tips.length) return null;
  return el("div", { class: "related" }, el("strong", { text: "From the playbook" }),
    el("ul", {}, tips.map((t) => el("li", {}, el("a", { href: `/playbook#${t.id}`, text: t.title })))));
}

function checkRow(x) {
  const extra = (x.items || []).filter((i) => i !== x.detail);
  const body = el("div", { class: "check-body" },
    extra.length && x.status !== "PASS" ? el("ul", { class: "items" }, extra.map((i) => el("li", { text: i }))) : null,
    x.status === "PASS" || x.status === "SKIP" ? el("p", { class: "why" }, el("strong", { text: "Why it matters. " }), GUIDE[x.n]?.why || "") : fixBlock(x.n),
    relatedTips(x.n));
  return el("details", { class: `check check-${x.status}`, id: `c${x.n}`, open: false },
    el("summary", {}, dot(x.status), el("span", { class: "check-name", text: x.check }), el("span", { class: "check-detail", text: x.detail })),
    body);
}

function tallyPills(c) {
  return ["FAIL", "WARN", "PASS"].map((s) => el("span", { class: `pill pill-${s}` }, dot(s), el("b", { text: String(c[s] || 0) })));
}

function show(data) {
  current = data;
  const r = data.report;
  const host = new URL(r.finalUrl).host;
  status("");
  hideProgress();
  $("hero").classList.add("compact");
  $("url").value = r.url.replace(/^https:\/\//, "");
  $("home-more").hidden = true;
  $("report").hidden = false;

  // Summary
  const score = data.score ?? 0;
  $("score-num").textContent = String(score);
  $("score").dataset.band = score >= 90 ? "good" : score >= 70 ? "ok" : "low";
  $("score").style.setProperty("--p", String(score));
  $("score").setAttribute("aria-label", `Score ${score} out of 100`);
  $("report-h").textContent = host;
  const when = data.checkedAt ? new Date(data.checkedAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" }) : "just now";
  $("report-sub").textContent = `${r.finalUrl}${r.finalUrl.replace(/\/$/, "") !== r.url.replace(/\/$/, "") ? ` (from ${r.url})` : ""} · checked ${when} · ${r.results.length} checks`;
  $("tally").replaceChildren(...tallyPills(data.counts));

  // Since the last check of this address
  const p = data.previous;
  if (p) {
    const fixed = r.results.filter((x) => p.statuses[x.n] && ORDER[p.statuses[x.n]] < ORDER[x.status] && x.status !== "SKIP").length;
    const worse = r.results.filter((x) => p.statuses[x.n] && ORDER[p.statuses[x.n]] > ORDER[x.status]).length;
    const delta = score - p.score;
    const date = new Date(p.checkedAt).toLocaleDateString("en-KE", { dateStyle: "medium" });
    $("diff").hidden = false;
    $("diff").replaceChildren(`Since the check on ${date}: `, el("b", { text: `${delta >= 0 ? "+" : ""}${delta} points` }), `, ${fixed} improved, ${worse} got worse. `, el("a", { href: `/r/${p.id}`, text: "Open that report" }));
  } else $("diff").hidden = true;

  // Groups, problems first inside each
  const byN = Object.fromEntries(r.results.map((x) => [x.n, x]));
  $("groups").replaceChildren(...GROUPS.map((g) => {
    const rows = g.checks.map((n) => byN[n]).filter(Boolean).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.n - b.n);
    if (!rows.length) return null;
    const c = rows.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {});
    const verdict = c.FAIL ? `${c.FAIL} to fix` : c.WARN ? `${c.WARN} to improve` : "All good";
    return el("section", { class: "group", "aria-labelledby": `g-${g.id}` },
      el("div", { class: "group-head" }, el("h3", { id: `g-${g.id}`, text: g.name }), el("span", { class: `group-verdict ${c.FAIL ? "v-fail" : c.WARN ? "v-warn" : "v-pass"}`, text: verdict })),
      el("div", { class: "checks" }, rows.map(checkRow)));
  }).filter(Boolean));
  if (r.results.length < 26) $("groups").prepend(el("p", { class: "notice", text: "This report was made before the six newer checks (H1, AI search, llms.txt, compression, contact and analytics). Run it again to see all 26." }));

  // Fix these first
  const todo = r.results.filter((x) => x.status === "FAIL").concat(r.results.filter((x) => x.status === "WARN")).slice(0, 5);
  $("next").hidden = !todo.length;
  $("next-list").replaceChildren(...todo.map((x) => el("li", {}, el("a", { href: `#c${x.n}`, text: x.check, onclick: () => { $(`c${x.n}`).open = true; } }), el("span", { class: "hint", text: ` ${x.detail}` }))));

  previews(r);
  document.title = `${host}: ${score}/100 | Site Launch Check`;
}

// Link previews, built the way each app reads the tags
function imgOrBlank(src, cls) {
  if (!src) return el("div", { class: `${cls} pv-noimg` }, el("span", { text: "No preview image" }));
  const img = el("img", { class: cls, src, alt: "", loading: "lazy", referrerPolicy: "no-referrer" });
  img.addEventListener("error", () => img.replaceWith(el("div", { class: `${cls} pv-noimg` }, el("span", { text: "The image did not load" }))));
  return img;
}
function previews(r) {
  const m = r.meta || {};
  const host = new URL(r.finalUrl).host.replace(/^www\./, "");
  const title = m.ogTitle || m.title || host;
  const desc = m.ogDescription || m.description || "";
  $("pv-wa").replaceChildren(el("div", { class: "wa" },
    el("div", { class: "wa-bubble" },
      el("div", { class: "wa-card" }, imgOrBlank(m.ogImage, "wa-img"), el("div", { class: "wa-text" }, el("b", { text: title }), desc ? el("span", { text: desc }) : null, el("small", { text: host }))),
      el("p", { class: "wa-msg" }, el("span", { class: "wa-link", text: r.finalUrl }), el("small", { text: "12:04" })))));
  const crumbs = new URL(r.finalUrl).pathname.split("/").filter(Boolean).join(" › ");
  $("pv-g").replaceChildren(el("div", { class: "serp" },
    el("div", { class: "serp-site" }, m.icon ? el("img", { class: "serp-icon", src: m.icon, alt: "", referrerPolicy: "no-referrer", onerror: (e) => e.target.remove() }) : null,
      el("div", {}, el("span", { class: "serp-name", text: m.siteName || host }), el("span", { class: "serp-url", text: `https://${host}${crumbs ? ` › ${crumbs}` : ""}` }))),
    el("p", { class: "serp-title", text: (m.title || title).slice(0, 62) + ((m.title || title).length > 62 ? "…" : "") }),
    el("p", { class: "serp-desc", text: m.description ? m.description.slice(0, 158) + (m.description.length > 158 ? "…" : "") : "No meta description, so Google picks text from the page." })));
  $("pv-li").replaceChildren(el("div", { class: "li" }, imgOrBlank(m.ogImage, "li-img"), el("div", { class: "li-text" }, el("b", { text: title }), el("small", { text: host }))));
  if (!r.meta) $("pv-wa").prepend(el("p", { class: "hint", text: "Run the check again to see real previews for this report." }));
}
document.querySelector(".pv-tabs").addEventListener("click", (e) => {
  const tab = e.target.closest("[role=tab]");
  if (!tab) return;
  for (const t of e.currentTarget.children) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  }
});
document.addEventListener("keydown", (e) => {
  const tab = e.target.closest?.("[role=tab]");
  if (!tab || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const list = [...tab.parentElement.children];
  const next = list[(list.indexOf(tab) + (e.key === "ArrowRight" ? 1 : list.length - 1)) % list.length];
  next.focus(); next.click();
});

async function call(url, init) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({ ok: false, message: res.status === 504 ? "That site took too long to answer. Try again, or run the command line version." : "The server did not answer properly. Try again in a minute." }));
  if (!res.ok || data.ok === false) throw new Error(data.message || `Request failed (${res.status})`);
  return data;
}

async function runCheck(raw) {
  const url = raw.trim();
  if (!url) { status("Paste a website address first.", "notice-alert"); $("url").focus(); return; }
  $("go").disabled = true; $("rerun").disabled = true;
  $("report").hidden = true;
  status("");
  showProgress(url);
  $("progress").scrollIntoView({ block: "nearest" });
  try {
    const data = await call("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
    show(data);
    history.pushState(null, "", `/r/${data.id}`);
    $("report").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  } catch (err) {
    hideProgress();
    status(err.message, "notice-alert");
    if (current) $("report").hidden = false;
  } finally {
    $("go").disabled = false; $("rerun").disabled = false;
  }
}

$("run").addEventListener("submit", (e) => { e.preventDefault(); runCheck($("url").value); });
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-try]")?.dataset.try;
  if (t) { $("url").value = t.replace(/^https:\/\//, ""); runCheck(t); }
});
$("rerun").addEventListener("click", () => current && runCheck(current.report.url));
$("print").addEventListener("click", () => { document.querySelectorAll(".check:not(.check-PASS)").forEach((d) => { d.open = true; }); window.print(); });

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { window.prompt("Copy this", text); return false; }
}
function flash(btn, text) { const old = btn.textContent; btn.textContent = text; setTimeout(() => { btn.textContent = old; }, 1600); }
$("share").addEventListener("click", async (e) => { const b = e.currentTarget; if (current) { await copyText(`${location.origin}/r/${current.id}`); flash(b, "Link copied"); } });

// A plain summary a developer can paste into WhatsApp, email or a ticket for a client.
$("client").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (!current) return;
  const r = current.report;
  const lines = [`Launch check for ${new URL(r.finalUrl).host}: ${current.score}/100`, `${current.counts.FAIL || 0} to fix, ${current.counts.WARN || 0} to improve, ${current.counts.PASS || 0} passing.`, ""];
  for (const s of ["FAIL", "WARN"]) {
    const rows = r.results.filter((x) => x.status === s);
    if (!rows.length) continue;
    lines.push(s === "FAIL" ? "To fix:" : "To improve:");
    for (const x of rows) lines.push(`- ${x.check}: ${x.detail}`);
    lines.push("");
  }
  lines.push(`Full report with fixes: ${location.origin}/r/${current.id}`);
  await copyText(lines.join("\n"));
  flash(b, "Summary copied");
});

if (reportId) {
  $("hero").classList.add("compact");
  $("home-more").hidden = true;
  $("progress").hidden = false;
  $("progress-host").textContent = "Loading the saved report";
  $("progress-step").textContent = "";
  call(`/api/report?id=${encodeURIComponent(reportId)}`).then(show).catch((e) => { hideProgress(); status(e.message, "notice-alert"); });
} else {
  const q = new URLSearchParams(location.search).get("url");
  if (q) { $("url").value = q; runCheck(q); }
}
window.addEventListener("popstate", () => location.reload());
