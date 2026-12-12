// Plain text table for people, JSON for scripts and CI.
export function counts(results) {
  return results.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), { PASS: 0, WARN: 0, FAIL: 0, SKIP: 0 });
}

// FAILs that mean "not ready" whatever else passes. New reports carry the reason on the result;
// reports saved before that only have the check number, so 2 (home page) and 10 (noindex) stand in.
const OLD_BLOCKERS = { 2: "the home page does not load", 10: "Google is told to ignore this site" };
export function blockers(results) {
  return results.filter((x) => x.status === "FAIL").map((x) => x.blocker || (x.blocker === undefined ? OLD_BLOCKERS[x.n] : null)).filter(Boolean);
}

// 0 to 100: a pass counts 1, a warning half, a fail nothing; skipped checks are left out.
// Any blocker caps it at 49, so a site Google is told to ignore can never look nearly ready.
export function score(results) {
  const scored = results.filter((x) => x.status !== "SKIP");
  if (!scored.length) return 0;
  const points = scored.reduce((a, x) => a + (x.status === "PASS" ? 1 : x.status === "WARN" ? 0.5 : 0), 0);
  const raw = Math.round((points / scored.length) * 100);
  return blockers(results).length ? Math.min(raw, 49) : raw;
}

// One plain line under the score. band picks the colour and the share image: ready, almost or not.
export function verdict(results) {
  const s = score(results); const c = counts(results); const b = blockers(results);
  const things = (n) => `${n} thing${n === 1 ? "" : "s"}`;
  if (b.length) return { band: "not", text: `Not ready: ${b[0]}` };
  if (!c.FAIL && s >= 90) return { band: "ready", text: "Ready to share" };
  if (c.FAIL <= 3 && s >= 70) return { band: "almost", text: c.FAIL ? `Almost ready: fix ${things(c.FAIL)} first` : `Almost ready: ${things(c.WARN)} to improve` };
  return { band: "not", text: c.FAIL ? `Not ready: fix ${things(c.FAIL)} first` : `Not ready: ${things(c.WARN)} to improve` };
}

export function formatText(report, { color = false } = {}) {
  const paint = { PASS: "32", WARN: "33", FAIL: "31", SKIP: "90" };
  const tint = (s, status) => (color ? `\u001b[${paint[status]}m${s}\u001b[0m` : s);
  const c = counts(report.results);
  const width = Math.max(...report.results.map((x) => x.check.length));
  const lines = [
    `Site launch check: ${report.finalUrl}${report.finalUrl !== report.url ? `  (from ${report.url})` : ""}  ${report.date}`,
    `PASS ${c.PASS}  WARN ${c.WARN}  FAIL ${c.FAIL}${c.SKIP ? `  SKIP ${c.SKIP}` : ""}  SCORE ${score(report.results)}/100  ${verdict(report.results).text}`,
    "",
  ];
  for (const x of report.results) {
    lines.push(`${String(x.n).padStart(2)}  ${tint(x.status.padEnd(4), x.status)}  ${x.check.padEnd(width)}  ${x.detail}`);
    if (x.status === "WARN" || x.status === "FAIL") {
      for (const it of x.items) if (it !== x.detail) lines.push(`${" ".repeat(width + 12)}- ${it}`);
    }
  }
  return lines.join("\n");
}

// What changed since an earlier report on the same address: shown as "since your last check".
// A report whose home page did not load (often a firewall page, before those were refused) is no baseline.
export function previousOf(row) {
  if (!row) return null;
  if (row.report.results.find((x) => x.n === 2)?.status === "FAIL") return null;
  const statuses = Object.fromEntries(row.report.results.map((x) => [x.n, x.status]));
  return { id: row.id, checkedAt: new Date(row.created_at).toISOString(), score: score(row.report.results), statuses };
}
