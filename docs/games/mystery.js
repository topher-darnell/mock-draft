/*
  The mystery player in Fantasle and Prospectle: a Big Head character (same art as Career) who fills in as you guess.
    - team / school right  -> his uniform turns into their colors
    - number right         -> his jersey number shows up
    - the "big" stat right -> it floats above his head (PPG in Fantasle, big board rank in Prospectle)
    - everything else      -> tags beside him fill in
  BHGMystery.html(state) returns the markup; BHGMystery.ready(cb) runs cb once the art has loaded.
  state = { seed, colors: [primary, alt] | null, number: "7" | null, above: {label, value} | null,
            tags: [{label, value | null, fresh}], mood: "neutral" | "happy" | "sad", fresh: {uniform, number, above} }
*/
(function () {
  "use strict";
  const ART = { w: 200, h: 290, k: 2, cols: 8, img: null, cache: {}, waiting: [],
    base: { outfit: 0, hair: 8, hat: 17, beard: 23, glasses: 28 },
    skin: ["#fdce95", "#eab986", "#ca874c", "#9b5e34", "#583216", "#362419"] };
  const INK = "#161616";
  const SRC = (document.currentScript || {}).src;
  const JERSEY = 7;                                    // the football jersey outfit
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const hex = (h) => (h || "#888888").replace("#", "").match(/\w\w/g).map((x) => parseInt(x, 16));

  // the same look for the same player every time (a made-up face, it's no hint)
  function lookFor(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = (n) => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return Math.abs(h) % n; };
    return { skin: r(6), top: r(9), eyes: [0, 0, 1, 3, 4][r(5)], brows: r(5), beard: [0, 0, 0, 1, 2, 3][r(6)], glasses: 0 };
  }

  function drawFace(x, L, mood) {
    const skin = ART.skin[L.skin], lid = skin;
    const line = (w) => { x.lineWidth = w; x.strokeStyle = INK; x.lineCap = "round"; x.lineJoin = "round"; };
    const ell = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
    ell(100, 112, 66, 66); x.fillStyle = skin; x.fill(); line(2.4); x.stroke();
    const EY = 121, eyes = mood === "happy" ? 5 : mood === "shocked" ? 3 : L.eyes;
    const eye = (cx, sgn) => {
      const big = eyes === 3, rx = big ? 22 : 20.5, ry = big ? 25 : 23;
      if (eyes === 5) { line(3); x.beginPath(); x.moveTo(cx - 9 * sgn, EY - 8); x.lineTo(cx + 8 * sgn, EY); x.lineTo(cx - 9 * sgn, EY + 8); x.stroke(); return; }
      ell(cx, EY, rx, ry); x.fillStyle = "#fff"; x.fill();
      if (eyes === 1) { x.save(); ell(cx, EY, rx, ry); x.clip(); x.fillStyle = lid; x.fillRect(cx - rx - 2, EY - ry - 2, rx * 2 + 4, ry - 2); x.restore(); line(2.2); x.beginPath(); x.moveTo(cx - rx + 1, EY - 4); x.lineTo(cx + rx - 1, EY - 4); x.stroke(); }
      ell(cx, EY, rx, ry); line(2); x.stroke();
      ell(eyes === 4 ? cx + 7 : cx + 4 * sgn, eyes === 1 ? EY + 5 : EY + 1, 3.4, 3.4); x.fillStyle = INK; x.fill();
    };
    eye(79.5, 1); eye(120.5, -1);
    const by = 90, brows = mood === "sad" ? 4 : L.brows;
    const o = (sgn) => (v) => 100 - (100 - v) * sgn;
    for (const sgn of [1, -1]) {
      const p = o(sgn); x.beginPath();
      if (brows === 1) { line(5.5); x.moveTo(p(67), by - 6); x.lineTo(p(94), by + 4); }
      else if (brows === 2) { line(3.2); x.moveTo(p(67), by - 4); x.quadraticCurveTo(p(80), by - 15, p(93), by - 5); }
      else if (brows === 3) { line(7.5); x.moveTo(p(68), by + 1); x.quadraticCurveTo(p(80), by - 5, p(92), by); }
      else if (brows === 4) { line(4.4); x.moveTo(p(68), by + 2); x.lineTo(p(93), by - 4); }
      else { line(3.4); x.moveTo(p(66), by + 2); x.quadraticCurveTo(p(79), by - 6, p(93), by + 1); }
      x.stroke();
    }
    const my = 156; x.beginPath();
    if (mood === "happy") {
      x.moveTo(82, my - 5); x.lineTo(118, my - 5); x.quadraticCurveTo(116, my + 16, 100, my + 16); x.quadraticCurveTo(84, my + 16, 82, my - 5); x.closePath();
      x.fillStyle = INK; x.fill(); x.save(); x.clip(); x.fillStyle = "#fff"; x.fillRect(80, my - 6, 40, 6.5); x.fillStyle = "#e0565b"; ell(100, my + 15, 10, 6); x.fill(); x.restore();
    } else if (mood === "sad") { line(3.2); x.moveTo(86, my + 5); x.quadraticCurveTo(100, my - 7, 114, my + 5); x.stroke(); }
    else if (mood === "shocked") { ell(100, my + 2, 5.5, 7.5); x.fillStyle = INK; x.fill(); }
    else { line(3.2); x.moveTo(87, my); x.quadraticCurveTo(100, my + 4, 113, my); x.stroke(); }
  }

  // repaint the jersey: blue body -> team color, white stripes -> second color (gray until you get the team)
  function paintJersey(c, colors) {
    const x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const [c1, c2] = colors ? [hex(colors[0]), hex(colors[1])] : [[92, 101, 115], [150, 158, 170]];
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      const r = p[i], g = p[i + 1], b = p[i + 2];
      if (b > r + 22 && b > g + 6) {                         // the blue jersey
        const lum = (r + g + b) / 3 / 70;
        for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, c1[k] * Math.min(1.35, lum));
      } else if (r > 200 && g > 200 && b > 200) {             // white stripes and trim
        for (let k = 0; k < 3; k++) p[i + k] = c2[k];
      }
    }
    x.putImageData(d, 0, 0);
  }

  function picture(st) {
    if (!ART.img) return null;
    const L = lookFor(st.seed), key = JSON.stringify([st.seed, st.colors, st.number, st.mood]);
    if (ART.cache[key]) return ART.cache[key];
    const K = ART.k, W = ART.w * K, H = ART.h * K;
    const part = (x, j) => x.drawImage(ART.img, (j % ART.cols) * W, Math.floor(j / ART.cols) * H, W, H, 0, 0, W, H);
    const shirt = document.createElement("canvas"); shirt.width = W; shirt.height = H;
    part(shirt.getContext("2d"), ART.base.outfit + JERSEY); paintJersey(shirt, st.colors);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.drawImage(shirt, 0, 0);
    x.save(); x.scale(K, K);
    // the number on his chest
    const num = st.number != null && st.number !== "" ? String(st.number) : "?";
    const [c1, c2] = st.colors || ["#5c6573", "#cfd5dd"];
    x.font = `900 ${num.length > 1 ? 25 : 28}px Inter, "Arial Black", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 4; x.strokeStyle = st.colors ? c1 : "#3a4250"; x.lineJoin = "round";
    x.strokeText(num, 100, 214); x.fillStyle = st.colors ? c2 : "#d8dde4"; x.fillText(num, 100, 214);
    for (const [cx, cy, rr] of [[40, 208, 13.5], [163, 208, 13.5]]) { x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fillStyle = ART.skin[L.skin]; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke(); }
    drawFace(x, L, st.mood);
    x.restore();
    if (L.beard > 0) part(x, ART.base.beard + L.beard - 1);
    part(x, ART.base.hair + L.top);
    return (ART.cache[key] = c.toDataURL("image/png"));
  }

  function html(st) {
    const src = picture(st);
    const tags = (st.tags || []).map((t) => `<span class="my-tag${t.value != null ? " on" : ""}${t.fresh ? " pop" : ""}"><i>${esc(t.label)}</i><b>${t.value != null ? esc(t.value) : "?"}</b></span>`).join("");
    const ab = st.above;
    return `<div class="my-wrap${st.fresh && st.fresh.uniform ? " suit" : ""}">
      <div class="my-stage">
        ${ab ? `<div class="my-above${ab.value != null ? " on" : ""}${st.fresh && st.fresh.above ? " pop" : ""}"><b>${ab.value != null ? esc(ab.value) : "?"}</b><i>${esc(ab.label)}</i></div>` : ""}
        ${src ? `<img class="my-guy" src="${src}" alt="The mystery player" width="150" height="218">` : `<div class="my-guy my-wait"></div>`}
        ${st.fresh && st.fresh.number ? `<span class="my-flash">#${esc(st.number)}</span>` : ""}
      </div>
      <div class="my-tags">${tags}</div></div>`;
  }

  function ready(cb) {
    if (ART.img) { cb(); return; }
    ART.waiting.push(cb);
    if (ART.loading) return;
    ART.loading = true;
    const im = new Image();
    im.onload = () => { ART.img = im; const w = ART.waiting.splice(0); w.forEach((f) => f()); };
    im.src = new URL("career-art.webp?v=3", SRC || location.href).href;    // the art sits next to this file
  }
  window.BHGMystery = { html, ready, lookFor };
})();
