/*
  The mystery player in Fantasle and Prospectle: a Big Head character (avatar.js, the same art as the GMs and Career) who fills in as you guess.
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
  const AV = window.BHGAV;
  const ART = { cache: {} };
  const JERSEY = 24;                                   // the football jersey outfit (avatar.js)
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // the same look for the same player every time (a made-up face, it's no hint)
  function lookFor(seed) { return Object.assign(AV.seeded(seed), { outfit: JERSEY, hat: 0, glasses: 0, extra: 0, shoes: 3 }); }

  function picture(st) {
    if (!AV || !AV.ready()) return null;
    const key = JSON.stringify([st.seed, st.colors, st.number, st.mood]);
    if (ART.cache[key]) return ART.cache[key];
    const [c1, c2] = st.colors || ["#5c6573", "#cfd5dd"];
    const k = 0.9, S = 0.85 * k;
    const c = AV.render(Object.assign(lookFor(st.seed), { c1, c2 }), { mood: st.mood, raw: true, scale: k, box: [-68, 40, 437, 630] });
    const x = c.getContext("2d");
    // the number on his chest
    const num = st.number != null && st.number !== "" ? String(st.number) : "?";
    const cx = (150 + 68) * S, cy = (420 - 40) * S;
    x.font = `900 ${Math.round((num.length > 1 ? 62 : 72) * S)}px Inter, "Arial Black", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 9 * S; x.strokeStyle = st.colors ? c1 : "#3a4250"; x.lineJoin = "round";
    x.strokeText(num, cx, cy); x.fillStyle = st.colors ? c2 : "#d8dde4"; x.fillText(num, cx, cy);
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

  function ready(cb) { if (AV) AV.load(cb); }
  window.BHGMystery = { html, ready, lookFor };
})();
