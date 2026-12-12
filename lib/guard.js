// A fetch for running checks on a public server. It refuses anything that is not a public website:
// other schemes, odd ports, and hosts that resolve to private, loopback, link-local or cloud metadata
// addresses. Every redirect hop goes through it too, because http.js follows redirects by hand.
// The CLI does not use this: on your own machine, checking localhost is the point.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { connect } from "node:tls";

const BLOCKED_V4 = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
const v4 = (ip) => ip.split(".").reduce((n, p) => (n << 8) + Number(p), 0) >>> 0;

export function isPrivateAddress(ip) {
  if (isIP(ip) === 4) {
    const n = v4(ip);
    return BLOCKED_V4.some(([base, bits]) => (n >>> (32 - bits)) === (v4(base) >>> (32 - bits)));
  }
  const a = ip.toLowerCase();
  if (a.startsWith("::ffff:")) return isPrivateAddress(a.slice(7)); // IPv4 mapped
  return a === "::" || a === "::1" || /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || /^ff/.test(a) || a.startsWith("64:ff9b:") || a.startsWith("2001:db8");
}

export class BlockedError extends Error {
  constructor(message, code = "BLOCKED") { super(message); this.code = code; }
}

export async function assertPublicUrl(raw, { resolve = lookup } = {}) {
  let url;
  try { url = new URL(raw); } catch { throw new BlockedError("not a valid URL"); }
  if (!/^https?:$/.test(url.protocol)) throw new BlockedError("only http and https");
  if (url.username || url.password) throw new BlockedError("no credentials in URLs");
  if (url.port && !["80", "443"].includes(url.port)) throw new BlockedError("only ports 80 and 443");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) throw new BlockedError("not a public host");
  const addresses = isIP(host) ? [{ address: host }] : await resolve(host, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new BlockedError("that host points to a private address");
  return url;
}

// Caps how many requests one run may make. A refused request has the code BUDGET, so the checks
// can say "not checked" instead of calling the URL broken.
export function withBudget(fetch, budget) {
  let used = 0;
  return (input, init) => {
    if (++used > budget) return Promise.reject(new BlockedError("request budget for one run used up", "BUDGET"));
    return fetch(input, init);
  };
}

// Wraps fetch with the guard and a budget on how many requests one run may make.
export function guardedFetch({ fetch = globalThis.fetch, resolve = lookup, budget = 200 } = {}) {
  return withBudget(async (input, init) => {
    await assertPublicUrl(typeof input === "string" ? input : input.url, { resolve });
    return fetch(input, init);
  }, budget);
}

// When the HTTPS certificate runs out. Reads the certificate only, never trusts it for anything.
// With guard on (the web version), the host is resolved and checked first and the socket goes to
// that checked address, so DNS cannot point it somewhere private between the check and the connect.
export async function certExpiry(hostname, { port = 443, guard = false, resolve = lookup, timeoutMs = 6000 } = {}) {
  let address = hostname;
  if (guard) {
    if (String(port) !== "443") throw new BlockedError("only port 443");
    const url = await assertPublicUrl(`https://${hostname}/`, { resolve });
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // IPv4 first: many servers have no IPv6 route, and a failed connect would silently skip the check.
    const list = isIP(host) ? [{ address: host }] : await resolve(host, { all: true, verbatim: true });
    address = (list.find((a) => isIP(a.address) === 4) || list[0]).address;
    if (isPrivateAddress(address)) throw new BlockedError("that host points to a private address");
  }
  return new Promise((done, fail) => {
    const socket = connect({ host: address, port: Number(port), servername: isIP(hostname) ? undefined : hostname, rejectUnauthorized: false, timeout: timeoutMs });
    const finish = (fn, v) => { socket.destroy(); fn(v); };
    socket.once("secureConnect", () => {
      const to = socket.getPeerCertificate()?.valid_to;
      to ? finish(done, new Date(to)) : finish(fail, new Error("no certificate"));
    });
    socket.once("timeout", () => finish(fail, new Error("timeout")));
    socket.once("error", (e) => finish(fail, e));
  });
}
