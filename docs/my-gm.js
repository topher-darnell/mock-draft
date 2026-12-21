// My GM: build your big-headed GM, see your level, streak and how to earn XP (xp.js does the saving and drawing).
function myGM() {
  "use strict";
  const X = window.BHGXP;
  if (!X) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let slot = 0;
  const FULL = ["outfit", "shoes", "col"];      // these show the whole body
  const BY_RARITY = ["hair", "beard", "extra"];

  function top() {
    const p = X.load(), lv = X.levelOf(p.xp);
    $("mg-name").textContent = p.name ? p.name : "YOUR BIG HEAD GM";
    $("mg-av").innerHTML = X.svg(p.look, 200, false, true);
    $("mg-lv").textContent = `Level ${lv.level}`;
    $("mg-bar").style.width = `${Math.round(100 * lv.into / lv.next)}%`;
    $("mg-xp").textContent = `${lv.into} / ${lv.next} XP to level ${lv.level + 1} · ${p.xp.toLocaleString()} XP total`;
    $("mg-coins").innerHTML = `🪙 <b>${(p.coins || 0).toLocaleString()}</b> coins`;
    $("mg-streak").innerHTML = `🔥 <b>${p.streak.n || 0}</b>-day streak <span>· best ${p.streak.best || 0}</span>`;
    // the cheapest thing you can't buy yet
    const next = [];
    for (const s of X.SLOTS) for (const o of s.opts) if (!X.unlocked(o, p) && o.price) next.push(o);
    next.sort((a, b) => a.price - b.price);
    if (p.refund > 0 && !p.refundSeen) {          // first visit after the new art: say what happened to the old closet
      $("mg-next").innerHTML = `Your GM got the new look! Every item from the old closet was paid back: <b>+${p.refund.toLocaleString()} coins</b>.`;
      const q = X.load(); q.refundSeen = 1; X.save(q);
      return;
    }
    $("mg-next").innerHTML = next.length ? (p.coins >= next[0].price ? `You can buy <b>${esc(next[0].n)}</b> now (${next[0].price.toLocaleString()} coins)` : `Next: <b>${esc(next[0].n)}</b> for ${next[0].price.toLocaleString()} coins`) : "You own everything. Legend.";
  }

  function tabs() {
    $("mg-tabs").innerHTML = X.SLOTS.map((s, i) => `<button class="filter${i === slot ? " active" : ""}" data-slot="${i}">${esc(s.name)}</button>`).join("");
  }

  function options() {
    const p = X.load(), s = X.SLOTS[slot];
    // hair, beards and extras: free first, then Common, Rare, Epic, Legendary (cheapest first inside each)
    const list = s.opts.map((o, i) => [o, i]);
    if (BY_RARITY.includes(s.id)) list.sort((a, b) => (a[0].streak ? 1e9 : a[0].price || 0) - (b[0].streak ? 1e9 : b[0].price || 0) || a[1] - b[1]);
    $("mg-opts").innerHTML = list.map(([o, i]) => {
      const look = p.look.slice(); look[slot] = i;
      if (s.id === "hair") look[X.SLOTS.findIndex((x) => x.id === "hat")] = 0;     // show the hair, not the hat
      const open = X.unlocked(o, p), on = p.look[slot] === i;
      return `<button class="mg-opt${on ? " on" : ""}${open ? "" : " locked"}" data-opt="${i}" ${open || o.price ? "" : 'aria-disabled="true"'}${!open && o.price ? ` aria-label="Buy ${esc(o.n)} for ${o.price} coins"` : ""}>
        <span class="mg-prev${FULL.includes(s.id) ? " full" : ""}">${FULL.includes(s.id) ? X.svg(look, 62, true, true) : X.svg(look, 84, s.id !== "bg")}</span><b>${esc(o.n)}</b>${open ? (o.tier ? `<small class="mg-tier t-${o.tier.toLowerCase()}">${o.tier}</small>` : "") : o.price ? `<em class="mg-price${p.coins >= o.price ? " can" : ""}">🪙 ${o.price.toLocaleString()}</em><small class="mg-tier t-${o.tier.toLowerCase()}">${o.tier}</small>` : `<em>🔒 ${esc(X.needText(o))}</em>`}</button>`;
    }).join("");
  }

  function how() {
    const seen = new Set();
    const rows = [["Visit every day", "10 XP + 5 per streak day (up to +50)"], ["Juke", "Every football you grab is a coin"], ["Level up", "100 coins × your new level"]];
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
      if (!X.unlocked(o, p)) {
        const s = X.SLOTS[slot];
        if (o.price && X.buy(s.id, +b.dataset.opt)) {           // enough coins: buy it and wear it
          const q = X.load(); q.look[slot] = +b.dataset.opt; X.save(q); top(); options(); X.chip();
          try { window.BHG && BHG.countEvent("closet-buy", `Bought ${o.n}`); } catch (er) { /* ignore */ }
          return;
        }
        b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 400);
        if (o.price) $("mg-next").innerHTML = `You need <b>${(o.price - p.coins).toLocaleString()}</b> more coins for ${esc(o.n)}. Play a game to earn them.`;
        return;
      }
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
  window.BHGMyGM = { refresh() { top(); options(); how(); } };
  // the account box (account.js): sign up, sign in, sign out, delete
  if (!window.BHGACCT) { const sc = document.createElement("script"); sc.src = X.ROOT + "account.js?v=1"; document.head.appendChild(sc); }
  else BHGACCT.panel();
}
// xp.js loads after this file, so wait for the page
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", myGM); else myGM();
