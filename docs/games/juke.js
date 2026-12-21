// Juke: run the ball through 32 angry big-headed GMs.
// Three lanes. Swipe, tap a side, or use the arrow keys to change lanes.
// Keep-coming-back stuff (like Subway Surfers): footballs are coins you keep, a shop with runner skins and
// power-up upgrades, 3 missions at a time that raise your score multiplier, a daily reward streak,
// mystery boxes, power-ups on the field, and a paid "keep running" after a tackle.
// Everything saves in this browser (localStorage, "bhg-juke-save").

(function () {
  const W = 360, H = 560;              // the field, in game units (the canvas scales to fit)
  const LANES = [W / 6, W / 2, 5 * W / 6];
  const RUNNER_Y = H - 104;
  const PX_PER_YARD = 13;
  const START_SPEED = 250;             // units per second
  const MAX_SPEED = 640;
  const SPEED_UP = 1.07;               // faster by this much every touchdown
  const TD_YARDS = 100;
  const BALL_YARDS = 5;                // bonus for a football
  const SAVE_KEY = "bhg-juke-best";    // best yards (kept from before skins)
  const STORE = "bhg-juke-save";

  const $ = (id) => document.getElementById(id);
  const canvas = $("jk-canvas");
  const ctx = canvas.getContext("2d");
  const HAS_GM = typeof GM !== "undefined";
  const root = (window.BHG && BHG.ROOT) || "../";
  const count = (path, title) => window.BHG && BHG.countEvent(path, title);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // ---------- what you can buy ----------
  // the runner is your own GM (avatar.js + the look you picked on My GM). The free one wears his own clothes;
  // the others put him in a football uniform: jersey color, trim (ring), number color, and an optional trail
  const SKINS = [
    { id: "rookie", name: "My GM", price: 0, jersey: "#F2A93B", pants: "#F4F1EA", ring: "#F2A93B", num: "#1B1206" },
    { id: "midnight", name: "Midnight", price: 300, jersey: "#1E2A4A", pants: "#0E1422", ring: "#6C8CFF", num: "#FFFFFF" },
    { id: "ice", name: "Ice", price: 600, jersey: "#E8F4FF", pants: "#9CC9F0", ring: "#7FD3FF", num: "#1D4E89", trail: "snow" },
    { id: "lava", name: "Lava", price: 1000, jersey: "#D7261E", pants: "#2A0B08", ring: "#FF7A1A", num: "#FFD27A", trail: "fire" },
    { id: "neon", name: "Neon", price: 1500, jersey: "#B8FF2C", pants: "#101410", ring: "#B8FF2C", num: "#101410", trail: "neon" },
    { id: "camo", name: "Camo", price: 2000, jersey: "#4E5B31", pants: "#2F3820", ring: "#A3B86C", num: "#E8E2C8" },
    { id: "throwback", name: "Throwback", price: 2500, jersey: "#F1E4C3", pants: "#7A4A22", ring: "#B5651D", num: "#7A4A22" },
    { id: "galaxy", name: "Galaxy", price: 4000, jersey: "#3B1D6E", pants: "#140A2A", ring: "#C79BFF", num: "#FFFFFF", trail: "stars" },
    { id: "gold", name: "Gold Rush", price: 7500, jersey: "#E7B82E", pants: "#8A6A12", ring: "#FFE38A", num: "#3A2A05", trail: "sparkle", shine: true },
    { id: "diamond", name: "Diamond", price: 12000, jersey: "#7EE8FA", pants: "#1D6F8A", ring: "#FFFFFF", num: "#0B3A4A", trail: "sparkle", shine: true },
  ];
  const POWERS = {
    magnet: { name: "Magnet", what: "Pulls in every football", base: 6, per: 2, color: "#E5605A", icon: "M" },
    helmet: { name: "Helmet", what: "Take one hit and keep going", base: 10, per: 3, color: "#6C8CFF", icon: "H" },
    double: { name: "2x Footballs", what: "Every football counts twice", base: 8, per: 2, color: "#3BBF7A", icon: "2x" },
    turbo: { name: "Turbo", what: "Run through everyone", base: 3, per: 1, color: "#F2A93B", icon: "T" },
  };
  const UPGRADE = [0, 500, 1200, 2500, 5000];      // cost to reach level 2..5
  const BOX_PRICE = 500;
  const DAILY = [50, 100, 150, 200, 300, 500, "box"];
  const REVIVE = [300, 800];                       // a second and third life, per run

  // missions: three at a time; finish all three to raise your multiplier
  const MISSION = {
    yards: { goal: [150, 250, 400, 600, 900, 1300, 1800], text: (n) => `Run ${n} yards in one run`, run: true },
    balls: { goal: [10, 20, 35, 50, 75, 100, 140], text: (n) => `Grab ${n} footballs in one run`, run: true },
    tds: { goal: [1, 2, 3, 5, 7, 9, 12], text: (n) => `Score ${n} touchdown${n > 1 ? "s" : ""} in one run`, run: true },
    jukes: { goal: [20, 40, 60, 90, 130, 180, 240], text: (n) => `Juke ${n} GMs in one run`, run: true },
    power: { goal: [1, 2, 3, 4, 5, 6, 8], text: (n) => `Use ${n} power-up${n > 1 ? "s" : ""} in one run`, run: true },
    total: { goal: [50, 120, 250, 400, 600, 900, 1300], text: (n) => `Collect ${n} footballs in total`, run: false },
    runs: { goal: [3, 5, 7, 10, 12, 15, 20], text: (n) => `Play ${n} runs`, run: false },
  };

  // ---------- your save ----------
  const today = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  let S = null;
  function loadSave() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(STORE)); } catch (e) { s = null; }
    s = Object.assign({ coins: 0, owned: ["rookie"], skin: "rookie", up: { magnet: 1, helmet: 1, double: 1, turbo: 1 },
      mult: 1, mset: 0, missions: null, daily: { last: "", streak: 0 }, starts: 0, bestScore: 0, runs: 0 }, s || {});
    s.up = Object.assign({ magnet: 1, helmet: 1, double: 1, turbo: 1 }, s.up || {});
    if (!s.missions) s.missions = newMissions(s.mset);
    return s;
  }
  function store() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* private window: this run only */ } }
  function newMissions(level) {
    const kinds = Object.keys(MISSION).sort(() => Math.random() - 0.5).slice(0, 3);
    const lv = Math.min(level, 6);
    return kinds.map((k) => ({ k, goal: MISSION[k].goal[lv], prog: 0, done: false }));
  }

  let faces = [];          // { team, tint, pic } for every GM
  let hero = null;         // the mascot's head: only until your GM has loaded
  const JERSEY = 24;       // the football uniform in the closet (avatar.js)
  const BOX = [-100, -90, 500, 800];                   // the part of the avatar picture we use (feet at 640, middle at 150)
  const GMS = {};          // your GM drawn once per skin and mood
  function myLook(k) {
    const X = window.BHGXP, L = X && X.lookObj ? X.lookObj(X.load().look) : {};
    return k.id === "rookie" ? L : Object.assign({}, L, { outfit: JERSEY, c1: k.jersey, c2: k.ring });
  }
  function myGM(k, mood) {
    const AV = window.BHGAV;
    if (!AV || !AV.ready() || !window.BHGXP) return null;
    const key = k.id + mood;
    if (!GMS[key]) {
      const c = GMS[key] = AV.render(myLook(k), { mood, raw: true, scale: 0.75, box: BOX });
      if (c && k.id !== "rookie") {                    // the number on his chest
        const x = c.getContext("2d"), u = c.width / BOX[2];
        x.font = `italic 900 ${Math.round(66 * u)}px Inter, "Arial Black", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
        x.fillStyle = k.num; x.fillText("1", (150 - BOX[0]) * u, (425 - BOX[1]) * u);
      }
    }
    return GMS[key];
  }
  function freshGM() { for (const k in GMS) delete GMS[k]; if (g) draw(); }   // the look changed (signed in on another device)
  let state = "ready";     // ready | running | paused | revive | over
  let g = null;            // the current run
  let last = 0;
  let best = 0;

  try { best = Number(localStorage.getItem(SAVE_KEY)) || 0; } catch (e) { best = 0; }
  S = loadSave();
  // footballs are site coins: Juke reads and spends the shared wallet (xp.js loads right after this file)
  function useWallet() {
    if (!(window.BHGXP && BHGXP.coins) || S.walletHooked) return;
    let left = 0;                               // anything still in Juke's own save moves over once (xp.js may already have moved it)
    try { left = +(JSON.parse(localStorage.getItem(STORE)) || {}).coins || 0; } catch (e) { left = 0; }
    Object.defineProperty(S, "coins", { enumerable: false, configurable: true, get: () => BHGXP.coins(), set: (v) => BHGXP.setCoins(v) });
    Object.defineProperty(S, "walletHooked", { value: true, enumerable: false });
    if (left > 0) { BHGXP.setCoins(BHGXP.coins() + left); store(); }
    renderWallet();
  }
  useWallet();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", useWallet); else setTimeout(useWallet, 0);
  const skin = () => SKINS.find((k) => k.id === S.skin) || SKINS[0];
  const dur = (p) => POWERS[p].base + POWERS[p].per * (S.up[p] - 1);

  // ---------- pictures ----------

  function loadImage(src) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  async function loadArt() {
    if (document.readyState === "loading") await new Promise((ok) => document.addEventListener("DOMContentLoaded", ok));   // xp.js loads after this file
    const mine = window.BHGAV && window.BHGXP ? new Promise((ok) => { BHGAV.load(ok); setTimeout(ok, 6000); }) : null;
    if (mine) { mine.then(() => { if (g) draw(); if (!$("jk-shop").hidden) renderShop(); }); document.addEventListener("bhg-account", freshGM); addEventListener("pageshow", (e) => { if (e.persisted) freshGM(); }); }
    else hero = await loadImage(root + "icons/mascot-head.png?v=6");
    if (!HAS_GM) return;
    const all = await Promise.all(GM.TEAM_NAMES.map(async (team) => ({
      team, tint: GM.tint(team, 0.85, "#20262E"), pic: await GM.picture(team, "trade"),
    })));
    faces = all.filter((f) => f.pic);
  }

  // sharp on phones: draw at the screen's real pixel size
  function fit() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * scale;
    canvas.height = H * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = "high";
    draw();
  }

  // ---------- a run ----------

  function newRun() {
    g = {
      lane: 1, x: LANES[1], speed: START_SPEED, dist: 0, bonus: 0, balls: 0, coins: 0, jukes: 0, powers: 0,
      defenders: [], footballs: [], items: [], nextRow: 260, lastOpen: 1, step: 0,
      banner: 0, bannerText: "", tds: 0, tackler: null, shake: 0, revives: 0,
      fx: { magnet: 0, helmet: 0, double: 0, turbo: 0 }, trail: [], hitFlash: 0,
    };
  }

  function yards() { return Math.floor(g.dist / PX_PER_YARD) + g.bonus; }
  const score = () => yards() * S.mult;

  function spawnRow() {
    // block one or two lanes, always leaving a way through
    const two = Math.random() < Math.min(0.62, 0.3 + g.tds * 0.06);
    const lanes = [0, 1, 2];
    let open;
    if (two) {
      // the gap moves at most one lane from the last gap, so it's always reachable
      const choices = lanes.filter((l) => Math.abs(l - g.lastOpen) <= 1);
      open = choices[Math.floor(Math.random() * choices.length)];
      for (const l of lanes) if (l !== open) addDefender(l);
    } else {
      const blocked = Math.floor(Math.random() * 3);
      addDefender(blocked);
      const free = lanes.filter((l) => l !== blocked);
      open = free[Math.floor(Math.random() * free.length)];
    }
    g.lastOpen = open;
    const r = Math.random();
    if (r < 0.065) {
      const kinds = Object.keys(POWERS);
      g.items.push({ lane: open, y: -150, kind: kinds[Math.floor(Math.random() * kinds.length)], spin: 0 });
    } else if (r < 0.55) {
      // a short line of footballs down the open lane, like coin trails
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) g.footballs.push({ lane: open, y: -150 - i * 44, spin: Math.random() * 6 });
    }
    const gap = Math.max(170, 250 - g.tds * 10) + Math.random() * 70;
    g.nextRow = gap;
  }

  function addDefender(lane) {
    const face = faces.length ? faces[Math.floor(Math.random() * faces.length)] : null;
    g.defenders.push({ lane, y: -70, face, sway: Math.random() * 6 });
  }

  function move(dir) {
    if (state !== "running") return;
    g.lane = Math.max(0, Math.min(2, g.lane + dir));
  }

  function power(kind) {
    g.fx[kind] = dur(kind);
    g.powers++;
    g.banner = 1.1;
    g.bannerText = POWERS[kind].name.toUpperCase() + "!";
  }

  function update(dt) {
    const turbo = g.fx.turbo > 0;
    const sp = g.speed * (turbo ? 1.6 : 1);
    g.step += dt * sp / 26;
    g.dist += sp * dt;
    g.x += (LANES[g.lane] - g.x) * Math.min(1, dt * 18);
    if (g.banner > 0) g.banner -= dt;
    if (g.hitFlash > 0) g.hitFlash -= dt;
    for (const k in g.fx) if (g.fx[k] > 0) g.fx[k] = Math.max(0, g.fx[k] - dt);

    g.nextRow -= sp * dt;
    if (g.nextRow <= 0) spawnRow();

    for (const d of g.defenders) {
      d.y += sp * dt;
      if (d.fly) { d.flyX += d.fly * dt * 600; d.rot += dt * 10; }
    }
    for (const f of g.footballs) {
      f.y += sp * dt; f.spin += dt * 5;
      if (g.fx.magnet > 0 && f.y > -40 && f.y < RUNNER_Y + 20) {     // the magnet pulls footballs in from every lane
        f.mx = (f.mx == null ? LANES[f.lane] : f.mx);
        f.mx += (g.x - f.mx) * Math.min(1, dt * 7);
        f.y += (RUNNER_Y - f.y) * Math.min(1, dt * 3);
      }
    }
    for (const it of g.items) { it.y += sp * dt; it.spin += dt * 4; }

    // trail behind the runner (skins with a trail)
    if (skin().trail || turbo) {
      g.trail.push({ x: g.x + (Math.random() - 0.5) * 18, y: RUNNER_Y + 30, life: 0.5, vx: (Math.random() - 0.5) * 40 });
    }
    for (const t of g.trail) { t.y += sp * dt * 0.6; t.x += t.vx * dt; t.life -= dt; }
    g.trail = g.trail.filter((t) => t.life > 0);

    // touchdown every 100 yards: everything speeds up
    const tds = Math.floor(yards() / TD_YARDS);
    if (tds > g.tds) {
      g.tds = tds;
      g.speed = Math.min(MAX_SPEED, g.speed * SPEED_UP);
      g.banner = 1.3;
      g.bannerText = "TOUCHDOWN!";
    }

    for (const f of g.footballs) {
      const fx = f.mx == null ? LANES[f.lane] : f.mx;
      if (!f.got && Math.abs(f.y - RUNNER_Y) < 36 && Math.abs(fx - g.x) < 44) {
        f.got = true;
        const n = g.fx.double > 0 ? 2 : 1;
        g.balls += 1;
        g.coins += n;
        g.bonus += BALL_YARDS;
      }
    }
    for (const it of g.items) {
      if (!it.got && Math.abs(it.y - RUNNER_Y) < 38 && Math.abs(LANES[it.lane] - g.x) < 44) { it.got = true; power(it.kind); }
    }
    for (const d of g.defenders) {
      if (d.fly) continue;
      if (!d.passed && d.y > RUNNER_Y + 46) { d.passed = true; g.jukes++; }
      if (!d.passed && Math.abs(d.y - RUNNER_Y) < 42 && Math.abs(LANES[d.lane] - g.x) < 46) {
        if (g.fx.turbo > 0) { d.fly = LANES[d.lane] < g.x ? -1 : 1; d.flyX = 0; d.rot = 0; d.passed = true; g.jukes++; continue; }
        if (g.fx.helmet > 0) { g.fx.helmet = 0; g.hitFlash = 0.4; d.fly = LANES[d.lane] < g.x ? -1 : 1; d.flyX = 0; d.rot = 0; d.passed = true; continue; }
        return tackled(d);
      }
    }
    g.defenders = g.defenders.filter((d) => d.y < H + 90);
    g.footballs = g.footballs.filter((f) => f.y < H + 40 && !f.got);
    g.items = g.items.filter((it) => it.y < H + 40 && !it.got);
  }

  // ---------- tackled: keep running, or end the run ----------

  function tackled(d) {
    g.tackler = d;
    const cost = REVIVE[g.revives];
    if (cost != null && S.coins >= cost) {
      state = "revive";
      $("jk-revive-cost").textContent = fmt(cost);
      $("jk-revive").hidden = false;
      let left = 4;
      $("jk-revive-time").textContent = left;
      clearInterval(g.reviveTimer);
      g.reviveTimer = setInterval(() => {
        left--;
        $("jk-revive-time").textContent = left;
        if (left <= 0) { clearInterval(g.reviveTimer); $("jk-revive").hidden = true; endRun(); }
      }, 1000);
      draw();
      return;
    }
    endRun();
  }

  function revive() {
    const cost = REVIVE[g.revives];
    if (state !== "revive" || S.coins < cost) return;
    clearInterval(g.reviveTimer);
    S.coins -= cost;
    store();
    g.revives++;
    // clear the field near the runner and give a short helmet so he can get going
    g.defenders = g.defenders.filter((d) => d.y < RUNNER_Y - 220);
    g.fx.helmet = Math.max(g.fx.helmet, 2.5);
    $("jk-revive").hidden = true;
    state = "running";
    last = performance.now();
    count("juke-revive", "Kept running in Juke");
    requestAnimationFrame(frame);
  }

  function endRun() {
    state = "over";
    const d = g.tackler;
    const total = yards();
    const sc = score();
    if (total > best) {
      best = total;
      try { localStorage.setItem(SAVE_KEY, String(best)); } catch (e) { /* private window: fine */ }
    }
    const record = sc > (S.bestScore || 0);
    if (record) S.bestScore = sc;
    S.coins += g.coins;
    S.runs = (S.runs || 0) + 1;
    const finished = trackMissions();
    store();
    const team = d && d.face ? d.face.team : "";
    const short = team && HAS_GM ? GM.short(team) : "";
    $("jk-tackler").hidden = !team;
    if (team) {
      $("jk-tackler").style.background = GM.tint(team);
      $("jk-tackler").innerHTML = GM.img(team, "happy", 110);
    }
    $("jk-over-title").textContent = record && sc > 0 ? "New high score!" : "Tackled!";
    const who = short ? `The ${short} GM got you` : "They got you";
    $("jk-over-text").textContent = `${who} after ${total} yards and ${g.tds} touchdown${g.tds === 1 ? "" : "s"}.`;
    $("jk-over-score").innerHTML = `<span><b>${fmt(sc)}</b>score (${total} × ${S.mult})</span><span><b>+${fmt(g.coins)}</b>coins</span><span><b>${fmt(S.bestScore)}</b>best</span>`;
    $("jk-over-missions").innerHTML = missionList(finished);
    $("jk-share-note").textContent = "";
    $("jk-over").hidden = false;
    renderWallet();
    $("jk-retry").focus();
    count("juke-done", `Juke run: ${total} yards`);
  }

  // add this run to the missions; a finished set raises the multiplier and pays out
  function trackMissions() {
    const runVals = { yards: yards(), balls: g.balls, tds: g.tds, jukes: g.jukes, power: g.powers };
    const done = [];
    for (const m of S.missions) {
      if (m.done) continue;
      if (MISSION[m.k].run) m.prog = Math.max(m.prog, runVals[m.k]);
      else if (m.k === "total") m.prog += g.coins;
      else if (m.k === "runs") m.prog += 1;
      if (m.prog >= m.goal) { m.done = true; done.push(m); }
    }
    let setDone = false;
    if (S.missions.every((m) => m.done)) {
      setDone = true;
      S.mult = Math.min(30, S.mult + 1);
      const pay = 150 * (S.mset + 1);
      S.coins += pay;
      S.lastSet = { mult: S.mult, pay };
      S.mset++;
      S.missions = newMissions(S.mset);
    }
    return { done, setDone };
  }

  function missionList(fin) {
    let head = "";
    if (fin && fin.setDone) head = `<p class="jk-set">Mission set complete! Multiplier is now <b>x${S.mult}</b> and you got <b>${fmt(S.lastSet.pay)}</b> coins.</p>`;
    else if (fin && fin.done.length) head = `<p class="jk-set">Mission done: ${fin.done.map((m) => esc(MISSION[m.k].text(m.goal))).join(", ")}</p>`;
    return head + `<ul class="jk-ms">` + S.missions.map((m) =>
      `<li class="${m.done ? "done" : ""}"><span>${m.done ? "✓" : ""}</span><b>${esc(MISSION[m.k].text(m.goal))}</b><i>${m.done ? "Done" : `${fmt(Math.min(m.prog, m.goal))}/${fmt(m.goal)}`}</i></li>`).join("") + `</ul>`;
  }

  // ---------- drawing ----------

  function drawField() {
    ctx.fillStyle = "#17502F";
    ctx.fillRect(0, 0, W, H);
    const dist = g ? g.dist : 0;
    const offset = dist % (PX_PER_YARD * 10);
    // darker bands every five yards, like a mowed field
    const band = PX_PER_YARD * 5;
    ctx.fillStyle = "#14472A";
    for (let b = Math.floor((dist - H) / band); b <= Math.floor(dist / band) + 1; b++) {
      if (((b % 2) + 2) % 2 === 0) ctx.fillRect(0, dist - (b + 1) * band, W, band);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;
    for (let y = -PX_PER_YARD * 10 + offset; y < H; y += PX_PER_YARD * 10) {
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(W - 10, y); ctx.stroke();
    }
    // lane hash marks
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    const hash = dist % (PX_PER_YARD * 2);
    for (const x of [W / 3, 2 * W / 3]) {
      for (let y = -PX_PER_YARD * 2 + hash; y < H; y += PX_PER_YARD * 2) {
        ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.stroke();
      }
    }
    // sidelines
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(4, 0, 4, H);
    ctx.fillRect(W - 8, 0, 4, H);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  // a little body with running legs, under a big head
  function drawBody(x, y, jersey, pants, step, facingDown) {
    const swing = Math.sin(step) * 7;
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(x, y + 34, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pants;
    roundRect(x - 13, y + 12 + swing * (facingDown ? -1 : 1), 10, 20, 4);
    roundRect(x + 3, y + 12 - swing * (facingDown ? -1 : 1), 10, 20, 4);
    ctx.fillStyle = jersey;
    roundRect(x - 20, y - 14, 40, 32, 10);
    roundRect(x - 28, y - 12 + swing * 0.6, 10, 22, 5);    // arms
    roundRect(x + 18, y - 12 - swing * 0.6, 10, 22, 5);
  }

  function drawDefender(d) {
    const x = LANES[d.lane] + (d.flyX || 0), y = d.y;
    const bob = Math.sin(g.step * 0.9 + d.sway) * 2;
    ctx.save();
    if (d.fly) { ctx.translate(x, y); ctx.rotate(d.rot); ctx.translate(-x, -y); ctx.globalAlpha = 0.85; }
    drawBody(x, y, d.face ? d.face.tint : "#3A4656", "#1B222C", g.step + d.sway, true);
    if (d.face) {
      const p = d.face.pic;
      const w = 76, h = w * p.sh / p.sw;
      ctx.drawImage(p.image, p.sx, p.sy, p.sw, p.sh, x - w / 2, y - h + 6 + bob, w, h);
    } else {
      ctx.fillStyle = "#D9A27C";
      ctx.beginPath(); ctx.arc(x, y - 36 + bob, 30, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawTrail() {
    const k = skin(), turbo = g.fx.turbo > 0;
    for (const t of g.trail) {
      const a = Math.max(0, t.life / 0.5);
      let c = k.ring;
      if (turbo) c = "#F2A93B";
      else if (k.trail === "fire") c = Math.random() < 0.5 ? "#FF7A1A" : "#FFD27A";
      else if (k.trail === "snow") c = "#FFFFFF";
      else if (k.trail === "stars" || k.trail === "sparkle") c = Math.random() < 0.5 ? "#FFFFFF" : k.ring;
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = c;
      const r = k.trail === "stars" || k.trail === "sparkle" ? 2.5 : 4 * a + 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawRunner() {
    const k = skin();
    const x = g.x, y = RUNNER_Y;
    const lean = (LANES[g.lane] - g.x) * 0.012;
    drawTrail();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    if (g.fx.helmet > 0 || g.hitFlash > 0) {            // helmet: a glowing bubble
      ctx.fillStyle = `rgba(108,140,255,${g.hitFlash > 0 ? 0.45 : 0.18})`;
      ctx.beginPath(); ctx.ellipse(0, -34, 52, 78, 0, 0, Math.PI * 2); ctx.fill();
    }
    const pic = myGM(k, state === "revive" || state === "over" ? "shocked" : "neutral");
    if (pic) drawMyGM(pic, k); else drawOldRunner(k);
    ctx.restore();
  }

  // your GM, running: the picture is split at the knees so each foot can lift on its own
  function drawMyGM(pic, k) {
    const z = 0.225, u = pic.width / BOX[2];                                   // z: canvas pixels per avatar unit
    const X = (v) => (v - 150) * z, Y = (v) => (v - 640) * z + 36;            // avatar units -> canvas, feet on the ground
    const cut = (x0, y0, x1, y1, lift) => ctx.drawImage(pic, (x0 - BOX[0]) * u, (y0 - BOX[1]) * u, (x1 - x0) * u, (y1 - y0) * u, X(x0), Y(y0) + lift, (x1 - x0) * z, (y1 - y0) * z);
    const L = BOX[0], R = BOX[0] + BOX[2], T = BOX[1], B = BOX[1] + BOX[3];
    const s = Math.sin(g.step), bob = -Math.abs(Math.cos(g.step)) * 3;
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath(); ctx.ellipse(0, 36, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
    if (k.id !== "rookie") {                                                   // skins glow at his feet
      ctx.strokeStyle = k.ring; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(0, 36, 30, 10, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    cut(L, 548, 150, B, -Math.max(0, s) * 11);
    cut(150, 548, R, B, -Math.max(0, -s) * 11);
    ctx.save();
    ctx.rotate(s * 0.035);
    cut(L, T, R, 566, bob);
    ctx.fillStyle = "#7A4A22"; ctx.strokeStyle = "#14100A"; ctx.lineWidth = 1.5;          // the football, tucked
    ctx.beginPath(); ctx.ellipse(X(238), Y(500) + bob, 10, 6.5, -0.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#F4F1EA"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(X(238) - 3, Y(500) + bob + 2.6); ctx.lineTo(X(238) + 3, Y(500) + bob - 2.6); ctx.stroke();
    ctx.restore();
  }

  function drawOldRunner(k) {                            // only if the avatar can't load
    drawBody(0, 0, k.jersey, k.pants, g.step, false);
    ctx.fillStyle = k.num;                               // jersey number
    ctx.font = 'italic 900 15px Inter, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText("1", 0, 8);
    if (k.shine) {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      roundRect(-14, -12 + (Math.sin(g.step) + 1) * 4, 8, 22, 4);
    }
    // the football, tucked
    ctx.fillStyle = "#7A4A22";
    ctx.beginPath(); ctx.ellipse(22, 4, 9, 6, 0.6, 0, Math.PI * 2); ctx.fill();
    const bob = Math.sin(g.step * 2) * 2;
    const r = 34;
    ctx.save();
    ctx.beginPath(); ctx.arc(0, -40 + bob, r, 0, Math.PI * 2); ctx.closePath();
    ctx.fillStyle = k.ring; ctx.fill();
    ctx.clip();
    if (hero) ctx.drawImage(hero, -r, -40 + bob - r, r * 2, r * 2);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = k.ring;
    ctx.beginPath(); ctx.arc(0, -40 + bob, r, 0, Math.PI * 2); ctx.stroke();
  }

  function drawFootball(f) {
    const x = f.mx == null ? LANES[f.lane] : f.mx;
    ctx.save();
    ctx.translate(x, f.y);
    ctx.rotate(Math.sin(f.spin) * 0.4);
    ctx.fillStyle = g.fx.double > 0 ? "rgba(59,191,122,0.3)" : "rgba(242,169,59,0.25)";
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8A5426";
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
    for (const dx of [-4, 0, 4]) { ctx.moveTo(dx, -3); ctx.lineTo(dx, 3); }
    ctx.stroke();
    ctx.restore();
  }

  function drawItem(it) {
    const p = POWERS[it.kind], x = LANES[it.lane], s = 1 + Math.sin(it.spin * 2) * 0.08;
    ctx.save();
    ctx.translate(x, it.y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = 'italic 900 16px Inter, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.icon, 0, 1);
    ctx.restore();
    ctx.textBaseline = "alphabetic";
  }

  function drawHud() {
    ctx.fillStyle = "rgba(10,16,22,0.72)";
    roundRect(12, 12, 132, 58, 14);
    roundRect(W - 122, 12, 110, 58, 14);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#9AA6B4";
    ctx.font = '700 11px "Space Grotesk", Inter, sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(`SCORE · x${S.mult}`, 24, 32);
    ctx.textAlign = "right";
    ctx.fillText("COINS", W - 24, 32);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = 'italic 900 26px Inter, sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(fmt(score()), 24, 60);
    ctx.fillStyle = "#F2A93B";
    ctx.textAlign = "right";
    ctx.fillText(fmt(g.coins), W - 24, 60);
    // active power-ups with time left
    let px = 14;
    for (const k of Object.keys(POWERS)) {
      if (g.fx[k] <= 0) continue;
      const p = POWERS[k], frac = g.fx[k] / dur(k);
      ctx.fillStyle = "rgba(10,16,22,0.72)";
      roundRect(px, 78, 46, 46, 12);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.moveTo(px + 23, 101); ctx.arc(px + 23, 101, 18, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = 'italic 900 13px Inter, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(p.icon, px + 23, 106);
      px += 52;
    }

    if (g.banner > 0) {
      const a = Math.min(1, g.banner * 2);
      ctx.globalAlpha = a;
      ctx.fillStyle = "#F2A93B";
      roundRect(30, H / 2 - 120, W - 60, 64, 16);
      ctx.fillStyle = "#1B1206";
      ctx.textAlign = "center";
      ctx.font = 'italic 900 30px Inter, sans-serif';
      ctx.fillText(g.bannerText, W / 2, H / 2 - 77);
      ctx.globalAlpha = 1;
    }
    if (state === "paused") {
      ctx.fillStyle = "rgba(10,16,22,0.7)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.font = 'italic 900 34px Inter, sans-serif';
      ctx.fillText("PAUSED", W / 2, H / 2);
      ctx.font = '600 15px Inter, sans-serif';
      ctx.fillText("Tap or press P to keep running", W / 2, H / 2 + 30);
    }
    ctx.textAlign = "left";
  }

  function draw() {
    if (!g) newRun();
    drawField();
    for (const f of g.footballs) drawFootball(f);
    for (const it of g.items) drawItem(it);
    // things farther up the field are drawn first
    const things = [...g.defenders].sort((a, b) => a.y - b.y);
    let runnerDrawn = false;
    for (const d of things) {
      if (!runnerDrawn && d.y > RUNNER_Y) { drawRunner(); runnerDrawn = true; }
      drawDefender(d);
    }
    if (!runnerDrawn) drawRunner();
    drawHud();
  }

  function frame(now) {
    if (state !== "running") return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state === "running") requestAnimationFrame(frame);
  }

  // ---------- menus: wallet, shop, missions, daily reward ----------

  function renderWallet() {
    for (const el of document.querySelectorAll(".jk-coins")) el.textContent = fmt(S.coins);
    for (const el of document.querySelectorAll(".jk-mult")) el.textContent = `x${S.mult}`;
    $("jk-best").textContent = S.bestScore ? `High score: ${fmt(S.bestScore)}` : (best ? `Your best: ${best} yards` : "");
    $("jk-start-ms").innerHTML = missionList(null);
    $("jk-headstart").hidden = !S.starts;
    $("jk-headstart-n").textContent = S.starts || 0;
    const claim = dailyReady();
    $("jk-open-daily").classList.toggle("ready", claim);
  }

  function renderShop() {
    const k = $("jk-skins");
    k.innerHTML = SKINS.map((s) => {
      const own = S.owned.includes(s.id), on = S.skin === s.id;
      const btn = on ? `<span class="jk-on">Wearing</span>` : own ? `<button class="secondary" data-wear="${s.id}">Wear</button>`
        : `<button class="${S.coins >= s.price ? "start" : "secondary"}" data-buy="${s.id}" ${S.coins >= s.price ? "" : "disabled"}><i class="coin" aria-hidden="true"></i> ${fmt(s.price)}</button>`;
      const AV = window.BHGAV, u = AV && AV.ready() && window.BHGXP ? AV.render(myLook(s), { scale: 0.42 }) : null;
      const pic = u ? `<img class="jk-me" src="${u}" alt="" width="67" height="96">` : `<span class="jk-sw" style="--j:${s.jersey};--p:${s.pants};--r:${s.ring}"><i></i></span>`;
      const note = s.id === "rookie" ? `<a href="../my-gm.html#mg-closet">Change his look</a>` : s.trail ? `${esc(s.trail)} trail` : "Uniform";
      return `<li class="${on ? "on" : ""}">${pic}<b>${esc(s.name)}</b><small>${note}</small>${btn}</li>`;
    }).join("");
    $("jk-ups").innerHTML = Object.entries(POWERS).map(([id, p]) => {
      const lv = S.up[id], cost = UPGRADE[lv];
      const bars = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= lv ? "on" : ""}"></i>`).join("");
      return `<li><span class="jk-pw" style="background:${p.color}">${p.icon}</span><span class="jk-up-t"><b>${esc(p.name)}</b><small>${esc(p.what)} · ${dur(id)}s</small><span class="jk-bars">${bars}</span></span>` +
        (cost == null ? `<span class="jk-on">Max</span>` : `<button class="${S.coins >= cost ? "start" : "secondary"}" data-up="${id}" ${S.coins >= cost ? "" : "disabled"}><i class="coin" aria-hidden="true"></i> ${fmt(cost)}</button>`) + `</li>`;
    }).join("");
    $("jk-box-buy").disabled = S.coins < BOX_PRICE;
    $("jk-box-buy").className = S.coins >= BOX_PRICE ? "start" : "secondary";
    $("jk-shop-note").textContent = "";
    renderWallet();
  }

  function openBox() {
    const r = Math.random(), locked = SKINS.filter((s) => !S.owned.includes(s.id) && s.price <= 4000);
    let msg;
    if (r < 0.15 && locked.length) {
      const s = locked[Math.floor(Math.random() * locked.length)];
      S.owned.push(s.id);
      msg = `🎉 New skin: ${s.name}! Wear it from the shop.`;
    } else if (r < 0.45) {
      const n = 1 + (Math.random() < 0.3 ? 1 : 0);
      S.starts = (S.starts || 0) + n;
      msg = `🪖 ${n} Helmet start${n > 1 ? "s" : ""}: begin a run with a helmet on.`;
    } else {
      const c = [150, 200, 300, 400, 750, 1000][Math.floor(Math.random() ** 1.6 * 6)];
      S.coins += c;
      msg = `<i class="coin" aria-hidden="true"></i> ${fmt(c)} coins!`;
    }
    store();
    return msg;
  }

  function dailyReady() { return S.daily.last !== today(); }
  function renderDaily() {
    const t = today(), ready = dailyReady();
    // days claimed in this 7-day round
    const cur = S.daily.last === t ? ((S.daily.streak - 1) % 7) + 1
      : (S.daily.last && dayGap(S.daily.last, t) === 1 ? S.daily.streak % 7 : 0);
    $("jk-days").innerHTML = DAILY.map((v, i) => {
      const cls = i < cur ? "got" : (ready && i === cur ? "next" : "");
      return `<li class="${cls}"><small>Day ${i + 1}</small><b>${v === "box" ? "🎁" : '<i class="coin coin-lg" aria-hidden="true"></i>'}</b><span>${v === "box" ? "Mystery box" : fmt(v)}</span></li>`;
    }).join("");
    $("jk-claim").hidden = !ready;
    $("jk-daily-note").textContent = ready ? "Come back every day: miss a day and the streak starts over." : "Got today's reward. Come back tomorrow for the next one.";
  }
  function claimDaily() {
    if (!dailyReady()) return;
    const t = today();
    const keep = S.daily.last && dayGap(S.daily.last, t) === 1;
    S.daily.streak = keep ? S.daily.streak + 1 : 1;
    S.daily.last = t;
    const v = DAILY[(S.daily.streak - 1) % 7];
    let msg;
    if (v === "box") msg = "Mystery box: " + openBox();
    else { S.coins += v; msg = `<i class="coin" aria-hidden="true"></i> ${fmt(v)} coins!`; }
    store();
    renderDaily();
    renderWallet();
    $("jk-daily-note").innerHTML = msg;
    count("juke-daily", "Claimed the Juke daily reward");
  }

  function panel(id) {
    for (const p of ["jk-start", "jk-shop", "jk-daily", "jk-over"]) $(p).hidden = p !== id;
    if (id === "jk-shop") renderShop();
    if (id === "jk-daily") renderDaily();
    if (id === "jk-start") renderWallet();
  }

  // ---------- controls ----------

  function start() {
    newRun();
    if ($("jk-use-start") && $("jk-use-start").checked && S.starts > 0) {
      S.starts--; store();
      g.fx.helmet = dur("helmet");
    }
    for (const p of ["jk-start", "jk-shop", "jk-daily", "jk-over", "jk-revive"]) $(p).hidden = true;
    state = "running";
    last = performance.now();
    count("juke-start", "Started a Juke run");
    requestAnimationFrame(frame);
  }

  function pause() {
    if (state !== "running") return;
    state = "paused";
    draw();
  }

  function resume() {
    if (state !== "paused") return;
    state = "running";
    last = performance.now();
    requestAnimationFrame(frame);
  }

  function setUpControls() {
    document.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); move(-1); }
      else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); move(1); }
      else if (e.key === "p" || e.key === "P") { state === "paused" ? resume() : pause(); }
      else if ((e.key === " " || e.key === "Enter") && state === "paused") { e.preventDefault(); resume(); }
    });

    let startX = null, moved = false;
    canvas.addEventListener("pointerdown", (e) => {
      if (state === "paused") return resume();
      startX = e.clientX; moved = false;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 26) {          // a swipe: move right away, and allow a second lane in one drag
        move(dx > 0 ? 1 : -1);
        startX = e.clientX;
        moved = true;
      }
    });
    canvas.addEventListener("pointerup", (e) => {
      if (startX === null) return;
      startX = null;
      if (moved) return;
      const box = canvas.getBoundingClientRect();       // a tap: left or right half
      move(e.clientX < box.left + box.width / 2 ? -1 : 1);
    });
    canvas.addEventListener("pointercancel", () => { startX = null; });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

    $("jk-go").addEventListener("click", start);
    $("jk-retry").addEventListener("click", start);
    $("jk-share").addEventListener("click", share);
    $("jk-revive-yes").addEventListener("click", revive);
    $("jk-revive-no").addEventListener("click", () => { clearInterval(g.reviveTimer); $("jk-revive").hidden = true; endRun(); });
    $("jk-claim").addEventListener("click", claimDaily);
    $("jk-box-buy").addEventListener("click", () => {
      if (S.coins < BOX_PRICE) return;
      S.coins -= BOX_PRICE;
      const msg = openBox();
      renderShop();
      $("jk-shop-note").innerHTML = msg;
      count("juke-box", "Opened a Juke mystery box");
    });
    document.addEventListener("click", (e) => {
      const nav = e.target.closest("[data-jk]");
      if (nav) { panel(nav.dataset.jk); return; }
      const buy = e.target.closest("[data-buy]");
      if (buy) {
        const s = SKINS.find((k) => k.id === buy.dataset.buy);
        if (s && S.coins >= s.price && !S.owned.includes(s.id)) {
          S.coins -= s.price; S.owned.push(s.id); S.skin = s.id; store(); renderShop(); draw();
          count("juke-skin", `Bought the ${s.name} skin`);
        }
        return;
      }
      const wear = e.target.closest("[data-wear]");
      if (wear) { S.skin = wear.dataset.wear; store(); renderShop(); draw(); return; }
      const up = e.target.closest("[data-up]");
      if (up) {
        const id = up.dataset.up, cost = UPGRADE[S.up[id]];
        if (cost != null && S.coins >= cost) { S.coins -= cost; S.up[id]++; store(); renderShop(); count("juke-upgrade", `Upgraded ${id}`); }
      }
    });
    window.addEventListener("resize", fit);
  }

  async function share() {
    const text = `I scored ${fmt(score())} (${yards()} yards) running through the big-headed GMs in Juke 🏈 Can you beat it?\nhttps://bigheadgm.com/games/juke.html`;
    try {
      if (navigator.share && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        $("jk-share-note").textContent = "Copied. Paste it anywhere.";
      }
      count("juke-shared", "Shared a Juke score");
    } catch (e) {
      if (e && e.name !== "AbortError") $("jk-share-note").textContent = text;
    }
  }

  setUpControls();
  newRun();
  fit();
  renderWallet();
  if (dailyReady()) panel("jk-daily");                  // a reward waiting: show it first
  loadArt().then(draw);
})();
