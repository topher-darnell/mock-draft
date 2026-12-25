// Big Head GM: small touches that make the site feel like an app on phones.
// Pull down to refresh (in the iPhone app and the home-screen app), faster page opens, and a short
// fade between pages. Nothing here is needed for the site to work.
(function () {
  "use strict";
  const inApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())
    || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  if (inApp) document.documentElement.classList.add("in-app");

  // ---------- app intro: the Big Head GM pops up, then a crowd of all 32 GMs, then the logo (once per launch) ----------
  (function intro() {
    const root = document.documentElement;
    if (!root.classList.contains("intro-pending")) return;
    try { sessionStorage.setItem("bhg-intro", "1"); } catch (e) { /* private mode */ }
    const base = (document.querySelector('link[rel="manifest"]') || {}).href || "/manifest.json";
    const dir = base.replace(/manifest\.json.*$/, "");
    const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div");
    el.id = "bhg-intro";
    el.setAttribute("aria-hidden", "true");
    const W = window.innerWidth, H = window.innerHeight;
    // 4 rows of fans, smaller at the back; 32 GMs in all
    const rows = [9, 8, 8, 7];
    // the app's launch screen shows the GM 343px wide on a 2732px square, scaled to fill the screen:
    // start him at exactly that size and spot so the launch screen flows straight into the intro
    const heroW = Math.min(W * 0.46, 200), s0 = (Math.max(W, H) / 2732) * 343 / heroW;
    let fans = "", n = 0;
    rows.forEach((count, r) => {
      const h = Math.round(Math.min(H * (0.085 + r * 0.028), 150)), w = Math.round(h * 130 / 156);
      const bottom = Math.round(H * (0.25 - r * 0.075) - h * 0.1);
      for (let i = 0; i < count; i++, n++) {
        const idx = (n * 13) % 32;                 // mix the teams up
        const span = W + w * 0.6, x = Math.round(-w * 0.3 + (i + (r % 2 ? 0.5 : 0.25)) * span / count - w / 2);
        const d = Math.round(60 + r * 70 + Math.random() * 220);
        fans += `<span class="bi-fan" style="left:${x}px;bottom:${bottom}px;width:${w}px;height:${h}px;background-position:${((idx % 8) * 100 / 7).toFixed(3)}% ${(Math.floor(idx / 8) * 100 / 3).toFixed(3)}%;animation-delay:${d}ms,${d + 600}ms;z-index:${r + 1};filter:brightness(${0.55 + r * 0.15})"></span>`;
      }
    });
    el.innerHTML = `<div class="bi-glow"></div>${fans}
      <img class="bi-hero" src="${dir}icons/mascot-full.webp" alt="" width="220" height="284" style="--s0:${s0.toFixed(3)}">
      <div class="bi-word"><b>BIG HEAD <span>GM</span></b><em>Mock drafts · Fantasy · Games</em></div>`;
    document.body.appendChild(el);
    const done = () => {
      if (el.classList.contains("out")) return;
      // the app opens on the Home page you used last; the intro stays up until that page takes over
      let last = ""; try { last = localStorage.getItem("bhg-home") || ""; } catch (e) { /* private mode */ }
      if (/^(fantasy|news)\.html$/.test(last) && location.href.replace(/index\.html$/, "") === dir && !el.dataset.go) {
        el.dataset.go = "1"; location.replace(dir + last); setTimeout(done, 2500); return;
      }
      el.classList.add("out"); root.classList.remove("intro-pending");
      setTimeout(() => el.remove(), 420);
    };
    el.addEventListener("click", done);
    setTimeout(done, calm ? 700 : 2300);
  })();

  // ---------- open pages faster: start loading a page as soon as a finger touches its link ----------
  const fetched = new Set();
  function prefetch(e) {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.target === "_blank" || a.origin !== location.origin || a.hasAttribute("download")) return;
    const url = a.href.split("#")[0];
    if (url === location.href.split("#")[0] || fetched.has(url) || fetched.size > 30) return;
    fetched.add(url);
    const l = document.createElement("link");
    l.rel = "prefetch"; l.href = url;
    document.head.appendChild(l);
  }
  document.addEventListener("touchstart", prefetch, { passive: true, capture: true });
  document.addEventListener("mouseover", prefetch, { passive: true, capture: true });

  // ---------- pull down to refresh (the app has no reload button) ----------
  if (!inApp || !("ontouchstart" in window)) return;
  const PULL = 70, MAX = 110;
  let y0 = null, dy = 0, busy = false;
  const ring = document.createElement("div");
  ring.className = "ptr";
  ring.setAttribute("aria-hidden", "true");
  ring.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  document.body.appendChild(ring);

  // don't fight things that scroll or drag on their own (draft board, sheets, games)
  const busyArea = (t) => t.closest && t.closest("input, textarea, select, [data-no-ptr], .gm-shell, #draft-screen, .fd-board, .od-wrap, .mt-chips");
  const atTop = () => (window.scrollY || document.documentElement.scrollTop) <= 0;

  function show(d) {
    const k = Math.min(d, MAX);
    ring.style.transform = `translate(-50%, ${k - 50}px) rotate(${k * 3}deg)`;
    ring.style.opacity = Math.min(1, k / PULL);
    ring.classList.toggle("ready", k >= PULL);
  }
  function reset() {
    ring.classList.add("back");
    ring.style.transform = "translate(-50%, -50px)";
    ring.style.opacity = 0;
    setTimeout(() => ring.classList.remove("back", "ready"), 250);
  }
  document.addEventListener("touchstart", (e) => {
    if (busy || e.touches.length !== 1 || !atTop() || busyArea(e.target) || document.body.classList.contains("no-ptr")) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0;
  }, { passive: true });
  document.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    dy = (e.touches[0].clientY - y0) * 0.5;          // the ring moves at half the finger's speed
    if (dy <= 0 || !atTop()) { if (dy < 0) y0 = null; show(0); return; }
    show(dy);
  }, { passive: true });
  document.addEventListener("touchend", () => {
    if (y0 == null) return;
    y0 = null;
    if (dy >= PULL) {
      busy = true;
      ring.classList.add("spin");
      try { window.BHG && BHG.countEvent("pull-to-refresh", "Pulled to refresh"); } catch (e) { /* ignore */ }
      setTimeout(() => location.reload(), 250);
    } else reset();
  }, { passive: true });
})();
