// My GM: build your big-headed GM, see your level, streak and how to earn XP (xp.js does the saving and drawing).
function myGM() {
  "use strict";
  const X = window.BHGXP;
  if (!X) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let slot = 0;

  function top() {
    const p = X.load(), lv = X.levelOf(p.xp);
    $("mg-av").innerHTML = X.svg(p.look, 200, false, true);
    $("mg-lv").textContent = `Level ${lv.level}`;
    $("mg-bar").style.width = `${Math.round(100 * lv.into / lv.next)}%`;
    $("mg-xp").textContent = `${lv.into} / ${lv.next} XP to level ${lv.level + 1} · ${p.xp.toLocaleString()} XP total`;
    $("mg-streak").innerHTML = `🔥 <b>${p.streak.n || 0}</b>-day streak <span>· best ${p.streak.best || 0}</span>`;
    // the next thing you'll unlock
    const next = [];
    for (const s of X.SLOTS) for (const o of s.opts) if (!X.unlocked(o, p) && o.lv) next.push(o);
    next.sort((a, b) => a.lv - b.lv);
    $("mg-next").innerHTML = next.length ? `Next unlock: <b>${esc(next[0].n)}</b> at level ${next[0].lv}` : "You've unlocked everything. Legend.";
  }

  function tabs() {
    $("mg-tabs").innerHTML = X.SLOTS.map((s, i) => `<button class="filter${i === slot ? " active" : ""}" data-slot="${i}">${esc(s.name)}</button>`).join("");
  }

  function options() {
    const p = X.load(), s = X.SLOTS[slot];
    $("mg-opts").innerHTML = s.opts.map((o, i) => {
      const look = p.look.slice(); look[slot] = i;
      const open = X.unlocked(o, p), on = p.look[slot] === i;
      return `<button class="mg-opt${on ? " on" : ""}${open ? "" : " locked"}" data-opt="${i}" ${open ? "" : 'aria-disabled="true"'}>
        <span class="mg-prev">${X.svg(look, 84, slot !== 8)}</span><b>${esc(o.n)}</b>${open ? "" : `<em>🔒 ${esc(X.needText(o))}</em>`}</button>`;
    }).join("");
  }

  function how() {
    const seen = new Set();
    const rows = [["Visit every day", "10 XP + 5 per streak day (up to +50)"]];
    for (const [, xp, n, label] of X.RULES) {
      if (seen.has(label)) continue;
      seen.add(label);
      rows.push([label, `${xp} XP${n > 1 ? ` · up to ${n}× a day` : " · once a day"}`]);
    }
    $("mg-how").innerHTML = rows.map(([a, b]) => `<li><span>${esc(a)}</span><b>${esc(b)}</b></li>`).join("");
    const p = X.load();
    $("mg-log").innerHTML = p.log.length ? p.log.slice(0, 12).map((l) => `<li><b>+${l.xp}</b> ${esc(l.label)} <span>${new Date(l.t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></li>`).join("")
      : "<li>Nothing yet. Play today's GOATle or run a mock draft to start earning.</li>";
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.slot) { slot = +b.dataset.slot; tabs(); options(); return; }
    if (b.dataset.opt) {
      const p = X.load(), o = X.SLOTS[slot].opts[+b.dataset.opt];
      if (!X.unlocked(o, p)) { b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 400); return; }
      p.look[slot] = +b.dataset.opt;
      X.save(p); top(); options(); X.chip();
      return;
    }
    if (b.id === "mg-random") {
      const p = X.load();
      p.look = X.SLOTS.map((s, i) => { const ok = s.opts.map((o, j) => [o, j]).filter(([o]) => X.unlocked(o, p)); return ok[Math.floor(Math.random() * ok.length)][1]; });
      X.save(p); top(); options(); X.chip();
    }
  });

  top(); tabs(); options(); how();
}
// xp.js loads after this file, so wait for the page
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", myGM); else myGM();
