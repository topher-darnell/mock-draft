// The Shop tab: today's picks and everything you can buy with coins, shown on your own GM. xp.js does the wallet and the closet.
(function () {
  "use strict";
  function main() {                                    // xp.js loads after this file
    const X = window.BHGXP, $ = (id) => document.getElementById(id);
    if (!X || !$("sh-grid")) return;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const COIN = '<i class="coin" aria-hidden="true"></i>', STEP = 12, FULL = ["outfit", "shoes", "col"];
    const slotAt = (id) => X.SLOTS.findIndex((s) => s.id === id);
    // every item with a price
    const items = [];
    X.SLOTS.forEach((s, si) => s.opts.forEach((o, i) => { if (o.price) items.push({ key: si + "." + i, s, si, o, i }); }));
    const chips = [["all", "All"]].concat(["hat", "hair", "outfit", "shoes", "glasses", "beard", "extra", "face", "col", "bg"]
      .map((id) => X.SLOTS[slotAt(id)]).filter((s) => s && s.opts.some((o) => o.price)).map((s) => [s.id, s.name]));
    let type = "all", shown = STEP;

    const wearing = (it, p) => p.look[it.si] === it.i;
    function lookWith(it, p) {
      const look = p.look.slice(); look[it.si] = it.i;
      if (it.s.id === "hair") look[slotAt("hat")] = 0;              // show the hair, not the hat
      return look;
    }
    const pic = (it, p, size) => FULL.includes(it.s.id) ? X.svg(lookWith(it, p), size, true, true) : X.svg(lookWith(it, p), size, it.s.id !== "bg");
    const price = (it, p) => wearing(it, p) ? "Wearing" : X.owns(it.s.id, it.i, p) ? "Owned" : COIN + it.o.price.toLocaleString();
    function card(it, p) {
      const t = it.o.tier, own = X.owns(it.s.id, it.i, p), can = own || p.coins >= it.o.price;
      return `<button class="sh-item t-${t.toLowerCase()}${own ? " own" : ""}" data-key="${it.key}" aria-label="${esc(it.o.n)}, ${esc(it.s.name)}, ${t}, ${own ? "owned" : it.o.price.toLocaleString() + " coins"}">
        <span class="sh-pic${FULL.includes(it.s.id) ? " full" : ""}">${pic(it, p, FULL.includes(it.s.id) ? 78 : 112)}</span>
        <b>${esc(it.o.n)}</b><small class="t-${t.toLowerCase()}">${t}</small><span class="sh-price${can ? " can" : ""}">${price(it, p)}</span></button>`;
    }

    // ---------- today's picks: one Rare, one Epic, one Legendary, the same for everyone, new at midnight ----------
    const now = new Date(), day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
    const daily = ["Rare", "Epic", "Legendary"].map((t, k) => {
      const list = items.filter((x) => x.o.tier === t && !["col", "bg", "face"].includes(x.s.id));
      if (!list.length) return null;
      const n = list.length; let step = 37 + 2 * k;
      const gcd = (a, b) => (b ? gcd(b, a % b) : a);
      while (gcd(step, n) !== 1) step++;                             // walks through every item before one repeats
      return list[(day * step + k * 11) % n];
    }).filter(Boolean);
    function left() {
      const d = new Date(), mid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), m = Math.ceil((mid - d) / 6e4);
      $("sh-left").textContent = "New in " + (m >= 60 ? Math.floor(m / 60) + "h" : m + "m");
    }

    function draw() {
      const p = X.load();
      $("sh-day").innerHTML = daily.map((it) => card(it, p)).join("");
      $("sh-chips").innerHTML = chips.map(([id, n]) => `<button class="${id === type ? "on" : ""}" aria-pressed="${id === type}" data-type="${id}">${esc(n)}</button>`).join("");
      // not owned first, cheapest first; "All" takes turns between the item types so it isn't 30 hats in a row
      const seen = {}, turn = {};
      const list = items.filter((it) => type === "all" || it.s.id === type);
      list.forEach((it) => { const k = it.s.id + it.o.price; seen[k] = (seen[k] || 0) + 1; turn[it.key] = seen[k]; });
      const rank = (it) => chips.findIndex((c) => c[0] === it.s.id);
      const own = (it) => (X.owns(it.s.id, it.i, p) ? 1 : 0);
      list.sort((a, b) => own(a) - own(b) || a.o.price - b.o.price || turn[a.key] - turn[b.key] || rank(a) - rank(b));
      $("sh-grid").innerHTML = list.slice(0, shown).map((it) => card(it, p)).join("");
      $("sh-more").hidden = list.length <= shown;
    }

    // ---------- the item sheet: see it on your GM, then buy or wear it ----------
    const sheet = $("sh-sheet");
    function open(it) {
      const p = X.load(), own = X.owns(it.s.id, it.i, p), need = it.o.price - p.coins, t = it.o.tier;
      const shop = $("cs") && !$("cs").hidden;
      const act = wearing(it, p) ? `<button class="start" disabled>Wearing it</button>`
        : own ? `<button class="start" data-do="wear">Wear it</button>`
        : need <= 0 ? `<button class="start" data-do="buy">Buy for ${COIN}${it.o.price.toLocaleString()}</button>`
        : `<p class="sh-need">You need ${COIN}<b>${need.toLocaleString()}</b> more. You have ${COIN}${p.coins.toLocaleString()}.</p><a class="start" href="games/">Play to earn coins</a>${shop ? '<button class="secondary" data-do="coins">Get coins</button>' : ""}`;
      sheet.dataset.key = it.key;
      sheet.innerHTML = `<button class="sh-x" data-do="close" aria-label="Close">✕</button><div class="sh-big">${X.svg(lookWith(it, p), 150, it.s.id !== "bg", true)}</div>
        <small class="t-${t.toLowerCase()}">${t} · ${esc(it.s.name)}</small><h2 id="sh-s-name">${esc(it.o.n)}</h2><div class="sh-act">${act}</div>`;
      if (!sheet.open) sheet.showModal();
    }
    const find = (key) => items.find((x) => x.key === key);
    sheet.addEventListener("click", (e) => {
      if (e.target === sheet) return sheet.close();
      const b = e.target.closest("[data-do]"); if (!b) return;
      const it = find(sheet.dataset.key), k = b.dataset.do;
      if (k === "close") return sheet.close();
      if (k === "coins") { sheet.close(); $("cs").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      if (k === "buy" && !X.buy(it.s.id, it.i)) return open(it);
      const p = X.load(); p.look = lookWith(it, p); X.save(p); X.chip();
      if (k === "buy") { try { window.BHG && BHG.countEvent("shop-buy", `Bought ${it.o.n}`); } catch (er) { /* ignore */ } }
      open(it); draw();
    });

    document.querySelector(".sh").addEventListener("click", (e) => {
      const c = e.target.closest("[data-type]"), i = e.target.closest(".sh-item");
      if (c) { type = c.dataset.type; shown = STEP; draw(); }
      else if (i) open(find(i.dataset.key));
      else if (e.target.id === "sh-more") { shown += STEP * 2; draw(); }
    });
    document.addEventListener("bhg-coins", draw);                    // coins bought or earned while this page is open
    document.addEventListener("bhg-account", draw);
    left(); setInterval(left, 6e4); draw();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main); else main();
})();
