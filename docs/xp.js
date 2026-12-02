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
  const SUITS = { navy: "#1F3A5F", black: "#1B1B1F", gray: "#5E6673", brown: "#6B4A2E", orange: "#F2A93B", white: "#E9E9EC", gold: "#D4AF37", letter: "#7A1F2B" };
  const SLOTS = [
    { id: "skin", name: "Skin", opts: [["Light", "#F7D2B6"], ["Peach", "#F1C08F"], ["Tan", "#D9A066"], ["Brown", "#A9713F"], ["Deep", "#7A4A28"], ["Dark", "#4E2E19"]].map(([n, c]) => ({ n, c })) },
    { id: "hair", name: "Hair", opts: [{ n: "Bald", v: "none" }, { n: "Short", v: "short" }, { n: "Swoop", v: "swoop" }, { n: "Curly", v: "curly" }, { n: "Buzz", v: "buzz" }, { n: "Long", v: "long" }, { n: "Mohawk", v: "mohawk", lv: 9 }] },
    { id: "hc", name: "Hair color", opts: [["Black", "#1C1A19"], ["Brown", "#5A3A22"], ["Blonde", "#E3C16F"], ["Red", "#B4532A"], ["Gray", "#9A9A9A"], ["Frosted", "#F3E9C6", 17]].map(([n, c, lv]) => ({ n, c, lv })) },
    { id: "face", name: "Face", opts: [{ n: "Nothing", v: "none" }, { n: "Beard", v: "beard" }, { n: "Reading glasses", v: "readers" }, { n: "Sunglasses", v: "shades", lv: 2 }, { n: "Mustache", v: "stache", lv: 6 }, { n: "Eye black", v: "eyeblack", lv: 11 }, { n: "Gold shades", v: "goldshades", lv: 18 }] },
    { id: "hat", name: "Hat", opts: [{ n: "No hat", v: "none" }, { n: "Beanie", v: "beanie" }, { n: "Ball cap", v: "cap", lv: 3 }, { n: "Headset", v: "headset", lv: 4 }, { n: "Visor", v: "visor", lv: 7 }, { n: "Cowboy hat", v: "cowboy", lv: 14 }, { n: "Crown", v: "crown", lv: 40 }] },
    { id: "suit", name: "Suit", opts: [{ n: "Navy", v: "navy" }, { n: "Black", v: "black" }, { n: "Gray", v: "gray" }, { n: "Brown", v: "brown" }, { n: "Big Head orange", v: "orange", lv: 8 }, { n: "Letterman jacket", v: "letter", lv: 12 }, { n: "White suit", v: "white", lv: 13 }, { n: "Gold suit", v: "gold", lv: 30 }] },
    { id: "tie", name: "Tie", opts: [["Red", "#C8312B"], ["Blue", "#2F6FD1"], ["Green", "#2F8F4E"], ["Black", "#151515"], ["No tie", ""], ["Bow tie", "#C8312B", 5, "bow"], ["Gold tie", "#E8C15A", 10]].map(([n, c, lv, k]) => ({ n, c, lv, k })) },
    { id: "extra", name: "Extras", opts: [{ n: "Nothing", v: "none" }, { n: "Clipboard", v: "clipboard", lv: 15 }, { n: "Draft card", v: "card", lv: 16 }, { n: "Gold chain", v: "chain", lv: 20 }, { n: "Super Bowl ring", v: "ring", lv: 25 }, { n: "Trophy", v: "trophy", lv: 35 }] },
    { id: "bg", name: "Background", opts: [{ n: "Night", v: "night" }, { n: "Slate", v: "slate" }, { n: "Orange", v: "orange" }, { n: "Field", v: "field", lv: 6 }, { n: "Stadium lights", v: "lights", streak: 7 }, { n: "On fire", v: "fire", streak: 14 }, { n: "Confetti", v: "confetti", lv: 22 }, { n: "Lightning", v: "bolt", streak: 30 }, { n: "Solid gold", v: "goldbg", lv: 50 }] },
  ];
  const DEFAULT = [1, 1, 1, 0, 0, 0, 0, 0, 0];

  // ---------- saved profile ----------
  function load() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
    if (!p || typeof p !== "object") p = {};
    p.xp = +p.xp || 0;
    p.look = Array.isArray(p.look) && p.look.length === SLOTS.length ? p.look : DEFAULT.slice();
    p.streak = p.streak || { n: 0, best: 0, last: "" };
    p.today = p.today || { day: "", n: {} };
    p.log = Array.isArray(p.log) ? p.log : [];
    return p;
  }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }
  const dayKey = (d) => { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  function unlocked(opt, p) {
    p = p || load();
    if (opt.lv && levelOf(p.xp).level < opt.lv) return false;
    if (opt.streak && (p.streak.best || 0) < opt.streak) return false;
    return true;
  }
  const needText = (o) => o.streak ? `${o.streak}-day streak` : o.lv ? `Level ${o.lv}` : "";
  function unlocksAt(level) {                 // what you get at exactly this level
    const out = [];
    for (const s of SLOTS) for (const o of s.opts) if (o.lv === level) out.push(o.n);
    return out;
  }

  // ---------- earning ----------
  function add(p, xp, label) {
    const before = levelOf(p.xp).level;
    p.xp += xp;
    p.log.unshift({ t: Date.now(), xp, label });
    p.log = p.log.slice(0, 25);
    const after = levelOf(p.xp).level;
    const got = [];
    for (let L = before + 1; L <= after; L++) got.push(...unlocksAt(L));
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
      (up ? `<b>LEVEL ${res.after}!</b><span>${res.got.length ? "Unlocked: " + res.got.join(", ") : "Your GM leveled up"}</span>`
          : `<b>+${xp} XP</b><span>${esc(label)}</span>`) +
      `<i><u style="width:${Math.round(100 * lv.into / lv.next)}%"></u></i></span>`;
    toastBox.classList.remove("show");
    void toastBox.offsetWidth;
    toastBox.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.classList.remove("show"), up ? 4200 : 2600);
    chip();
    try { const C = window.Capacitor && Capacitor.Plugins; up && C && C.Haptics && C.Haptics.notification({ type: "SUCCESS" }); } catch (e) { /* ignore */ }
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

  // ---------- drawing the GM (an original big-head cartoon, all code) ----------
  let gid = 0;
  function pick(slot, i) { const s = SLOTS.find((x) => x.id === slot); return s.opts[i] || s.opts[0]; }
  function svg(look, size, noBg) {
    look = look || DEFAULT;
    const id = "x" + (++gid);
    const skin = pick("skin", look[0]).c, hair = pick("hair", look[1]).v, hc = pick("hc", look[2]).c;
    const face = pick("face", look[3]).v, hat = pick("hat", look[4]).v, suitV = pick("suit", look[5]).v;
    const tie = pick("tie", look[6]), extra = pick("extra", look[7]).v, bg = pick("bg", look[8]).v;
    const suit = SUITS[suitV] || SUITS.navy;
    const O = 'stroke="#111" stroke-width="3" stroke-linejoin="round"';
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 220" width="${size}" height="${Math.round(size * 1.1)}" aria-hidden="true">`;
    s += `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9A3"/><stop offset=".5" stop-color="#D4AF37"/><stop offset="1" stop-color="#9C7A1C"/></linearGradient>` +
      `<clipPath id="${id}c"><rect width="200" height="220" rx="30"/></clipPath></defs>`;
    const gold = `url(#${id}g)`;
    if (!noBg) s += `<g clip-path="url(#${id}c)">${background(bg, gold)}</g>`;
    // body
    const suitFill = suitV === "gold" ? gold : suit;
    s += `<path d="M38 222 L46 180 Q100 160 154 180 L162 222 Z" fill="${suitFill}" ${O}/>`;
    if (suitV === "letter") s += `<path d="M46 184 L40 222 M154 184 L160 222" stroke="#F1E6C8" stroke-width="9"/><path d="M58 200 h18" stroke="#F1E6C8" stroke-width="5"/>`;
    s += `<path d="M82 171 L100 204 L118 171 Q100 166 82 171 Z" fill="#fff" ${O}/>`;
    s += `<path d="M82 171 L96 196 M118 171 L104 196" stroke="#111" stroke-width="2.5" fill="none"/>`;
    if (tie.c && tie.k === "bow") s += `<path d="M100 180 L86 172 L86 188 Z M100 180 L114 172 L114 188 Z" fill="${tie.c}" ${O}/><circle cx="100" cy="180" r="4" fill="${tie.c}" ${O}/>`;
    else if (tie.c) s += `<path d="M95 174 L105 174 L107 181 L103 204 L97 204 L93 181 Z" fill="${tie.n === "Gold tie" ? gold : tie.c}" ${O}/>`;
    if (extra === "chain") s += `<path d="M74 176 Q100 214 126 176" fill="none" stroke="${gold}" stroke-width="5"/><circle cx="100" cy="200" r="7" fill="${gold}" stroke="#111" stroke-width="2"/>`;
    // hands (and what's in them)
    if (extra === "clipboard") s += `<rect x="134" y="168" width="34" height="44" rx="4" fill="#B7854C" ${O}/><rect x="139" y="176" width="24" height="30" fill="#fff" stroke="#111" stroke-width="2"/><path d="M143 184h16M143 191h16M143 198h10" stroke="#666" stroke-width="2"/><rect x="144" y="164" width="14" height="7" rx="2" fill="#999" stroke="#111" stroke-width="2"/>`;
    if (extra === "card") s += `<rect x="136" y="162" width="32" height="42" rx="4" fill="#fff" ${O} transform="rotate(10 152 183)"/><text x="152" y="191" font-size="20" font-weight="900" text-anchor="middle" fill="#F2A93B" font-family="Inter,Arial,sans-serif" transform="rotate(10 152 183)">1</text>`;
    if (extra === "trophy") s += `<path d="M140 160 h28 v8 q0 18 -14 22 q-14 -4 -14 -22 Z" fill="${gold}" ${O}/><rect x="150" y="190" width="8" height="10" fill="${gold}" stroke="#111" stroke-width="2"/><rect x="143" y="199" width="22" height="7" rx="2" fill="${gold}" ${O}/>`;
    s += `<circle cx="40" cy="206" r="14" fill="${skin}" ${O}/><circle cx="160" cy="206" r="14" fill="${skin}" ${O}/>`;
    if (extra === "ring") s += `<circle cx="47" cy="200" r="6" fill="${gold}" stroke="#111" stroke-width="2"/><path d="M47 186 v6 M41 189 l3 4 M53 189 l-3 4" stroke="#FFF3B0" stroke-width="2.5"/>`;
    // head
    if (hair === "long") s += `<path d="M22 124 Q12 26 100 20 Q188 26 178 124 L164 122 Q168 64 100 56 Q32 64 36 122 Z" fill="${hc}" ${O}/>`;
    s += `<ellipse cx="100" cy="98" rx="80" ry="76" fill="${skin}" ${O}/>`;
    if (face === "beard") s += `<path d="M24 104 Q28 172 100 176 Q172 172 176 104 Q164 148 126 146 Q100 160 74 146 Q36 148 24 104 Z" fill="${hc}" ${O}/>`;
    // eyes
    s += `<ellipse cx="79" cy="96" rx="20" ry="22" fill="#fff" ${O}/><ellipse cx="121" cy="96" rx="20" ry="22" fill="#fff" ${O}/>`;
    s += `<circle cx="84" cy="99" r="4.5" fill="#111"/><circle cx="116" cy="99" r="4.5" fill="#111"/>`;
    s += `<path d="M62 68 Q78 60 92 68 M108 68 Q122 60 138 68" stroke="#111" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    // mouth
    s += `<path d="M76 128 Q100 160 124 128 Q100 136 76 128 Z" fill="#4A1010" ${O}/><path d="M81 131 Q100 137 119 131 L117 136 Q100 141 83 136 Z" fill="#fff"/>`;
    if (face === "stache") s += `<path d="M76 124 Q88 112 100 121 Q112 112 124 124 Q112 120 100 126 Q88 120 76 124 Z" fill="${hc}" ${O}/>`;
    if (face === "eyeblack") s += `<rect x="64" y="119" width="28" height="6" rx="3" fill="#111"/><rect x="108" y="119" width="28" height="6" rx="3" fill="#111"/>`;
    if (face === "readers") s += `<circle cx="79" cy="98" r="17" fill="none" stroke="#3A2A1A" stroke-width="4"/><circle cx="121" cy="98" r="17" fill="none" stroke="#3A2A1A" stroke-width="4"/><path d="M96 96 h8" stroke="#3A2A1A" stroke-width="4"/>`;
    if (face === "shades" || face === "goldshades") {
      const fr = face === "goldshades" ? gold : "#111";
      s += `<path d="M56 86 h44 v10 q-2 20 -22 20 q-20 0 -22 -20 Z M100 86 h44 v10 q-2 20 -22 20 q-20 0 -22 -20 Z" fill="#141414" stroke="${fr}" stroke-width="4" stroke-linejoin="round"/><path d="M64 92 l10 0" stroke="#fff" stroke-width="3" opacity=".5"/>`;
    }
    // hair
    if (hair === "short" || hair === "long") s += `<path d="M24 92 Q24 20 100 18 Q176 20 176 92 Q162 56 100 50 Q38 56 24 92 Z" fill="${hc}" ${O}/>`;
    if (hair === "swoop") s += `<path d="M22 94 Q18 18 104 16 Q180 20 178 86 Q152 40 96 60 Q60 72 22 94 Z" fill="${hc}" ${O}/>`;
    if (hair === "buzz") s += `<path d="M26 82 Q30 24 100 22 Q170 24 174 82 Q160 50 100 46 Q40 50 26 82 Z" fill="${hc}" opacity=".85" stroke="#111" stroke-width="2"/>`;
    if (hair === "curly") { let c = ""; for (let a = 0; a <= 12; a++) { const t = Math.PI * (1.05 + a * 0.9 / 12); c += `<circle cx="${(100 + 74 * Math.cos(t)).toFixed(1)}" cy="${(92 + 70 * Math.sin(t)).toFixed(1)}" r="17" fill="${hc}" ${O}/>`; } s += c + `<ellipse cx="100" cy="40" rx="56" ry="20" fill="${hc}"/>`; }
    if (hair === "mohawk") s += `<path d="M84 46 L88 4 L96 26 L100 0 L104 26 L112 4 L116 46 Q100 40 84 46 Z" fill="${hc}" ${O}/>`;
    // hats
    const hatC = suitV === "white" || suitV === "gold" ? "#C8312B" : suitFill;
    if (hat === "beanie") s += `<path d="M20 90 Q16 8 100 8 Q184 8 180 90 Z" fill="${hatC}" ${O}/><path d="M18 66 Q100 50 182 66 L182 92 Q100 76 18 92 Z" fill="${hatC}" ${O}/><path d="M40 62 Q100 48 160 62" stroke="#fff" stroke-width="3" opacity=".35" fill="none"/>`;
    if (hat === "cap") s += `<path d="M24 80 Q26 12 100 12 Q174 12 176 80 Q100 62 24 80 Z" fill="${hatC}" ${O}/><path d="M24 80 Q100 62 176 80 Q190 88 196 98 Q100 76 30 90 Z" fill="${hatC}" ${O}/><circle cx="100" cy="14" r="6" fill="${hatC}" ${O}/>`;
    if (hat === "visor") s += `<path d="M22 70 Q100 52 178 70 L178 82 Q100 64 22 82 Z" fill="${hatC}" ${O}/><path d="M30 80 Q100 64 170 80 Q190 90 194 100 Q100 78 30 92 Z" fill="${hatC}" ${O}/>`;
    if (hat === "headset") s += `<path d="M24 98 Q20 6 100 8 Q180 6 176 98" fill="none" stroke="#222" stroke-width="10"/><rect x="10" y="84" width="22" height="34" rx="9" fill="#333" ${O}/><rect x="168" y="84" width="22" height="34" rx="9" fill="#333" ${O}/><path d="M22 116 Q34 146 70 140" fill="none" stroke="#222" stroke-width="5"/><circle cx="72" cy="140" r="6" fill="#333" ${O}/>`;
    if (hat === "cowboy") s += `<ellipse cx="100" cy="58" rx="98" ry="18" fill="#8A5A2B" ${O}/><path d="M50 58 Q48 6 100 10 Q152 6 150 58 Q100 46 50 58 Z" fill="#9C6A36" ${O}/><path d="M52 48 Q100 38 148 48" stroke="#5A3A1A" stroke-width="7" fill="none"/>`;
    if (hat === "crown") s += `<path d="M44 54 L40 8 L66 30 L84 2 L100 26 L116 2 L134 30 L160 8 L156 54 Q100 42 44 54 Z" fill="${gold}" ${O}/><circle cx="100" cy="40" r="6" fill="#C8312B" stroke="#111" stroke-width="2"/><circle cx="70" cy="44" r="4" fill="#2F6FD1"/><circle cx="130" cy="44" r="4" fill="#2F6FD1"/>`;
    return s + "</svg>";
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

  const code = (look) => (look || load().look).join(".");
  const decode = (s) => { const a = String(s || "").split(".").map(Number); return a.length === SLOTS.length && a.every((n) => n >= 0 && n < 20) ? a : DEFAULT.slice(); };
  window.BHGXP = { earn, load, save, levelOf, need, SLOTS, svg, unlocked, needText, code, decode, RULES, ROOT, chip, toast };

  function boot() { chip(); visit(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
