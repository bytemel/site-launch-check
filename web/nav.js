// Header: the mobile menu and the logo that always lands at the top of the home page.
const btn = document.querySelector(".menu-btn");
const nav = document.getElementById("nav");
const bar = document.querySelector(".bar");

function setOpen(open) {
  btn.setAttribute("aria-expanded", String(open));
  btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  bar.classList.toggle("open", open);
  document.body.classList.toggle("menu-open", open);
}
btn.addEventListener("click", (e) => { e.stopPropagation(); setOpen(btn.getAttribute("aria-expanded") !== "true"); });
document.addEventListener("click", (e) => { if (bar.classList.contains("open") && !nav.contains(e.target)) setOpen(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && bar.classList.contains("open")) { setOpen(false); btn.focus(); } });
nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
window.addEventListener("popstate", () => setOpen(false));
matchMedia("(min-width: 760px)").addEventListener("change", () => setOpen(false));

// The logo goes home and starts at the very top; on the home page it scrolls back up.
document.querySelector("[data-home]").addEventListener("click", (e) => {
  if (location.pathname === "/") {
    e.preventDefault();
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    if (location.hash) history.replaceState(null, "", "/");
    document.dispatchEvent(new CustomEvent("home"));
  }
});

// Footer year, computed so it never goes stale.
for (const el of document.querySelectorAll("[data-year]")) el.textContent = new Date().getFullYear();
