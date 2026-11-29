/*
  Franchise: draft a 22-man starting lineup from every active NFL player (22 rounds, snake,
  against 31 computer GMs), then play the real 2026 schedule, the playoffs and the Super Bowl.

  Data: franchise-data.json (built by mockdraft/franchise.py from nflverse)
    players: [name, team, slot, rating 50-99, age, stat line, potential]
    schedule: [week, away, home, (away score, home score if played)]
*/
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const app = $("fr-app");
  if (!app) return;

  const DIVS = {
    "AFC East": ["BUF", "MIA", "NE", "NYJ"], "AFC North": ["BAL", "CIN", "CLE", "PIT"],
    "AFC South": ["HOU", "IND", "JAX", "TEN"], "AFC West": ["DEN", "KC", "LV", "LAC"],
    "NFC East": ["DAL", "NYG", "PHI", "WAS"], "NFC North": ["CHI", "DET", "GB", "MIN"],
    "NFC South": ["ATL", "CAR", "NO", "TB"], "NFC West": ["ARI", "LAR", "SF", "SEA"]
  };
  const DIV_OF = {};
  for (const d in DIVS) for (const t of DIVS[d]) DIV_OF[t] = d;
  const HAS_GM = typeof GM !== "undefined";
  const NAME = {};                               // "CHI" -> "Chicago Bears"
  if (HAS_GM) for (const full in GM.ABBR) NAME[GM.ABBR[full].toUpperCase()] = full;
  const short = (ab) => (HAS_GM ? GM.short(NAME[ab]) : ab);
  const gm = (ab, mood, size) => HAS_GM ? `<span class="avatar fr-av" style="background:${GM.tint(NAME[ab])}">${GM.img(NAME[ab], mood, size)}</span>` : "";

  // lineup order and how much each spot matters in a game
  const ORDER = ["QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "IDL", "LB", "CB", "S"];
  const OFF_W = { QB: 0.30, RB: 0.07, WR: 0.07, TE: 0.06, OT: 0.08, IOL: 0.0667 };   // per player (WR x3, OT x2, IOL x3)
  const DEF_W = { EDGE: 0.12, IDL: 0.08, LB: 0.07, CB: 0.09, S: 0.095 };
  // how the computer GMs value each spot when drafting
  // how much each spot matters to a real front office: QB first, then the pass rush, the tackles and the middle of the defense
  const POS_W = { QB: 2.2, EDGE: 1.6, OT: 1.45, LB: 1.3, IDL: 1.3, CB: 1.2, WR: 1.1, S: 0.95, IOL: 0.9, TE: 0.85, RB: 0.75 };
  const ROUNDS = 22;
  const BEST_KEY = "bhg-franchise-best";
  const SAVE_KEY = "bhg-franchise-save";

  let D = null;              // the data file
  let me = null;             // your team abbr
  let order = [];            // 32 teams, round 1 order
  let pool = [];             // available players (objects)
  let rosters = {};          // abbr -> [player]
  let open = {};             // abbr -> {slot: open count}
  let pickNo = 0;            // 0..703
  let filter = "All";
  let lastPicks = [];
  let allPicks = [];         // every pick so far: {n, round, t, p}
  let sortBy = "rating";     // rating | pot
  let view = "players";      // draft screen: players | board | teams
  let year = 0;              // the season being played (starts at D.season)
  let history = [];          // [{year, record, result, champ}]
  let lastRec = null;        // last season's records, for the offseason order
  let lastChamp = null;
  let viewTeam = null;

  const pos = (s) => `<span class="fr-pos" data-p="${s}">${s}</span>`;   // a colored position tag
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  // ---------- load ----------

  fetch("franchise-data.json?v=" + (app.dataset.v || "1"))
    .then((r) => r.json())
    .then((data) => { D = data; showPickTeam(); })
    .catch(() => { app.innerHTML = `<p class="pg-text">Couldn't load the player list. Check your connection and refresh.</p>`; });

  // ---------- saving: the whole franchise lives on this device ----------
  // Players are stored once in a table and referenced by id, so every list keeps pointing at the same player.

  function packGame(screen) {
    const P = {};
    const isPlayer = (v) => v && typeof v === "object" && typeof v.id === "number" && typeof v.slot === "string" && "rating" in v;
    const enc = (v) => {
      if (Array.isArray(v)) return v.map(enc);
      if (isPlayer(v)) { if (!P[v.id]) P[v.id] = Object.assign({}, v); return { $p: v.id }; }
      if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = enc(v[k]); return o; }
      return v;
    };
    const state = enc({ me, order, pool, rosters, open, pickNo, lastPicks, allPicks, year, history, lastRec, lastChamp, nextId, season, offseasonInfo, rk, picks, settings });
    return JSON.stringify({ v: 1, screen, saved: Date.now(), team: me, year, seasons: history.length, rings: history.filter((h) => h.champ).length, P, state });
  }
  function saveGame(screen) {
    try { localStorage.setItem(SAVE_KEY, packGame(screen)); } catch (e) { /* full or private mode: keep playing without saving */ }
  }
  function readSave() {
    try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function resumeGame(sv) {
    const P = {};
    for (const id in sv.P) P[id] = sv.P[id];
    const dec = (v) => {
      if (Array.isArray(v)) return v.map(dec);
      if (v && typeof v === "object") { if ("$p" in v) return P[v.$p]; const o = {}; for (const k in v) o[k] = dec(v[k]); return o; }
      return v;
    };
    const st = dec(sv.state);
    ({ me, order, pool, rosters, open, pickNo, lastPicks, allPicks, year, history, lastRec, lastChamp, nextId, season, offseasonInfo, rk } = st);
    picks = st.picks || []; strRank = null;
    if (st.settings) settings = Object.assign({ cap: true, trade: "normal" }, st.settings);
    if (!picks.length) { addPickYear(year + (offseasonInfo && offseasonInfo.phase === "fa" ? 1 : 0)); addPickYear(year + 1 + (offseasonInfo && offseasonInfo.phase === "fa" ? 1 : 0)); }
    filter = "All"; view = "players"; viewTeam = null; boardRound = null;
    STR = {};
    for (const t in rosters) STR[t] = strength(t);
    if (HAS_GM) GM.preload(NAME[me]);
    updateReplacement();
    if (sv.screen === "draft") renderDraft();
    else if (sv.screen === "season" || sv.screen === "results") finishSeason();
    else if (sv.screen === "rookie") renderRookieDraft();
    else renderOffseason();
  }

  // ---------- 1. pick your team ----------

  function showPickTeam() {
    const teams = Object.keys(DIV_OF).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    let best = null;
    try { best = JSON.parse(localStorage.getItem(BEST_KEY) || "null"); } catch (e) { best = null; }
    const saved = readSave();
    app.innerHTML = `
      <section class="gm-panel">
        ${saved ? `<div class="fr-continue">
          ${gm(saved.team, "happy", 56)}
          <div><span class="fr-eyebrow">YOUR FRANCHISE</span><b>${esc(NAME[saved.team] || saved.team)}</b>
          <span>${saved.screen === "draft" ? `${saved.year} draft in progress` : `${saved.year} · ${saved.seasons} season${saved.seasons === 1 ? "" : "s"} played${saved.rings ? ` · ${saved.rings} ring${saved.rings > 1 ? "s" : ""} 🏆` : ""}`}</span></div>
          <button class="start" id="fr-continue">Continue</button>
        </div>
        <p class="in-note">Saved on this device. Picking a team below starts a new franchise and replaces it.</p>` : ""}
        <p class="pg-text">Build a team from <b>every active NFL player</b>. Draft 22 starters in 22 rounds against 31 GMs, then play the real ${D.season} schedule. Make the playoffs, win the Super Bowl.</p>
        <ul class="gm-rules">
          <li><b>22 rounds:</b> QB, RB, 3 WR, TE, 2 OT, 3 interior line, 2 edge, 2 DL, 2 LB, 3 CB, 2 S.</li>
          <li><b>Ratings</b> come from this season's snaps and stats, through week ${D.through_week}.</li>
          <li><b>Snake draft:</b> you pick where your team picks, then the order flips each round.</li>
        </ul>
        ${best ? `<p class="in-note">Your best: <b>${esc(best.text)}</b></p>` : ""}
        <h2 class="fr-h2">Settings</h2>
        ${settingsHTML()}
        <h2 class="fr-h2">${saved ? "Or start a new one" : "Pick your team"}</h2>
        <div class="fr-teams">${teams.map((t) => `<button class="fr-team" data-t="${t}">${gm(t, "neutral", 40)}<span>${esc(short(t))}</span></button>`).join("")}</div>
      </section>`;
    app.querySelectorAll(".fr-team").forEach((b) => b.addEventListener("click", () => startDraft(b.dataset.t)));
    bindSettings(() => { const y = window.scrollY; showPickTeam(); window.scrollTo(0, y); });
    const cont = $("fr-continue");
    if (cont) cont.addEventListener("click", () => {
      try { resumeGame(saved); } catch (e) { app.insertAdjacentHTML("afterbegin", `<p class="in-note fr-warn">That save couldn't be opened. Start a new franchise below.</p>`); }
    });
  }

  // ---------- 2. the draft ----------

  // standings2026 is no longer used for the order; kept for reference
  function standings2026() {
    const rec = {};
    for (const t in DIV_OF) rec[t] = { w: 0, l: 0, pd: 0 };
    for (const g of D.schedule) {
      if (g.length < 5) continue;
      const [, a, h, as, hs] = g;
      rec[a].pd += as - hs; rec[h].pd += hs - as;
      if (as > hs) { rec[a].w++; rec[h].l++; } else if (hs > as) { rec[h].w++; rec[a].l++; }
    }
    return rec;
  }

  function startDraft(team) {
    me = team;
    const rec = standings2026();
    // a new random order every draft
    order = Object.keys(DIV_OF);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    pool = D.players.map(([name, team, slot, rating, age, line, pot, exp, dcap], i) => firstContract({ id: i, name, team, slot, rating, age, line, pot: pot || rating, exp: exp || 0, dcap: dcap || 0, rookieYear: exp ? 0 : D.season }));
    rosters = {}; open = {};
    for (const t of order) { rosters[t] = []; open[t] = Object.assign({}, D.slots); }
    pickNo = 0; filter = "All"; lastPicks = []; allPicks = []; view = "players"; viewTeam = null; boardRound = null;
    year = D.season; history = []; lastRec = null; lastChamp = null; nextId = D.players.length;
    picks = []; addPickYear(D.season + 1); addPickYear(D.season + 2); strRank = null;
    updateReplacement();
    if (HAS_GM) GM.preload(NAME[me]);
    runToMyPick();
  }

  // ---------- contracts and the salary cap ----------
  // Estimated contracts (not real ones): set by position, rating and age, and by draft spot for
  // players still on their first deal. Money is in millions per year.
  const CAP = 225, MIN_SAL = 0.9;
  // settings: salary cap on/off and how hard the other GMs are in trades (saved with the franchise)
  const SETTINGS_KEY = "bhg-franchise-settings";
  const TRADE_LEVELS = { easy: { label: "Easy", margin: -0.08, note: "GMs take deals that are a little worse for them" }, normal: { label: "Normal", margin: 0.08, note: "GMs want to win the deal by a little" }, hard: { label: "Hard", margin: 0.22, note: "GMs want to clearly win every deal" } };
  let settings = { cap: true, trade: "normal" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); } catch (e) { /* defaults */ }
  const tradeMargin = () => (TRADE_LEVELS[settings.trade] || TRADE_LEVELS.normal).margin;
  function setSetting(k, v) {
    settings[k] = v;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* fine */ }
  }
  function settingsHTML() {
    const seg = (k, opts) => `<div class="fr-seg" role="group">${opts.map(([v, l]) => `<button class="fr-segb${settings[k] === v ? " on" : ""}" data-k="${k}" data-v="${v}">${l}</button>`).join("")}</div>`;
    return `<div class="fr-settings">
      <div><span>Salary cap</span>${seg("cap", [[true, "On"], [false, "Off"]])}</div>
      <div><span>Trade difficulty</span>${seg("trade", Object.entries(TRADE_LEVELS).map(([k, x]) => [k, x.label]))}</div>
      <p class="in-note">${settings.cap ? "$225M for every team." : "No cap: sign and trade for anyone. Contracts still show, they just don't limit you."} ${TRADE_LEVELS[settings.trade].note}.</p>
    </div>`;
  }
  function bindSettings(redraw) {
    app.querySelectorAll(".fr-segb").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.k, v = k === "cap" ? b.dataset.v === "true" : b.dataset.v;
      setSetting(k, v); redraw();
    }));
  }
  const TOP_PAY = { QB: 58, EDGE: 42, WR: 38, IDL: 34, OT: 30, CB: 28, IOL: 23, LB: 21, S: 20, TE: 19, RB: 18 };
  const hash = (str) => { let h = 7; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return (Math.abs(h) % 1000) / 1000; };
  const r1 = (v) => Math.round(v * 10) / 10;
  function marketPay(p) {
    let v = TOP_PAY[p.slot] * Math.pow(Math.max(0, (p.rating - 55) / 44), 2.4);
    if (p.age >= 31) v *= Math.max(0.5, 1 - 0.07 * (p.age - 30));
    return Math.max(1.2, v);
  }
  const yearsFor = (age, roll) => age <= 28 ? 2 + Math.floor(roll * 4) : age <= 31 ? 1 + Math.floor(roll * 3) : 1 + Math.floor(roll * 2);
  // Rookie scale: year 1 set by draft spot ($10.0M at #1, about $1M late), then it steps up each year
  // (#1 goes $10.0M, $13.0M, $15.6M, $18.2M); the minimum part rises a little too.
  const rkBaseOf = (n) => r1(0.9 + 9.1 * Math.exp(-n / 22));     // n = overall pick, 0 = first
  const RK_STEP = [1, 1.316, 1.589, 1.862];
  const rkHit = (base, k) => r1(0.9 + 0.12 * k + (base - 0.9) * RK_STEP[Math.min(3, k)]);
  function firstContract(p) {
    if ((p.exp <= 3 && p.rating < 88) || p.exp <= 2) {           // still on the rookie deal
      const n = p.dcap ? Math.max(0, Math.round(300 - 300 * p.dcap) - 1) : 299;   // back to the pick number
      p.rkBase = rkBaseOf(n);
      p.sal = rkHit(p.rkBase, p.exp);
      p.yrs = Math.max(1, 4 - p.exp);
    } else {
      p.sal = r1(marketPay(p) * (0.85 + 0.3 * hash(p.name + "s")));
      p.yrs = yearsFor(p.age || 26, hash(p.name + "y"));
    }
    return p;
  }
  // what a player wants on a new deal (free agent or re-sign)
  const askFor = (p) => ({ sal: r1(marketPay(p) * (0.9 + 0.2 * Math.random())), yrs: yearsFor(p.age || 26, Math.random()) });
  const price = (p) => (p.ask ? p.ask.sal : p.sal);
  const payroll = (t) => rosters[t].reduce((n, p) => n + (p.expiring ? 0 : p.sal), 0);
  const capSpace = (t) => (settings.cap ? CAP - payroll(t) : 1e6);
  const spotsLeft = (t) => Object.values(open[t]).reduce((a, b) => a + b, 0);
  // you have to keep enough room to fill every other open spot with a minimum deal
  const canAfford = (t, p) => price(p) <= capSpace(t) - MIN_SAL * Math.max(0, spotsLeft(t) - 1) + 0.001;
  const money = (v) => `$${v.toFixed(1)}M`;
  const deal = (p) => `${money(price(p))}${p.ask ? ` · ${p.ask.yrs} yr${p.ask.yrs > 1 ? "s" : ""}` : ` · ${p.yrs} yr${p.yrs > 1 ? "s" : ""}${p.rkBase ? " · rookie deal" : ""}`}`;
  // a tag for players in their first season
  const rkTag = (p) => (p.rookieYear === year ? ` <span class="fr-rktag">Rookie</span>` : "");
  function capBar(t) {
    if (!settings.cap) return `<div class="fr-capbar"><div><span>Salary cap</span> <b>Off</b> <span>· payroll ${money(payroll(t))}${spotsLeft(t) ? ` · ${spotsLeft(t)} spot${spotsLeft(t) > 1 ? "s" : ""} to fill` : ""}</span></div></div>`;
    const sp = capSpace(t), pct = Math.max(0, Math.min(100, (payroll(t) / CAP) * 100));
    return `<div class="fr-capbar${sp < 10 ? " low" : ""}"><div><span>Cap space</span> <b>${money(sp)}</b> <span>of ${money(CAP)}${spotsLeft(t) ? ` · ${spotsLeft(t)} spot${spotsLeft(t) > 1 ? "s" : ""} to fill` : ""}</span></div><i style="width:${pct.toFixed(1)}%"></i></div>`;
  }

  const teamAt = (n) => { const r = Math.floor(n / 32), i = n % 32; return order[r % 2 ? 31 - i : i]; };
  const roundOf = (n) => Math.floor(n / 32) + 1;

  // Computer GMs draft on value over the player they could get later at that spot, weighted by how much the spot matters.
  // "Later" = the best player left at that spot once every team that still needs one has taken one.
  let repl = {};
  function updateReplacement() {
    repl = {};
    for (const slot of ORDER) {
      let need = 0;
      for (const t in open) need += open[t][slot];
      const left = pool.filter((p) => p.slot === slot);       // pool is best first
      repl[slot] = left.length ? left[Math.min(left.length - 1, Math.max(0, need - 1))].rating : 50;
    }
  }

  function cpuChoose(t) {
    if (pickNo % 8 === 0) updateReplacement();
    let best = null, bestV = -1e9;
    const left = open[t];
    let cheapest = null;
    for (const p of pool) {
      if (!left[p.slot]) continue;
      if (!cheapest || price(p) < price(cheapest)) cheapest = p;
      if (!canAfford(t, p)) continue;
      // half positional value, half best player available, a little for cost, so stars at any spot still go early
      const v = (1 + POS_W[p.slot]) / 2 * (p.rating - repl[p.slot]) - 0.1 * price(p) + (Math.random() * 6 - 3);
      if (v > bestV) { bestV = v; best = p; }
    }
    return best || cheapest;
  }

  function take(t, p) {
    pool.splice(pool.indexOf(p), 1);
    rosters[t].push(p);
    open[t][p.slot]--;
    lastPicks.unshift({ n: pickNo + 1, t, p });
    allPicks.push({ n: pickNo + 1, round: roundOf(pickNo), t, p });
    if (lastPicks.length > 8) lastPicks.pop();
    pickNo++;
  }

  function runToMyPick() {
    while (pickNo < 32 * ROUNDS && teamAt(pickNo) !== me) take(teamAt(pickNo), cpuChoose(teamAt(pickNo)));
    if (pickNo >= 32 * ROUNDS) return showSeason();
    saveGame("draft");
    renderDraft();
  }

  function myPick(p) {
    take(me, p);
    const n = pickNo;
    // a quick reaction, then the other GMs pick
    renderDraft(p);
    setTimeout(() => { if (pickNo === n) runToMyPick(); }, 650);
  }

  if (/[?&]frdebug/.test(location.search)) window.__fr = { rosters: () => rosters, order: () => order, pool: () => pool, open: () => open, rk: () => rk, tv: (p) => tradeValue(p) };

  function autoRest() {
    while (pickNo < 32 * ROUNDS) take(teamAt(pickNo), cpuChoose(teamAt(pickNo)));
    showSeason();
  }

  // stay: re-draw in place (a filter, sort, tab or team change) without jumping back to the top
  function renderDraft(justTook, stay) {
    const anchor = stay && app.querySelector(".fr-tabs");
    const before = anchor ? anchor.getBoundingClientRect().top : 0;
    const chipsLeft = stay && app.querySelector(".fr-chips") ? app.querySelector(".fr-chips").scrollLeft : 0;
    const done = pickNo >= 32 * ROUNDS;
    const round = roundOf(Math.min(pickNo, 32 * ROUNDS - 1));
    const left = open[me];
    const slots = ORDER.filter((s) => left[s] > 0);
    if (filter !== "All" && !left[filter]) filter = "All";
    let list = pool.filter((p) => left[p.slot] > 0 && (filter === "All" || p.slot === filter));
    if (sortBy === "pot") list = list.slice().sort((a, b) => b.pot - a.pot || b.rating - a.rating);
    list = list.slice(0, 40);
    const mood = justTook ? (justTook.rating >= 92 ? "happy" : justTook.rating < 70 ? "shocked" : "neutral") : "neutral";
    const line = justTook
      ? (justTook.rating >= 92 ? pickOne(["Franchise guy. Done.", "That's a cornerstone.", "Somebody check on the other 31 GMs."])
        : justTook.rating < 70 ? pickOne(["Bold.", "I'm sure he's great in the locker room.", "We'll call that a project."])
        : pickOne(["Solid. Keep stacking.", "Good value right there.", "He fits what we do."]))
      : `Round ${round} · pick ${pickNo + 1} of ${32 * ROUNDS} · you pick #${order.indexOf(me) + 1} in round 1`;
    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${justTook ? "YOU TOOK" : `ON THE CLOCK · ROUND ${round}`}</span>
          <b>${justTook ? esc(justTook.name) : esc(NAME[me] || me)}</b>
          <span class="fr-quote">${esc(line)}</span>
        </div>
        ${HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[me], mood, 84)}</div>` : ""}
      </div>
      ${done ? "" : capBar(me)}
      ${done || justTook ? "" : `
      <div class="fr-tabs" role="tablist">
        ${[["suggest", "Suggested"], ["players", "Available"], ["board", `Picks (${allPicks.length})`], ["teams", "Teams"]].map(([k, l]) => `<button class="fr-tab${view === k ? " on" : ""}" role="tab" aria-selected="${view === k}" data-v="${k}">${l}</button>`).join("")}
      </div>
      ${view === "players" ? `
      <div class="fr-chips" role="group" aria-label="Filter by position">
        ${["All", ...slots].map((s) => `<button class="fr-chip${s === filter ? " on" : ""}" data-f="${s}">${s === "All" ? "" : `<b class="fr-dot" data-p="${s}"></b>`}${s}${s === "All" ? "" : ` <i>${left[s]}</i>`}</button>`).join("")}
      </div>
      <div class="fr-sort" role="group" aria-label="Sort by">Sort: ${[["rating", "Rating"], ["pot", "Potential"]].map(([k, l]) => `<button class="fr-sortb${sortBy === k ? " on" : ""}" data-s="${k}">${l}</button>`).join("")}</div>
      <ol class="fr-board">
        ${list.map((p) => `
          <li class="fr-row">
            <span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span>
            <span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} ${p.team}${p.age ? ` · Age ${p.age}` : ""} · ${potTag(p)}</span><span class="fr-money">${deal(p)}</span><span>${esc(p.line)}</span></span>
            ${canAfford(me, p) ? `<button class="fr-draft" data-id="${p.id}">Draft</button>` : `<span class="fr-nocap">Over<br>cap</span>`}
          </li>`).join("")}
      </ol>
      <button class="secondary gm-wide fr-auto" id="fr-auto">Auto-draft the rest for me</button>` : view === "suggest" ? suggestHTML() : view === "board" ? boardHTML() : teamsHTML()}`}
      ${justTook || done ? `<h2 class="fr-h2">Your lineup · ${rosters[me].length}/22</h2>${lineupHTML(me)}` : ""}
      ${lastPicks.length && view === "players" ? `<h2 class="fr-h2">Latest picks</h2><ol class="fr-feed">${lastPicks.map((x) => `<li>${gm(x.t, x.p.rating >= 90 ? "happy" : "neutral", 26)}<span><b>${x.n}. ${esc(short(x.t))}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · ${x.p.rating}</span></li>`).join("")}</ol>` : ""}`;
    app.querySelectorAll(".fr-tab").forEach((b) => b.addEventListener("click", () => { view = b.dataset.v; if (view === "board") boardRound = null; renderDraft(null, true); }));
    const sel = $("fr-team-pick");
    if (sel) sel.addEventListener("change", () => { viewTeam = sel.value; renderDraft(null, true); });
    const rsel = $("fr-round-pick");
    if (rsel) rsel.addEventListener("change", () => { boardRound = Number(rsel.value); renderDraft(null, true); });
    app.querySelectorAll(".fr-sortb").forEach((b) => b.addEventListener("click", () => { sortBy = b.dataset.s; renderDraft(null, true); }));
    app.querySelectorAll(".fr-chip").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; renderDraft(null, true); }));
    app.querySelectorAll(".fr-draft").forEach((b) => b.addEventListener("click", () => {
      const p = pool.find((x) => x.id === Number(b.dataset.id));
      if (p && teamAt(pickNo) === me && canAfford(me, p)) myPick(p);
    }));
    const auto = $("fr-auto");
    if (auto) auto.addEventListener("click", autoRest);
    if (stay) {
      const chips = app.querySelector(".fr-chips");
      if (chips) chips.scrollLeft = chipsLeft;
      const now = app.querySelector(".fr-tabs");
      if (anchor && now) window.scrollBy(0, now.getBoundingClientRect().top - before);
    } else if (!justTook && view === "players") app.scrollIntoView({ block: "start" });
  }

  // the best fits for your next pick, with the reasons why
  function suggestHTML() {
    updateReplacement();
    const left = open[me];
    // how many picks the other teams make before your next turn
    let gap = 0;
    for (let n = pickNo + 1; n < 32 * ROUNDS && teamAt(n) !== me; n++) gap++;
    let need = 0; const needBy = {};
    for (const s of ORDER) { needBy[s] = 0; for (const t in open) needBy[s] += open[t][s]; need += needBy[s]; }
    const bySlot = {};
    for (const p of pool) (bySlot[p.slot] = bySlot[p.slot] || []).push(p);
    const scored = [];
    for (const s of ORDER) {
      if (!left[s] || !bySlot[s]) continue;
      const list = bySlot[s];
      // roughly how many of this position go before you pick again
      const gone = Math.round(gap * (needBy[s] / Math.max(1, need)));
      const later = list[Math.min(list.length - 1, gone + 1)] || list[list.length - 1];
      list.filter((p) => canAfford(me, p)).slice(0, 3).forEach((p, i) => {
        const drop = p.rating - later.rating;
        const bargain = p.rating >= 80 && price(p) <= marketPay(p) * 0.5;
        const v = (1 + POS_W[s]) / 2 * (p.rating - repl[s]) + 0.6 * Math.max(0, drop) + 0.15 * (p.pot - p.rating) - 0.12 * price(p) + (bargain ? 3 : 0);
        const why = [];
        if (bargain) why.push(`Bargain: ${money(price(p))} for ${p.yrs} more yr${p.yrs > 1 ? "s" : ""}`);
        if (i === 0) why.push(`Best ${s} left`);
        if (drop >= 4) why.push(`Big drop: next ${s} is ~${later.rating} by your next pick`);
        else if (i === 0 && drop <= 1) why.push(`Plenty of ${s}s left, could wait`);
        if (POS_W[s] >= 1.45) why.push(`${s} matters most for winning`);
        if (p.pot - p.rating >= 6) why.push(`Room to grow (pot ${p.pot})`);
        if (left[s] === 1 && i === 0) why.push(`Fills your last ${s} spot`);
        scored.push({ p, v, why });
      });
    }
    scored.sort((a, b) => b.v - a.v);
    const top = scored.slice(0, 6);
    return `<p class="in-note">Picked for your team: value at the position, cost against your cap, what's needed and who'll be gone before your next pick (${gap} picks away).</p>
      <ol class="fr-board fr-suggest">${top.map((x, i) => `
        <li class="fr-row${i === 0 ? " top" : ""}">
          <span class="fr-ovr${x.p.rating >= 90 ? " elite" : x.p.rating >= 80 ? " good" : ""}">${x.p.rating}</span>
          <span class="fr-who"><b>${i === 0 ? "★ " : ""}${esc(x.p.name)}${rkTag(x.p)}</b><span>${pos(x.p.slot)} ${x.p.team}${x.p.age ? ` · Age ${x.p.age}` : ""} · ${potTag(x.p)}</span><span class="fr-money">${deal(x.p)}</span><span class="fr-why">${x.why.slice(0, 2).map(esc).join(" · ") || "Solid value here"}</span></span>
          <button class="fr-draft" data-id="${x.p.id}">Draft</button>
        </li>`).join("")}</ol>`;
  }

  // one round of picks, in order, top to bottom; picks not made yet show who's up
  let boardRound = null;
  function boardHTML() {
    const cur = roundOf(Math.min(pickNo, 32 * ROUNDS - 1));
    if (!boardRound || boardRound > cur) boardRound = cur;
    const r = boardRound;
    let html = `<label class="fr-pick-label" for="fr-round-pick">Round</label>
      <select class="fr-select" id="fr-round-pick">${Array.from({ length: cur }, (_, i) => i + 1).map((n) => `<option value="${n}"${n === r ? " selected" : ""}>Round ${n}${n === cur && pickNo < 32 * ROUNDS ? " · now" : ""}</option>`).join("")}</select>
      <ol class="fr-feed fr-allpicks">`;
    for (let n = (r - 1) * 32; n < r * 32; n++) {
      const x = allPicks[n], t = x ? x.t : teamAt(n);
      html += x
        ? `<li class="${t === me ? "mine" : ""}">${gm(t, "neutral", 26)}<span><b>${n + 1}. ${esc(short(t))}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · <span class="fr-r">${x.p.rating}</span></span></li>`
        : `<li class="upcoming${t === me ? " mine" : ""}">${gm(t, "neutral", 26)}<span><b>${n + 1}. ${esc(short(t))}</b> ${n === pickNo ? (t === me ? "You're on the clock" : "On the clock") : "-"}</span></li>`;
    }
    return html + "</ol>";
  }

  // any team's lineup so far
  function teamsHTML() {
    const teams = order.slice().sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    if (!viewTeam) viewTeam = me;                     // your own team first
    const opt = (t) => `<option value="${t}"${t === viewTeam ? " selected" : ""}>${t === me ? "Your team · " : ""}${esc(NAME[t] || t)} · picks #${order.indexOf(t) + 1}</option>`;
    return `<label class="fr-pick-label" for="fr-team-pick">Team</label>
      <select class="fr-select" id="fr-team-pick">${opt(me)}${teams.filter((t) => t !== me).map(opt).join("")}</select>
      <h2 class="fr-h2">${viewTeam === me ? "Your lineup" : esc(NAME[viewTeam] || viewTeam)} · ${rosters[viewTeam].length}/22 · ${money(payroll(viewTeam))}</h2>
      ${lineupHTML(viewTeam)}`;
  }

  // potential, with a little arrow when there's room to grow
  function potTag(p) {
    const up = p.pot - p.rating;
    return `<span class="fr-pot${up >= 8 ? " big" : ""}">Pot ${p.pot}${up >= 3 ? " ▲" : ""}</span>`;
  }

  function lineupHTML(t, opts) {
    const r = rosters[t];
    const rows = [];
    for (const s of ORDER) {
      const mine = r.filter((p) => p.slot === s).sort((a, b) => b.rating - a.rating).slice(0, D.slots[s]);
      for (let i = 0; i < D.slots[s]; i++) {
        const p = mine[i];
        rows.push(`<li class="${p ? "" : "empty"}"><span class="fr-slot">${pos(s)}</span>${p ? `<span class="fr-lname">${esc(p.name)}<i>${p.rookieYear === year ? `<em class="fr-rkmini">Rookie</em> · ` : ""}${p.age ? `Age ${p.age} · ` : ""}Pot ${p.pot} · ${p.expiring ? "Contract up" : money(p.sal)}</i></span><span class="fr-ovr small${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span>` : `<span class="fr-lname">-</span>`}</li>`);
      }
    }
    const shown = new Set();
    for (const s of ORDER) r.filter((p) => p.slot === s).sort((a, b) => b.rating - a.rating).slice(0, D.slots[s]).forEach((p) => shown.add(p));
    const b = r.filter((p) => !shown.has(p)).sort((a, c) => c.rating - a.rating);
    const benchHTML = b.length ? `<h3 class="fr-round">Bench · ${b.length}/${BENCH}</h3><ol class="fr-board fr-bench">${b.map((p) => `<li class="fr-row"><span class="fr-ovr${p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">${p.expiring ? "Contract up" : `${money(p.sal)} · ${p.yrs} yr${p.yrs > 1 ? "s" : ""}`}</span></span>${opts && opts.release && !p.expiring ? `<button class="fr-letgo fr-release" data-id="${p.id}">Release</button>` : ""}</li>`).join("")}</ol>` : "";
    return `<ol class="fr-lineup">${rows.join("")}</ol>${benchHTML}`;
  }

  // ---------- 3. the season ----------

  // the best players at each spot start; everyone else is on the bench
  const BENCH = 8;
  function starters(t) {
    const out = [];
    for (const s of ORDER) out.push(...rosters[t].filter((p) => p.slot === s && !p.expiring).sort((a, b) => b.rating - a.rating).slice(0, D.slots[s]));
    return out;
  }
  const bench = (t) => { const st = new Set(starters(t)); return rosters[t].filter((p) => !st.has(p)); };
  function recalcOpen(t) {
    for (const s of ORDER) open[t][s] = Math.max(0, D.slots[s] - rosters[t].filter((p) => p.slot === s).length);
  }

  function strength(t) {
    let off = 0, def = 0;
    for (const p of starters(t)) {
      if (OFF_W[p.slot]) off += OFF_W[p.slot] * p.rating;
      if (DEF_W[p.slot]) def += DEF_W[p.slot] * p.rating;
    }
    return { off, def, ovr: Math.round((off + def) / 2) };
  }

  function poisson(m) {
    const L = Math.exp(-Math.max(0.01, m)); let k = 0, p = 1;
    do { k++; p *= Math.random(); } while (p > L);
    return k - 1;
  }

  function score(off, oppDef, edge) {               // edge: +1.3 at home, -1.3 on the road, 0 neutral
    const mean = Math.max(6, 22 + 0.85 * (off - oppDef) + edge);
    return 7 * poisson(mean * 0.72 / 7) + 3 * poisson(mean * 0.28 / 3);
  }

  function playGame(a, h, neutral) {
    const A = STR[a], H = STR[h];
    let as = score(A.off, H.def, neutral ? 0 : -1.3), hs = score(H.off, A.def, neutral ? 0 : 1.3);
    if (as === hs) {                                   // overtime: the better team usually wins it
      const pA = 0.5 + (A.ovr - H.ovr) * 0.03;
      if (Math.random() < pA) as += 3; else hs += 3;
    }
    return { a, h, as, hs };
  }

  let STR = {};
  let season = null;

  function showSeason() {
    STR = {};
    for (const t in rosters) STR[t] = strength(t);
    const rec = {};
    for (const t in rosters) rec[t] = { w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0 };
    const mine = [];
    for (const [week, a, h] of D.schedule) {
      const g = playGame(a, h, false);
      const win = g.as > g.hs ? a : h, lose = win === a ? h : a;
      rec[win].w++; rec[lose].l++;
      rec[a].pf += g.as; rec[a].pa += g.hs; rec[h].pf += g.hs; rec[h].pa += g.as;
      if (DIV_OF[a] === DIV_OF[h]) { rec[win].dw++; rec[lose].dl++; }
      if (a === me || h === me) mine.push(Object.assign({ week }, g));
    }
    // the playoffs are decided now too, so the whole season is saved before you watch it
    season = { rec, mine, po: playoffs(rec) };
    saveGame("season");
    const rank = Object.keys(STR).sort((x, y) => STR[y].ovr - STR[x].ovr).indexOf(me) + 1;

    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${year} SEASON${history.length ? ` · YEAR ${history.length + 1}` : ""}</span>
          <b>${esc(NAME[me])}</b>
          <span class="fr-quote" id="fr-sline">Team rating ${STR[me].ovr} · #${rank} of 32. Let's play.</span>
        </div>
        ${HAS_GM ? `<div class="fr-clock-gm" id="fr-sgm">${GM.img(NAME[me], "neutral", 84)}</div>` : ""}
      </div>
      <div class="fr-record"><b id="fr-rec">0-0</b><span>Offense ${Math.round(STR[me].off)} · Defense ${Math.round(STR[me].def)}</span></div>
      <button class="secondary gm-wide" id="fr-skip">Skip to the end</button>
      <ol class="fr-games fr-games-live" id="fr-games"></ol>`;
    let i = 0, w = 0, l = 0, timer = null;
    const list = $("fr-games");
    app.scrollIntoView({ block: "start" });
    const step = () => {
      if (i >= mine.length) return finishSeason();
      const g = mine[i++];
      const home = g.h === me, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h;
      const won = us > them;
      if (won) w++; else l++;
      list.insertAdjacentHTML("beforeend", `<li class="${won ? "win" : "loss"}"><span class="fr-wk">W${g.week}</span>${gm(opp, won ? "disappointed" : "happy", 26)}<span class="fr-opp">${home ? "vs" : "@"} ${esc(short(opp))}</span><b>${won ? "W" : "L"} ${us}-${them}</b></li>`);
      $("fr-rec").textContent = `${w}-${l}`;
      if (HAS_GM) GM.setMood(app.querySelector("#fr-sgm .gm"), won ? "happy" : (us + 14 <= them ? "angry" : "disappointed"));
      $("fr-sline").textContent = won ? pickOne(["Too easy.", "That's how we do it.", "Book it.", "Next."]) : pickOne(["Unacceptable.", "Film room. Now.", "We'll be back.", "Somebody's getting cut."]);
      list.scrollTo({ top: list.scrollHeight, behavior: "smooth" });   // scroll the games box, not the page
      timer = setTimeout(step, 420);
    };
    $("fr-skip").addEventListener("click", () => { clearTimeout(timer); finishSeason(); });
    timer = setTimeout(step, 600);
  }

  // ---------- 4. standings and playoffs ----------

  function ranked(teams, rec) {
    return teams.slice().sort((x, y) => {
      const a = rec[x], b = rec[y];
      return (b.w - b.l) - (a.w - a.l) || (b.dw - b.dl) - (a.dw - a.dl) || (b.pf - b.pa) - (a.pf - a.pa) || STR[y].ovr - STR[x].ovr;
    });
  }

  function seeds(conf, rec) {
    const divs = Object.keys(DIVS).filter((d) => d.startsWith(conf));
    const winners = ranked(divs.map((d) => ranked(DIVS[d], rec)[0]), rec);
    const rest = ranked(divs.flatMap((d) => DIVS[d]).filter((t) => !winners.includes(t)), rec).slice(0, 3);
    return winners.concat(rest);                       // seeds 1-7
  }

  const ROUND_NAMES = ["Wild Card", "Divisional", "Conference Championship", "Super Bowl"];

  function playoffs(rec) {
    const log = [];                                    // {round, a, h, as, hs}
    const play = (round, hi, lo, neutral) => {
      const g = playGame(lo, hi, neutral);             // the higher seed hosts
      log.push(Object.assign({ round }, g));
      return g.hs > g.as ? hi : lo;
    };
    const champs = {};
    for (const conf of ["AFC", "NFC"]) {
      const s = seeds(conf, rec);
      let alive = [s[0], play(0, s[1], s[6]), play(0, s[2], s[5]), play(0, s[3], s[4])];
      alive.sort((x, y) => s.indexOf(x) - s.indexOf(y));
      alive = [play(1, alive[0], alive[3]), play(1, alive[1], alive[2])].sort((x, y) => s.indexOf(x) - s.indexOf(y));
      champs[conf] = play(2, alive[0], alive[1]);
      champs[conf + "seeds"] = s;
    }
    const sb = play(3, champs.AFC, champs.NFC, true);
    return { log, champ: sb, seeds: { AFC: champs.AFCseeds, NFC: champs.NFCseeds } };
  }

  function finishSeason() {
    const { rec } = season;
    const po = season.po || playoffs(rec);
    const conf = DIV_OF[me].slice(0, 3);
    const seed = po.seeds[conf].indexOf(me) + 1;
    const myGames = po.log.filter((g) => g.a === me || g.h === me);
    const lastG = myGames[myGames.length - 1];
    const r = rec[me];
    const div = ranked(DIVS[DIV_OF[me]], rec);
    let result, mood, short_;
    if (po.champ === me) { result = "Super Bowl champions"; mood = "happy"; short_ = "won the Super Bowl"; }
    else if (!seed) { result = "Missed the playoffs"; mood = r.w <= 5 ? "angry" : "disappointed"; short_ = "missed the playoffs"; }
    else {
      const rn = ROUND_NAMES[lastG.round];
      result = lastG.round === 3 ? "Lost the Super Bowl" : `Lost in the ${rn} round`.replace("Conference Championship round", "Conference Championship");
      mood = lastG.round >= 2 ? "disappointed" : "shocked";
      short_ = result.toLowerCase();
    }
    const record = `${r.w}-${r.l}`;
    const text = `${record}, ${short_}`;
    if (!season.done) {                                // only once, even if you reopen the results
      lastRec = rec; lastChamp = po.champ;
      history.push({ year, record, result: short_, champ: po.champ === me });
      saveBest(text, r.w, po.champ === me, myGames.length);
      season.done = true;
      saveGame("results");
    }
    const rings = history.filter((h) => h.champ).length;

    const gameRow = (g) => {
      const home = g.h === me, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h;
      return `<li class="${us > them ? "win" : "loss"}"><span class="fr-wk">${ROUND_NAMES[g.round].replace("Conference Championship", "Conf. title")}</span>${gm(opp, us > them ? "disappointed" : "happy", 26)}<span class="fr-opp">${g.round === 3 ? "vs" : home ? "vs" : "@"} ${esc(short(opp))}</span><b>${us > them ? "W" : "L"} ${us}-${them}</b></li>`;
    };
    const confTable = (c) => po.seeds[c].map((t, i) => `<li class="${t === me ? "me" : ""}"><span class="fr-seed">${i + 1}</span>${esc(short(t))}<b>${rec[t].w}-${rec[t].l}</b></li>`).join("");

    app.innerHTML = `
      <div class="fr-result">
        ${HAS_GM ? `<div class="fr-result-gm">${GM.img(NAME[me], mood, 150)}</div>` : ""}
        <span class="fr-eyebrow">${year} ${esc(NAME[me]).toUpperCase()}${history.length > 1 ? ` · YEAR ${history.length}` : ""}</span>
        <h2 class="fr-big">${record}</h2>
        <p class="fr-headline">${result}${po.champ === me ? " 🏆" : ""}</p>
        <p class="in-note">${div.indexOf(me) + 1}${["st", "nd", "rd", "th"][Math.min(3, div.indexOf(me))]} in the ${DIV_OF[me]}${seed ? ` · ${conf} #${seed} seed` : ""} · ${r.pf} points for, ${r.pa} against</p>
      </div>
      <button class="start gm-wide" id="fr-next">Next season: ${year + 1} →</button>
      <div class="bz-buttons">
        <button class="secondary" id="fr-share">Share</button>
        <button class="secondary" id="fr-again">New franchise</button>
      </div>
      <p class="in-note" id="fr-share-note" role="status"></p>
      ${history.length > 1 ? `<h2 class="fr-h2">Franchise history${rings ? ` · ${rings} ring${rings > 1 ? "s" : ""} 🏆` : ""}</h2><ol class="fr-hist">${history.slice().reverse().map((h) => `<li class="${h.champ ? "champ" : ""}"><span>${h.year}</span><b>${h.record}</b><span>${esc(h.result)}${h.champ ? " 🏆" : ""}</span></li>`).join("")}</ol>` : ""}
      ${myGames.length ? `<h2 class="fr-h2">Your playoff run</h2><ol class="fr-games">${myGames.map(gameRow).join("")}</ol>` : ""}
      <h2 class="fr-h2">Champion</h2>
      <div class="fr-champ">${gm(po.champ, "happy", 44)}<span><b>${esc(NAME[po.champ])}</b><span>${rec[po.champ].w}-${rec[po.champ].l} · team rating ${STR[po.champ].ovr}</span></span></div>
      <div class="fr-confs">
        <div><h3>AFC seeds</h3><ol class="fr-seeds">${confTable("AFC")}</ol></div>
        <div><h3>NFC seeds</h3><ol class="fr-seeds">${confTable("NFC")}</ol></div>
      </div>
      <h2 class="fr-h2">Your season</h2>
      <ol class="fr-games">${season.mine.map((g) => {
        const home = g.h === me, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h;
        return `<li class="${us > them ? "win" : "loss"}"><span class="fr-wk">W${g.week}</span>${gm(opp, us > them ? "disappointed" : "happy", 26)}<span class="fr-opp">${home ? "vs" : "@"} ${esc(short(opp))}</span><b>${us > them ? "W" : "L"} ${us}-${them}</b></li>`;
      }).join("")}</ol>
      <h2 class="fr-h2">Your lineup · team rating ${STR[me].ovr}</h2>
      ${lineupHTML(me)}`;
    $("fr-again").addEventListener("click", () => { if (history.length < 2 || confirmNew()) showPickTeam(); });
    $("fr-next").addEventListener("click", offseason);
    $("fr-share").addEventListener("click", () => share(text, record, result, mood));
    app.scrollIntoView({ block: "start" });
  }

  // no browser pop-ups: a second tap on the button confirms
  let newArmed = 0;
  function confirmNew() {
    const b = $("fr-again");
    if (Date.now() - newArmed < 4000) return true;
    newArmed = Date.now();
    b.textContent = "Tap again to start over";
    setTimeout(() => { if (b.isConnected) b.textContent = "New franchise"; }, 4000);
    return false;
  }

  // ---------- 5. the offseason: everyone gets a year older ----------

  const PEAK = { QB: 30, RB: 25, WR: 27, TE: 28, OT: 28, IOL: 28, EDGE: 27, IDL: 27, LB: 26, CB: 26, S: 27 };
  const MAXR = { QB: 99, WR: 99, EDGE: 99, RB: 97, TE: 97, OT: 97, CB: 97, IDL: 97, IOL: 95, LB: 95, S: 95 };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function agePlayer(p) {
    const before = p.rating;
    p.age = (p.age || 26) + 1;
    const peak = PEAK[p.slot], past = p.age - peak;
    if (past <= 0 || p.pot > p.rating) {               // still has room to grow (or you said he does)
      // growing: close part of the gap to potential, with some luck either way
      if (past <= 0) p.pot = Math.min(MAXR[p.slot], Math.max(p.rating, p.pot + Math.round(rnd(-3, 3))));
      p.rating = Math.min(p.pot, Math.round(p.rating + (p.pot - p.rating) * rnd(0.25, 0.6) + rnd(-1, 2)));
    } else {
      // past the peak: slow at first, then faster (running backs fall off first)
      const drop = (past <= 2 ? rnd(0, 2) : past <= 4 ? rnd(1, 4) : rnd(3, 7)) * (p.slot === "RB" ? 1.5 : p.slot === "QB" ? 0.7 : 1);
      p.rating = Math.max(40, Math.round(p.rating - drop));
      p.pot = p.rating;
    }
    p.change = p.rating - before;
  }

  function retires(p) {
    const a = p.age;
    let chance = a >= 39 ? 0.9 : a >= 37 ? 0.55 : a >= 35 ? 0.3 : a >= 33 ? 0.12 : a >= 31 ? 0.04 : 0;
    if (p.slot === "RB" && a >= 30) chance += 0.15;
    if (p.slot === "QB") chance *= 0.6;
    if (p.rating < 65 && a >= 29) chance += 0.2;
    return Math.random() < chance;
  }

  let offseasonInfo = null;

  function offseason() {
    year++;
    const retired = [];
    for (const t in rosters) {
      rosters[t] = rosters[t].filter((p) => {
        agePlayer(p);
        if (retires(p)) { retired.push({ t, p }); return false; }
        return true;
      });
      recalcOpen(t);
    }
    pool = pool.filter((p) => { agePlayer(p); return !retires(p); });
    // contracts: a year comes off every deal; free agents set a new asking price
    for (const p of pool) p.ask = askFor(p);
    const expired = [];
    for (const t in rosters) for (const p of rosters[t]) {
      p.yrs--;
      if (p.yrs <= 0) { p.expiring = true; p.ask = askFor(p); }
      else if (p.rkBase) p.sal = rkHit(p.rkBase, 4 - p.yrs);       // rookie deals step up each year
    }
    updateReplacement();
    for (const t in rosters) {
      if (t === me) continue;
      // computer GMs keep the guys worth the money, and let the rest walk
      for (const p of rosters[t].filter((x) => x.expiring).sort((a, b) => b.rating - a.rating)) {
        if (p.rating >= repl[p.slot] - 1 && p.ask.sal <= capSpace(t) - MIN_SAL * spotsLeft(t)) resign(p);
        else { letGo(t, p); expired.push({ t, p }); }
      }
    }
    pool.sort((a, b) => b.rating - a.rating);
    // worst record picks first in the rookie draft and fills its holes first in free agency; the champ goes last
    const worstFirst = Object.keys(rosters).sort((a, b) => (lastRec[a].w - lastRec[b].w) || (lastRec[a].pf - lastRec[a].pa) - (lastRec[b].pf - lastRec[b].pa));
    if (lastChamp) { worstFirst.splice(worstFirst.indexOf(lastChamp), 1); worstFirst.push(lastChamp); }
    const myIdx = worstFirst.indexOf(me);
    offseasonInfo = { retired, expired, worstFirst, before: worstFirst.slice(0, myIdx), after: worstFirst.slice(myIdx + 1), phase: "contracts", rookies: [] };
    offseasonInfo.offersIn = genOffers();
    renderOffseason();
  }

  function resign(p) { p.sal = p.ask.sal; p.yrs = p.ask.yrs; delete p.ask; delete p.expiring; delete p.rkBase; }
  function letGo(t, p) {
    rosters[t].splice(rosters[t].indexOf(p), 1); recalcOpen(t);
    delete p.expiring; p.ask = p.ask || askFor(p); p.team = t; pool.push(p);
  }
  function sign(t, p) {
    pool.splice(pool.indexOf(p), 1);
    if (p.ask) { p.sal = p.ask.sal; p.yrs = p.ask.yrs; delete p.ask; delete p.rkBase; }
    p.change = p.change || 0; rosters[t].push(p); recalcOpen(t);
  }

  function fillTeam(t) {
    let p;
    while (Object.values(open[t]).some((n) => n > 0) && (p = cpuChoose(t))) sign(t, p);
  }

  // ---------- trades ----------
  // What a GM thinks a player is worth: rating (curved, so stars are worth a lot more), how much the spot
  // matters, age and upside, and the contract (a cheap deal is worth more, an overpay less).
  function tradeValue(p) {
    let v = Math.pow(Math.max(0, p.rating - 58), 1.8) * (0.6 + 0.4 * POS_W[p.slot]) / 10;
    const age = p.age || 27;
    if (age <= 25) v *= 1 + 0.03 * Math.max(0, p.pot - p.rating);
    else if (age >= 30) v *= Math.max(0.35, 1 - 0.09 * (age - 29));
    v += (marketPay(p) - p.sal) * Math.min(p.yrs, 3) * 0.6;
    return Math.max(-40, v);                            // a bad contract can be worth less than nothing
  }
  // would he start for this team (after the trade)?
  const startsFor = (t, p, leaving) => {
    const st = rosters[t].filter((x) => x.slot === p.slot && !leaving.includes(x)).sort((a, b) => b.rating - a.rating).slice(0, D.slots[p.slot]);
    return st.length < D.slots[p.slot] || st[st.length - 1].rating < p.rating;
  };
  const weakestStarter = (t, sl) => { const st = rosters[t].filter((x) => x.slot === sl).sort((a, b) => b.rating - a.rating).slice(0, D.slots[sl]); return st.length < D.slots[sl] ? 0 : st[st.length - 1].rating; };

  // ----- draft picks: rounds 1-3 of the next two drafts, owned by whoever has them -----
  let picks = [];                                       // {id, year, round, orig, owner}
  const pickId = (y, r, t) => `${y}-${r}-${t}`;
  function addPickYear(y) { for (const t of Object.keys(DIV_OF)) for (let r = 1; r <= RK_ROUNDS; r++) picks.push({ id: pickId(y, r, t), year: y, round: r, orig: t, owner: t }); }
  const pickById = (id) => picks.find((k) => k.id === id);
  let strRank = null;                                   // weakest team first, for guessing next year's picks
  function pickSpot(k) {
    let idx;
    if (k.year === year && offseasonInfo && offseasonInfo.worstFirst) idx = offseasonInfo.worstFirst.indexOf(k.orig);
    else {
      if (!strRank) strRank = Object.keys(rosters).sort((a, b) => strength(a).ovr - strength(b).ovr);
      idx = strRank.indexOf(k.orig);
    }
    return (k.round - 1) * 32 + Math.max(0, idx);
  }
  const pickValue = (k) => (45 * Math.exp(-pickSpot(k) / 18) + 1.5) * (k.year > year ? 0.85 : 1);
  const pickLabel = (k) => `${k.year} round ${k.round}${k.year === year && offseasonInfo && offseasonInfo.worstFirst ? ` · #${pickSpot(k) + 1}` : ` · ${esc(short(k.orig))}${/s$/.test(short(k.orig)) ? "'" : "'s"}`}`;
  const pickFrom = (k) => (k.owner !== k.orig ? ` (from ${esc(short(k.orig))})` : "");

  // the trade, as the other GM sees it: what comes in (worth more if he'd start) against what goes out
  function evalTrade(t, giveP, getP, giveK, getK) {
    const vin = giveP.reduce((n, p) => n + tradeValue(p) * (startsFor(t, p, getP) ? 1.1 : 0.8), 0) + giveK.reduce((n, k) => n + pickValue(k), 0);
    const vout = getP.reduce((n, p) => n + tradeValue(p), 0) + getK.reduce((n, k) => n + pickValue(k), 0);
    const pay = (x, out, inn) => payroll(x) - out.reduce((n, p) => n + p.sal, 0) + inn.reduce((n, p) => n + p.sal, 0);
    const myPay = pay(me, giveP, getP), theirPay = pay(t, getP, giveP);
    const mySize = rosters[me].length - giveP.length + getP.length, theirSize = rosters[t].length - getP.length + giveP.length;
    const any = giveP.length + getP.length + giveK.length + getK.length;
    let problem = "";
    if (!any) problem = "Pick players or picks on both sides.";
    else if (settings.cap && myPay > CAP && myPay > payroll(me)) problem = `You'd be ${money(myPay - CAP)} over the cap.`;
    else if (settings.cap && theirPay > CAP && theirPay > payroll(t)) problem = `They'd be ${money(theirPay - CAP)} over the cap.`;
    else if (mySize > 22 + BENCH) problem = `You'd have ${mySize} players (30 max).`;
    else if (theirSize > 22 + BENCH) problem = `They'd have ${theirSize} players (30 max).`;
    const need = tradeMargin() * Math.abs(vout) + 0.5;   // how much they want to win the deal by (trade difficulty)
    const gap = vout + need - vin;
    const ratio = gap <= 0 ? 1.08 : vout + need > 0 ? Math.max(0, vin) / (vout + need) * 1.08 : 0;
    return { vin, vout, gap, ratio, ok: !problem && any > 0 && gap <= 0, problem, myPay, theirPay };
  }
  function executeTrade(t, giveP, getP, giveK, getK) {
    for (const p of giveP) { rosters[me].splice(rosters[me].indexOf(p), 1); rosters[t].push(p); p.team = t; p.change = 0; }
    for (const p of getP) { rosters[t].splice(rosters[t].indexOf(p), 1); rosters[me].push(p); p.team = me; p.change = 0; }
    for (const k of giveK) k.owner = t;
    for (const k of getK) k.owner = me;
    recalcOpen(me); recalcOpen(t); strRank = null;
    (offseasonInfo.trades = offseasonInfo.trades || []).push({ t, got: [...getP.map((p) => p.name), ...getK.map((k) => `${k.year} R${k.round} pick`)], gave: [...giveP.map((p) => p.name), ...giveK.map((k) => `${k.year} R${k.round} pick`)] });
    // offers that involved anyone who just moved are off the table
    offseasonInfo.offersIn = (offseasonInfo.offersIn || []).filter((o) => o.t !== t && rosters[me].some((p) => p.id === o.want));
  }

  // ----- computer teams calling you -----
  function genOffers() {
    const out = [];
    strRank = null;
    const mine = rosters[me].filter((p) => !p.expiring);
    const teams = Object.keys(rosters).filter((t) => t !== me).sort(() => Math.random() - 0.5);
    for (const t of teams) {
      if (out.length >= 3) break;
      if (Math.random() < 0.55) continue;
      const targets = mine.filter((p) => p.rating >= weakestStarter(t, p.slot) + 4 && tradeValue(p) > 8 && !out.some((o) => o.want === p.id))
        .sort((a, b) => tradeValue(b) - tradeValue(a)).slice(0, 4);
      if (!targets.length) continue;
      const want = targets[Math.floor(Math.random() * targets.length)];
      const worth = tradeValue(want) * 1.1;             // what he's worth to them
      const budget = (worth - 0.5) / (1 + tradeMargin());   // the most they'll give and still win the deal
      const assets = [...rosters[t].filter((p) => !p.expiring && p.slot !== want.slot || (p.slot === want.slot && !p.expiring && p.rating < want.rating - 6)).map((p) => ({ p, v: tradeValue(p) })),
        ...picks.filter((k) => k.owner === t).map((k) => ({ k, v: pickValue(k) }))].filter((a) => a.v > 1 && a.v <= budget).sort((a, b) => b.v - a.v).slice(0, 20);
      let best = null;
      const consider = (set) => {
        const v = set.reduce((n, a) => n + a.v, 0);
        if (v > budget || v < budget * 0.75) return;
        const giveP = set.filter((a) => a.p).map((a) => a.p), giveK = set.filter((a) => a.k).map((a) => a.k);
        const r = evalTrade(t, [want], giveP, [], giveK);
        if (!r.ok) return;
        if (!best || v > best.v) best = { v, giveP, giveK };
      };
      for (let i = 0; i < assets.length; i++) { consider([assets[i]]); for (let j = i + 1; j < assets.length; j++) consider([assets[i], assets[j]]); }
      if (best) out.push({ t, want: want.id, getP: best.giveP.map((p) => p.id), getK: best.giveK.map((k) => k.id) });
    }
    return out;
  }
  function offerParts(o) {
    const want = rosters[me].find((p) => p.id === o.want);
    const getP = o.getP.map((id) => rosters[o.t].find((p) => p.id === id)).filter(Boolean);
    const getK = o.getK.map(pickById).filter((k) => k && k.owner === o.t);
    return { want, getP, getK, valid: want && getP.length === o.getP.length && getK.length === o.getK.length };
  }
  function offersInHTML() {
    const list = (offseasonInfo.offersIn || []).map((o, i) => ({ o, i, x: offerParts(o) })).filter((r) => r.x.valid);
    if (!list.length) return "";
    return `<h2 class="fr-h2">Trade offers · ${list.length}</h2>` + list.map(({ o, i, x }) => `
      <div class="fr-offerin">
        <div class="fr-offerin-top">${gm(o.t, "happy", 40)}<span>The <b>${esc(NAME[o.t])}</b> want <b>${esc(x.want.name)}</b> <span class="fr-sub">${pos(x.want.slot)} ${x.want.rating} · ${money(x.want.sal)}</span></span></div>
        <ul class="fr-offerin-get">${x.getP.map((p) => `<li>${pos(p.slot)} <b>${esc(p.name)}</b> ${p.rating} · Age ${p.age} · Pot ${p.pot} · ${money(p.sal)} · ${p.yrs} yr${p.yrs > 1 ? "s" : ""}</li>`).join("")}${x.getK.map((k) => `<li>🎟️ <b>${pickLabel(k)}</b> pick${pickFrom(k)}</li>`).join("")}</ul>
        <div class="fr-offerin-btns"><button class="fr-draft fr-oin-yes" data-i="${i}">Accept</button><button class="fr-letgo fr-oin-counter" data-i="${i}">Counter</button><button class="fr-letgo fr-oin-no" data-i="${i}">Decline</button></div>
      </div>`).join("");
  }
  function bindOffersIn() {
    app.querySelectorAll(".fr-oin-yes").forEach((b) => b.addEventListener("click", () => {
      const o = offseasonInfo.offersIn[Number(b.dataset.i)], x = offerParts(o);
      if (!x.valid) return;
      const r = evalTrade(o.t, [x.want], x.getP, [], x.getK);
      if (r.problem) { alertLine(r.problem); return; }
      executeTrade(o.t, [x.want], x.getP, [], x.getK);
      renderOffseason();
    }));
    app.querySelectorAll(".fr-oin-no").forEach((b) => b.addEventListener("click", () => { offseasonInfo.offersIn.splice(Number(b.dataset.i), 1); renderOffseason(true); }));
    app.querySelectorAll(".fr-oin-counter").forEach((b) => b.addEventListener("click", () => {
      const o = offseasonInfo.offersIn[Number(b.dataset.i)];
      tr = { t: o.t, give: new Set([o.want]), get: new Set(o.getP), giveK: new Set(), getK: new Set(o.getK), msg: "Their offer. Change it and see what they say." };
      renderTrade();
    }));
  }
  const alertLine = (msg) => { const q = app.querySelector(".fr-quote"); if (q) q.textContent = msg; app.scrollIntoView({ block: "start" }); };

  // ----- your trade screen -----
  let tr = null;   // { t, give, get, giveK, getK (Sets of ids), msg }

  function openTrade(t) {
    const teams = Object.keys(rosters).filter((x) => x !== me).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    tr = { t: t || (tr && tr.t) || teams[0], give: new Set(), get: new Set(), giveK: new Set(), getK: new Set(), msg: "" };
    strRank = null;
    renderTrade();
  }
  function tradeSides() {
    return {
      give: rosters[me].filter((p) => tr.give.has(p.id)), get: rosters[tr.t].filter((p) => tr.get.has(p.id)),
      giveK: picks.filter((k) => k.owner === me && tr.giveK.has(k.id)), getK: picks.filter((k) => k.owner === tr.t && tr.getK.has(k.id)),
    };
  }
  function tradeMath() {
    const sd = tradeSides();
    return Object.assign(sd, evalTrade(tr.t, sd.give, sd.get, sd.giveK, sd.getK));
  }
  // add the least you can from your roster and picks (one or two pieces) that gets it done
  function makeItWork() {
    const m = tradeMath();
    if (m.ok) return;
    const cands = [
      ...rosters[me].filter((p) => !tr.give.has(p.id) && !p.expiring).map((p) => ({ p, v: tradeValue(p) * (startsFor(tr.t, p, m.get) ? 1.1 : 0.8) })),
      ...picks.filter((k) => k.owner === me && !tr.giveK.has(k.id)).map((k) => ({ k, v: pickValue(k) })),
    ].filter((c) => c.v > 0).sort((a, b) => b.v - a.v);
    let best = null;
    const tryAdd = (cs) => {
      cs.forEach((c) => (c.p ? tr.give.add(c.p.id) : tr.giveK.add(c.k.id)));
      const r = tradeMath();
      if (r.ok && (!best || r.vin < best.vin)) best = { cs, vin: r.vin };
      cs.forEach((c) => (c.p ? tr.give.delete(c.p.id) : tr.giveK.delete(c.k.id)));
    };
    const top = cands.slice(0, 26);
    for (const c of cands) tryAdd([c]);
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) tryAdd([top[i], top[j]]);
    if (best) { best.cs.forEach((c) => (c.p ? tr.give.add(c.p.id) : tr.giveK.add(c.k.id))); tr.msg = ""; }
    else tr.msg = "Nothing you have gets this done. Try asking for less.";
    renderTrade(true);
  }
  function doTrade() {
    const m = tradeMath();
    if (m.problem) { tr.msg = m.problem; return renderTrade(true); }
    if (!m.ok) { tr.msg = m.ratio >= 0.9 ? "They said no, but it's close. Add a little more." : "They laughed. Not even close."; return renderTrade(true); }
    executeTrade(tr.t, m.give, m.get, m.giveK, m.getK);
    tr = null;
    renderOffseason();
  }

  function renderTrade(stay) {
    const y0 = window.scrollY;
    const teams = Object.keys(rosters).filter((x) => x !== me).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    const m = tradeMath();
    const anything = m.give.length + m.get.length + m.giveK.length + m.getK.length;
    const verdict = !anything ? "" : m.problem ? m.problem : m.ok ? "They'd say yes 🤝" : m.ratio >= 0.9 ? "Close. Add a little more." : m.ratio >= 0.6 ? "They want a lot more." : "Not even close.";
    const meter = Math.max(0, Math.min(100, (m.ratio / 1.08) * 100));
    const mood = m.ok ? "happy" : m.ratio >= 0.9 ? "neutral" : anything ? "angry" : "neutral";
    const row = (p, side, sel) => `<li class="fr-row fr-trow${sel ? " sel" : ""}" data-id="${p.id}" data-side="${side}"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">${p.expiring ? "Contract up: can't be traded" : `${money(p.sal)} · ${p.yrs} yr${p.yrs > 1 ? "s" : ""}${p.rkBase ? " · rookie deal" : ""}`}</span></span><span class="fr-tick">${sel ? "✓" : "+"}</span></li>`;
    const krow = (k, side, sel) => `<li class="fr-row fr-trow fr-krow${sel ? " sel" : ""}" data-k="${k.id}" data-side="${side}"><span class="fr-ovr fr-kicon">R${k.round}</span><span class="fr-who"><b>${pickLabel(k)} pick${pickFrom(k)}</b><span>${k.year === year ? "This year's rookie draft" : "Next year's draft"}</span></span><span class="fr-tick">${sel ? "✓" : "+"}</span></li>`;
    const list = (t, side, set) => rosters[t].slice().sort((a, b) => b.rating - a.rating).map((p) => row(p, side, set.has(p.id))).join("");
    const klist = (t, side, set) => picks.filter((k) => k.owner === t).sort((a, b) => a.year - b.year || a.round - b.round).map((k) => krow(k, side, set.has(k.id))).join("");
    const names = (ps, ks) => [...ps.map((p) => esc(p.name)), ...ks.map((k) => `${k.year} R${k.round} pick`)].join(", ") || "-";
    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${year} TRADES</span>
          <b>${esc(NAME[tr.t])}</b>
          <span class="fr-quote">${esc(tr.msg || verdict || "Tap players or picks on both sides to build a deal.")}</span>
        </div>
        ${HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[tr.t], mood, 84)}</div>` : ""}
      </div>
      <label class="fr-pick-label" for="fr-trade-team">Trade with</label>
      <select class="fr-select" id="fr-trade-team">${teams.map((t) => `<option value="${t}"${t === tr.t ? " selected" : ""}>${esc(NAME[t] || t)}${settings.cap ? ` · ${money(capSpace(t))} cap space` : ""}</option>`).join("")}</select>
      <div class="fr-tradebox">
        <div><span>You get</span><b>${names(m.get, m.getK)}</b></div>
        <div><span>You give</span><b>${names(m.give, m.giveK)}</b></div>
        <div class="fr-meter${m.ok ? " ok" : ""}"><i style="width:${meter.toFixed(0)}%"></i></div>
        ${settings.cap ? `<div class="fr-tradecap">Your cap space after: <b>${money(CAP - m.myPay)}</b></div>` : ""}
        <div class="bz-buttons">
          <button class="secondary" id="fr-tr-work"${anything && !m.ok ? "" : " disabled"}>Make it work</button>
          <button class="start" id="fr-tr-go"${anything ? "" : " disabled"}>Propose trade</button>
        </div>
      </div>
      <button class="secondary gm-wide" id="fr-tr-back">← Back to the offseason</button>
      <h2 class="fr-h2">Their players · tap to ask for them</h2>
      <ol class="fr-board">${list(tr.t, "get", tr.get)}</ol>
      <h3 class="fr-round">Their draft picks</h3>
      <ol class="fr-board">${klist(tr.t, "get", tr.getK) || `<li class="in-note">No picks left.</li>`}</ol>
      <h2 class="fr-h2">Your players · tap to offer them</h2>
      <ol class="fr-board">${list(me, "give", tr.give)}</ol>
      <h3 class="fr-round">Your draft picks</h3>
      <ol class="fr-board">${klist(me, "give", tr.giveK) || `<li class="in-note">No picks left.</li>`}</ol>`;
    $("fr-trade-team").addEventListener("change", (e) => { tr = { t: e.target.value, give: new Set(), get: new Set(), giveK: new Set(), getK: new Set(), msg: "" }; renderTrade(true); });
    app.querySelectorAll(".fr-trow").forEach((li) => li.addEventListener("click", () => {
      const side = li.dataset.side;
      if (li.dataset.k) {
        const set = side === "give" ? tr.giveK : tr.getK;
        if (set.has(li.dataset.k)) set.delete(li.dataset.k); else set.add(li.dataset.k);
      } else {
        const id = Number(li.dataset.id), set = side === "give" ? tr.give : tr.get;
        const p = rosters[side === "give" ? me : tr.t].find((x) => x.id === id);
        if (!p || p.expiring) return;
        if (set.has(id)) set.delete(id); else set.add(id);
      }
      tr.msg = ""; renderTrade(true);
    }));
    $("fr-tr-work").addEventListener("click", makeItWork);
    $("fr-tr-go").addEventListener("click", doTrade);
    $("fr-tr-back").addEventListener("click", () => { tr = null; renderOffseason(); });
    if (stay) window.scrollTo(0, y0); else app.scrollIntoView({ block: "start" });
  }

  // ---------- free agency: 3 days of bidding ----------
  const FA_DAYS = 3;
  let faFilter = "All";
  const faDay = () => (offseasonInfo.faDay || FA_DAYS + 1);
  const myOffers = () => offseasonInfo.offers || (offseasonInfo.offers = {});
  const committed = () => Object.values(myOffers()).reduce((a, b) => a + b, 0);
  const roomFor = (t, p) => open[t][p.slot] > 0 || rosters[t].length < 22 + BENCH;
  // can you make (another) offer of sal, counting the offers you already have out
  const canOffer = (sal, p) => roomFor(me, p) && sal <= capSpace(me) - committed() - MIN_SAL * Math.max(0, spotsLeft(me) - 1 - Object.keys(myOffers()).length) + 0.001;
  // how many computer teams need this spot and could pay
  // the worst starter a team has at a spot (an upgrade has to beat him)
  const weakest = (t, sl) => { const st = rosters[t].filter((x) => x.slot === sl).sort((a, b) => b.rating - a.rating).slice(0, D.slots[sl]); return st.length < D.slots[sl] ? 0 : st[st.length - 1].rating; };
  const wants = (t, p) => (open[t][p.slot] > 0 && capSpace(t) - MIN_SAL * (spotsLeft(t) - 1) >= p.ask.sal * 0.9) ||
    (p.rating >= weakest(t, p.slot) + 3 && rosters[t].length < 22 + BENCH && capSpace(t) - MIN_SAL * spotsLeft(t) >= p.ask.sal * 0.9);
  const interest = (p) => Object.keys(rosters).filter((t) => t !== me && wants(t, p)).length;
  const teamPull = (t) => 1 + ((STR[t] ? STR[t].ovr : 78) - 78) * 0.012;   // good teams are a little easier to sign with

  function resolveFaDay() {
    const bids = new Map();                          // player -> [{t, sal}]
    const bid = (t, p, sal) => { if (!bids.has(p)) bids.set(p, []); bids.get(p).push({ t, sal: r1(sal) }); };
    for (const id in myOffers()) { const p = pool.find((x) => x.id === Number(id)); if (p) bid(me, p, myOffers()[id]); }
    // computer teams go after the best player they can pay at each open spot
    updateReplacement();
    for (const t in rosters) {
      if (t === me) continue;
      let budget = capSpace(t), spots = spotsLeft(t);
      const want = Object.assign({}, open[t]);
      const targets = pool.filter((p) => want[p.slot] > 0).map((p) => ({ p, v: (1 + POS_W[p.slot]) / 2 * (p.rating - repl[p.slot]) - 0.1 * p.ask.sal + rnd(-4, 4) })).sort((a, b) => b.v - a.v);
      for (const { p } of targets) {
        if (!spots || !want[p.slot]) continue;
        const sal = p.ask.sal * rnd(0.92, 1.18);
        if (sal > budget - MIN_SAL * (spots - 1)) continue;
        bid(t, p, sal); budget -= sal; spots--; want[p.slot]--;
      }
      // and one shot a day at a real upgrade over a starter, if there's money and a bench spot
      if (rosters[t].length < 22 + BENCH) {
        const up = pool.filter((p) => !(bids.get(p) || []).some((o) => o.t === t) && p.rating >= weakest(t, p.slot) + 3)
          .map((p) => ({ p, v: (1 + POS_W[p.slot]) / 2 * (p.rating - weakest(t, p.slot)) - 0.15 * p.ask.sal + rnd(-3, 3) })).sort((a, b) => b.v - a.v)[0];
        if (up && up.v > 2) {
          const sal = up.p.ask.sal * rnd(0.95, 1.2);
          if (sal <= budget - MIN_SAL * spots) bid(t, up.p, sal);
        }
      }
    }
    // players choose, best players first; the money usually wins, a good team helps
    const log = { mine: [], league: [] };
    for (const p of [...bids.keys()].sort((a, b) => b.rating - a.rating)) {
      const offers = bids.get(p).map((o) => Object.assign(o, { score: o.sal * teamPull(o.t) * rnd(0.97, 1.03) })).sort((a, b) => b.score - a.score);
      const best = offers.find((o) => roomFor(o.t, p) && o.sal <= capSpace(o.t) - MIN_SAL * Math.max(0, spotsLeft(o.t) - (open[o.t][p.slot] > 0 ? 1 : 0)) + 0.001);
      const mineO = offers.find((o) => o.t === me);
      if (best) {
        p.ask = { sal: best.sal, yrs: p.ask.yrs };
        sign(best.t, p); p.change = 0;
        if (best.t !== me) p.team = best.t;
        if (best.t === me) log.mine.push({ p, won: true, sal: best.sal });
        else if (mineO) log.mine.push({ p, won: false, t: best.t, sal: best.sal, my: mineO.sal });
        if (p.rating >= 80 && best.t !== me) log.league.push({ p, t: best.t, sal: best.sal, n: offers.length });
      } else if (mineO) log.mine.push({ p, won: false, none: true });
    }
    // nobody signed yet gets a little cheaper each day
    for (const p of pool) p.ask = { sal: r1(Math.max(MIN_SAL, p.ask.sal * 0.9)), yrs: p.ask.yrs };
    offseasonInfo.offers = {};
    offseasonInfo.faLog = log;
    offseasonInfo.faDay++;
    if (offseasonInfo.faDay > FA_DAYS) for (const t in rosters) {    // last day: everyone fills up with what's left
      if (t === me) continue;
      fillTeam(t);
      while (rosters[t].length > 22 + BENCH) { const b = bench(t).sort((a, c) => a.rating - c.rating)[0]; if (!b) break; letGo(t, b); }
    }
    pool.sort((a, b) => b.rating - a.rating);
    renderOffseason();
  }

  function faLogHTML() {
    const lg = offseasonInfo.faLog;
    if (!lg) return "";
    const day = offseasonInfo.faDay - 1;
    const mine = lg.mine.map((x) => x.won
      ? `<li class="win"><b>${esc(x.p.name)}</b> signed with you · ${money(x.sal)} · ${x.p.ask ? "" : `${x.p.yrs} yr${x.p.yrs > 1 ? "s" : ""}`}</li>`
      : x.none ? `<li class="loss"><b>${esc(x.p.name)}</b> didn't sign anywhere yet</li>`
      : `<li class="loss"><b>${esc(x.p.name)}</b> picked the ${esc(short(x.t))} · ${money(x.sal)}${x.sal > x.my ? ` (${money(x.sal - x.my)} more than you)` : " (liked their team more)"}</li>`).join("");
    const league = lg.league.slice(0, 6).map((x) => `<li>${gm(x.t, "happy", 22)}<span><b>${esc(x.p.name)}</b> ${pos(x.p.slot)} ${x.p.rating} → ${esc(short(x.t))} · ${money(x.sal)}${x.n > 1 ? ` · ${x.n} teams bid` : ""}</span></li>`).join("");
    return `<h2 class="fr-h2">Day ${day} results</h2>${mine ? `<ol class="fr-falog">${mine}</ol>` : `<p class="in-note">You didn't make any offers.</p>`}${league ? `<h3 class="fr-round">Around the league</h3><ol class="fr-feed">${league}</ol>` : ""}`;
  }

  function marketHTML() {
    const day = faDay();
    const offers = myOffers();
    const list = pool.filter((p) => faFilter === "All" || p.slot === faFilter).slice(0, 30);
    const offerBtns = (p) => {
      if (offers[p.id]) return `<span class="fr-deal"><span class="fr-offered">Offered<br>${money(offers[p.id])}</span><button class="fr-letgo fr-cancel" data-id="${p.id}">Cancel</button></span>`;
      const opts = [[1, "Ask"], [1.1, "+10%"], [1.25, "+25%"]].map(([m, l]) => ({ sal: r1(p.ask.sal * m), l }));
      return `<span class="fr-offers">${opts.map((o) => canOffer(o.sal, p) ? `<button class="fr-offer" data-id="${p.id}" data-sal="${o.sal}"><b>${money(o.sal)}</b>${o.l}</button>` : `<span class="fr-offer off"><b>${money(o.sal)}</b>${o.l}</span>`).join("")}</span>`;
    };
    const mineList = Object.keys(offers).map((id) => pool.find((x) => x.id === Number(id))).filter(Boolean);
    return `
      <h2 class="fr-h2">Free agency · day ${day} of ${FA_DAYS}</h2>
      <p class="in-note">Make offers, then finish the day. Other teams are bidding too: the most money usually wins, and good teams get a small edge. Players who don't sign get about 10% cheaper each day.</p>
      ${mineList.length ? `<div class="fr-myoffers"><b>Your offers: ${mineList.length}</b> · ${money(committed())}${settings.cap ? ` · ${money(capSpace(me) - committed())} left` : ""}</div>` : ""}
      <button class="start gm-wide" id="fr-endday">Finish day ${day} →</button>
      <div class="fr-chips" role="group" aria-label="Filter by position">
        ${["All", ...ORDER].map((sl) => `<button class="fr-chip fr-fachip${sl === faFilter ? " on" : ""}" data-f="${sl}">${sl === "All" ? "" : `<b class="fr-dot" data-p="${sl}"></b>`}${sl}${sl !== "All" && open[me][sl] ? ` <i>${open[me][sl]}</i>` : ""}</button>`).join("")}
      </div>
      <ol class="fr-board fr-market">${list.map((p) => {
        const n = interest(p);
        return `<li class="fr-row"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">Asking ${money(p.ask.sal)} · ${p.ask.yrs} yr${p.ask.yrs > 1 ? "s" : ""}</span><span class="fr-why">${n ? `🔥 ${n} other team${n > 1 ? "s" : ""} interested` : "No other team interested yet"}${open[me][p.slot] ? "" : " · would go to your bench"}</span></span>${offerBtns(p)}</li>`;
      }).join("")}</ol>`;
  }

  function renderOffseason(stay) {
    saveGame("offseason");
    const mine = rosters[me];
    const gone = offseasonInfo.retired.filter((x) => x.t === me).map((x) => x.p);
    const holes = ORDER.filter((s) => open[me][s] > 0);
    const expiring = mine.filter((p) => p.expiring).sort((a, b) => b.rating - a.rating);
    const up = mine.filter((p) => p.change > 0).sort((a, b) => b.change - a.change);
    const down = mine.filter((p) => p.change < 0).sort((a, b) => a.change - b.change);
    const bigRet = offseasonInfo.retired.filter((x) => x.t !== me).sort((a, b) => b.p.rating - a.p.rating).slice(0, 5);
    const avgChange = mine.reduce((n, p) => n + p.change, 0) / Math.max(1, mine.length);
    const mood = gone.length >= 3 ? "shocked" : avgChange >= 1 ? "happy" : avgChange <= -1 ? "disappointed" : "neutral";
    const phase = offseasonInfo.phase;
    const myRookies = offseasonInfo.rookies;
    const line = phase === "fa" && faDay() <= FA_DAYS ? (holes.length ? `${holes.reduce((n, s) => n + open[me][s], 0)} open spot${holes.reduce((n, s) => n + open[me][s], 0) > 1 ? "s" : ""}. Free agency's open. Go get somebody.` : "Starters are set. Any upgrades out there?") : phase === "fa" && !holes.length ? (myRookies.length ? "Rookies are in. Let's see what they've got." : "Roster's set. Let's go.") : expiring.length ? `${expiring.length} contract${expiring.length > 1 ? "s are" : " is"} up. Pay them or let them walk.` : holes.length ? `${holes.reduce((n, s) => n + open[me][s], 0)} open spot${holes.reduce((n, s) => n + open[me][s], 0) > 1 ? "s" : ""}. Go find somebody.` : avgChange >= 1 ? "The young guys got better. Love to see it." : "Same group. Run it back.";
    const row = (p, extra) => `<li class="fr-row"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span>${p.ask ? `<span class="fr-money">Asking ${money(p.ask.sal)} · ${p.ask.yrs} yr${p.ask.yrs > 1 ? "s" : ""}</span>` : ""}</span>${extra}</li>`;
    const contractsHTML = expiring.length ? `<h2 class="fr-h2">Contracts up</h2><p class="in-note">Their old deals are off your cap. Re-sign them at what they're asking, or let them go and fill the spot.</p><ol class="fr-board">${expiring.map((p) => row(p, `<span class="fr-deal">${p.ask.sal <= capSpace(me) - MIN_SAL * spotsLeft(me) ? `<button class="fr-draft fr-resign" data-id="${p.id}">Re-sign</button>` : `<span class="fr-nocap">Over<br>cap</span>`}<button class="fr-letgo" data-id="${p.id}">Let go</button></span>`)).join("")}</ol>` : "";
    const chg = (p) => `<span class="fr-chg ${p.change > 0 ? "up" : "down"}">${p.change > 0 ? "+" : ""}${p.change}</span>`;

    let signHTML = "";
    if (holes.length && phase === "fa" && faDay() > FA_DAYS) {
      // the best ones you can pay, plus a couple of bigger names to show what's out there
      const fa = (sl) => {
        const all = pool.filter((p) => p.slot === sl);
        const ok = all.filter((p) => canAfford(me, p)).slice(0, 6);
        const big = all.filter((p) => !canAfford(me, p) && p.rating > (ok[0] ? ok[0].rating : 0)).slice(0, 2);
        return [...big, ...ok];
      };
      signHTML = `<h2 class="fr-h2">Sign free agents</h2><p class="in-note">Every unsigned player, a year older too, and what they're asking for. ${expiring.length ? "Decide on your expiring contracts first so you know your cap space." : "Pick one for each open spot."}</p>` +
        holes.map((s) => `<h3 class="fr-round">${s} · ${open[me][s]} open</h3><ol class="fr-board">${fa(s).map((p) => row(p, canAfford(me, p) ? `<button class="fr-draft fr-sign" data-id="${p.id}">Sign</button>` : `<span class="fr-nocap">Over<br>cap</span>`)).join("")}</ol>`).join("") +
        `${expiring.length ? "" : `<button class="secondary gm-wide" id="fr-autosign">Sign the best ones I can afford</button>`}`;
    }

    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${year} OFFSEASON · YEAR ${history.length + 1}</span>
          <b>${esc(NAME[me])}</b>
          <span class="fr-quote">${esc(line)}</span>
        </div>
        ${HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[me], mood, 84)}</div>` : ""}
      </div>
      <ol class="fr-steps">${[["contracts", "Contracts"], ["draft", "Rookie draft"], ["fa", "Free agency"]].map(([k, l], i) => `<li class="${k === phase ? "on" : (phase === "fa" || (phase === "draft" && i === 0)) ? "done" : ""}">${i + 1}. ${l}</li>`).join("")}</ol>
      ${capBar(me)}
      ${phase === "contracts" && !expiring.length ? `<button class="start gm-wide" id="fr-rookies">Go to the ${year} rookie draft →</button>` : ""}
      ${phase === "fa" ? faLogHTML() : ""}
      ${phase === "fa" && faDay() <= FA_DAYS ? marketHTML() : ""}
      ${phase === "fa" && faDay() > FA_DAYS && !holes.length && rosters[me].length <= 22 + BENCH ? `<button class="start gm-wide" id="fr-play">Play the ${year} season →</button>` : ""}
      ${phase === "contracts" ? contractsHTML : ""}
      ${phase === "contracts" && gone.length ? `<h2 class="fr-h2">Retired</h2><ol class="fr-board">${gone.map((p) => row(p, `<span class="fr-chg down">Retired</span>`)).join("")}</ol>` : ""}
      ${phase === "fa" && myRookies.length ? `<h2 class="fr-h2">Your rookies</h2><ol class="fr-board">${myRookies.map((p) => row(p, `<span class="fr-chg up">${money(p.sal)}</span>`)).join("")}</ol>` : ""}
      ${signHTML}
      ${phase === "contracts" && up.length ? `<h2 class="fr-h2">Got better</h2><ol class="fr-board">${up.map((p) => row(p, chg(p))).join("")}</ol>` : ""}
      ${phase === "contracts" && down.length ? `<h2 class="fr-h2">Slowed down</h2><ol class="fr-board">${down.map((p) => row(p, chg(p))).join("")}</ol>` : ""}
      ${phase === "contracts" && bigRet.length ? `<h2 class="fr-h2">Around the league</h2><ol class="fr-feed">${bigRet.map((x) => `<li>${gm(x.t, "disappointed", 26)}<span><b>${esc(x.p.name)}</b> retired · ${x.p.slot} · ${esc(short(x.t))} · age ${x.p.age}</span></li>`).join("")}</ol>` : ""}
      ${(offseasonInfo.trades || []).length ? `<h2 class="fr-h2">Your trades</h2><ol class="fr-feed">${offseasonInfo.trades.map((x) => `<li>${gm(x.t, "happy", 26)}<span>With the <b>${esc(short(x.t))}</b>: got ${x.got.map(esc).join(", ") || "nothing"} · gave ${x.gave.map(esc).join(", ") || "nothing"}</span></li>`).join("")}</ol>` : ""}
      ${phase !== "draft" ? offersInHTML() : ""}
      ${phase !== "draft" ? `<button class="secondary gm-wide" id="fr-trade">🔁 Make a trade</button>
      <p class="in-note fr-mypicks">Your picks: ${picks.filter((k) => k.owner === me).sort((a, b) => a.year - b.year || a.round - b.round).map((k) => `${k.year} R${k.round}${pickFrom(k)}`).join(" · ") || "none"}</p>` : ""}
      <h2 class="fr-h2">Your team · ${Math.min(22, starters(me).length)}/22 starters</h2>
      ${phase === "fa" && rosters[me].length > 22 + BENCH ? `<p class="in-note fr-warn">Too many players: release ${rosters[me].length - 22 - BENCH} from your bench.</p>` : ""}
      ${lineupHTML(me, { release: phase === "fa" })}
      <h2 class="fr-h2">Settings</h2>
      ${settingsHTML()}`;
    app.querySelectorAll(".fr-sign").forEach((b) => b.addEventListener("click", () => {
      const p = pool.find((x) => x.id === Number(b.dataset.id));
      if (!p || !open[me][p.slot] || !canAfford(me, p)) return;
      sign(me, p); p.change = 0;
      renderOffseason();
    }));
    app.querySelectorAll(".fr-resign").forEach((b) => b.addEventListener("click", () => {
      const p = rosters[me].find((x) => x.id === Number(b.dataset.id));
      if (p && p.expiring) { resign(p); renderOffseason(); }
    }));
    app.querySelectorAll(".fr-letgo").forEach((b) => b.addEventListener("click", () => {
      const p = rosters[me].find((x) => x.id === Number(b.dataset.id));
      if (p && p.expiring) { letGo(me, p); pool.sort((a, c) => c.rating - a.rating); renderOffseason(); }
    }));
    const auto = $("fr-autosign");
    if (auto) auto.addEventListener("click", () => {
      // best player you can still pay at each open spot, most important spots first
      for (const s of ORDER.slice().sort((a, b) => POS_W[b] - POS_W[a])) while (open[me][s] > 0) {
        const p = pool.find((x) => x.slot === s && canAfford(me, x)) || pool.filter((x) => x.slot === s).sort((a, b) => price(a) - price(b))[0];
        if (!p) break; sign(me, p); p.change = 0;
      }
      renderOffseason();
    });
    app.querySelectorAll(".fr-offer[data-id]").forEach((b) => b.addEventListener("click", () => {
      const p = pool.find((x) => x.id === Number(b.dataset.id)), sal = Number(b.dataset.sal);
      if (p && canOffer(sal, p)) { myOffers()[p.id] = sal; renderOffseason(true); }
    }));
    app.querySelectorAll(".fr-cancel").forEach((b) => b.addEventListener("click", () => { delete myOffers()[b.dataset.id]; renderOffseason(true); }));
    app.querySelectorAll(".fr-fachip").forEach((b) => b.addEventListener("click", () => { faFilter = b.dataset.f; renderOffseason(true); }));
    const endDay = $("fr-endday");
    if (endDay) endDay.addEventListener("click", resolveFaDay);
    bindOffersIn();
    bindSettings(() => renderOffseason(true));
    const tradeBtn = $("fr-trade");
    if (tradeBtn) tradeBtn.addEventListener("click", () => openTrade());
    const rookiesBtn = $("fr-rookies");
    if (rookiesBtn) rookiesBtn.addEventListener("click", startRookieDraft);
    app.querySelectorAll(".fr-release").forEach((b) => b.addEventListener("click", () => {
      const p = rosters[me].find((x) => x.id === Number(b.dataset.id));
      if (p) { letGo(me, p); pool.sort((a, c) => c.rating - a.rating); renderOffseason(); }
    }));
    const play = $("fr-play");
    if (play) play.addEventListener("click", () => {
      if (rosters[me].length > 22 + BENCH) return;
      updateReplacement();
      for (const t in rosters) if (t !== me) fillTeam(t);
      showSeason();
    });
    if (!stay) app.scrollIntoView({ block: "start" });
  }

  // ---------- 6. the rookie draft ----------
  // Made-up college prospects: invented names, real schools. 3 rounds, worst record first, every round.

  const RK_ROUNDS = 3, CLASS_SIZE = 160;
  const FIRST = ["Jalen", "Marcus", "Tyler", "Caleb", "Deshawn", "Brady", "Malik", "Trey", "Isaiah", "Cole", "Jordan", "Darius", "Nolan", "Xavier", "Quincy", "Elijah", "Bryce", "Damon", "Kendrick", "Luke", "Terrance", "Owen", "Jamarcus", "Devin", "Grant", "Rashad", "Carson", "Tobias", "Andre", "Miles", "Keon", "Brock", "Zion", "Reggie", "Hunter", "Dominic", "Cam", "Javion", "Wyatt", "Trevon", "Nate", "Elias", "Kobe", "Tre'Shaun", "Amari", "Gavin", "Jace", "Kellen", "Mason", "Bo", "Dante", "Roman", "Silas", "Tavion", "Corey", "Josiah", "Kai", "Landon", "Omar", "Ty"];
  const LAST = ["Whitfield", "Okafor", "Brannigan", "Castellano", "Pruitt", "Dawkins-Lee", "Marrow", "Fontaine", "Holloway", "Kessler", "Ambrose", "Vickers", "Oduya", "Strickland", "Pemberton", "Rourke", "Galloway", "Tillman", "Beaumont", "Okonjo", "Thibault", "Merriweather", "Calloway", "Lindqvist", "Bramble", "Ashby", "Rutledge", "Mbeki", "Hargrove", "Stanton", "Delacroix", "Yarbrough", "Quarles", "Winslow", "Fairbanks", "Abernathy", "Kincaid", "Lovell", "Mayfield-Ross", "Oyelaran", "Sutter", "Prescott-Hall", "Nwankwo", "Draper", "Haskins-Bell", "Coldwell", "Rainey", "Bellamy", "Tolliver", "Ingram-Wade", "Sorensen", "Lockhart", "Emeka", "Varner", "Gentry", "Halsey", "Burrell", "Achebe", "Crandall", "Wexford"];
  const SCHOOLS = ["Alabama", "Georgia", "Ohio State", "Michigan", "LSU", "Texas", "Oregon", "Clemson", "Penn State", "Notre Dame", "USC", "Florida State", "Miami", "Tennessee", "Oklahoma", "Texas A&M", "Ole Miss", "Auburn", "Washington", "Utah", "Iowa", "Wisconsin", "Florida", "Missouri", "Kansas State", "Arizona State", "Louisville", "Boise State", "TCU", "Duke", "Baylor", "Minnesota", "Colorado", "South Carolina", "Kentucky", "Iowa State", "SMU", "Toledo", "North Dakota State", "Jackson State"];
  const CLASS_MIX = { QB: 9, RB: 12, WR: 22, TE: 10, OT: 15, IOL: 17, EDGE: 16, IDL: 15, LB: 14, CB: 18, S: 12 };
  let nextId = 0;
  const pick1 = (a) => a[Math.floor(Math.random() * a.length)];

  function makeClass() {
    const taken = new Set(D.players.map((x) => x[0]));
    for (const t in rosters) rosters[t].forEach((p) => taken.add(p.name));
    pool.forEach((p) => taken.add(p.name));
    const slots = [];
    for (const sl of ORDER) for (let i = 0; i < CLASS_MIX[sl]; i++) slots.push(sl);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    return slots.map((slot, i) => {
      let name; do name = `${pick1(FIRST)} ${pick1(LAST)}`; while (taken.has(name)); taken.add(name);
      const top = 1 - i / CLASS_SIZE;                     // the class is ordered best prospect first
      const rating = Math.max(45, Math.min(82, Math.round(50 + 28 * Math.pow(top, 1.8) + rnd(-3, 3))));
      const pot = Math.min(MAXR[slot], Math.round(rating + rnd(6, 22) * (0.6 + 0.6 * top)));
      const age = Math.random() < 0.3 ? 21 : Math.random() < 0.7 ? 22 : 23;
      return { id: nextId++, name, team: "Rookie", slot, rating, pot, age, school: pick1(SCHOOLS), line: "", sal: MIN_SAL, yrs: 4, change: 0, rookie: true };
    }).sort((a, b) => (b.rating + 0.4 * b.pot) - (a.rating + 0.4 * a.pot));
  }

  let rk = null;   // { order, pick, cls, picks }

  function startRookieDraft() {
    rk = { order: offseasonInfo.worstFirst, pick: 0, cls: makeClass(), picks: [] };
    offseasonInfo.phase = "draft";
    rkFilter = "All";
    runRookiesToMe();
  }
  // whoever owns the pick now (it may have been traded)
  const rkOrig = (n) => rk.order[n % 32];
  const rkTeam = (n) => { const k = pickById(pickId(year, Math.floor(n / 32) + 1, rkOrig(n))); return k ? k.owner : rkOrig(n); };
  const rkPay = (n) => rkBaseOf(n);
  const rkRoom = (t) => rosters[t].length < 22 + BENCH;
  const rkCanAfford = (t, n) => rkPay(n) <= capSpace(t) - MIN_SAL * spotsLeft(t) + 0.001;

  function rkTake(t, p) {
    const n = rk.pick;
    rk.cls.splice(rk.cls.indexOf(p), 1);
    p.rkBase = rkPay(n); p.sal = p.rkBase; p.yrs = 4; p.team = t; p.rookieYear = year;
    p.line = `${p.school} · Round ${Math.floor(n / 32) + 1}, pick ${n + 1}`;
    rosters[t].push(p); recalcOpen(t);
    rk.picks.push({ n: n + 1, t, p });
    if (t === me) offseasonInfo.rookies.push(p);
    rk.pick++;
  }
  function rkCpu(t) {
    if (!rkRoom(t) || !rkCanAfford(t, rk.pick)) { rk.pick++; return; }   // no room or no money: pass
    let best = null, bv = -1e9;
    for (const p of rk.cls.slice(0, 40)) {
      const startNow = open[t][p.slot] > 0 || rosters[t].filter((x) => x.slot === p.slot).every((x) => x.rating < p.rating);
      const v = (1 + POS_W[p.slot]) / 2 * (p.rating - 55) + 0.5 * (p.pot - p.rating) + (startNow ? 8 : 0) + rnd(-3, 3);
      if (v > bv) { bv = v; best = p; }
    }
    if (best) rkTake(t, best); else rk.pick++;
  }
  function runRookiesToMe() {
    while (rk.pick < 32 * RK_ROUNDS && rkTeam(rk.pick) !== me) rkCpu(rkTeam(rk.pick));
    if (rk.pick >= 32 * RK_ROUNDS) return finishRookieDraft();
    saveGame("rookie");
    renderRookieDraft();
    app.scrollIntoView({ block: "start" });
  }
  function finishRookieDraft() {
    // the rest of the class are undrafted free agents
    for (const p of rk.cls) { p.line = `${p.school} · undrafted`; p.ask = { sal: MIN_SAL, yrs: 2 }; pool.push(p); }
    rk.cls = [];
    pool.sort((a, b) => b.rating - a.rating);
    // computer teams over the roster limit cut their lowest-rated bench players
    for (const t in rosters) {
      if (t === me) continue;
      while (rosters[t].length > 22 + BENCH) { const b = bench(t).sort((a, c) => a.rating - c.rating)[0]; if (!b) break; letGo(t, b); }
    }
    updateReplacement();
    offseasonInfo.phase = "fa";
    offseasonInfo.faDay = 1; offseasonInfo.offers = {}; offseasonInfo.faLog = null;
    // this year's picks are used up; next-next year's picks are added
    picks = picks.filter((k) => k.year !== year); addPickYear(year + 2); strRank = null;
    offseasonInfo.offersIn = genOffers();
    renderOffseason();
  }

  let rkFilter = "All";
  function renderRookieDraft() {
    const n = rk.pick, round = Math.floor(n / 32) + 1;
    const myStarterAt = (sl) => rosters[me].filter((x) => x.slot === sl).sort((a, b) => b.rating - a.rating).slice(0, D.slots[sl]);
    const wouldStart = (p) => { const st = myStarterAt(p.slot); return st.length < D.slots[p.slot] || st[st.length - 1].rating < p.rating; };
    const list = rk.cls.filter((p) => rkFilter === "All" || p.slot === rkFilter).slice().sort(sortBy === "pot" ? (a, b) => b.pot - a.pot || b.rating - a.rating : (a, b) => b.rating - a.rating || b.pot - a.pot).slice(0, 40);
    const ok = rkRoom(me) && rkCanAfford(me, n);
    const nextMine = (() => { for (let k = n + 1; k < 32 * RK_ROUNDS; k++) if (rkTeam(k) === me) return k + 1; return null; })();
    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${year} ROOKIE DRAFT · ROUND ${round} · PICK ${n + 1}${rkOrig(n) !== me ? ` (FROM ${esc(short(rkOrig(n))).toUpperCase()})` : ""}</span>
          <b>${esc(NAME[me])}</b>
          <span class="fr-quote">${esc(!rkRoom(me) ? "Roster's full. Release somebody after the draft, or pass." : `This pick costs ${money(rkPay(n))} this year, rising to ${money(rkHit(rkPay(n), 3))} by year 4.`)}</span>
        </div>
        ${HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[me], "neutral", 84)}</div>` : ""}
      </div>
      ${capBar(me)}
      <div class="fr-chips" role="group" aria-label="Filter by position">
        ${["All", ...ORDER].map((sl) => `<button class="fr-chip${sl === rkFilter ? " on" : ""}" data-f="${sl}">${sl === "All" ? "" : `<b class="fr-dot" data-p="${sl}"></b>`}${sl}</button>`).join("")}
      </div>
      <div class="fr-sort" role="group" aria-label="Sort by">Sort: ${[["rating", "Rating"], ["pot", "Potential"]].map(([k, l]) => `<button class="fr-sortb${sortBy === k ? " on" : ""}" data-s="${k}">${l}</button>`).join("")}</div>
      <ol class="fr-board">${list.map((p) => `
        <li class="fr-row">
          <span class="fr-ovr${p.rating >= 80 ? " good" : ""}">${p.rating}</span>
          <span class="fr-who"><b>${esc(p.name)}</b><span>${pos(p.slot)} ${esc(p.school)} · Age ${p.age} · ${potTag(p)}</span><span class="fr-why">${wouldStart(p) ? "Would start for you" : `Your ${p.slot}s: ${myStarterAt(p.slot).map((x) => x.rating).join(", ")}`}</span></span>
          ${ok ? `<button class="fr-draft" data-id="${p.id}">Draft</button>` : ""}
        </li>`).join("")}</ol>
      <div class="bz-buttons">
        <button class="secondary" id="rk-pass">Pass on this pick</button>
        <button class="secondary" id="rk-auto">Auto-draft for me</button>
      </div>
      ${nextMine ? `<p class="in-note">Your next pick: #${nextMine}</p>` : ""}
      ${rk.picks.length ? `<h2 class="fr-h2">Picks so far</h2><ol class="fr-feed fr-allpicks">${rk.picks.slice(-12).reverse().map((x) => `<li class="${x.t === me ? "mine" : ""}">${gm(x.t, "neutral", 26)}<span><b>${x.n}. ${esc(short(x.t))}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · <span class="fr-r">${x.p.rating}</span> (pot ${x.p.pot})</span></li>`).join("")}</ol>` : ""}`;
    app.querySelectorAll(".fr-chip").forEach((b) => b.addEventListener("click", () => { rkFilter = b.dataset.f; renderRookieDraft(); }));
    app.querySelectorAll(".fr-sortb").forEach((b) => b.addEventListener("click", () => { sortBy = b.dataset.s; renderRookieDraft(); }));
    app.querySelectorAll(".fr-draft").forEach((b) => b.addEventListener("click", () => {
      const p = rk.cls.find((x) => x.id === Number(b.dataset.id));
      if (p && rkTeam(rk.pick) === me && ok) { rkTake(me, p); runRookiesToMe(); }
    }));
    $("rk-pass").addEventListener("click", () => { rk.pick++; runRookiesToMe(); });
    $("rk-auto").addEventListener("click", () => {
      while (rk.pick < 32 * RK_ROUNDS) rkCpu(rkTeam(rk.pick));
      finishRookieDraft();
    });
  }

  function saveBest(text, w, champ, playoffGames) {
    try {
      const old = JSON.parse(localStorage.getItem(BEST_KEY) || "null");
      const score = (champ ? 1000 : 0) + playoffGames * 100 + w;
      if (!old || score > old.score) localStorage.setItem(BEST_KEY, JSON.stringify({ text: `${short(me)} ${text}`, score }));
    } catch (e) { /* private mode: no saved best */ }
  }

  // ---------- share: a picture card, or the text ----------

  async function card(record, result, mood) {
    const W = 1080, H = 1350, c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.fillStyle = "#12151C"; x.fillRect(0, 0, W, H);
    x.fillStyle = HAS_GM ? GM.tint(NAME[me], 0.8) : "#222A35"; x.fillRect(0, 0, W, 620);
    if (HAS_GM) {
      const pic = await GM.picture(NAME[me], mood);
      if (pic) { const h = 560, w = pic.sw * h / pic.sh; x.drawImage(pic.image, pic.sx, pic.sy, pic.sw, pic.sh, (W - w) / 2, 620 - h, w, h); }
    }
    x.textAlign = "center"; x.fillStyle = "#F2A93B"; x.font = "italic 900 44px Inter, sans-serif";
    x.fillText(`FRANCHISE · ${year} ${(NAME[me] || me).toUpperCase()}`, W / 2, 720);
    x.fillStyle = "#fff"; x.font = "italic 900 220px Inter, sans-serif"; x.fillText(record, W / 2, 940);
    x.font = "800 64px Inter, sans-serif"; x.fillText(result, W / 2, 1040);
    x.fillStyle = "#F2A93B"; x.fillRect(0, H - 170, W, 170);
    x.fillStyle = "#12151C"; x.font = "italic 900 54px Inter, sans-serif"; x.fillText("CAN YOU WIN IT ALL?", W / 2, H - 92);
    x.font = "700 36px Inter, sans-serif"; x.fillText("bigheadgm.com/games/franchise", W / 2, H - 40);
    return new Promise((res) => c.toBlob(res, "image/png"));
  }

  async function share(text, record, result, mood) {
    const note = $("fr-share-note");
    const msg = `I drafted the ${short(me)} on Big Head GM Franchise and went ${text}${history.length > 1 ? ` in ${year}` : ""}. Can you win it all? https://bigheadgm.com/games/franchise.html`;
    try {
      const blob = await card(record, result, mood);
      const file = new File([blob], "big-head-gm-franchise.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: msg });
        return;
      }
      if (navigator.share) { await navigator.share({ text: msg }); return; }
      await navigator.clipboard.writeText(msg);
      note.textContent = "Copied. Paste it anywhere.";
    } catch (e) {
      if (e && e.name === "AbortError") return;
      note.textContent = msg;
    }
  }
})();
