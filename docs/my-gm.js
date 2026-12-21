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

  const COIN = '<i class="coin" aria-hidden="true"></i>';
  function top() {
    const p = X.load(), lv = X.levelOf(p.xp);
    $("mg-name").textContent = p.name ? p.name : "YOUR BIG HEAD GM";
    $("mg-av").innerHTML = X.svg(p.look, 220, false, true);
    $("mg-lv").textContent = `Level ${lv.level}`;
    $("mg-lvb").textContent = lv.level;
    $("mg-bar").style.width = `${Math.round(100 * lv.into / lv.next)}%`;
    $("mg-xp").textContent = `${lv.into.toLocaleString()} / ${lv.next.toLocaleString()} XP to level ${lv.level + 1} · ${p.xp.toLocaleString()} XP total`;
    $("mg-coins").textContent = (p.coins || 0).toLocaleString();
    $("mg-streak").textContent = p.streak.n || 0;
    $("mg-best").textContent = `day streak · best ${p.streak.best || 0}`;
    if (p.refund > 0 && !p.refundSeen) {          // first visit after the new art: say what happened to the old closet
      $("mg-next").innerHTML = `<div class="mg-nx-t"><b>Your GM got the new look!</b><span>Every item from the old closet was paid back: ${COIN}<b>+${p.refund.toLocaleString()}</b></span></div>`;
      const q = X.load(); q.refundSeen = 1; X.save(q);
      return;
    }
    // the cheapest thing you can't buy yet, with a bar toward it
    const next = [];
    X.SLOTS.forEach((s, si) => s.opts.forEach((o, i) => { if (!X.unlocked(o, p) && o.price) next.push([o, si, i]); }));
    next.sort((a, b) => a[0].price - b[0].price);
    if (!next.length) { $("mg-next").innerHTML = `<div class="mg-nx-t"><b>You own everything.</b><span>Legend.</span></div>`; return; }
    const [o, si, i] = next[0], look = p.look.slice(); look[si] = i;
    if (X.SLOTS[si].id === "hair") look[X.SLOTS.findIndex((x) => x.id === "hat")] = 0;
    const can = p.coins >= o.price, pct = Math.min(100, Math.round(100 * p.coins / o.price));
    $("mg-next").innerHTML = `<span class="mg-nx-av">${X.svg(look, 56)}</span>
      <div class="mg-nx-t"><small>${can ? "Ready to unlock" : "Next unlock"}</small><b>${esc(o.n)} <em class="t-${o.tier.toLowerCase()}">${o.tier}</em></b>
        <div class="mg-nx-bar"><u style="width:${pct}%"></u></div>
        <span>${can ? `You have enough: ${COIN}${o.price.toLocaleString()}` : `${COIN}${(p.coins || 0).toLocaleString()} / ${o.price.toLocaleString()}`}</span></div>
      ${can ? `<button class="mg-nx-buy" data-buy="${si}.${i}">Buy</button>` : ""}`;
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
      const tier = o.tier ? o.tier.toLowerCase() : "free";
      return `<button class="mg-opt t-${tier}${on ? " on" : ""}${open ? "" : " locked"}" data-opt="${i}" ${open || o.price ? "" : 'aria-disabled="true"'}${!open && o.price ? ` aria-label="Buy ${esc(o.n)} for ${o.price} coins"` : ""}>
        <span class="mg-prev${FULL.includes(s.id) ? " full" : ""}">${FULL.includes(s.id) ? X.svg(look, 62, true, true) : X.svg(look, 84, s.id !== "bg")}</span><b>${esc(o.n)}</b>${open ? (o.tier ? `<small class="mg-tier t-${o.tier.toLowerCase()}">${o.tier}</small>` : "") : o.price ? `<em class="mg-price${p.coins >= o.price ? " can" : ""}">${COIN}${o.price.toLocaleString()}</em><small class="mg-tier t-${o.tier.toLowerCase()}">${o.tier}</small>` : `<em>🔒 ${esc(X.needText(o))}</em>`}</button>`;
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
    if (b.dataset.buy) {
      const [si, i] = b.dataset.buy.split(".").map(Number), o = X.SLOTS[si].opts[i];
      if (X.buy(X.SLOTS[si].id, i)) {
        const q = X.load(); q.look[si] = i; X.save(q); slot = si; top(); tabs(); options(); X.chip();
        try { window.BHG && BHG.countEvent("closet-buy", `Bought ${o.n}`); } catch (er) { /* ignore */ }
      }
      return;
    }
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
        if (o.price) $("mg-next").innerHTML = `<div class="mg-nx-t"><b>${esc(o.n)}</b><span>You need ${COIN}<b>${(o.price - p.coins).toLocaleString()}</b> more coins. Play a game to earn them.</span></div>`;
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
