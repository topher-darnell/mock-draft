// Big Head GM XP: your own big-headed GM that levels up as you use the site.
// Loaded on every page, right before the GoatCounter tag. Everything the site already counts
// (games finished, mocks drafted, votes, shares) also earns XP here. Saved on this device only.
(function () {
  "use strict";
  // Friends and online franchise are being tried out: the tab and the game card only show on phones that opened the link (friends.js sets this)
  try { if (localStorage.getItem("bhg-friends-on")) document.documentElement.classList.add("friends-on"); } catch (e) { /* private mode */ }
  if (window.BHGXP) return;
  const KEY = "bhg-xp";
  const ROOT = (document.currentScript && document.currentScript.src || "").replace(/xp\.js.*$/, "");

  // ---------- what earns XP: [pattern, xp, times a day, label] (first match wins) ----------
  const RULES = [
    [/^(goatle|fantasle|prospectle)-daily-win$/, 60, 1, "Solved today's puzzle"],
    [/^(goatle|fantasle|prospectle)-daily-loss$/, 20, 1, "Played today's puzzle"],
    [/^(goatle|fantasle|prospectle)-\w+-win$/, 20, 5, "Puzzle solved"],
    [/^(goatle|fantasle|prospectle)-\w+-loss$/, 5, 5, "Puzzle played"],
    [/^17-0-\w+-17$/, 100, 1, "PERFECT 17-0 season"],
    [/^17-0-daily-\d+$/, 40, 1, "Played today's 17-0"],
    [/^17-0-\w+-\d+$/, 15, 5, "Played 17-0"],
    [/^blitz-daily-done$/, 40, 1, "Played today's Blitz"],
    [/^blitz-free-done$/, 15, 5, "Played Blitz"],
    [/^juke-done$/, 10, 5, "Juke run"],
    [/^finished-draft$/, 40, 3, "Finished a mock draft"],
    [/^trade-call(-up)?-accepted$/, 10, 3, "Made a draft-day trade"],
    [/^contest-entry$/, 150, 1, "Locked your contest mock"],
    [/^contest-update$/, 75, 1, "Updated your contest mock"],
    [/share|shared|saved-draft-picture/, 20, 3, "Shared"],
    [/^vote$/, 10, 8, "Voted: Who ya got?"],
    [/^fantasy-draft-done$/, 30, 2, "Finished a fantasy draft"],
    [/^(trade-analyzer|start-sit)-add$/, 3, 5, "Used a fantasy tool"],
    [/^my-team-add/, 5, 5, "Added a player to My Team"],
    [/^career-season-sb$/, 60, 3, "Career: won the Super Bowl"],
    [/^career-season$/, 30, 5, "Career: finished a season"],
    [/^career-retire$/, 50, 2, "Career: retired"],
    [/^college-heisman$/, 80, 2, "College Career: won the Heisman"],
    [/^college-season$/, 30, 5, "College Career: finished a season"],
    [/^process-title$/, 80, 3, "The Process: national title"],
    [/^process-season$/, 30, 5, "The Process: finished a season"],
    [/^franchise-season-sb$/, 60, 3, "Franchise: won the Super Bowl"],
    [/^franchise-season$/, 25, 5, "Franchise: finished a season"],
  ];

  // ---------- levels: level L to L+1 takes 100 + 50(L-1) XP ----------
  const need = (L) => 100 + 50 * (L - 1);
  function levelOf(xp) {
    let L = 1, left = xp;
    while (left >= need(L)) { left -= need(L); L++; }
    return { level: L, into: left, next: need(L) };
  }

  // ---------- your GM: slots, options, and what unlocks them ----------
  // every part comes from avatar.js (the same drawn character as the 32 GMs); clothes, shoes and hats take your colors
  // pages without avatar.js in their footer: load it now (it must be here before the closet is built)
  if (!window.BHGAV && typeof XMLHttpRequest !== "undefined") {
    try { const r = new XMLHttpRequest(); r.open("GET", ROOT + "avatar.js?v=2", false); r.send(); if (r.status === 200) (0, eval)(r.responseText + "\n//# sourceURL=" + ROOT + "avatar.js"); } catch (e) { /* no avatar */ }
  }
  const AV = window.BHGAV || null;
  const SLOT_DEF = [["skin", "Skin"], ["face", "Face"], ["hair", "Hair"], ["beard", "Beard"], ["extra", "Extras"], ["glasses", "Glasses"],
    ["hat", "Hats"], ["outfit", "Outfit"], ["shoes", "Shoes"], ["col", "Colors"]];
  const SLOTS = SLOT_DEF.map(([id, name]) => ({ id, name, opts: (AV ? AV.opts(id) : [{ n: "Default" }]).map((o, i) => {
    const x = { n: o.n, v: i }; if (o.lv) x.lv = o.lv; if (o.c) x.c = o.c; if (o.c2) x.c2 = o.c2; return x; }) }));
  SLOTS.push({ id: "bg", name: "Background", opts: [{ n: "Night", v: "night" }, { n: "Slate", v: "slate" }, { n: "Orange", v: "orange" }, { n: "Field", v: "field", lv: 6 }, { n: "Stadium lights", v: "lights", streak: 7 }, { n: "On fire", v: "fire", streak: 14 }, { n: "Confetti", v: "confetti", lv: 22 }, { n: "Lightning", v: "bolt", streak: 30 }, { n: "Solid gold", v: "goldbg", lv: 50 }] });
  // the closet: items with a level cost coins (rarer = pricier); streak items are earned, not bought
  const TIER = (lv) => (lv <= 4 ? ["Common", 250] : lv <= 10 ? ["Rare", 750] : lv <= 20 ? ["Epic", 2000] : ["Legendary", 5000]);
  // everyone starts with 2 of each style (plus "None"/bald) and every skin tone; the rest is bought with coins
  const FREE = { face: [0, 1], hair: [0, 1, 2], beard: [0, 1, 2], extra: [0, 1, 2], glasses: [0, 1, 2], hat: [0, 1, 2], outfit: [0, 1], shoes: [0, 1], col: [0, 33], bg: [0, 1] };
  for (const sl of SLOTS) if (FREE[sl.id]) sl.opts.forEach((o, i) => { if (FREE[sl.id].includes(i)) delete o.lv; else if (!o.lv && !o.streak) o.lv = 1; });
  for (const sl of SLOTS) for (const o of sl.opts) if (o.lv) { const [t, c] = TIER(o.lv); o.tier = t; o.price = c; }
  const DEFAULT = [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0];    // skin, face, hair, beard, extras, glasses, hat, outfit, shoes, colors, background
  // the closet before the new art: what each item cost, so it can be paid back in coins
  const OLD_LV = { top: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 4, 7, 9, 14], eyes: [0, 0, 0, 0, 5, 5], mouth: [0, 0, 0, 0, 6, 0],
    beard: [0, 0, 6, 10, 15, 20], glasses: [0, 0, 2, 11, 18], outfit: [0, 0, 0, 0, 8, 12, 13, 16] };
  const lookObj = (look) => { const o = {}; SLOT_DEF.forEach(([id], i) => { o[id] = +look[i] || 0; }); return o; };

  // ---------- saved profile ----------
  function load() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
    if (!p || typeof p !== "object") p = {};
    p.xp = +p.xp || 0;
    if (p.lookV !== 3) p.__old = p.look;
    p.look = Array.isArray(p.look) && p.look.length === SLOTS.length ? p.look : DEFAULT.slice();
    p.owned = p.owned && typeof p.owned === "object" ? p.owned : {};
    p.coins = +p.coins || 0;
    if (p.lookV !== 3) {            // the new GM art: keep skin and background, pay back every old closet item in coins
      const old = Array.isArray(p.__old) ? p.__old : [];
      let back = 0;
      for (const id in OLD_LV) for (const i of (p.owned[id] || [])) { const lv = OLD_LV[id][i]; if (lv) back += TIER(lv)[1]; }
      p.owned = { bg: p.owned.bg || [] };
      p.look = DEFAULT.slice();
      if (old.length === 9) { p.look[0] = [0, 2, 3, 5, 6, 7][+old[0] || 0]; p.look[10] = +old[8] || 0; }
      if (p.lookV === 2) p.walletV = p.walletV || 0;
      p.coins += back; p.refund = back; p.lookV = 3;
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private window */ }
    }
    if (p.freeV !== 2 && p.lookV === 3) {          // everyone buys everything except the starter items: clear the closet, swap anything locked for a free pick
      const keep = p.team ? { col: [p.team] } : {};     // the team colors picked when you made your GM stay yours
      p.owned = keep;
      SLOTS.forEach((sl, i) => {
        const j = +p.look[i] || 0, o = sl.opts[j];
        if (o && (o.price || o.streak) && !(keep[sl.id] || []).includes(j) && !(o.streak && (p.streak || {}).best >= o.streak)) p.look[i] = DEFAULT[i];
      });
      p.freeV = 2;
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private window */ }
    }
    if (p.walletV !== 1) {          // the coin wallet starts: half your XP as coins, bring in Juke footballs
      p.coins += Math.floor(p.xp / 2);
      try {
        const j = JSON.parse(localStorage.getItem("bhg-juke-save"));
        if (j && j.coins > 0) { p.coins += Math.floor(j.coins); j.coins = 0; localStorage.setItem("bhg-juke-save", JSON.stringify(j)); }
      } catch (e) { /* no Juke save */ }
      p.walletV = 1;
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private window */ }
    }
    p.streak = p.streak || { n: 0, best: 0, last: "" };
    p.today = p.today || { day: "", n: {} };
    p.log = Array.isArray(p.log) ? p.log : [];
    delete p.__old;
    return p;
  }
  function save(p) {
    p.t = Date.now();                              // newest copy wins when your account syncs
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
    try { window.BHGACCT && BHGACCT.queue(); } catch (e) { /* ignore */ }
  }
  const dayKey = (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  function owns(slot, i, p) { p = p || load(); return (p.owned[slot] || []).includes(i); }
  function unlocked(opt, p) {
    p = p || load();
    if (opt.streak) return (p.streak.best || 0) >= opt.streak;
    if (opt.price) {
      const sl = SLOTS.find((x) => x.opts.includes(opt)), i = sl.opts.indexOf(opt);
      return owns(sl.id, i, p);
    }
    return true;
  }
  const needText = (o) => o.streak ? `${o.streak}-day streak` : o.price ? `${o.price.toLocaleString()} coins` : "";
  // ---------- coins: one wallet for every game ----------
  function coins() { return load().coins; }
  function setCoins(n) { const p = load(); p.coins = Math.max(0, Math.round(n)); save(p); chip(); }
  function addCoins(n, label, quiet) {
    if (!(n > 0)) return;
    const p = load(); p.coins += Math.round(n); save(p);
    if (!quiet) coinToast(n, label);
    chip();
  }
  // bought coins (store.js): total = every coin this buyer id has ever bought. Adds what this wallet hasn't had; a refund takes it back.
  function credit(id, total) {
    const p = load(); p.paid = p.paid || {};
    const d = Math.round(total) - (p.paid[id] || 0);
    if (!d) return 0;
    p.coins = Math.max(0, p.coins + d); p.paid[id] = Math.round(total); save(p); chip();
    if (d > 0) coinToast(d, "Coins bought");
    return d;
  }
  function buy(slot, i) {
    const p = load(), sl = SLOTS.find((x) => x.id === slot), o = sl && sl.opts[i];
    if (!o || !o.price || owns(slot, i, p) || p.coins < o.price) return false;
    p.coins -= o.price;
    (p.owned[slot] = p.owned[slot] || []).push(i);
    save(p); chip();
    return true;
  }
  function unlocksAt(level) {                 // what you get at exactly this level
    const out = [];
    for (const s of SLOTS) for (const o of s.opts) if (o.lv === level) out.push(o.n);
    return out;
  }

  // ---------- earning ----------
  function add(p, xp, label) {
    const before = levelOf(p.xp).level;
    p.xp += xp;
    p.coins = (+p.coins || 0) + xp;
    p.log.unshift({ t: Date.now(), xp, label });
    p.log = p.log.slice(0, 25);
    const after = levelOf(p.xp).level;
    const got = [];
    for (let L = before + 1; L <= after; L++) { p.coins += 100 * L; got.push(`${(100 * L).toLocaleString()} bonus coins`); }
    return { before, after, got };
  }
  function roll(p) {                           // a new day: reset today's caps
    const d = dayKey();
    if (p.today.day !== d) p.today = { day: d, n: {} };
  }
  function earn(path) {
    if (!path || typeof path !== "string" || path[0] === "/") return;
    const r = RULES.find((x) => x[0].test(path));
    if (!r) return;
    const p = load();
    roll(p);
    const k = r[3];
    if ((p.today.n[k] || 0) >= r[2]) return;
    p.today.n[k] = (p.today.n[k] || 0) + 1;
    const res = add(p, r[1], r[3]);
    save(p);
    toast(r[1], r[3], res);
  }
  function visit() {                            // first visit of the day: streak + daily XP
    const p = load();
    roll(p);
    const d = dayKey();
    if (p.streak.last === d) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    p.streak.n = p.streak.last === dayKey(y) ? p.streak.n + 1 : 1;
    p.streak.best = Math.max(p.streak.best || 0, p.streak.n);
    p.streak.last = d;
    const xp = 10 + 5 * Math.min(p.streak.n - 1, 10);
    const label = p.streak.n > 1 ? `🔥 ${p.streak.n}-day streak` : "Daily check-in";
    const res = add(p, xp, label);
    save(p);
    setTimeout(() => toast(xp, label, res), 1200);
  }

  // ---------- the "+40 XP" pop-up ----------
  let toastBox = null, toastTimer = null;
  function toast(xp, label, res) {
    if (!document.body) return;
    const p = load(), lv = levelOf(p.xp);
    if (!toastBox) {
      toastBox = document.createElement("a");
      toastBox.className = "xp-toast";
      toastBox.href = ROOT + "my-gm.html";
      document.body.appendChild(toastBox);
    }
    const up = res && res.after > res.before;
    toastBox.classList.toggle("lvl", !!up);
    toastBox.innerHTML = `<span class="xp-toast-av">${svg(p.look, 44)}</span><span class="xp-toast-t">` +
      (up ? `<b>LEVEL ${res.after}!</b><span>${res.got.length ? "+" + res.got.join(", +") : "Your GM leveled up"}</span>`
          : `<b>+${xp} XP · +${xp} <i class="coin" aria-hidden="true"></i></b><span>${esc(label)}</span>`) +
      `<i><u style="width:${Math.round(100 * lv.into / lv.next)}%"></u></i></span>`;
    toastBox.classList.remove("show");
    void toastBox.offsetWidth;
    toastBox.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.classList.remove("show"), up ? 4200 : 2600);
    chip();
    try { const C = window.Capacitor && Capacitor.Plugins; up && C && C.Haptics && C.Haptics.notification({ type: "SUCCESS" }); } catch (e) { /* ignore */ }
  }
  function coinToast(n, label) {
    if (!document.body) return;
    const p = load();
    if (!toastBox) { toastBox = document.createElement("a"); toastBox.className = "xp-toast"; toastBox.href = ROOT + "my-gm.html"; document.body.appendChild(toastBox); }
    toastBox.classList.remove("lvl");
    toastBox.innerHTML = `<span class="xp-toast-av">${svg(p.look, 44)}</span><span class="xp-toast-t"><b>+${Math.round(n).toLocaleString()} <i class="coin" aria-hidden="true"></i></b><span>${esc(label || "Coins")} · ${p.coins.toLocaleString()} total</span></span>`;
    toastBox.classList.remove("show"); void toastBox.offsetWidth; toastBox.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.classList.remove("show"), 2600);
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- the little GM in the header ----------
  function chip() {
    const row = document.querySelector(".site-header .header-row");
    if (!row) return;
    let a = row.querySelector(".xp-chip");
    if (!a) {
      a = document.createElement("a");
      a.className = "xp-chip";
      a.href = ROOT + "my-gm.html";
      a.setAttribute("aria-label", "My GM");
      const cta = row.lastElementChild;
      if (cta && cta !== row.firstElementChild) row.insertBefore(a, cta); else row.appendChild(a);
    }
    // your coins, right beside your GM
    let c = row.querySelector(".xp-coins");
    if (!c) {
      c = document.createElement("a");
      c.className = "xp-coins";
      c.href = ROOT + "shop.html";
      row.insertBefore(c, a);
    }
    const p = load(), n = p.coins || 0;
    const short = n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M" : n >= 1e5 ? Math.round(n / 1e3) + "K" : n.toLocaleString();
    c.innerHTML = `<i class="coin" aria-hidden="true"></i><b>${short}</b>`;
    c.setAttribute("aria-label", `${n.toLocaleString()} coins`);
    const was = c.dataset.n;
    if (c.dataset.n && n > +c.dataset.n) { c.classList.remove("earned"); void c.offsetWidth; c.classList.add("earned"); }   // a little bounce when you earn
    c.dataset.n = n;
    if (was != null && +was !== n) document.dispatchEvent(new CustomEvent("bhg-coins"));
    a.innerHTML = `${svg(p.look, 38)}<b>${levelOf(p.xp).level}</b>`;
    if (AV && AV.ready() && !chipCache(p.look)) {
      try { localStorage.setItem(CHIP_KEY, JSON.stringify({ code: p.look.join("."), url: AV.render(lookObj(p.look), { head: true, scale: 0.26 }) })); } catch (e) { /* full */ }
    }
  }

  // ---------- drawing the GM (avatar.js) ----------
  // the little head in the header is saved as a picture, so most pages never load the parts sheet
  const CHIP_KEY = "bhg-av-chip";
  function pick(slot, i) { const s = SLOTS.find((x) => x.id === slot); return s.opts[i] || s.opts[0]; }
  function chipCache(look) { try { const c = JSON.parse(localStorage.getItem(CHIP_KEY)); if (c && c.code === look.join(".")) return c.url; } catch (e) { /* none */ } return null; }
  function fillWaiting() {
    for (const el of document.querySelectorAll(".bhg-av[data-av]")) {
      const look = el.dataset.av.split(".").map(Number);
      el.outerHTML = svg(look, +el.dataset.size, el.dataset.nobg === "1", el.dataset.full === "1");
    }
    const p = load();
    if (AV && AV.ready() && !chipCache(p.look)) {
      try { localStorage.setItem(CHIP_KEY, JSON.stringify({ code: p.look.join("."), url: AV.render(lookObj(p.look), { head: true, scale: 0.26 }) })); } catch (e) { /* full */ }
    }
  }
  function lookURL(look, size, full) {
    if (!AV) return null;
    if (!AV.ready()) return !full && size <= 64 ? chipCache(look) : null;
    const scale = Math.min(1.3, Math.max(0.2, Math.ceil((size * 2.2) / (full ? 425 : 374) * 10) / 10));
    return AV.render(lookObj(look), { head: !full, scale });
  }
  // the GM as HTML: background + picture. full = the whole body (taller), otherwise a square head and shoulders.
  function svg(look, size, noBg, full) {
    look = look && look.length === SLOTS.length ? look : DEFAULT;
    const w = size, h = Math.round(full ? size * 1.44 : size);
    const bg = noBg ? "" : `<svg class="bhg-av-bg" viewBox="0 0 200 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${background(pick("bg", look[10]).v, "#D4AF37")}</svg>`;
    const box = `class="bhg-av${noBg ? " nobg" : ""}" style="width:${w}px;height:${h}px"`;
    const u = lookURL(look, size, full);
    if (!u) { if (AV) AV.load(fillWaiting); return `<span ${box} data-av="${look.join(".")}" data-size="${size}" data-nobg="${noBg ? 1 : 0}" data-full="${full ? 1 : 0}">${bg}</span>`; }
    return `<span ${box}>${bg}<img src="${u}" alt="" width="${w}" height="${h}"></span>`;
  }
  function background(v, gold) {
    switch (v) {
      case "slate": return `<rect width="200" height="220" fill="#2C3642"/>`;
      case "orange": return `<rect width="200" height="220" fill="#F2A93B"/><circle cx="100" cy="100" r="90" fill="#F7C46A"/>`;
      case "field": return `<rect width="200" height="220" fill="#2E7D3A"/>` + [30, 70, 110, 150, 190].map((y) => `<rect x="0" y="${y}" width="200" height="4" fill="#fff" opacity=".55"/>`).join("");
      case "lights": return `<rect width="200" height="220" fill="#0B1526"/><circle cx="20" cy="14" r="40" fill="#FFF6C9" opacity=".35"/><circle cx="180" cy="14" r="40" fill="#FFF6C9" opacity=".35"/><circle cx="20" cy="14" r="10" fill="#FFFBE6"/><circle cx="180" cy="14" r="10" fill="#FFFBE6"/>`;
      case "fire": return `<rect width="200" height="220" fill="#3A0E06"/><path d="M0 220 Q10 120 40 150 Q50 70 80 120 Q100 40 120 120 Q150 70 160 150 Q190 120 200 220 Z" fill="#F26B1D"/><path d="M20 220 Q40 160 60 180 Q80 120 100 170 Q120 120 140 180 Q160 160 180 220 Z" fill="#FFC23D"/>`;
      case "confetti": { let c = `<rect width="200" height="220" fill="#1C2340"/>`; const cols = ["#F2A93B", "#30D158", "#5FB3F9", "#F2876B", "#fff"]; for (let i = 0; i < 40; i++) c += `<rect x="${(i * 53) % 196}" y="${(i * 37) % 216}" width="7" height="4" fill="${cols[i % 5]}" transform="rotate(${(i * 47) % 180} ${(i * 53) % 196} ${(i * 37) % 216})"/>`; return c; }
      case "bolt": return `<rect width="200" height="220" fill="#2A1450"/><path d="M118 0 L70 96 L104 96 L80 220 L150 80 L112 80 L140 0 Z" fill="#C9A7FF" opacity=".55"/>`;
      case "goldbg": return `<rect width="200" height="220" fill="${gold}"/>`;
      default: return `<rect width="200" height="220" fill="#1A2B44"/>`;
    }
  }

  // ---------- hook into everything the site already counts ----------
  // the games call window.goatcounter.count({path}); we watch that, and keep the real counter working.
  const gc = window.goatcounter = window.goatcounter || {};
  let real = typeof gc.count === "function" ? gc.count : null;
  try {
    Object.defineProperty(gc, "count", {
      configurable: true, enumerable: true,
      get() { return function (vars) { try { if (vars && vars.event) earn(vars.path); } catch (e) { /* never break the page */ } if (real) return real.apply(this, arguments); }; },
      set(fn) { real = fn; },
    });
  } catch (e) { /* old browser: no XP from events */ }

  // shared looks (leaderboards): "3." + the look; older codes were older art, so they show the default GM
  const code = (look) => "3." + (look || load().look).join(".");
  const decode = (s) => {
    s = String(s || "");
    if (!s.startsWith("3.")) return DEFAULT.slice();
    const a = s.slice(2).split(".").map(Number);
    return a.length === SLOTS.length && a.every((n, i) => n >= 0 && n < SLOTS[i].opts.length) ? a : DEFAULT.slice();
  };
  window.BHGXP = { earn, load, save, levelOf, need, SLOTS, svg, lookObj, unlocked, needText, code, decode, RULES, ROOT, chip, toast, coins, setCoins, addCoins, credit, buy, owns };

  // accounts (account.js): loaded when you're signed in, or for the first-visit welcome
  const isNew = (() => { try { return !localStorage.getItem(KEY); } catch (e) { return false; } })();
  function accounts() {
    let signed = false;
    try { signed = !!localStorage.getItem("bhg-account"); } catch (e) { /* private window */ }
    const p = load();
    const greet = !p.onboarded && !navigator.webdriver && window.top === window.self && !/\/(privacy|support)\.html/.test(location.pathname);
    if (!signed && !greet) return;
    const s = document.createElement("script");
    s.src = ROOT + "account.js?v=6"; s.async = true;
    s.onload = () => {
      if (!greet || !window.BHGACCT) return;
      const go = () => {                             // wait for the app's intro to finish
        if (document.getElementById("bhg-intro") || document.documentElement.classList.contains("intro-pending")) return setTimeout(go, 400);
        if (!load().onboarded) BHGACCT.welcome(isNew);
      };
      setTimeout(go, isNew ? 600 : 1500);
    };
    document.head.appendChild(s);
  }
  // the Home tab opens whichever of Draft, Fantasy or News you used last
  const FRONT = { "": "", "index.html": "", "draft.html": "", "fantasy.html": "fantasy.html", "news.html": "news.html" };
  function homeTab() {
    try {
      const here = location.href.split(/[?#]/)[0].replace(ROOT, "");
      if (here in FRONT && !document.documentElement.classList.contains("intro-pending")) localStorage.setItem("bhg-home", FRONT[here]);
      const last = localStorage.getItem("bhg-home"), a = document.querySelector(".gd-tabs .t-home");
      if (a && (last === "fantasy.html" || last === "news.html")) a.href = ROOT + last;
    } catch (e) { /* private window: Home stays Draft */ }
  }
  function boot() { chip(); visit(); accounts(); homeTab(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
