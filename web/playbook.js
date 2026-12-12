// The launch playbook: tips by phase, filters, and ticks kept in localStorage on this device.
import { TIPS, TOPICS, PHASES, MANUAL } from "./tips.js";
import { CHECK_NAMES } from "./groups.js";

const $ = (id) => document.getElementById(id);
const KEY = "slc-playbook-done";
const done = new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));
const state = { q: "", topic: "", show: "all" };
const topicName = Object.fromEntries(TOPICS.map((t) => [t.id, t.name]));
const save = () => localStorage.setItem(KEY, JSON.stringify([...done]));

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("data-") || k.startsWith("aria-") || k === "role" || k === "for") node.setAttribute(k, v);
    else node[k] = v;
  }
  node.append(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
  return node;
}

function tick(id, label) {
  const box = el("input", { type: "checkbox", id: `t-${id}`, checked: done.has(id) });
  box.addEventListener("change", () => { box.checked ? done.add(id) : done.delete(id); save(); progress(); box.closest("[data-id]")?.classList.toggle("is-done", box.checked); if (state.show !== "all") render(); });
  return el("label", { class: "tick", for: `t-${id}` }, box, el("span", { class: "visually-hidden", text: `Mark "${label}" as done` }));
}

function tipCard(t) {
  return el("article", { class: `tip${done.has(t.id) ? " is-done" : ""}`, id: t.id, "data-id": t.id },
    tick(t.id, t.title),
    el("div", { class: "tip-body" },
      el("p", { class: "tip-topic", text: topicName[t.topic] || t.topic }),
      el("h3", { text: t.title }),
      el("p", { text: t.body }),
      t.how ? el("p", { class: "tip-how" }, el("strong", { text: "Start here: " }), t.how) : null,
      t.checks?.length ? el("p", { class: "tip-checks" }, "Checked automatically: ", ...t.checks.map((n, i) => [i ? ", " : "", el("a", { href: "/", text: CHECK_NAMES[n - 1] })])) : null));
}

function matches(t) {
  if (state.topic && t.topic !== state.topic) return false;
  if (state.show === "todo" && done.has(t.id)) return false;
  if (state.show === "done" && !done.has(t.id)) return false;
  if (state.q) {
    const hay = `${t.title} ${t.body} ${t.how} ${topicName[t.topic] || ""}`.toLowerCase();
    return state.q.split(/\s+/).every((w) => hay.includes(w));
  }
  return true;
}

// Each phase is a disclosure: closed on phones so the page is not metres long, open on wide screens,
// and always open while a search or filter is on. The visitor's own open and close is remembered.
const wide = matchMedia("(min-width: 760px)");
const opened = new Map();
const filtering = () => !!(state.q || state.topic || state.show !== "all");

function render() {
  let shown = 0;
  $("pb-phases").replaceChildren(...PHASES.map((p) => {
    const tips = TIPS.filter((t) => t.phase === p.id && matches(t));
    shown += tips.length;
    if (!tips.length) return null;
    const all = TIPS.filter((t) => t.phase === p.id);
    const box = el("details", { class: "phase-box", open: filtering() || (opened.get(p.id) ?? wide.matches) },
      el("summary", { class: "phase-head" }, el("h2", { id: `ph-${p.id}`, text: p.name }), el("span", { class: "hint", text: `${all.filter((t) => done.has(t.id)).length} of ${all.length} done` })),
      el("div", { class: "tips" }, tips.map(tipCard)));
    box.addEventListener("toggle", () => { if (!filtering()) opened.set(p.id, box.open); });
    return el("section", { class: "phase", "aria-labelledby": `ph-${p.id}` }, box);
  }).filter(Boolean));
  $("pb-empty").hidden = shown > 0;
}

function progress() {
  const ids = [...TIPS.map((t) => t.id), ...MANUAL.map((m) => `m-${m.id}`)];
  const n = ids.filter((id) => done.has(id)).length;
  $("pb-count").textContent = `${n} of ${ids.length} done`;
  $("pb-bar-fill").style.width = `${ids.length ? (n / ids.length) * 100 : 0}%`;
  $("manual-count").textContent = `${MANUAL.filter((m) => done.has(`m-${m.id}`)).length} of ${MANUAL.length}`;
}

// Topic chips
const chip = (id, name) => el("button", { type: "button", class: "topic-chip", "aria-pressed": String(state.topic === id), "data-topic": id, text: name });
$("pb-topics").replaceChildren(chip("", "All topics"), ...TOPICS.map((t) => chip(t.id, `${t.name} (${TIPS.filter((x) => x.topic === t.id).length})`)));
$("pb-topics").addEventListener("click", (e) => {
  const b = e.target.closest("[data-topic]");
  if (!b) return;
  state.topic = b.dataset.topic;
  for (const c of $("pb-topics").children) c.setAttribute("aria-pressed", String(c === b));
  render();
});
document.querySelector(".pb-show").addEventListener("click", (e) => {
  const b = e.target.closest("[data-show]");
  if (!b) return;
  state.show = b.dataset.show;
  for (const c of b.parentElement.children) c.setAttribute("aria-checked", String(c === b));
  render();
});
let qTimer;
$("pb-q").addEventListener("input", (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); render(); }, 120); });

// Manual launch-day checks
$("manual").replaceChildren(...MANUAL.map((m) => el("li", { "data-id": `m-${m.id}`, class: done.has(`m-${m.id}`) ? "is-done" : "" },
  tick(`m-${m.id}`, m.title), el("div", {}, el("strong", { text: m.title }), el("span", { class: "hint", text: m.body })))));

// A checklist that can be pasted into a doc, a ticket or WhatsApp
$("pb-export").addEventListener("click", async (e) => {
  const lines = ["Launch checklist", ""];
  lines.push("On launch day, by hand:");
  for (const m of MANUAL) lines.push(`[${done.has(`m-${m.id}`) ? "x" : " "}] ${m.title}`);
  for (const p of PHASES) {
    lines.push("", `${p.name}:`);
    for (const t of TIPS.filter((x) => x.phase === p.id)) lines.push(`[${done.has(t.id) ? "x" : " "}] ${t.title}`);
  }
  lines.push("", `From ${location.origin}/playbook`);
  try { await navigator.clipboard.writeText(lines.join("\n")); } catch { window.prompt("Copy this", lines.join("\n")); }
  const b = e.currentTarget; const old = b.textContent; b.textContent = "Checklist copied"; setTimeout(() => { b.textContent = old; }, 1600);
});
$("pb-reset").addEventListener("click", () => {
  if (!done.size) return;
  if (!window.confirm("Clear every tick on this device?")) return;
  done.clear(); save(); progress(); render();
  document.querySelectorAll("#manual input").forEach((b) => { b.checked = false; b.closest("li").classList.remove("is-done"); });
});

render();
progress();
// Show the first six hand checks, the rest behind a button, so the tips are not pushed far down.
const extra = [...$("manual").children].slice(6);
if (extra.length) {
  extra.forEach((li) => { li.hidden = true; });
  const more = el("button", { type: "button", class: "btn btn-link", text: `Show all ${MANUAL.length} hand checks` });
  more.addEventListener("click", () => { extra.forEach((li) => { li.hidden = false; }); more.remove(); });
  $("manual").after(more);
}
// A link from a report (/playbook#tip-id) opens that tip's phase first, then scrolls to it.
if (location.hash) {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const box = target?.closest("details");
  if (box) { box.open = true; opened.set(box.closest(".phase").querySelector("h2").id.slice(3), true); }
  document.fonts.ready.then(() => requestAnimationFrame(() => target?.scrollIntoView()));
}
