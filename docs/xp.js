// Big Head GM XP: your own big-headed GM that levels up as you use the site.
// Loaded on every page, right before the GoatCounter tag. Everything the site already counts
// (games finished, mocks drafted, votes, shares) also earns XP here. Saved on this device only.
(function () {
  "use strict";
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
  // the same drawn parts as Career mode (games/career-art.webp): face drawn in code, hair, hats, beards, glasses, outfits from the sheet
  const SLOTS = [
    { id: "skin", name: "Skin", opts: [["Light", "#fdce95"], ["Peach", "#eab986"], ["Tan", "#ca874c"], ["Brown", "#9b5e34"], ["Deep", "#583216"], ["Dark", "#362419"]].map(([n, c]) => ({ n, c })) },
    { id: "top", name: "Hair & hats", opts: [
      { n: "Messy", v: ["hair", 0] }, { n: "Short curls", v: ["hair", 1] }, { n: "Wavy", v: ["hair", 2] }, { n: "Locs", v: ["hair", 3] },
      { n: "Flat top", v: ["hair", 4] }, { n: "Braids", v: ["hair", 5] }, { n: "Big curls", v: ["hair", 6] }, { n: "Low cut", v: ["hair", 7] },
      { n: "Spiky", v: ["hair", 8] }, { n: "Beanie", v: ["hat", 2] }, { n: "Ball cap", v: ["hat", 1], lv: 3 }, { n: "Backwards cap", v: ["hat", 0], lv: 4 },
      { n: "Headband", v: ["hat", 3], lv: 7 }, { n: "Durag", v: ["hat", 5], lv: 9 }, { n: "Cowboy hat", v: ["hat", 4], lv: 14 }] },
    { id: "eyes", name: "Eyes", opts: ["Normal", "Sleepy", "Tired", "Wide", "Side-eye", "Squint"].map((n, i) => ({ n, v: i, lv: i >= 4 ? 5 : 0 })) },
    { id: "brows", name: "Brows", opts: ["Soft", "Mad", "Raised", "Thick", "Worried"].map((n, i) => ({ n, v: i })) },
    { id: "mouth", name: "Mouth", opts: ["Flat", "Big smile", "Shocked", "Smile", "Gritted", "Frown"].map((n, i) => ({ n, v: i, lv: i === 4 ? 6 : 0 })) },
    { id: "beard", name: "Beard", opts: [{ n: "None", v: 0 }, { n: "Stubble", v: 1 }, { n: "Mustache", v: 2, lv: 6 }, { n: "Goatee", v: 3, lv: 10 }, { n: "Short beard", v: 4, lv: 15 }, { n: "Full beard", v: 5, lv: 20 }] },
    { id: "glasses", name: "Glasses", opts: [{ n: "None", v: 0 }, { n: "Clear frames", v: 3 }, { n: "Sunglasses", v: 2, lv: 2 }, { n: "Sport shades", v: 4, lv: 11 }, { n: "Gold aviators", v: 1, lv: 18 }] },
    { id: "outfit", name: "Outfit", opts: [{ n: "Navy suit", v: 0 }, { n: "Red suit", v: 1 }, { n: "Green suit", v: 2 }, { n: "Purple suit", v: 3 },
      { n: "Big Head suit", v: 4, lv: 8 }, { n: "Track jacket", v: 5, lv: 12 }, { n: "Hoodie", v: 6, lv: 13 }, { n: "Letterman", v: 7, lv: 16 }] },
    { id: "bg", name: "Background", opts: [{ n: "Night", v: "night" }, { n: "Slate", v: "slate" }, { n: "Orange", v: "orange" }, { n: "Field", v: "field", lv: 6 }, { n: "Stadium lights", v: "lights", streak: 7 }, { n: "On fire", v: "fire", streak: 14 }, { n: "Confetti", v: "confetti", lv: 22 }, { n: "Lightning", v: "bolt", streak: 30 }, { n: "Solid gold", v: "goldbg", lv: 50 }] },
  ];
  // the closet: items with a level now cost coins (rarer = pricier); streak items are earned, not bought
  const TIER = (lv) => (lv <= 4 ? ["Common", 250] : lv <= 10 ? ["Rare", 750] : lv <= 20 ? ["Epic", 2000] : ["Legendary", 5000]);
  for (const sl of SLOTS) for (const o of sl.opts) if (o.lv) { const [t, c] = TIER(o.lv); o.tier = t; o.price = c; }
  const DEFAULT = [1, 0, 0, 0, 3, 0, 0, 0, 0];      // skin, top, eyes, brows, mouth, beard, glasses, outfit, background

  // ---------- saved profile ----------
  function load() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
    if (!p || typeof p !== "object") p = {};
    p.xp = +p.xp || 0;
    if (p.lookV !== 2) {            // the old cartoon GM: start the new one from the same skin tone
      const old = Array.isArray(p.look) ? p.look : [];
      p.look = DEFAULT.slice();
      if (old.length === 9) { p.look[0] = Math.min(5, +old[0] || 0); p.look[8] = +old[8] || 0; }
      p.lookV = 2;
    }
    p.look = Array.isArray(p.look) && p.look.length === SLOTS.length ? p.look : DEFAULT.slice();
    p.owned = p.owned && typeof p.owned === "object" ? p.owned : {};
    p.coins = +p.coins || 0;
    if (p.walletV !== 1) {          // the coin wallet starts: keep what your level already unlocked, start with half your XP as coins, bring in Juke footballs
      const L = levelOf(p.xp).level;
      SLOTS.forEach((sl) => sl.opts.forEach((o, i) => { if (o.lv && o.lv <= L) (p.owned[sl.id] = p.owned[sl.id] || []).push(i); }));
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
    return p;
  }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }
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
          : `<b>+${xp} XP · +${xp} 🪙</b><span>${esc(label)}</span>`) +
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
    toastBox.innerHTML = `<span class="xp-toast-av">${svg(p.look, 44)}</span><span class="xp-toast-t"><b>+${Math.round(n).toLocaleString()} 🪙</b><span>${esc(label || "Coins")} · ${p.coins.toLocaleString()} total</span></span>`;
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
    const p = load();
    a.innerHTML = `${svg(p.look, 38)}<b>${levelOf(p.xp).level}</b>`;
  }

  // ---------- drawing the GM: the Career mode character art ----------
  // parts sheet: every part on the same 200x290 frame, 8 per row, at 2x
  const ART = { w: 200, h: 290, k: 2, cols: 8, img: null, cache: {}, base: { outfit: 0, hair: 8, hat: 17, beard: 23, glasses: 28 },
    n: { outfit: 8, hair: 9, hat: 6, beard: 5, glasses: 4 } };
  const INK = "#161616";
  const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
  const shade = (hex, f) => "#" + hex.slice(1).match(/\w\w/g).map((h) => Math.round(parseInt(h, 16) * f).toString(16).padStart(2, "0")).join("");
  let gid = 0;
  function pick(slot, i) { const s = SLOTS.find((x) => x.id === slot); return s.opts[i] || s.opts[0]; }
  (function loadArt() {
    const im = new Image();
    im.onload = () => { ART.img = im; fillWaiting(); };
    im.src = ROOT + "games/career-art.webp?v=3";
  })();
  function fillWaiting() {
    for (const el of document.querySelectorAll(".bhg-av[data-av]")) {
      const look = el.dataset.av.split(".").map(Number);
      el.outerHTML = svg(look, +el.dataset.size, el.dataset.nobg === "1", el.dataset.full === "1");
    }
  }
  function drawFace(x, L) {
    const skin = L.skinC, lid = shade(skin, 0.9);
    const line = (w) => { x.lineWidth = w; x.strokeStyle = INK; x.lineCap = "round"; x.lineJoin = "round"; };
    const ell = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
    for (const [cx, cy, r] of [[40, 208, 13.5], [163, 208, 13.5]]) {     // hands
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = skin; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke();
    }
    ell(100, 112, 66, 66); x.fillStyle = skin; x.fill(); line(2.4); x.stroke();
    const EY = 121, ER = [20.5, 23];
    const eye = (cx, sgn) => {
      const big = L.eyes === 3, rx = big ? 22 : ER[0], ry = big ? 25 : ER[1];
      if (L.eyes === 5) { line(3); x.beginPath(); x.moveTo(cx - 9 * sgn, EY - 8); x.lineTo(cx + 8 * sgn, EY); x.lineTo(cx - 9 * sgn, EY + 8); x.stroke(); return; }
      ell(cx, EY, rx, ry); x.fillStyle = "#fff"; x.fill();
      if (L.eyes === 1 || L.eyes === 2) {
        x.save(); ell(cx, EY, rx, ry); x.clip(); x.fillStyle = lid; x.fillRect(cx - rx - 2, EY - ry - 2, rx * 2 + 4, ry + (L.eyes === 2 ? 6 : -2)); x.restore();
        line(2.2); x.beginPath(); x.moveTo(cx - rx + 1, EY + (L.eyes === 2 ? 4 : -4)); x.lineTo(cx + rx - 1, EY + (L.eyes === 2 ? 4 : -4)); x.stroke();
      }
      ell(cx, EY, rx, ry); line(2); x.stroke();
      const px = L.eyes === 4 ? cx + 7 : cx + 4 * sgn, py = L.eyes === 2 ? EY + 9 : L.eyes === 1 ? EY + 5 : EY + 1;
      ell(px, py, L.eyes === 3 ? 2.8 : 3.4, L.eyes === 3 ? 2.8 : 3.4); x.fillStyle = INK; x.fill();
    };
    eye(79.5, 1); eye(120.5, -1);
    const by = 90;
    const brow = (sgn) => {
      const o = (v) => 100 - (100 - v) * sgn;
      x.beginPath();
      if (L.brows === 0) { line(3.4); x.moveTo(o(66), by + 2); x.quadraticCurveTo(o(79), by - 6, o(93), by + 1); x.stroke(); }
      else if (L.brows === 1) { line(5.5); x.moveTo(o(67), by - 6); x.lineTo(o(94), by + 4); x.stroke(); }
      else if (L.brows === 2) { line(3.2); x.moveTo(o(67), by - 4); x.quadraticCurveTo(o(80), by - 15, o(93), by - 5); x.stroke(); }
      else if (L.brows === 3) { line(7.5); x.moveTo(o(68), by + 1); x.quadraticCurveTo(o(80), by - 5, o(92), by); x.stroke(); }
      else { line(4.4); x.moveTo(o(68), by + 2); x.lineTo(o(93), by - 4); x.stroke(); }
    };
    brow(1); brow(-1);
    const my = 156;
    x.beginPath();
    if (L.mouth === 0) { line(3.2); x.moveTo(87, my); x.lineTo(113, my); x.stroke(); }
    else if (L.mouth === 1) {
      x.moveTo(82, my - 5); x.lineTo(118, my - 5); x.quadraticCurveTo(116, my + 16, 100, my + 16); x.quadraticCurveTo(84, my + 16, 82, my - 5); x.closePath();
      x.fillStyle = INK; x.fill();
      x.save(); x.clip(); x.fillStyle = "#fff"; x.fillRect(80, my - 6, 40, 6.5); x.fillStyle = "#e0565b"; ell(100, my + 15, 10, 6); x.fill(); x.restore();
      x.beginPath(); x.moveTo(82, my - 5); x.lineTo(118, my - 5); x.quadraticCurveTo(116, my + 16, 100, my + 16); x.quadraticCurveTo(84, my + 16, 82, my - 5); line(2); x.stroke();
    } else if (L.mouth === 2) { ell(100, my + 2, 5.5, 7.5); x.fillStyle = INK; x.fill(); }
    else if (L.mouth === 3) { line(3.2); x.moveTo(85, my - 3); x.quadraticCurveTo(100, my + 9, 115, my - 3); x.stroke(); }
    else if (L.mouth === 4) {
      const w = 34, h = 15, x0 = 100 - w / 2, y0 = my - 6;
      x.beginPath(); x.roundRect ? x.roundRect(x0, y0, w, h, 6) : x.rect(x0, y0, w, h); x.fillStyle = "#fff"; x.fill(); line(2); x.stroke();
      x.beginPath(); x.moveTo(x0 + 1, y0 + h / 2); x.lineTo(x0 + w - 1, y0 + h / 2);
      for (let i = 1; i < 5; i++) { x.moveTo(x0 + i * w / 5, y0 + 1); x.lineTo(x0 + i * w / 5, y0 + h - 1); }
      line(1.4); x.stroke();
    } else { line(3.2); x.moveTo(86, my + 5); x.quadraticCurveTo(100, my - 7, 114, my + 5); x.stroke(); }
  }
  function lookURL(look, full) {
    const key = look.join(".") + (full ? "f" : "h");
    if (ART.cache[key]) return ART.cache[key];
    const L = { skinC: pick("skin", look[0]).c, top: pick("top", look[1]).v, eyes: pick("eyes", look[2]).v, brows: pick("brows", look[3]).v,
      mouth: pick("mouth", look[4]).v, beard: pick("beard", look[5]).v, glasses: pick("glasses", look[6]).v, outfit: pick("outfit", look[7]).v };
    const K = ART.k, c = document.createElement("canvas"); c.width = ART.w * K; c.height = ART.h * K;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    const part = (k, i) => {
      const j = ART.base[k] + clampN(i, 0, ART.n[k] - 1);
      x.drawImage(ART.img, (j % ART.cols) * ART.w * K, Math.floor(j / ART.cols) * ART.h * K, ART.w * K, ART.h * K, 0, 0, ART.w * K, ART.h * K);
    };
    part("outfit", L.outfit);
    x.save(); x.scale(K, K); drawFace(x, L); x.restore();
    if (L.beard > 0) part("beard", L.beard - 1);
    part(L.top[0], L.top[1]);
    if (L.glasses > 0) part("glasses", L.glasses - 1);
    let out = c;
    if (!full) {                                           // a square head-and-shoulders crop
      out = document.createElement("canvas"); out.width = out.height = 200 * K;
      out.getContext("2d").drawImage(c, 0, 20 * K, 200 * K, 200 * K, 0, 0, 200 * K, 200 * K);
    }
    return (ART.cache[key] = out.toDataURL("image/png"));
  }
  // the GM as HTML: background + picture. full = the whole body (taller), otherwise a square head and shoulders.
  function svg(look, size, noBg, full) {
    look = look || DEFAULT;
    const w = size, h = Math.round(full ? size * 1.45 : size);
    const bg = noBg ? "" : `<svg class="bhg-av-bg" viewBox="0 0 200 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${background(pick("bg", look[8]).v, "#D4AF37")}</svg>`;
    const box = `class="bhg-av${noBg ? " nobg" : ""}" style="width:${w}px;height:${h}px"`;
    if (!ART.img) return `<span ${box} data-av="${look.join(".")}" data-size="${size}" data-nobg="${noBg ? 1 : 0}" data-full="${full ? 1 : 0}">${bg}</span>`;
    return `<span ${box}>${bg}<img src="${lookURL(look, full)}" alt="" width="${w}" height="${h}"></span>`;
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

  // shared looks (leaderboards): "2." + the look; older codes were the old cartoon, so they show the default GM
  const code = (look) => "2." + (look || load().look).join(".");
  const decode = (s) => {
    s = String(s || "");
    if (!s.startsWith("2.")) return DEFAULT.slice();
    const a = s.slice(2).split(".").map(Number);
    return a.length === SLOTS.length && a.every((n) => n >= 0 && n < 20) ? a : DEFAULT.slice();
  };
  window.BHGXP = { earn, load, save, levelOf, need, SLOTS, svg, unlocked, needText, code, decode, RULES, ROOT, chip, toast, coins, setCoins, addCoins, buy, owns };

  function boot() { chip(); visit(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
