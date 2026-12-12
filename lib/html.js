// A tiny HTML tokenizer: enough to read start tags, their attributes, and the text of
// <title>, <script> and <style>. It skips comments, doctype and end tags, and it does not
// build a tree. That is all a launch check needs, with no dependencies.

const RAW_TEXT = new Set(["script", "style", "title", "textarea"]);
// The named entities real titles and descriptions use (dashes, quotes, symbols, accented letters).
const NAMED = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ensp: " ", emsp: " ", thinsp: " ",
  mdash: "\u2014", ndash: "\u2013", minus: "\u2212", hyphen: "-",
  lsquo: "\u2018", rsquo: "\u2019", sbquo: "\u201a", ldquo: "\u201c", rdquo: "\u201d", bdquo: "\u201e", laquo: "\u00ab", raquo: "\u00bb", lsaquo: "\u2039", rsaquo: "\u203a",
  hellip: "\u2026", middot: "\u00b7", bull: "\u2022", copy: "\u00a9", reg: "\u00ae", trade: "\u2122", deg: "\u00b0", times: "\u00d7", divide: "\u00f7",
  euro: "\u20ac", pound: "\u00a3", yen: "\u00a5", cent: "\u00a2", sect: "\u00a7", para: "\u00b6", dagger: "\u2020", rarr: "\u2192", larr: "\u2190", check: "\u2713",
  frac12: "\u00bd", frac14: "\u00bc", frac34: "\u00be", sup2: "\u00b2", iexcl: "\u00a1", iquest: "\u00bf", star: "\u2606", hearts: "\u2665",
  aacute: "\u00e1", agrave: "\u00e0", acirc: "\u00e2", auml: "\u00e4", atilde: "\u00e3", aring: "\u00e5", aelig: "\u00e6", ccedil: "\u00e7",
  eacute: "\u00e9", egrave: "\u00e8", ecirc: "\u00ea", euml: "\u00eb", iacute: "\u00ed", igrave: "\u00ec", icirc: "\u00ee", iuml: "\u00ef",
  ntilde: "\u00f1", oacute: "\u00f3", ograve: "\u00f2", ocirc: "\u00f4", ouml: "\u00f6", otilde: "\u00f5", oslash: "\u00f8", szlig: "\u00df",
  uacute: "\u00fa", ugrave: "\u00f9", ucirc: "\u00fb", uuml: "\u00fc", yacute: "\u00fd", yuml: "\u00ff",
  Aacute: "\u00c1", Agrave: "\u00c0", Auml: "\u00c4", Eacute: "\u00c9", Egrave: "\u00c8", Ouml: "\u00d6", Uuml: "\u00dc", Ccedil: "\u00c7", Ntilde: "\u00d1",
};

export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  });
}

const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";

// Returns [{ name, attrs: { lowercased name: decoded value }, text? }] in document order.
export function tokenize(html) {
  const src = String(html ?? "");
  const lower = src.toLowerCase();
  const tags = [];
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf("<", i);
    if (lt === -1) break;
    if (src.startsWith("<!--", lt)) {
      const end = src.indexOf("-->", lt + 4);
      i = end === -1 ? src.length : end + 3;
      continue;
    }
    const next = src[lt + 1];
    if (next === "!" || next === "?" || next === "/") {
      const end = src.indexOf(">", lt);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    const m = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(src.slice(lt + 1, lt + 65));
    if (!m) { i = lt + 1; continue; }
    const name = m[0].toLowerCase();
    const attrs = {};
    let j = lt + 1 + m[0].length;
    while (j < src.length) {
      while (j < src.length && (isSpace(src[j]) || src[j] === "/")) j++;
      if (j >= src.length || src[j] === ">") break;
      let k = j;
      while (k < src.length && !isSpace(src[k]) && src[k] !== "/" && src[k] !== ">" && src[k] !== "=") k++;
      const attrName = src.slice(j, k).toLowerCase();
      j = k;
      while (j < src.length && isSpace(src[j])) j++;
      let value = "";
      if (src[j] === "=") {
        j++;
        while (j < src.length && isSpace(src[j])) j++;
        const q = src[j];
        if (q === '"' || q === "'") {
          const close = src.indexOf(q, j + 1);
          const end = close === -1 ? src.length : close;
          value = src.slice(j + 1, end);
          j = end + 1;
        } else {
          let e = j;
          while (e < src.length && !isSpace(src[e]) && src[e] !== ">") e++;
          value = src.slice(j, e);
          j = e;
        }
      }
      if (attrName && !(attrName in attrs)) attrs[attrName] = decodeEntities(value);
    }
    const tag = { name, attrs };
    tags.push(tag);
    i = j + 1;
    if (RAW_TEXT.has(name)) {
      const close = lower.indexOf(`</${name}`, i);
      const end = close === -1 ? src.length : close;
      tag.text = name === "title" || name === "textarea" ? decodeEntities(src.slice(i, end)) : src.slice(i, end);
      i = end;
    }
  }
  return tags;
}

// Convenience view over the tags for the checks.
export function parsePage(html) {
  const tags = tokenize(html);
  const all = (name) => tags.filter((t) => t.name === name);
  const first = (name) => tags.find((t) => t.name === name);
  const meta = (key) => {
    const k = key.toLowerCase();
    const t = tags.find((x) => x.name === "meta" && ((x.attrs.name || "").toLowerCase() === k || (x.attrs.property || "").toLowerCase() === k));
    return t ? (t.attrs.content ?? "").trim() : null;
  };
  const links = (rel) => all("link").filter((l) => (l.attrs.rel || "").toLowerCase().split(/\s+/).includes(rel));
  return {
    tags, all, first, meta, links,
    title: (first("title")?.text ?? "").replace(/\s+/g, " ").trim(),
    lang: first("html")?.attrs.lang ?? null,
  };
}
