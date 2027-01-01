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
  // every roll of the dice goes through RNG. An online league (see "online" below) swaps in a seeded one, so every friend's phone gets the same result.
  let RNG = () => Math.random();
  const LEAGUE = (/[?&]league=([A-Z2-9]{6})\b/.exec(location.search) || [])[1] || null;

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
  // website on a wide screen: which screens use the full width (the CSS never applies it in the app)
  const wideScreen = (on) => document.body.classList.toggle("fr-wide", on);
  // more than one franchise: the one you're playing lives in SAVE_KEY, the others sit on the shelf (see saves.js)
  const FIDX = "bhg-franchise-index", FSLOT = (id) => `bhg-franchise-slot-${id}`, MAX_FR = 9;
  const newFid = () => Date.now().toString(36) + RNG().toString(36).slice(2, 6);
  let fid = null;            // id of the franchise you're playing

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
  const pickOne = (a) => a[Math.floor(RNG() * a.length)];
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  // ---------- skills: speed, throw power, coverage and the rest ----------
  // They come from the data file by name, so saved franchises and online leagues show them too, and they move with his rating.

  let SKD = null, SKX = null;            // the file that has the skills, and its index
  function skillData() {
    if (SKD) return SKD;
    if (D && D.skills) SKD = D;
    else if (D && !skillData.asked) {    // an older league file has none: read them from today's file
      skillData.asked = true;
      fetch("franchise-data.json?v=" + (app.dataset.v || "1")).then((r) => r.json()).then((d) => { if (d.skills) SKD = d; }).catch(() => { /* cards just go without */ });
    }
    return SKD;
  }
  function skillIndex() {
    if (SKX) return SKX;
    const by = new Map(), fit = {};
    for (const r of SKD.players) { const k = `${r[0]}|${r[2]}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    for (const sl in SKD.skills) {       // what players at his spot with his rating usually have, for made-up rookies
      const l = SKD.players.filter((r) => r[2] === sl), mx = l.reduce((a, r) => a + r[3], 0) / l.length, vx = l.reduce((a, r) => a + (r[3] - mx) ** 2, 0) || 1;
      fit[sl] = SKD.skills[sl].map((_, i) => { const my = l.reduce((a, r) => a + r[9][i], 0) / l.length; return [mx, my, l.reduce((a, r) => a + (r[3] - mx) * (r[9][i] - my), 0) / vx]; });
    }
    return (SKX = { by, fit });
  }
  function skillsOf(p) {
    if (!skillData() || !SKD.skills[p.slot]) return null;
    const { by, fit } = skillIndex(), names = SKD.skills[p.slot], c = by.get(`${p.name}|${p.slot}`) || [], b = p.school ? null : c.find((r) => r[1] === p.team) || c[0];
    const old = (a) => Math.max(0, (a || 26) - 28), clamp = (v) => Math.max(40, Math.min(99, Math.round(v)));
    return names.map((n, i) => {
      if (b) return [n, clamp(n === "Speed" || n === "Agility" ? b[9][i] - (old(p.age) - old(b[4])) * 0.8 : b[9][i] + p.rating - b[3])];   // speed only fades with age
      let h = 7; for (const ch of p.name + n) h = (h * 31 + ch.charCodeAt(0)) % 9973;
      const [mx, my, m] = fit[p.slot][i];
      return [n, clamp(my + m * (p.rating - mx) + (h % 11) - 5)];
    });
  }
  function skillsHTML(p) {
    const l = skillsOf(p);
    return l ? `<dl class="fr-skills">${l.map(([n, v]) => `<div class="${v >= 90 ? "elite" : v >= 80 ? "good" : v < 60 ? "low" : ""}"><dt>${n}</dt><dd>${v}</dd><i aria-hidden="true"><u style="width:${Math.max(4, Math.round((v - 40) / 59 * 100))}%"></u></i></div>`).join("")}</dl>` : "";
  }

  // tap a player in any list to open his card
  const CARDS = new Map();
  const tapCard = (p) => { CARDS.set(p.id, p); return ` data-card="${p.id}" role="button" tabindex="0"`; };
  function openCard(p, from) {
    const act = from.closest("li") && from.closest("li").querySelector("button:not(:disabled)"), el = document.createElement("div");
    el.innerHTML = `<div class="fh-sheet-bg"></div><div class="fh-sheet" role="dialog" aria-modal="true" aria-label="${esc(p.name)}">
      <div class="fh-sheet-top">${ovrBox(p.rating)}<div><b>${esc(p.name)}</b><span>${pos(p.slot)} ${esc(p.school || (p.team === "Rookie" ? "" : p.team) || "")}${p.age ? ` · Age ${p.age}` : ""} · ${potTag(p)}</span></div><button class="fh-x-btn" aria-label="Close">✕</button></div>
      ${skillsHTML(p)}
      ${p.line ? `<p class="in-note">${esc(p.line)}</p>` : ""}
      ${act && act.textContent.trim() ? `<div class="bz-buttons"><button class="start">${esc(act.textContent.trim())}</button></div>` : ""}
    </div>`;
    const key = (e) => { if (e.key === "Escape") shut(); }, shut = () => { el.remove(); document.removeEventListener("keydown", key); if (from.isConnected) from.focus({ preventScroll: true }); };
    document.addEventListener("keydown", key);
    el.querySelector(".fh-sheet-bg").addEventListener("click", shut);
    el.querySelector(".fh-x-btn").addEventListener("click", shut);
    if (el.querySelector(".start")) el.querySelector(".start").addEventListener("click", () => { shut(); act.click(); });
    document.body.appendChild(el);
    el.querySelector(".fh-x-btn").focus({ preventScroll: true });
  }
  app.addEventListener("click", (e) => { const t = e.target.closest("[data-card]"), p = t && CARDS.get(Number(t.dataset.card)); if (p) openCard(p, t); });
  app.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-card]")) { e.preventDefault(); e.target.click(); } });

  // ---------- load ----------

  if (LEAGUE) setTimeout(() => bootOnline(), 0);
  else fetch("franchise-data.json?v=" + (app.dataset.v || "1"))
    .then((r) => r.json())
    .then((data) => { D = data; skillData(); document.body.classList.add("fr-page"); showMenu(); })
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
    const state = enc({ me, order, pool, rosters, open, pickNo, lastPicks, allPicks, year, history, lastRec, lastChamp, nextId, season, offseasonInfo, rk, picks, settings, leagueHist, statRec });
    if (!fid) fid = newFid();
    return JSON.stringify({ v: 1, id: fid, screen, saved: Date.now(), team: me, year, seasons: history.length, rings: history.filter((h) => h.champ).length, P, state });
  }
  function saveGame(screen) {
    try { localStorage.setItem(SAVE_KEY, packGame(screen)); } catch (e) { /* full or private mode: keep playing without saving */ }
    putIdx({ id: fid, screen, team: me, year, seasons: history.length, rings: history.filter((h) => h.champ).length });
  }
  function fidx() { try { return JSON.parse(localStorage.getItem(FIDX) || "[]") || []; } catch (e) { return []; } }
  function setFidx(l) { try { localStorage.setItem(FIDX, JSON.stringify(l)); } catch (e) { /* */ } }
  function putIdx(row) { const l = fidx().filter((x) => x.id !== row.id); row.t = Date.now(); l.unshift(row); setFidx(l); }
  // the save you were playing before this update has no id yet: give it one and list it
  function activeSave() {
    const sv = readSave();
    if (sv && !sv.id) {
      sv.id = newFid();
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(sv)); } catch (e) { /* */ }
    }
    if (sv && !fidx().some((x) => x.id === sv.id)) putIdx({ id: sv.id, screen: sv.screen, team: sv.team, year: sv.year, seasons: sv.seasons, rings: sv.rings });
    return sv;
  }
  // move the franchise you're playing onto the shelf
  async function shelveActive() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }
    if (!raw) return true;
    const sv = activeSave();
    try { await window.BHGSaves.set(FSLOT(sv.id), JSON.stringify(sv)); } catch (e) { return false; }
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ }
    fid = null;
    return true;
  }
  async function newFranchise() {
    if (!(await shelveActive())) { showLoad("Your device is out of space. Delete an old franchise first."); return; }
    if (fidx().length >= MAX_FR) { showLoad(`You have ${MAX_FR} franchises saved. Delete one to start another.`); return; }
    showPickTeam(); window.scrollTo(0, 0);
  }
  async function loadFranchise(id) {
    const act = activeSave();
    if (act && act.id === id) { resumeSafe(act); return; }
    let raw = null;
    try { raw = await window.BHGSaves.get(FSLOT(id)); } catch (e) { raw = null; }
    if (!raw) { setFidx(fidx().filter((x) => x.id !== id)); showLoad("That franchise couldn't be found."); return; }
    if (!(await shelveActive())) { showLoad("Your device is out of space. Delete an old franchise first."); return; }
    try { localStorage.setItem(SAVE_KEY, raw); } catch (e) { showLoad("Your device is out of space. Delete an old franchise first."); return; }
    await window.BHGSaves.del(FSLOT(id));
    resumeSafe(JSON.parse(raw));
  }
  function resumeSafe(sv) {
    try { resumeGame(sv); window.scrollTo(0, 0); } catch (e) { showLoad("That save couldn't be opened."); }
  }
  async function deleteFranchise(id) {
    const act = readSave();
    if (act && act.id === id) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ } fid = null; }
    await window.BHGSaves.del(FSLOT(id));
    setFidx(fidx().filter((x) => x.id !== id));
    showLoad("Franchise deleted.");
  }
  const frSub = (x) => x.screen === "draft" ? `${x.year} draft in progress` : `${x.year} · ${x.seasons} season${x.seasons === 1 ? "" : "s"} played${x.rings ? ` · ${x.rings} ring${x.rings > 1 ? "s" : ""} 🏆` : ""}`;
  // the first screen: continue, start a new franchise, or load one
  function showMenu() {
    wideScreen(false);
    const act = activeSave(), n = fidx().length;
    app.innerHTML = `<section class="gm-panel fr-menu">
      <img src="../icons/mascot-full.webp" alt="" width="120" height="120" class="cr-menuimg">
      <span class="fr-eyebrow">FRANCHISE MODE</span><h2 class="fr-big">Build a dynasty</h2>
      <p class="in-note">Draft a team from every active NFL player, then run it for as many seasons as you want.</p>
      ${act ? `<button class="start fr-menub" id="fr-continue">▶ Continue: ${esc(NAME[act.team] || act.team)}<small>${esc(frSub(act))}</small></button>` : ""}
      <button class="${act ? "secondary" : "start"} fr-menub" id="fr-newf">➕ Start a new franchise</button>
      <button class="secondary fr-menub" id="fr-loadf" ${n ? "" : "disabled"}>📂 Load a franchise${n ? ` (${n})` : ""}</button>
      <a class="secondary fr-menub friends-only" href="online.html">👥 Play online with friends</a>
      <p class="in-note">Up to ${MAX_FR} franchises saved on this device.</p></section>`;
    if ($("fr-continue")) $("fr-continue").addEventListener("click", () => resumeSafe(act));
    $("fr-newf").addEventListener("click", newFranchise);
    $("fr-loadf").addEventListener("click", () => showLoad());
  }
  let delArmed = null;
  function showLoad(msg) {
    wideScreen(false);
    const l = fidx(), act = readSave();
    app.innerHTML = `<section class="gm-panel">
      ${msg ? `<p class="in-note fr-warn">${esc(msg)}</p>` : ""}
      <h2 class="fr-h2">Your franchises <em class="cr-cnt">${l.length}/${MAX_FR}</em></h2>
      ${l.length ? `<ol class="cr-savelist">${l.map((x) => { const on = act && act.id === x.id; return `<li class="${on ? "on" : ""}">
        ${gm(x.team, "neutral", 44)}<div style="flex:1;min-width:0"><b>${esc(NAME[x.team] || x.team)}</b><span>${esc(frSub(x))}</span></div>
        <div class="cr-savebtns"><button class="fh-go" data-loadf="${esc(x.id)}">${on ? "Continue" : "Load"}</button>
        <button class="cr-link" data-delf="${esc(x.id)}">${delArmed === x.id ? "Tap again to delete" : "Delete"}</button></div></li>`; }).join("")}</ol>` : `<div class="fh-empty">No saved franchises yet.</div>`}
      <button class="start gm-wide" id="fr-newf">➕ Start a new franchise</button>
      <button class="secondary gm-wide" id="fr-menu">← Franchise menu</button></section>`;
    app.querySelectorAll("[data-loadf]").forEach((b) => b.addEventListener("click", () => loadFranchise(b.dataset.loadf)));
    app.querySelectorAll("[data-delf]").forEach((b) => b.addEventListener("click", () => {
      if (delArmed === b.dataset.delf) { delArmed = null; deleteFranchise(b.dataset.delf); } else { delArmed = b.dataset.delf; showLoad(); }
    }));
    $("fr-newf").addEventListener("click", newFranchise);
    $("fr-menu").addEventListener("click", () => { delArmed = null; showMenu(); window.scrollTo(0, 0); });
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
    fid = sv.id || newFid();
    ({ me, order, pool, rosters, open, pickNo, lastPicks, allPicks, year, history, lastRec, lastChamp, nextId, season, offseasonInfo, rk } = st);
    picks = st.picks || []; strRank = null;
    leagueHist = st.leagueHist || [];
    statRec = st.statRec || { game: {}, season: {}, career: {} };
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
    else if (sv.screen === "inseason") { stage = "season"; hub.tab = "home"; renderHub(true); }
    else { stage = "offseason"; hub.tab = "home"; renderHub(true); }
  }

  // ---------- 1. pick your team ----------

  function showPickTeam() {
    wideScreen(true);
    const teams = Object.keys(DIV_OF).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    let best = null;
    try { best = JSON.parse(localStorage.getItem(BEST_KEY) || "null"); } catch (e) { best = null; }
    app.innerHTML = `
      <section class="gm-panel">
        <button class="cr-link cr-back" id="fr-menu">← Franchise menu</button>
        <p class="pg-text">Build a team from <b>every active NFL player</b>. Draft 22 starters in 22 rounds against 31 GMs, then play the real ${D.season} schedule. Make the playoffs, win the Super Bowl.</p>
        <ul class="gm-rules">
          <li><b>22 rounds:</b> QB, RB, 3 WR, TE, 2 OT, 3 interior line, 2 edge, 2 DL, 2 LB, 3 CB, 2 S.</li>
          <li><b>Ratings</b> are Big Head GM's own calls for every player.</li>
          <li><b>Snake draft:</b> you pick where your team picks, then the order flips each round.</li>
        </ul>
        ${best ? `<p class="in-note">Your best: <b>${esc(best.text)}</b></p>` : ""}
        <h2 class="fr-h2">Settings</h2>
        ${settingsHTML()}
        <h2 class="fr-h2">Pick your team</h2>
        <div class="fr-teams">${teams.map((t) => `<button class="fr-team" data-t="${t}">${gm(t, "neutral", 40)}<span>${esc(short(t))}</span></button>`).join("")}</div>
      </section>`;
    app.querySelectorAll(".fr-team").forEach((b) => b.addEventListener("click", () => startDraft(b.dataset.t)));
    bindSettings(() => { const y = window.scrollY; showPickTeam(); window.scrollTo(0, y); });
    $("fr-menu").addEventListener("click", () => { showMenu(); window.scrollTo(0, 0); });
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

  function startDraft(team) { fid = newFid(); setUpDraft(team); runToMyPick(); }
  function setUpDraft(team) {
    me = team;
    // a new random order every draft
    order = Object.keys(DIV_OF);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    pool = D.players.map(([name, team, slot, rating, age, line, pot, exp, dcap], i) => firstContract({ id: i, name, team, slot, rating, age, line, pot: pot || rating, exp: exp || 0, dcap: dcap || 0, rookieYear: exp ? 0 : D.season }));
    rosters = {}; open = {};
    for (const t of order) { rosters[t] = []; open[t] = Object.assign({}, D.slots); }
    pickNo = 0; filter = "All"; lastPicks = []; allPicks = []; view = "players"; viewTeam = null; boardRound = null;
    year = D.season; history = []; lastRec = null; lastChamp = null; nextId = D.players.length; leagueHist = []; statRec = { game: {}, season: {}, career: {} };
    picks = []; addPickYear(D.season + 1); addPickYear(D.season + 2); strRank = null;
    updateReplacement();
    if (HAS_GM) GM.preload(NAME[me]);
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
  const askFor = (p) => ({ sal: r1(marketPay(p) * (0.9 + 0.2 * RNG())), yrs: yearsFor(p.age || 26, RNG()) });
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
      const v = (1 + POS_W[p.slot]) / 2 * (p.rating - repl[p.slot]) - 0.1 * price(p) + (RNG() * 6 - 3);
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
    if (pickNo >= 32 * ROUNDS) return startSeason();
    saveGame("draft");
    renderDraft();
  }

  function myPick(p) {
    if (LEAGUE) return sendPick(p);
    take(me, p);
    const n = pickNo;
    // a quick reaction, then the other GMs pick
    renderDraft(p);
    setTimeout(() => { if (pickNo === n) runToMyPick(); }, 650);
  }

  if (/[?&]frdebug/.test(location.search)) window.__fr = { all: () => allPicks.map((x) => x.p.id).join(), on: () => ON, n: () => pickNo, rosters: () => rosters, order: () => order, pool: () => pool, open: () => open, rk: () => rk, tv: (p) => tradeValue(p),
    // one line that says whether two phones have the same league
    sig: () => { let h = 7; const x = JSON.stringify([stage, year, ON.step, season && [season.wk, season.rec, season.po && season.po.log], Object.keys(rosters).sort().map((t) => [t, rosters[t].map((p) => [p.id, p.rating, p.sal, p.yrs, !!p.expiring]).sort((a, b) => a[0] - b[0])]), picks.map((k) => k.owner), pool.map((p) => p.id).sort(), rk && rk.pick, offseasonInfo && [offseasonInfo.phase, offseasonInfo.faDay]]); for (let i = 0; i < x.length; i++) h = (Math.imul(h, 31) + x.charCodeAt(i)) | 0; return `${ON.step}/${ON.applied} ${stage} ${h}`; },
    raw: () => ({ stage, year, me, season, offs: offseasonInfo, hist: leagueHist, step: ON.step, people: ON.people }), size: async () => (await packLeague()).length };

  function autoRest() {
    while (pickNo < 32 * ROUNDS) take(teamAt(pickNo), cpuChoose(teamAt(pickNo)));
    startSeason();
  }

  // stay: re-draw in place (a filter, sort, tab or team change) without jumping back to the top
  function renderDraft(justTook, stay) {
    wideScreen(true);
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
      : LEAGUE ? onlineLine() : `Round ${round} · pick ${pickNo + 1} of ${32 * ROUNDS} · you pick #${order.indexOf(me) + 1} in round 1`;
    const clockTeam = LEAGUE && !justTook && !done ? teamAt(pickNo) : me, myTurn = clockTeam === me && !(LEAGUE && ON.busy);
    const feed = lastPicks.length ? `<h2 class="fr-h2">Latest picks</h2><ol class="fr-feed">${lastPicks.map((x) => `<li>${gm(x.t, x.p.rating >= 90 ? "happy" : "neutral", 26)}<span><b>${x.n}. ${esc(short(x.t))}${who(x.t)}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · ${x.p.rating}</span></li>`).join("")}</ol>` : "";
    // on a wide screen (website only) the clock, your lineup and the latest picks sit in a column on the left
    app.innerHTML = `<div class="frd"><aside class="frd-side">
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${justTook ? "YOU TOOK" : `ON THE CLOCK · ROUND ${round}`}</span>
          <b>${justTook ? esc(justTook.name) : LEAGUE ? (clockTeam === me ? "Your pick!" : esc(ownerOf(clockTeam) || short(clockTeam))) : esc(NAME[me] || me)}</b>
          <span class="fr-quote">${esc(line)}</span>
        </div>
        ${LEAGUE && !justTook && !done ? `<b class="fr-timer" id="fr-timer" aria-live="off"></b>` : HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[me], mood, 84)}</div>` : ""}
      </div>
      ${LEAGUE ? onlineStrip() : ""}
      ${done ? "" : capBar(me)}
      ${done || justTook ? "" : LEAGUE ? `<button class="secondary gm-wide fr-auto fr-auto-top" id="fr-autopick" aria-pressed="${myAuto()}">⚡ Auto-pick for me: ${myAuto() ? "On" : "Off"}</button>` : `<button class="secondary gm-wide fr-auto fr-auto-top" id="fr-auto">⚡ Auto-draft the rest for me</button>`}
      ${!done && !justTook ? `<div class="frd-desk"><h2 class="fr-h2">Your lineup · ${rosters[me].length}/22</h2>${lineupHTML(me)}${view === "players" ? feed : ""}</div>` : ""}
      </aside><div class="frd-main">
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
            <span class="fr-who"${tapCard(p)}><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} ${p.team}${p.age ? ` · Age ${p.age}` : ""} · ${potTag(p)}</span><span class="fr-money">${deal(p)}</span><span>${esc(p.line)}</span></span>
            ${canAfford(me, p) ? `<button class="fr-draft" data-id="${p.id}"${myTurn ? "" : " disabled"}>Draft</button>` : `<span class="fr-nocap">Over<br>cap</span>`}
          </li>`).join("")}
      </ol>` : view === "suggest" ? suggestHTML() : view === "board" ? boardHTML() : teamsHTML()}`}
      ${justTook || done ? `<h2 class="fr-h2">Your lineup · ${rosters[me].length}/22</h2>${lineupHTML(me)}` : ""}
      ${view === "players" ? `<div class="frd-phone">${feed}</div>` : ""}</div></div>`;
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
    if ($("fr-autopick")) $("fr-autopick").addEventListener("click", toggleAuto);
    if (LEAGUE) tickClock();
    if (stay) {
      const chips = app.querySelector(".fr-chips");
      if (chips) chips.scrollLeft = chipsLeft;
      const now = app.querySelector(".fr-tabs");
      if (anchor && now) window.scrollBy(0, now.getBoundingClientRect().top - before);
    } else if (LEAGUE) window.scrollTo(0, 0);
    else if (!justTook && view === "players") app.scrollIntoView({ block: "start" });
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
          <span class="fr-who"${tapCard(x.p)}><b>${i === 0 ? "★ " : ""}${esc(x.p.name)}${rkTag(x.p)}</b><span>${pos(x.p.slot)} ${x.p.team}${x.p.age ? ` · Age ${x.p.age}` : ""} · ${potTag(x.p)}</span><span class="fr-money">${deal(x.p)}</span><span class="fr-why">${x.why.slice(0, 2).map(esc).join(" · ") || "Solid value here"}</span></span>
          <button class="fr-draft" data-id="${x.p.id}"${!LEAGUE || (teamAt(pickNo) === me && !ON.busy) ? "" : " disabled"}>Draft</button>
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
        ? `<li class="${t === me ? "mine" : ""}">${gm(t, "neutral", 26)}<span><b>${n + 1}. ${esc(short(t))}${who(t)}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · <span class="fr-r">${x.p.rating}</span></span></li>`
        : `<li class="upcoming${t === me ? " mine" : ""}">${gm(t, "neutral", 26)}<span><b>${n + 1}. ${esc(short(t))}${who(t)}</b> ${n === pickNo ? (t === me ? "You're on the clock" : "On the clock") : "-"}</span></li>`;
    }
    return html + "</ol>";
  }

  // any team's lineup so far
  function teamsHTML() {
    const teams = order.slice().sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    if (!viewTeam) viewTeam = me;                     // your own team first
    const opt = (t) => `<option value="${t}"${t === viewTeam ? " selected" : ""}>${t === me ? "Your team · " : ""}${esc(NAME[t] || t)}${t === me ? "" : who(t)} · picks #${order.indexOf(t) + 1}</option>`;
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
        rows.push(`<li class="${p ? "" : "empty"}"><span class="fr-slot">${pos(s)}</span>${p ? `<span class="fr-lname"${tapCard(p)}>${esc(p.name)}<i>${p.rookieYear === year ? `<em class="fr-rkmini">Rookie</em> · ` : ""}${p.age ? `Age ${p.age} · ` : ""}Pot ${p.pot} · ${p.expiring ? "Contract up" : money(p.sal)}</i></span><span class="fr-ovr small${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span>` : `<span class="fr-lname">-</span>`}</li>`);
      }
    }
    const shown = new Set();
    for (const s of ORDER) r.filter((p) => p.slot === s).sort((a, b) => b.rating - a.rating).slice(0, D.slots[s]).forEach((p) => shown.add(p));
    const b = r.filter((p) => !shown.has(p)).sort((a, c) => c.rating - a.rating);
    const benchHTML = b.length ? `<h3 class="fr-round">Bench · ${b.length}/${BENCH}</h3><ol class="fr-board fr-bench">${b.map((p) => `<li class="fr-row"><span class="fr-ovr${p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"${tapCard(p)}><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">${p.expiring ? "Contract up" : `${money(p.sal)} · ${p.yrs} yr${p.yrs > 1 ? "s" : ""}`}</span></span>${opts && opts.release && !p.expiring ? `<button class="fr-letgo fr-release" data-id="${p.id}">Release</button>` : ""}</li>`).join("")}</ol>` : "";
    return `<ol class="fr-lineup">${rows.join("")}</ol>${benchHTML}`;
  }

  // ---------- online: a live draft with friends (franchise.html?league=CODE) ----------
  // The league document (social.js) holds the seed, the teams and only the friends' picks. Everything else, the order and every computer
  // pick, is worked out here from the seed, one fresh seeded RNG per pick, so all the phones agree without sending 700 picks around.
  // Don't change cpuChoose, updateReplacement or the contract math without thinking about drafts that are in progress.
  const ON = { L: null, S: null, uid: null, people: [], used: 0, busy: false, poll: null, clock: null, shown: false, err: "" };
  function withSeed(n, fn) { const old = RNG; RNG = ON.S.seeded(ON.L.seed, n); try { return fn(); } finally { RNG = old; } }
  const uidOf = (t) => ON.L.uids.find((u) => ON.L.m[u].team === t) || null;
  const ownerOf = (t) => { const u = uidOf(t); return u && !ON.L.m[u].gone ? ON.L.m[u].name : ""; };
  const who = (t) => (LEAGUE && t !== me && ownerOf(t) ? ` <em class="fr-own">${esc(ownerOf(t))}</em>` : "");
  const myAuto = () => !!ON.L.m[ON.uid].auto;
  const human = (n) => (roundOf(n) <= ON.L.rounds ? uidOf(teamAt(n)) : null);          // whose pick number n is, or null for the computer
  const nextHuman = (n) => { for (; n < 32 * ROUNDS; n++) if (human(n)) return n; return -1; };
  const bestPick = () => withSeed(pickNo + 1, () => { updateReplacement(); return cpuChoose(teamAt(pickNo)); });
  // apply every pick we know about, up to the next friend who hasn't picked yet
  function replay() {
    const all = ON.L.all ? ON.L.all.split(",").map(Number) : null;
    while (pickNo < 32 * ROUNDS) {
      const t = teamAt(pickNo);
      let p = null;
      if (all) p = pool.find((x) => x.id === all[pickNo]);
      else if (human(pickNo)) {
        if (ON.used >= ON.L.picks.length) return;
        p = pool.find((x) => x.id === ON.L.picks[ON.used]); ON.used++;
        if (p && !open[t][p.slot]) p = null;                        // can't happen with our own app; the computer fills in the same way everywhere
      }
      take(t, p || bestPick());
    }
  }
  const secsLeft = () => Math.max(0, Math.ceil((ON.L.at + ON.L.secs * 1000 - ON.S.now()) / 1000));
  function onlineLine() {
    const t = teamAt(pickNo), r = roundOf(pickNo);
    if (t === me) return ON.busy ? "Sending your pick…" : `Round ${r} · pick ${pickNo + 1}. Take your guy.`;
    let n = pickNo + 1; while (n < 32 * ROUNDS && !(teamAt(n) === me && roundOf(n) <= ON.L.rounds)) n++;
    if (n >= 32 * ROUNDS) return "You're done picking. The computer fills your other spots.";
    let friends = 0; for (let i = pickNo; i < n; i++) if (human(i)) friends++;
    return `${short(t)} · round ${r}. You're up after ${friends} more pick${friends === 1 ? "" : "s"} by friends.`;
  }
  // everyone in the league, in the order they pick next
  function onlineStrip() {
    const X = window.BHGXP, turn = pickNo < 32 * ROUNDS ? uidOf(teamAt(pickNo)) : null, up = [];
    for (let n = pickNo; n < 32 * ROUNDS && up.length < ON.L.uids.length; n++) { const u = human(n); if (u && !up.includes(u)) up.push(u); }
    ON.L.uids.forEach((u) => { if (!up.includes(u)) up.push(u); });
    return `<ol class="fr-strip" aria-label="Who picks next">${up.map((u) => { const m = ON.L.m[u]; return `<li class="${u === turn ? "on" : ""}">
      ${X && m.look ? X.svg(X.decode(m.look), 40) : gm(m.team, "neutral", 40)}<b>${u === ON.uid ? "You" : esc(m.name)}</b><small>${esc(short(m.team))}${m.auto ? " · auto" : ""}</small></li>`; }).join("")}</ol>
      ${ON.err ? `<p class="in-note fr-warn" role="alert">${esc(ON.err)}</p>` : ""}`;
  }
  function tickClock() {
    clearInterval(ON.clock);
    const draw = () => { const el = $("fr-timer"); if (!el || !ON.L || ON.L.status !== "draft") return; const s = secsLeft(); el.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s; el.classList.toggle("low", s <= 5); };
    draw(); ON.clock = setInterval(() => { draw(); autoCheck(); }, 500);
  }
  // time's up, or auto-pick is on: any friend's phone can make that pick. The person's own phone goes first, then the others one by one.
  function autoCheck() {
    const L = ON.L;
    if (ON.busy || !L || L.status !== "draft" || document.hidden || pickNo >= 32 * ROUNDS || uidOf(teamAt(pickNo)) !== L.turn) return;
    const late = (ON.S.now() - L.at) / 1000 - L.secs, since = (ON.S.now() - L.at) / 1000, auto = L.m[L.turn].auto, own = L.turn === ON.uid;
    const place = 1 + L.uids.filter((u) => u !== L.turn).indexOf(ON.uid);
    if (auto ? since > (own ? 1 : 1.5 + place) : late > (own ? 0 : 1 + place * 1.5)) sendPick(bestPick(), !own || auto ? "" : "Time's up");
  }
  async function sendPick(p) {
    if (ON.busy || !p || !ON.L || ON.L.status !== "draft") return;
    const L = ON.L, nx = nextHuman(pickNo + 1), yours = teamAt(pickNo) === me;
    ON.busy = true; ON.err = "";
    if (yours) renderDraft(null, true);
    try {
      await ON.S.commit({ path: ON.S.path(LEAGUE), set: { picks: L.picks.concat([p.id]), turn: nx < 0 ? "" : uidOf(teamAt(nx)), status: nx < 0 ? "drafted" : "draft" },
        mask: ["picks", "turn", "status"], times: ["at", "updated"], pre: { updateTime: L._v } });
      try { if (yours && window.BHG) BHG.countEvent("league-pick", "Online franchise: made a pick"); } catch (e) { /* ignore */ }
    } catch (e) {
      // somebody else's phone got there first (fine), or no connection: the refresh below sorts it out
      if (!ON.S.taken(e) && e.code !== "PERMISSION_DENIED" && yours) ON.err = e.message;
    }
    ON.busy = false;
    await refresh(yours ? p : null);
  }
  async function toggleAuto() {
    const on = !myAuto();
    try { await ON.S.setMe(LEAGUE, { auto: on }); ON.L.m[ON.uid].auto = on; ON.err = ""; } catch (e) { ON.err = e.message; }
    renderDraft(null, true);
    refresh();
  }
  let reading = null;
  function refresh(justMine) {
    if (reading) return justMine ? reading.then(() => refresh(justMine)) : reading;
    return (reading = (async () => {
      let L;
      try { L = await ON.S.league(LEAGUE); } catch (e) { ON.err = e.message; if (ON.shown) renderDraft(null, true); return; }
      if (!L) return onlineMsg("This league was deleted.");
      if (L.status === "season") { ON.L = L; return location.reload(); }          // the draft ended and the season started while this phone slept
      if (ON.L && L._v === ON.L._v && !ON.err && !justMine) return;
      const wasMe = pickNo < 32 * ROUNDS && teamAt(pickNo) === me, from = pickNo;
      ON.L = L; ON.err = ""; replay();
      if (pickNo >= 32 * ROUNDS) return drafted();
      if (justMine && pickNo > from) { renderDraft(justMine); await new Promise((r) => setTimeout(r, 1100)); }
      const isMe = teamAt(pickNo) === me;
      renderDraft(null, ON.shown && !justMine && !(isMe && !wasMe)); ON.shown = true;
      if (isMe && !wasMe) { try { const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics; if (H) H.notification({ type: "SUCCESS" }); else if (navigator.vibrate) navigator.vibrate(120); } catch (e) { /* ignore */ } }
    })().finally(() => { reading = null; }));
  }
  function onlineMsg(t, link) {
    clearInterval(ON.clock); clearTimeout(ON.poll); ON.L = null;
    app.innerHTML = `<section class="gm-panel"><p class="pg-text">${esc(t)}</p><a class="start gm-wide" href="online.html${link || ""}">Back to your leagues</a></section>`;
  }
  async function bootOnline() {
    document.body.classList.add("fr-page");
    try {
      if (!window.BHGSOCIAL) await new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "../social.js?v=3"; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
      ON.S = window.BHGSOCIAL; ON.uid = (await ON.S.auth()).uid;
      const L = await ON.S.league(LEAGUE);
      if (!L) return onlineMsg("That league doesn't exist anymore.");
      if (!L.uids.includes(ON.uid) || L.status === "lobby") return location.replace(`online.html?${L.uids.includes(ON.uid) ? "l" : "join"}=${LEAGUE}`);
      const r = await fetch(`league/${encodeURIComponent(L.dv)}.json`); if (!r.ok) throw new Error("Couldn't load the player list. Check your connection and refresh.");
      D = await r.json(); skillData();
      ON.L = L; settings = { cap: L.cap, trade: "normal" };
      withSeed(0, () => setUpDraft(L.m[ON.uid].team));
      order = ON.S.draftOrder(L.seed);
      if (L.status === "season") { year = D.season; ON.redraw = () => renderHub(); }
      const title = document.querySelector(".gm-title"), exit = document.querySelector(".gm-exit");
      if (title) title.textContent = L.name; if (exit) { exit.textContent = "Your leagues"; exit.href = "online.html"; }
    } catch (e) {
      return onlineMsg(e.code === "SIGNED_OUT" ? "Sign in to your Big Head GM account to join the draft." : e.message || "The draft didn't load. Check your connection.", e.code === "SIGNED_OUT" ? `?l=${LEAGUE}` : "");
    }
    if (ON.L.status === "season") {
      ON.redraw = () => draw(false);
      try { await syncSeason(); } catch (e) { return onlineMsg("The league didn't load. Check your connection and try again."); }
      return ON.L && startSeasonLoop();
    }
    replay();
    if (pickNo >= 32 * ROUNDS) return drafted();
    renderDraft(); ON.shown = true;
    const loop = async () => { if (!ON.L || ON.L.status !== "draft") return; if (!document.hidden && !ON.busy) await refresh(); if (ON.L) ON.poll = setTimeout(loop, ON.L.turn === ON.uid ? 5000 : 2500); };
    ON.poll = setTimeout(loop, 2500);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && ON.L && ON.L.status === "draft") refresh(); });
  }
  // the draft is over: how every team came out. Everyone taps ready and the season starts.
  const L_live = () => ON.L.status === "drafted";
  function drafted() {
    clearInterval(ON.clock); wideScreen(false);
    if (L_live()) { ON.step = 0; ON.applied = 0; ON.redraw = drafted; startSeasonLoop(); }
    const L = ON.L, X = window.BHGXP;
    if (!L.all && L.status === "drafted") ON.S.commit({ path: ON.S.path(LEAGUE), set: { all: allPicks.map((x) => x.p.id).join(",") }, mask: ["all"], times: ["updated"], pre: { updateTime: L._v } }).catch(() => { /* another phone saved it */ });
    const gs = L.uids.slice().sort((a, b) => (b === ON.uid) - (a === ON.uid));             // you first; no winner on purpose
    if (!viewTeam) viewTeam = me;
    if (!ON.done) { ON.done = true; window.scrollTo(0, 0); }
    app.innerHTML = `<section class="gm-panel fr-done"><span class="fr-eyebrow">DRAFT COMPLETE</span><h2 class="fr-big">Your teams are set</h2>
      <p class="in-note">Tap a team to see who they drafted. The number is the team rating.</p>
      ${L.status === "drafted" ? readyHTML("NEXT UP", `The ${D.season} season`, hub.msg ? `<p class="fr-nextsub">${esc(hub.msg)}</p>` : "", `Start the ${D.season} season →`) : ""}
      <ol class="fr-gmrank">${gs.map((u) => { const m = L.m[u], s = strength(m.team); return `<li class="${u === ON.uid ? "me" : ""}"><button data-tm="${m.team}">${X && m.look ? X.svg(X.decode(m.look), 44) : gm(m.team, "neutral", 44)}
        <span><b>${u === ON.uid ? "You" : esc(m.name)}</b><small>${esc(NAME[m.team])}</small></span><strong>${s.ovr}</strong></button></li>`; }).join("")}</ol>
      ${teamsHTML()}<a class="secondary gm-wide" href="online.html">Back to your leagues</a></section>`;
    hub.msg = ""; if (L.status === "drafted") bindOnline();
    $("fr-team-pick").addEventListener("change", (e) => { viewTeam = e.target.value; const y = scrollY; drafted(); scrollTo(0, y); });
    app.querySelectorAll("[data-tm]").forEach((b) => b.addEventListener("click", () => { viewTeam = b.dataset.tm; drafted(); $("fr-team-pick").scrollIntoView({ behavior: "smooth", block: "start" }); }));
  }

  // ---------- online: the seasons after the draft ----------
  // Every step (a week, a playoff round, an offseason day) is played by ONE phone once everybody's ready. It saves the whole league, zipped, in
  // leagues/CODE/state/s, and every other phone loads that. Between steps, moves (trades, signings, releases, rookie picks) go in the league
  // document's log, and each phone applies them in order. L.step counts the steps, L.till[uid] is the step that person is ready to go to.
  Object.assign(ON, { people: [], step: -1, applied: 0, cpu: [], cpuStep: "", drawn: "", quiet: 0 });
  const tm = (u) => ON.L.m[u].team, gname = (u) => (u === ON.uid ? "You" : ON.L.m[u].name);
  const away = (u) => (ON.L.away || []).includes(u) || !!ON.L.m[u].gone;
  const active = () => ON.L.uids.filter((u) => !away(u));
  const isReady = (u) => away(u) || ((ON.L.till || {})[u] || 0) > (ON.L.step || 0);
  const rkLive = () => stage === "offseason" && phase() === "draft" && rk && rk.pick < 32 * RK_ROUNDS;
  const parseBids = (str) => { const o = {}; String(str || "").split("|").forEach((x) => { const [id, sal] = x.split(":"); if (sal) o[id] = Number(sal); }); return o; };
  const bidsOf = (t) => parseBids((ON.L.bids || {})[uidOf(t)]);

  // ----- playing a step -----
  function poStart() { season.po = { log: [], round: 0, alive: {}, seeds: { AFC: seeds("AFC", season.rec), NFC: seeds("NFC", season.rec) } }; }
  // who plays whom this round: [[higher seed, lower seed]]
  function poPairs(po) {
    if (po.round === 3) return [[po.alive.AFC[0], po.alive.NFC[0]]];
    return ["AFC", "NFC"].flatMap((c) => { const s = po.round ? po.alive[c] : po.seeds[c]; return po.round === 0 ? [[s[1], s[6]], [s[2], s[5]], [s[3], s[4]]] : po.round === 1 ? [[s[0], s[3]], [s[1], s[2]]] : [[s[0], s[1]]]; });
  }
  function poRound() {
    const po = season.po, won = [];
    for (const t in rosters) STR[t] = strength(t);
    for (const [hi, lo] of poPairs(po)) { const g = playGame(lo, hi, po.round === 3); po.log.push(Object.assign({ round: po.round }, g)); won.push(g.hs > g.as ? hi : lo); }
    if (po.round === 3) po.champ = won[0];
    else for (const c of ["AFC", "NFC"]) {
      const s = po.seeds[c], l = won.filter((t) => DIV_OF[t].startsWith(c)); if (po.round === 0) l.push(s[0]);
      po.alive[c] = l.sort((x, y) => s.indexOf(x) - s.indexOf(y));
    }
    po.round++;
  }
  function advance() {
    ON.people = active().map(tm);
    if (!ON.on) { ON.on = true; return newSeason(); }
    if (stage === "season") {
      if (!season.po) { playWeek(); if (seasonOver()) poStart(); return; }
      poRound(); if (season.po.round < 4) return;
      lastRec = season.rec; lastChamp = season.po.champ; logSeason(); leagueHist[leagueHist.length - 1].res = Object.fromEntries(ON.L.uids.map(tm).map((t) => [t, outcome(t).short_])); season.done = true; stage = "results"; return;
    }
    if (stage === "results") return newYear();
    if (phase() === "contracts") {                         // anything a friend didn't decide, the front office decides
      updateReplacement(); for (const t in rosters) cpuContracts(t, offseasonInfo.expired);
      newRookies(); return;
    }
    if (phase() === "draft") { while (rk.pick < 32 * RK_ROUNDS) rkCpu(rkTeam(rk.pick)); return closeRookies(); }
    if (faDay() <= FA_DAYS) return runFaDay();
    updateReplacement();
    for (const t in rosters) { fillTeam(t); while (rosters[t].length > 22 + BENCH) { const b = bench(t).sort((a, c) => a.rating - c.rating)[0]; if (!b) break; letGo(t, b); } }
    pool.sort((a, b) => b.rating - a.rating);
    newSeason();
  }
  const stepName = () => stage === "season" ? (season.po ? ROUND_NAMES[season.po.round] : `Week ${season.wk}`) : stage === "results" ? "Season over"
    : phase() === "contracts" ? "Contracts" : phase() === "draft" ? "Rookie draft" : faDay() <= FA_DAYS ? `Free agency day ${faDay()}` : "Last signings";

  // ----- saving and loading the whole league -----
  const small = (o) => { const x = {}; for (const k in o) if (o[k]) x[k] = o[k]; return x; };
  async function packLeague() {
    const P = {};
    const enc = (v) => {
      if (Array.isArray(v)) return v.map(enc);
      if (v && typeof v === "object") {
        if (typeof v.id === "number" && typeof v.slot === "string" && "rating" in v) { if (!P[v.id]) { P[v.id] = Object.assign({}, v); for (const k of ["sea", "car"]) if (v[k]) P[v.id][k] = small(v[k]); } return { $p: v.id }; }
        const o = {}; for (const k in v) o[k] = enc(v[k]); return o;
      }
      return v;
    };
    const no = (o, ...ks) => { if (!o) return o; const c = Object.assign({}, o); ks.forEach((k) => delete c[k]); return c; };
    const state = enc({ stage, people: ON.people, pool, rosters, open, picks, year, lastRec, lastChamp, nextId, leagueHist, statRec, rk,
      season: no(season, "mine", "last", "offersIn", "trades", "sum"), offseasonInfo: no(offseasonInfo, "rookies", "offers", "offersIn", "trades") });
    const text = new Blob([JSON.stringify({ v: 1, P, state })]);
    return new Uint8Array(await new Response(text.stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  }
  async function unpackLeague(z) {
    const sv = JSON.parse(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream("gzip"))).text()), P = sv.P;
    for (const id in P) for (const k of ["sea", "car"]) if (P[id][k]) P[id][k] = Object.assign(blank(), P[id][k]);
    const dec = (v) => { if (Array.isArray(v)) return v.map(dec); if (v && typeof v === "object") { if ("$p" in v) return P[v.$p]; const o = {}; for (const k in v) o[k] = dec(v[k]); return o; } return v; };
    const st = dec(sv.state);
    ({ pool, rosters, open, picks, year, lastRec, lastChamp, nextId, leagueHist, statRec, rk, season, offseasonInfo, stage } = st);
    ON.people = st.people; ON.on = true; strRank = null; STR = {}; pickNo = 32 * ROUNDS;
    for (const t in rosters) STR[t] = strength(t);
    updateReplacement();
  }

  // ----- the moves people make between steps -----
  const diced = (n, fn) => withSeed(9e5 + ON.step * 1000 + n, fn);
  function rkRun() { while (rk.pick < 32 * RK_ROUNDS && !held(rkTeam(rk.pick))) { const n = rk.pick; diced(500 + n, () => rkCpu(rkTeam(n))); } }
  const rkNextUp = (n) => { for (; n < 32 * RK_ROUNDS; n++) if (held(rkTeam(n))) return uidOf(rkTeam(n)); return ""; };
  function dealParts(a, b, o) {                             // a gives gp/gk and gets rp/rk
    const P = (t, ids) => (ids || []).map((id) => rosters[t].find((p) => p.id === id && !p.expiring)), K = (t, ids) => (ids || []).map((id) => picks.find((k) => k.id === id && k.owner === t));
    const x = { giveP: P(a, o.gp), getP: P(b, o.rp), giveK: K(a, o.gk), getK: K(b, o.rk) };
    x.valid = [x.giveP, x.getP, x.giveK, x.getK].every((l) => l.every(Boolean));
    return x;
  }
  const friendDeal = (o) => { const a = tm(o.u), b = tm(o.to), x = dealParts(a, b, o); x.problem = !x.valid ? "Somebody in this deal already moved." : evalTrade(b, x.giveP, x.getP, x.giveK, x.getK, a).problem; return x; };
  function autoSign(t) {
    for (const s of ORDER.slice().sort((a, b) => POS_W[b] - POS_W[a])) while (open[t][s] > 0) {
      const p = pool.find((x) => x.slot === s && canAfford(t, x)) || pool.filter((x) => x.slot === s).sort((a, b) => price(a) - price(b))[0];
      if (!p) break; sign(t, p); p.change = 0; p.team = t;
    }
  }
  function apply(e, i) {
    const t = tm(e.u), mineP = rosters[t].find((p) => p.id === e.p), free = pool.find((p) => p.id === e.p), out = () => { letGo(t, mineP); pool.sort((a, c) => c.rating - a.rating); };
    if (e.k === "rk") {
      const p = rk.cls.find((x) => x.id === e.p);
      if (rkTeam(rk.pick) !== t) return;
      if (p && rkRoom(t) && rkCanAfford(t, rk.pick)) rkTake(t, p); else rk.pick++;
      return rkRun();
    }
    diced(i, () => {
      if (e.k === "rel" && mineP && !mineP.expiring) out();
      else if (e.k === "lg" && mineP && mineP.expiring) out();
      else if (e.k === "rs" && mineP && mineP.expiring && mineP.ask.sal <= capSpace(t) - MIN_SAL * spotsLeft(t)) resign(mineP);
      else if (e.k === "sg" && free && open[t][free.slot] && canAfford(t, free)) { sign(t, free); free.change = 0; free.team = t; }
      else if (e.k === "sa") autoSign(t);
      else if (e.k === "t" && rosters[e.t] && !uidOf(e.t)) { const x = dealParts(t, e.t, e); if (x.valid && evalTrade(e.t, x.giveP, x.getP, x.giveK, x.getK, t).ok) executeTrade(e.t, x.giveP, x.getP, x.giveK, x.getK, t); }
      else if (e.k === "ft") { const x = friendDeal(e.o); if (!x.problem) executeTrade(tm(e.o.to), x.giveP, x.getP, x.giveK, x.getK, tm(e.o.u)); }
    });
    strRank = null;
  }

  // ----- what only you see: your games, your trades, computer teams calling you -----
  function localize() {
    const L = ON.L, c = tctx() || {}, key = `${ON.step}`;
    c.trades = (c.all || []).filter((x) => x.x === me || x.t === me).map((x) => (x.x === me ? x : { t: x.x, got: x.gave, gave: x.got }));
    if (ON.cpuStep !== key) {
      ON.cpuStep = key; let no = []; try { no = JSON.parse(sessionStorage.getItem(`bhg-no-${LEAGUE}`) || "{}")[key] || []; } catch (e) { /* none */ }
      const big = stage === "season" ? season.wk === 1 || season.wk === 5 : phase() !== "draft" && (phase() === "contracts" || faDay() === 1);
      ON.no = no; ON.cpu = tradesOpen() && !season.po ? diced(400 + L.uids.indexOf(ON.uid), () => { const l = genOffers(); return big ? l : RNG() < 0.4 ? l.slice(0, 1) : []; }) : [];
      if (stage === "offseason" && phase() === "draft") ON.cpu = [];
    }
    c.offersIn = ON.cpu.filter((o) => !ON.no.includes(`${o.t}-${o.want}`));
    if (season) {
      season.mine = (season.games || []).filter((g) => g.a === me || g.h === me).map((g) => Object.assign({}, g, { star: g.stars && g.stars[me] }));
      season.last = season.wk > 1 ? season.mine.find((g) => g.week === season.wk - 1) || { bye: true, week: season.wk - 1 } : null;
    }
    history = leagueHist.map((h) => { const r = h.rec[me]; return { year: h.year, record: `${r[0]}-${r[1]}`, result: (h.res && h.res[me]) || "", champ: h.champ === me }; });
    if (stage === "results") {
      season.sum = outcome(me); history[history.length - 1].result = season.sum.short_;
      try { const k = `bhg-lg-${LEAGUE}-${year}`; if (!localStorage.getItem(k)) { localStorage.setItem(k, "1"); countSeason(); } } catch (e) { /* private mode */ }
    }
    if (stage === "offseason") {
      offseasonInfo.rookies = rk ? rk.picks.filter((x) => x.t === me && x.p.rookieYear === year).map((x) => x.p) : [];
      offseasonInfo.offers = bidsOf(me);
    }
  }

  // ----- talking to the league -----
  const fail = (e) => { hub.msg = e.code === "PERMISSION_DENIED" ? "The league moved on. Try again." : e.message; };
  async function busy(fn) {
    if (ON.busy) return;
    ON.busy = true; app.classList.add("fr-busy");
    try { await fn(); } catch (e) { fail(e); }
    ON.busy = false; app.classList.remove("fr-busy"); ON.quiet = 0; ON.drawn = "";
    await syncSeason();
  }
  const sameStep = (l) => { if ((l.step || 0) !== ON.step) throw new Error("The league just moved on. Take a look and try again."); };
  const act = (e, after) => busy(async () => {
    await ON.S.change(LEAGUE, (l) => { sameStep(l); if ((l.log || []).length >= 400) throw new Error("Too many moves this week. Wait for the next one."); return { set: { log: (l.log || []).concat([Object.assign({ u: ON.uid }, e)]) } }; });
    ON.after = after || null;
  });
  const sendBids = () => busy(() => ON.S.change(LEAGUE, (l) => { sameStep(l); return { set: { bids: Object.assign({}, l.bids, { [ON.uid]: Object.entries(offseasonInfo.offers).map(([id, sal]) => `${id}:${sal}`).join("|") }) } }; }));
  const newOffer = (o) => busy(async () => {
    await ON.S.change(LEAGUE, (l) => { sameStep(l); const mineO = (l.offers || []).filter((x) => x.u === ON.uid); if (mineO.length >= 5) throw new Error("You already have 5 offers out. Cancel one first."); return { set: { offers: (l.offers || []).concat([o]) } }; });
    tr = null; hub.msg = `Offer sent to ${ON.L.m[o.to].name}. They'll see it in Trades.`;
  });
  const dropOffer = (id) => busy(() => ON.S.change(LEAGUE, (l) => ({ set: { offers: (l.offers || []).filter((x) => x.id !== id) } })));
  const takeOffer = (o) => busy(async () => {
    const x = friendDeal(o); if (x.problem) throw new Error(x.problem);
    await ON.S.change(LEAGUE, (l) => { sameStep(l); const y = (l.offers || []).find((q) => q.id === o.id); if (!y) throw new Error("That offer was taken back."); return { set: { offers: l.offers.filter((q) => q.id !== o.id), log: (l.log || []).concat([{ u: ON.uid, k: "ft", o: y }]) } }; });
    hub.msg = `Trade done with ${ON.L.m[o.u].name}.`;
  });
  const setAway = (u, on) => busy(() => ON.S.change(LEAGUE, (l) => ({ set: { away: on ? (l.away || []).filter((x) => x !== u).concat([u]) : (l.away || []).filter((x) => x !== u) } })));

  // ready up to step <to>. If everyone else already is, this phone plays it.
  const ready = (to) => busy(async () => {
    const L = ON.L = await ON.S.league(LEAGUE); if (!L) return; if ((L.step || 0) !== ON.step) throw new Error("The league just moved on. Take a look first.");
    const others = active().filter((u) => u !== ON.uid).map((u) => (L.till || {})[u] || 0), can = Math.min(to, ...others);
    if (can > ON.step && !rkLive()) return playTo(can, to);
    await ON.S.change(LEAGUE, (l) => { if ((l.step || 0) !== ON.step) return null; return { set: { till: Object.assign({}, l.till, { [ON.uid]: to }) } }; });
  });
  async function playTo(to, mineTo) {
    const L = ON.L;
    for (let i = ON.applied; i < (L.log || []).length; i++) apply(L.log[i], i);          // anything that came in since the last look
    ON.applied = (L.log || []).length;
    const dirty = ON.step; let n = ON.step;
    try {
      while (n < to) { n++; withSeed(7e5 + n, advance); L.bids = {}; if (rkLive()) break; }
      ON.step = n; if (rkLive()) rkRun();
      const z = await packLeague(), set = { status: "season", step: n, log: [], bids: {}, turn: rkLive() ? rkNextUp(rk.pick) : "", label: `${year} · ${stepName()}`,
        offers: tradesOpen() && !rkLive() ? (L.offers || []).filter((o) => friendDeal(o).valid) : [] };
      if (mineTo) set.till = Object.assign({}, L.till, { [ON.uid]: mineTo });
      await ON.S.commit({ path: ON.S.path(LEAGUE), set, mask: Object.keys(set), times: ["at", "updated"], pre: { updateTime: L._v } }, { path: ON.S.path(LEAGUE) + "/state/s", set: { n, z } });
      ON.applied = 0; ON.fresh = true;
    } catch (e) {
      if (L.status === "drafted") { location.reload(); return new Promise(() => { /* leaving */ }); }
      ON.step = -1; ON.was = dirty;                                                        // our copy is ahead of the league's: load it again
      if (!ON.S.taken(e)) throw e;
    }
  }
  // two people tapped at the same moment, so everyone's ready but nobody played it: one phone steps in
  function catchUp() {
    const L = ON.L; if (ON.busy || rkLive() || !active().length || !active().every(isReady) || away(ON.uid)) return;
    const wait = (ON.S.now() - L.updated) / 1000, place = active().indexOf(ON.uid);
    if (wait > 3 + place * 4) busy(async () => { const l = await ON.S.league(LEAGUE); if (!l || l._v !== L._v) return; await playTo(Math.min(...active().map((u) => L.till[u]))); });
  }
  const canForce = () => ON.L.host === ON.uid || ON.S.now() - ON.L.at > 864e5;
  const force = () => busy(async () => { ON.L = await ON.S.league(LEAGUE); if ((ON.L.step || 0) === ON.step) await playTo(ON.step + 1); });

  let syncing = null;
  function syncSeason() { return syncing || (syncing = sync2().finally(() => { syncing = null; })); }
  async function sync2() {
    let L;
    try { L = await ON.S.league(LEAGUE); } catch (e) { hub.msg = e.message; if (ON.on) draw(false); return; }
    if (!L) return onlineMsg("This league was deleted.");
    const old = ON.L; ON.L = L;
    if (L.status === "draft" || L.status === "drafted") { if (!old || old._v !== L._v || hub.msg) drafted(); return; }
    const moved = ON.step !== L.step || ON.fresh;
    ON.redraw = () => renderHub();
    try {
      if (ON.step !== L.step) {
        const st = await ON.S.get(ON.S.path(LEAGUE) + "/state/s");
        if (!st || st.n !== L.step) { ON.drawn = ""; return; }                             // caught it mid-save: the next look gets it
        await unpackLeague(st.z); ON.step = L.step; ON.applied = 0;
        if (rkLive()) rkRun();
      }
      const log = L.log || [];
      for (let i = ON.applied; i < log.length; i++) apply(log[i], i);
      ON.applied = log.length;
    } catch (e) {
      if (typeof DecompressionStream === "undefined") return onlineMsg("Online seasons need iOS 16.4 or newer. Update your iPhone in Settings, then come back.");
      throw e;
    }
    localize();
    if (ON.after) { const f = ON.after; ON.after = null; hub.msg = f() || ""; }
    ON.fresh = false;
    if (moved) { hub.tab = "home"; hub.sel = null; tr = null; if (ON.shownStep != null) buzz(); ON.shownStep = L.step; }
    if (moved || ON.drawn !== L._v || hub.msg) draw(moved);
    else ON.quiet++;
  }
  const buzz = () => { try { const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics; if (H) H.notification({ type: "SUCCESS" }); else if (navigator.vibrate) navigator.vibrate(80); } catch (e) { /* ignore */ } };
  function draw(top) {
    const el = document.activeElement;
    if (!top && el && app.contains(el) && (el.tagName === "SELECT" || el.id === "fh-lq")) return;       // don't pull the page out from under someone typing
    ON.drawn = ON.L._v; ON.quiet = 0;
    if (rkLive()) { const y = scrollY; renderRookieDraft(); scrollTo(0, top || (ON.L.turn === ON.uid && ON.lastTurn !== ON.uid) ? 0 : y); if (ON.L.turn === ON.uid && ON.lastTurn !== ON.uid) buzz(); ON.lastTurn = ON.L.turn; rkTick(); }
    else { clearInterval(ON.clock); ON.lastTurn = null; renderHub(top); }
  }
  // look often while things are happening, less when it's quiet
  function seasonLoop() {
    clearTimeout(ON.poll);
    const gap = rkLive() ? (ON.L.turn === ON.uid ? 5000 : 2500) : ON.quiet < 24 ? 5000 : ON.quiet < 50 ? 12000 : 30000;
    ON.poll = setTimeout(async () => { if (!ON.L) return; if (!document.hidden && !ON.busy) { try { await syncSeason(); } catch (e) { console.error(e); } if (ON.L && ON.L.status === "season" || ON.L && ON.L.status === "drafted") catchUp(); } if (ON.L) seasonLoop(); }, gap);
  }
  function startSeasonLoop() {
    if (ON.looping) return; ON.looping = true; seasonLoop();
    document.addEventListener("visibilitychange", () => { if (!document.hidden && ON.L && !ON.busy) { ON.quiet = 0; syncSeason().catch(() => { /* next look */ }); seasonLoop(); } });
  }

  // ----- the rookie draft, live -----
  function rkTick() {
    clearInterval(ON.clock);
    const go = () => {
      const L = ON.L, el = $("fr-timer"); if (!L || !rkLive()) return clearInterval(ON.clock);
      const s = secsLeft(); if (el) { el.textContent = s; el.classList.toggle("low", s <= 5); }
      if (ON.busy || document.hidden || !L.turn || uidOf(rkTeam(rk.pick)) !== L.turn) return;
      const since = (ON.S.now() - L.at) / 1000, late = since - L.secs, own = L.turn === ON.uid, auto = L.m[L.turn].auto || away(L.turn), place = 1 + L.uids.filter((u) => u !== L.turn).indexOf(ON.uid);
      if (auto ? since > (own ? 1 : 1.5 + place) : late > (own ? 0 : 1 + place * 1.5)) sendRk(diced(500 + rk.pick, () => rkBest(rkTeam(rk.pick))));
    };
    go(); ON.clock = setInterval(go, 500);
  }
  const sendRk = (p) => busy(async () => {
    const L = ON.L; if (!rkLive() || !L.turn) return;
    try { await ON.S.commit({ path: ON.S.path(LEAGUE), set: { log: (L.log || []).concat([{ u: L.turn, k: "rk", p: p ? p.id : -1 }]), turn: rkNextUp(rk.pick + 1) }, mask: ["log", "turn"], times: ["at", "updated"], pre: { updateTime: L._v } }); }
    catch (e) { if (!ON.S.taken(e) && e.code !== "PERMISSION_DENIED") throw e; }
  });
  const rkAuto = () => busy(async () => { const on = !myAuto(); await ON.S.setMe(LEAGUE, { auto: on }); });

  // ----- the pieces drawn on Home and Trades -----
  const uface = (u, n) => { const m = ON.L.m[u], X = window.BHGXP; return X && m.look ? X.svg(X.decode(m.look), n) : gm(m.team, "neutral", n); };
  let forceArmed = false;
  function readyHTML(kicker, title, sub, btn) {
    const L = ON.L, meIn = isReady(ON.uid), left = active().filter((u) => !isReady(u)), others = left.filter((u) => u !== ON.uid), out = away(ON.uid);
    const wk = stage === "season" && !season.po && ON.on ? season.wk : 0;
    const names = others.map((u) => esc(L.m[u].name)), who_ = names.length > 2 ? `${names.length} friends` : names.join(" and ");
    return `<div class="fh-next fr-ready"><span>${kicker}</span><b>${title}</b>${sub || ""}
      ${out ? `<p class="fr-nextsub">Autopilot is on. The computer is running your team.</p><button class="fh-go" data-on="back">I'm back, let me play</button>`
        : meIn ? `<button class="fh-go wait" data-on="unready">✓ You're ready<small>Waiting for ${who_ || "the next step"}. Tap to undo.</small></button>`
        : `<button class="fh-go" data-on="ready">${others.length ? "I'm ready ✓" : btn}</button>`}
      <ul class="fr-rdy">${L.uids.filter((u) => !L.m[u].gone).map((u) => `<li class="${isReady(u) ? "on" : ""}">${uface(u, 38)}<b>${esc(gname(u))}</b><small>${away(u) ? "autopilot" : isReady(u) ? "ready" : "not yet"}</small></li>`).join("")}</ul>
      ${wk && !meIn && !out ? `<div class="fr-simrow">${wk < DEADLINE ? `<button class="secondary" data-on="deadline">Ready until the trade deadline</button>` : ""}<button class="secondary" data-on="playoffs">Ready until the playoffs</button></div>` : ""}
      ${ON.on && stage === "season" && season.po && season.po.round < 3 && !meIn && !out && !poPairs(season.po).some((x) => x.includes(me)) && !poNote(me).includes("bye") ? `<div class="fr-simrow"><button class="secondary" data-on="over">Ready until the season's over</button></div>` : ""}
      ${others.length && canForce() && (meIn || out) ? `<button class="fr-force" data-on="force">${forceArmed ? `Sure? Tap again to go without ${who_}` : "Go without waiting"}</button>` : ""}</div>`;
  }
  // you and your friends, best record first
  function friendsHTML() {
    const L = ON.L, rec = stage === "offseason" ? lastRec : season.rec, us = L.uids.filter((u) => !L.m[u].gone).sort((a, b) => ranked([tm(a), tm(b)], rec)[0] === tm(a) ? -1 : 1);
    const lastG = (t) => { if (stage !== "season" || season.po || season.wk < 2) return ""; const g = season.games.find((x) => x.week === season.wk - 1 && (x.a === t || x.h === t)); if (!g) return "bye"; const h = g.h === t, x = h ? g.hs : g.as, y = h ? g.as : g.hs; return `${x > y ? "W" : "L"} ${x}-${y} ${h ? "vs" : "@"} ${esc(short(h ? g.a : g.h))}`; };
    const note = (t) => stage === "results" ? esc(outcome(t).result) : stage === "season" && season.po ? poNote(t) : lastG(t) || esc(DIV_OF[t]);
    return `<h2 class="fr-h2">You and your friends${stage === "offseason" ? ` · ${year - 1}` : ""}</h2><ol class="fr-gmrank">${us.map((u) => { const t = tm(u); return `<li class="${u === ON.uid ? "me" : ""}"><button data-lteam="${t}">${uface(u, 44)}<span><b>${esc(gname(u))}</b><small>${esc(short(t))} · ${note(t)}</small></span><em>${strength(t).ovr}</em><strong>${rec[t].w}-${rec[t].l}</strong></button></li>`; }).join("")}</ol>`;
  }
  function poNote(t) {
    const po = season.po, c = DIV_OF[t].slice(0, 3), sd = po.seeds[c].indexOf(t) + 1, lost = po.log.find((g) => (g.a === t && g.as < g.hs) || (g.h === t && g.hs < g.as));
    return !sd ? "missed the playoffs" : lost ? `out in the ${ROUND_NAMES[lost.round]}`.replace("Conference Championship", "conference title game") : po.round === 0 && sd === 1 ? "#1 seed, bye this round" : `#${sd} seed, still alive`;
  }
  function onlineHome() {
    if (stage === "results") return readyHTML("SEASON OVER", `Start the ${year + 1} offseason`, "", `Start the ${year + 1} offseason →`);
    if (stage === "season" && !season.po) {
      const wk = season.wk, g = myGameOf(wk), opp = g && (g[1] === me ? g[2] : g[1]), r = season.rec[me];
      return readyHTML(`WEEK ${wk} · ${r.w}-${r.l}`, g ? `${g[2] === me ? "vs" : "@"} ${esc(NAME[opp])}${who(opp)}` : "Bye week", g ? `<p class="fr-nextsub">${esc(short(opp))}: ${season.rec[opp].w}-${season.rec[opp].l} · team ${strength(opp).ovr} OVR · you ${strength(me).ovr}</p>` : "", `Play week ${wk} →`);
    }
    if (stage === "season") {
      const po = season.po, pr = poPairs(po).find((x) => x.includes(me)), name = ROUND_NAMES[po.round], opp = pr && (pr[0] === me ? pr[1] : pr[0]);
      return readyHTML(name.toUpperCase(), pr ? `${po.round === 3 || pr[0] === me ? "vs" : "@"} ${esc(NAME[opp])}${who(opp)}` : poNote(me).replace(/^./, (x) => x.toUpperCase()), "", `Play the ${name === "Super Bowl" ? name : name + " round"} →`.replace("Championship round", "Championships"));
    }
    const ph = phase(), exp = expiringMine().length, holes = holesMine(), extra = rosters[me].length - 22 - BENCH;
    const todo = (t, tab, b) => `<p class="fr-nextsub">${t}</p><button class="secondary fr-todo" data-act="tab:${tab}">${b}</button>`;
    if (ph === "contracts") return readyHTML("STEP 1 · CONTRACTS", exp ? `${exp} contract${exp > 1 ? "s are" : " is"} up` : "Contracts are done", exp ? todo("Anyone you don't decide on, your front office decides for you.", "signings", "Re-sign or let go →") : "", "Start the rookie draft →");
    if (ph === "draft") return readyHTML("STEP 2 · ROOKIE DRAFT", "The draft is done", "", "Start free agency →");
    if (faDay() <= FA_DAYS) return readyHTML("STEP 3 · FREE AGENCY", `Day ${faDay()} of ${FA_DAYS}`, todo(`${Object.keys(myOffers()).length || "No"} offer${Object.keys(myOffers()).length === 1 ? "" : "s"} out${holes ? ` · ${holes} open spot${holes > 1 ? "s" : ""}` : ""}. Friends can't see your offers.`, "signings", "Make offers →"), `Finish day ${faDay()} →`);
    return readyHTML("LAST SIGNINGS", holes ? `Fill ${holes} open spot${holes > 1 ? "s" : ""}` : extra > 0 ? `Release ${extra} player${extra > 1 ? "s" : ""}` : "Your team is set",
      holes ? todo("First come, first served. The computer fills any spots you leave open.", "signings", "Sign free agents →") : extra > 0 ? todo("Or your worst bench players get cut for you.", "team", "Go to your team →") : "", `Start the ${year} season →`);
  }
  function playoffHTML() {
    const po = season.po, me_ = (t) => (t === me ? " me" : ownerOf(t) ? " fr" : "");
    const row = (g) => { const w = g.hs > g.as ? g.h : g.a; const side = (t, sc) => `<span class="${t === w ? "w" : ""}${me_(t)}">${gm(t, t === w ? "happy" : "disappointed", 24)}<b>${esc(short(t))}${who(t)}</b><em>${sc}</em></span>`; return `<li>${side(g.a, g.as)}${side(g.h, g.hs)}</li>`; };
    let h = "";
    if (po.round < 4) h += `<h2 class="fr-h2">${ROUND_NAMES[po.round]}</h2><ol class="fr-po">${poPairs(po).map(([hi, lo]) => `<li>${[lo, hi].map((t) => `<span class="${me_(t)}">${gm(t, "neutral", 24)}<b>${esc(short(t))}${who(t)}</b><em>#${po.seeds[DIV_OF[t].slice(0, 3)].indexOf(t) + 1}</em></span>`).join("")}</li>`).join("")}</ol>`;
    for (let r = Math.min(3, po.round - 1); r >= 0; r--) h += `<h2 class="fr-h2">${ROUND_NAMES[r]} scores</h2><ol class="fr-po">${po.log.filter((g) => g.round === r).map(row).join("")}</ol>`;
    return h;
  }
  function leagueMenuHTML() {
    const L = ON.L, out = away(ON.uid);
    return `<details class="fh-more fr-lgmenu"><summary>League options</summary>
      ${out ? "" : `<button class="secondary" data-on="autopilot">Turn on autopilot<small>The computer runs your team until you turn it off, so nobody has to wait for you.</small></button>`}
      ${L.host === ON.uid ? L.uids.filter((u) => u !== ON.uid && !L.m[u].gone).map((u) => `<button class="secondary" data-pilot="${u}">${away(u) ? `Give ${esc(L.m[u].name)} their team back` : `Put ${esc(L.m[u].name)} on autopilot`}</button>`).join("") : ""}
      <button class="fp-link" data-on="leave">Leave this league</button></details>`;
  }
  const listDeal = (P, K) => `<ul class="fr-dl">${P.map((p) => `<li>${pos(p.slot)} <b>${esc(p.name)}</b> ${p.rating} · Age ${p.age} · Pot ${p.pot} · ${money(p.sal)} · ${yrs(p.yrs)}</li>`).join("")}${K.map((k) => `<li>🎟️ <b>${pickLabel(k)}</b> pick${pickFrom(k)}</li>`).join("") || (P.length ? "" : "<li>Nothing</li>")}</ul>`;
  const friendOffers = () => (tradesOpen() && !rkLive() ? (ON.L.offers || []).filter((o) => (o.to === ON.uid || o.u === ON.uid) && friendDeal(o).valid) : []);
  function friendOffersHTML() {
    const l = friendOffers(), inn = l.filter((o) => o.to === ON.uid), out = l.filter((o) => o.u === ON.uid);
    const card = (o) => { const x = friendDeal(o), mineO = o.u === ON.uid, u = mineO ? o.to : o.u;
      return `<div class="fr-offerin fr-ffer"><div class="fr-offerin-top">${uface(u, 44)}<span>${mineO ? `Your offer to <b>${esc(L_(u))}</b>` : `<b>${esc(L_(u))}</b> wants to trade`}<span class="fr-sub"> ${esc(short(tm(u)))}</span></span></div>
        <p class="fh-sub">You get</p>${mineO ? listDeal(x.getP, x.getK) : listDeal(x.giveP, x.giveK)}<p class="fh-sub">You give</p>${mineO ? listDeal(x.giveP, x.giveK) : listDeal(x.getP, x.getK)}
        ${x.problem ? `<p class="fr-warn">${esc(mineO ? x.problem : x.problem.replace("You'd", "@@").replace("They'd", "You'd").replace("@@", "They'd"))}</p>` : ""}
        <div class="fr-offerin-btns">${mineO ? `<button class="fr-letgo" data-foff="no" data-id="${o.id}">Take it back</button>` : `<button class="fr-draft" data-foff="yes" data-id="${o.id}"${x.problem ? " disabled" : ""}>Accept</button><button class="fr-letgo" data-foff="counter" data-id="${o.id}">Counter</button><button class="fr-letgo" data-foff="no" data-id="${o.id}">Decline</button>`}</div></div>`; };
    const L_ = (u) => ON.L.m[u].name;
    return (inn.length ? `<h2 class="fr-h2">Offers from friends · ${inn.length}</h2>${inn.map(card).join("")}` : "") + (out.length ? `<h2 class="fr-h2">Offers you sent</h2>${out.map(card).join("")}` : "");
  }
  function leagueTradesHTML() {
    const l = (tctx().all || []).slice().reverse(); if (!l.length) return "";
    const nm = (t) => (ownerOf(t) ? (t === me ? "You" : esc(ownerOf(t))) : `the ${esc(short(t))}`);
    return `<h2 class="fr-h2">Trades in your league</h2><ol class="fr-feed">${l.slice(0, 15).map((x) => `<li>${gm(x.x, "happy", 26)}<span><b>${nm(x.x)}</b> got ${x.got.map(esc).join(", ") || "nothing"} from <b>${nm(x.t)}</b> for ${x.gave.map(esc).join(", ") || "nothing"}</span></li>`).join("")}</ol>`;
  }
  function bindOnline() {
    const step = ON.step, go = { ready: () => ready(step + 1), deadline: () => ready(step + DEADLINE - season.wk), playoffs: () => ready(step + LAST_WEEK() + 1 - season.wk),
      over: () => ready(step + 4 - season.po.round), unready: () => busy(() => ON.S.change(LEAGUE, (l) => ({ set: { till: Object.assign({}, l.till, { [ON.uid]: 0 }) } }))), back: () => setAway(ON.uid, false), autopilot: () => setAway(ON.uid, true),
      force: () => { if (forceArmed) { forceArmed = false; force(); } else { forceArmed = true; ON.redraw(); setTimeout(() => { forceArmed = false; }, 6000); } } };
    app.querySelectorAll("[data-on]").forEach((b) => b.addEventListener("click", async () => {
      if (b.dataset.on !== "leave") return go[b.dataset.on]();
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to leave. The computer takes your team."; return; }
      b.disabled = true; try { await ON.S.leave(LEAGUE); location.assign("online.html"); } catch (e) { b.textContent = e.message; }
    }));
    app.querySelectorAll("[data-pilot]").forEach((b) => b.addEventListener("click", () => setAway(b.dataset.pilot, !away(b.dataset.pilot))));
    app.querySelectorAll("[data-foff]").forEach((b) => b.addEventListener("click", () => {
      const o = (ON.L.offers || []).find((x) => x.id === b.dataset.id); if (!o) return;
      if (b.dataset.foff === "yes") return takeOffer(o);
      if (b.dataset.foff === "no") return dropOffer(o.id);
      tr = { t: tm(o.u), give: new Set(o.rp), get: new Set(o.gp), giveK: new Set(o.rk), getK: new Set(o.gk), msg: "Their offer. Change it and send it back." }; hub.tradeSide = "give"; hub.tab = "trades"; renderHub(true);
      const el = $("fr-trade-team"); if (el) el.scrollIntoView({ block: "center" });
    }));
  }

  // ---------- 3. the season ----------

  // the best players at each spot start; everyone else is on the bench
  const BENCH = 8;
  function starters(t) {
    const out = [];
    for (const s of ORDER) out.push(...rosters[t].filter((p) => p.slot === s).sort((a, b) => b.rating - a.rating).slice(0, D.slots[s]));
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
    do { k++; p *= RNG(); } while (p > L);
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
      if (RNG() < pA) as += 3; else hs += 3;
    }
    return { a, h, as, hs };
  }

  let STR = {};
  let season = null;

  // ---------- player stats: a box score for every game, season + career totals, records ----------
  // Built to fit the final score (a 31-point day has the TDs to match) and the players: better QBs throw
  // for more and pick fewer, top receivers see more of the ball, pass rushers get the sacks.
  const STATS = [["py", "Passing yards"], ["ptd", "Passing TDs"], ["ry", "Rushing yards"], ["rtd", "Rushing TDs"], ["rec", "Receptions"],
    ["rcy", "Receiving yards"], ["rctd", "Receiving TDs"], ["sk", "Sacks"], ["dint", "Interceptions"], ["tk", "Tackles"]];
  let statRec = { game: {}, season: {}, career: {} };   // each: {stat: [{v, id, n, t, y, w, o}] best 10}
  const gauss = () => { let u = 0, v = 0; while (!u) u = RNG(); while (!v) v = RNG(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
  const poissonN = (m) => { let k = 0, p = Math.exp(-m), s = p; const u = RNG(); while (u > s && k < 12) { k++; p *= m / k; s += p; } return k; };
  function pickW(list) {                                   // [[item, weight]] -> item
    const tot = list.reduce((n, [, w]) => n + Math.max(0, w), 0);
    let r = RNG() * tot;
    for (const [x, w] of list) { r -= Math.max(0, w); if (r <= 0) return x; }
    return list.length ? list[list.length - 1][0] : null;
  }
  const blank = () => ({ g: 0, py: 0, ptd: 0, int: 0, ry: 0, rtd: 0, rec: 0, rcy: 0, rctd: 0, sk: 0, dint: 0, tk: 0 });
  function depth(t, game) {
    const by = {};
    // on game day some players sit (about 1 game in 9 missed, a bit more for running backs), so backups play
    const sits = (p) => game && RNG() < (p.slot === "RB" ? 0.13 : p.slot === "QB" ? 0.07 : 0.1);
    for (const s of ORDER) {
      const all = rosters[t].filter((p) => p.slot === s && !p.expiring).sort((a, b) => b.rating - a.rating);
      const up = all.filter((p) => !sits(p));
      by[s] = up.length >= Math.min(all.length, D.slots[s]) ? up : all;
    }
    return by;
  }
  // how much a QB runs: from his real game for known runners, otherwise a little (rookies are sometimes runners)
  const DUAL_QB = new Set(["Lamar Jackson", "Jalen Hurts", "Jayden Daniels", "Justin Fields", "Josh Allen", "Kyler Murray", "Anthony Richardson", "Malik Willis", "Jaxson Dart", "Bo Nix", "Daniel Jones"]);
  const MOBILE_QB = new Set(["Patrick Mahomes", "Caleb Williams", "Drake Maye", "Jordan Love", "Trevor Lawrence", "Bryce Young", "Tyler Huntley", "Russell Wilson", "C.J. Stroud", "Justin Herbert", "Michael Penix Jr.", "Cam Ward", "Shedeur Sanders", "Jacoby Brissett", "Aaron Rodgers", "Baker Mayfield", "Geno Smith"]);
  function qbRun(p) {
    if (p.mob == null) p.mob = DUAL_QB.has(p.name) ? 2 : MOBILE_QB.has(p.name) ? 1 : p.rookieYear && p.rookieYear > D.season ? (RNG() < 0.2 ? 2 : RNG() < 0.35 ? 1 : 0) : 0;
    return p.mob;
  }
  // one team's offense for one game
  function offenseBox(t, pts) {
    const d = depth(t, true), box = new Map();
    const add = (p, k, v) => { if (!p || !v) return; if (!box.has(p)) box.set(p, blank()); box.get(p)[k] += v; };
    const qb = d.QB[0], rb = d.RB[0], rb2 = d.RB[1], wrs = d.WR.slice(0, 3), te = d.TE[0];
    const qr = qb ? qb.rating : 65;
    let tds = clampN(Math.round((pts - 3 * Math.max(0, Math.round(rnd(0, 2.6))) ) / 7), 0, Math.floor(pts / 6));
    const mob = qb ? qbRun(qb) : 0;
    // tuned to the 2025 season: ~8-10 QBs over 4,000 yards, ~7-10 backs over 1,000, ~20 receivers over 1,000
    const passTd = Array.from({ length: tds }, () => RNG() < clampN(0.56 + (qr - 82) / 200 - mob * 0.05, 0.35, 0.72)).filter(Boolean).length;
    const rushTd = tds - passTd;
    const passYds = Math.round(clampN(181 + (qr - 80) * 2.8 + pts * 1.35 + gauss() * 50, 60, 500) - mob * 12);
    const ints = poissonN(clampN(0.58 - (qr - 80) * 0.015, 0.26, 1));
    // the QB's own runs (scrambles and designed runs), then the backs share the rest
    const qbRush = qb ? Math.max(-5, Math.round([9, 24, 42][mob] * rnd(0.3, 1.7) + gauss() * 8)) : 0;
    const rbR = rb ? rb.rating : 70;
    const rushYds = Math.round(clampN(71 + (rbR - 80) * 2.3 + pts * 0.9 + gauss() * 32, 10, 300));
    add(qb, "py", passYds); add(qb, "ptd", passTd); add(qb, "int", ints); add(qb, "ry", qbRush);
    // carries: a lead back gets about half, the second back a quarter
    // fixed shares: what the named backs don't get goes to backups who aren't on the depth chart
    [[rb, Math.min(0.75, (0.52 + rnd(-0.1, 0.08)) * Math.min(1.35, Math.pow(rbR / 85, 2)))], [rb2, 0.25], [wrs[0], 0.03]].forEach(([p, w]) => add(p, "ry", Math.round(rushYds * w)));
    for (let i = 0; i < rushTd; i++) add(pickW([[rb, 0.5], [rb2, 0.2], [qb, [0.06, 0.13, 0.3][mob]], [te, 0.05], [null, 0.12]]), "rtd", 1);
    // targets: by spot and rating, with game-to-game swing
    const tgt = [[wrs[0], 0.25], [wrs[1], 0.19], [wrs[2], 0.13], [te, 0.16], [rb, 0.12], [rb2, 0.05], [d.TE[1], 0.05], [d.WR[3], 0.05]]
      .filter(([p]) => p).map(([p, w]) => [p, w * Math.pow(p.rating / 85, 1.5) * rnd(0.55, 1.45)]);
    const tTot = tgt.reduce((n, [, w]) => n + w, 0);
    tgt.forEach(([p, w]) => {
      const yds = Math.round(passYds * w / tTot);
      if (yds <= 0) return;
      add(p, "rcy", yds); add(p, "rec", Math.max(1, Math.round(yds / clampN(12.7 + gauss() * 2.5 + (p.slot === "RB" ? -5 : p.slot === "TE" ? -2 : 0), 5, 22))));
    });
    for (let i = 0; i < passTd; i++) add(pickW(tgt), "rctd", 1);
    return { box, ints };
  }
  // one team's defense: sacks, and the interceptions the other QB threw
  function defenseBox(t, oppPts, ints, box) {
    const d = depth(t, true);
    const add = (p, k, v) => { if (!p || !v) return; if (!box.has(p)) box.set(p, blank()); box.get(p)[k] += v; };
    const rushW = [...d.EDGE.slice(0, 2).map((p) => [p, 0.27]), ...d.IDL.slice(0, 2).map((p) => [p, 0.15]), ...d.LB.slice(0, 2).map((p) => [p, 0.08]), ...d.EDGE.slice(2, 3).map((p) => [p, 0.1])]
      .map(([p, w]) => [p, w * Math.pow(p.rating / 85, 2)]);
    const pr = rushW.reduce((n, [p]) => n + p.rating, 0) / Math.max(1, rushW.length);
    const sacks = poissonN(clampN(2.2 + (pr - 80) * 0.05 - oppPts * 0.01, 0.6, 4.5));
    for (let i = 0; i < sacks; i++) add(pickW(rushW), "sk", 1);
    const cover = [...d.CB.slice(0, 3).map((p) => [p, 0.16]), ...d.S.slice(0, 2).map((p) => [p, 0.17]), ...d.LB.slice(0, 2).map((p) => [p, 0.05])]
      .map(([p, w]) => [p, w * Math.pow(p.rating / 85, 4)]);
    for (let i = 0; i < ints; i++) add(pickW(cover), "dint", 1);
    // tackles: ~62 a game for a defense; LBs make the most, then safeties, corners, edge, interior
    const tot = clampN(62 + gauss() * 8, 40, 85);
    const TW = { LB: [0.14, 0.08, 0.045], S: [0.075, 0.068], CB: [0.066, 0.06, 0.04], EDGE: [0.05, 0.045, 0.025], IDL: [0.045, 0.04, 0.02] };
    for (const s in TW) TW[s].forEach((w, i) => { const p = d[s][i]; if (p) add(p, "tk", poissonN(tot * w * Math.sqrt(p.rating / 85))); });
  }
  function topList(list, e, n = 10) {
    const i = list.findIndex((x) => x.key === e.key);
    if (i >= 0) { if (list[i].v >= e.v) return; list.splice(i, 1); }
    list.push(e); list.sort((a, b) => b.v - a.v); list.length = Math.min(list.length, n);
  }
  // play out the box score of a finished game, and keep the totals and game records
  function boxGame(g, week) {
    const A = offenseBox(g.a, g.as), H = offenseBox(g.h, g.hs);
    defenseBox(g.a, g.hs, H.ints, A.box); defenseBox(g.h, g.as, A.ints, H.box);
    for (const [side, B, opp] of [[g.a, A.box, g.h], [g.h, H.box, g.a]]) {
      for (const [p, s] of B) {
        p.sea = p.sea || blank(); p.car = p.car || blank();
        for (const k in s) { p.sea[k] = (p.sea[k] || 0) + s[k]; p.car[k] = (p.car[k] || 0) + s[k]; }
        for (const [k] of STATS) if (s[k] > 0) topList(statRec.game[k] = statRec.game[k] || [], { key: `${p.id}-${year}-${week}`, v: s[k], id: p.id, n: p.name, t: side, y: year, w: week, o: opp });
      }
      for (const p of rosters[side]) if (!p.expiring) { p.sea = p.sea || blank(); p.car = p.car || blank(); p.sea.g++; p.car.g++; }
    }
    // the biggest game of the week for your team, for the results screen
    for (const [T, mineBox] of [[g.a, A.box], [g.h, H.box]]) if (held(T)) {
      let best = null, bp = -1;
      for (const [p, s] of mineBox) { const pts = s.rec + 0.1 * (s.ry + s.rcy) + 6 * (s.rtd + s.rctd) + 0.04 * s.py + 4 * s.ptd - 2 * s.int + 3 * s.sk + 4 * s.dint; if (pts > bp) { bp = pts; best = [p, s]; } }
      const txt = best && `${lastName(best[0].name)}: ${statLine(best[1])}`;
      if (best && LEAGUE) (g.stars = g.stars || {})[T] = txt; else if (best) g.star = txt;
    }
  }
  function statLine(s) {
    const b = [];
    if (s.py) b.push(`${s.py} pass yds, ${s.ptd} TD${s.int ? `, ${s.int} INT` : ""}`);
    if (s.ry >= 10 || s.rtd) b.push(`${s.ry} rush yds${s.rtd ? `, ${s.rtd} TD` : ""}`);
    if (s.rec) b.push(`${s.rec} catches, ${s.rcy} yds${s.rctd ? `, ${s.rctd} TD` : ""}`);
    if (s.sk) b.push(`${s.sk} sack${s.sk > 1 ? "s" : ""}`);
    if (s.dint) b.push(`${s.dint} INT`);
    if (s.tk && !s.py && !s.ry && !s.rec) b.push(`${s.tk} tackle${s.tk === 1 ? "" : "s"}`);
    return b.join(" · ");
  }
  // end of the regular season: leaders, season records, career records
  function closeSeasonStats() {
    const leaders = {};
    const everyone = [];
    for (const t in rosters) for (const p of rosters[t]) if (p.sea) everyone.push([p, t]);
    for (const [k] of STATS) {
      const top = everyone.filter(([p]) => p.sea[k] > 0).sort((a, b) => b[0].sea[k] - a[0].sea[k]);
      leaders[k] = top.slice(0, 5).map(([p, t]) => ({ n: p.name, t, v: p.sea[k], id: p.id }));
      top.slice(0, 10).forEach(([p, t]) => topList(statRec.season[k] = statRec.season[k] || [], { key: `${p.id}-${year}`, v: p.sea[k], id: p.id, n: p.name, t, y: year }));
      everyone.filter(([p]) => p.car && p.car[k] > 0).sort((a, b) => b[0].car[k] - a[0].car[k]).slice(0, 10)
        .forEach(([p, t]) => topList(statRec.career[k] = statRec.career[k] || [], { key: `${p.id}`, v: p.car[k], id: p.id, n: p.name, t, y: year }));
    }
    return leaders;
  }

  // ---------- the season, one week at a time (like Career). Trades are open from week 1 to the deadline. ----------
  const DEADLINE = 9;                                   // trades close after week 9, like the NFL
  const LAST_WEEK = () => Math.max(...D.schedule.map((g) => g[0]));
  const tradesOpen = () => stage === "offseason" || (stage === "season" && season && season.wk <= DEADLINE);
  const tctx = () => (stage === "season" ? season : offseasonInfo);     // where trade offers and the trade log live
  // a team run by a person (you, or in an online league any friend who isn't on autopilot). The computer makes the moves for all the others.
  const held = (t) => (LEAGUE ? ON.people.includes(t) : t === me);
  function newSeason() {
    for (const t in rosters) STR[t] = strength(t);
    const rec = {};
    for (const t in rosters) rec[t] = { w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0 };
    for (const t in rosters) for (const p of rosters[t]) p.sea = blank();
    for (const p of pool) delete p.sea;
    season = { rec, mine: [], wk: 1, live: true, trades: [], offersIn: [] };
    if (LEAGUE) season.games = [];
    stage = "season";
  }
  function startSeason() {
    newSeason();
    season.offersIn = genOffers();
    hub.tab = "home"; hub.sel = null; tr = null;
    renderHub(true);
  }
  function myGameOf(wk) { return D.schedule.find(([w, a, h]) => w === wk && (a === me || h === me)); }
  function playWeek() {
    const wk = season.wk, rec = season.rec;
    for (const t in rosters) STR[t] = strength(t);
    for (const [week, a, h] of D.schedule) {
      if (week !== wk) continue;
      const g = playGame(a, h, false);
      boxGame(g, week);
      const win = g.as > g.hs ? a : h, lose = win === a ? h : a;
      rec[win].w++; rec[lose].l++;
      rec[a].pf += g.as; rec[a].pa += g.hs; rec[h].pf += g.hs; rec[h].pa += g.as;
      if (DIV_OF[a] === DIV_OF[h]) { rec[win].dw++; rec[lose].dl++; }
      if (LEAGUE) season.games.push(Object.assign({ week }, g));
      else if (a === me || h === me) season.mine.push(Object.assign({ week }, g));
    }
    season.wk++;
    if (LEAGUE) return;
    season.last = myGameOf(wk) ? season.mine[season.mine.length - 1] : { bye: true, week: wk };
    if (season.wk === DEADLINE + 1) season.offersIn = [];                 // the deadline passed
    else if (season.wk === 5) season.offersIn = (season.offersIn || []).concat(genOffers()).slice(-4);   // more calls before the deadline
  }
  function seasonOver() { return season.wk > LAST_WEEK(); }
  function endRegular() { season.po = playoffs(season.rec); season.live = false; finishSeason(); }
  function simWeeks(toWeek) {
    while (!seasonOver() && season.wk <= toWeek) playWeek();
    if (seasonOver()) return endRegular();
    renderHub(true);
  }
  // Home during the season: next game, last result, your games so far
  function seasonHomeTab() {
    const wk = season.wk, r = season.rec[me], g = myGameOf(wk), L = season.last;
    const opp = g ? (g[1] === me ? g[2] : g[1]) : null;
    const div = ranked(DIVS[DIV_OF[me]], season.rec);
    const row = (x) => { const home = x.h === me, us = home ? x.hs : x.as, them = home ? x.as : x.hs, o = home ? x.a : x.h; return `<li class="${us > them ? "win" : "loss"}"><span class="fr-wk">W${x.week}</span>${gm(o, us > them ? "disappointed" : "happy", 26)}<span class="fr-opp">${home ? "vs" : "@"} ${esc(short(o))}${x.star ? `<i class="fh-gstar">${esc(x.star)}</i>` : ""}</span><b>${us > them ? "W" : "L"} ${us}-${them}</b></li>`; };
    let h = "";
    if (season.po) {
      const pg = season.po.log.filter((x) => x.a === me || x.h === me).pop();
      if (pg && pg.round === season.po.round - 1) { const hm = pg.h === me, us = hm ? pg.hs : pg.as, th = hm ? pg.as : pg.hs; h += `<div class="fr-wkres ${us > th ? "w" : "l"}">${HAS_GM ? GM.img(NAME[me], us > th ? "happy" : "disappointed", 64) : ""}<div><span class="fr-eyebrow">${ROUND_NAMES[pg.round].toUpperCase()} · ${esc(short(hm ? pg.a : pg.h)).toUpperCase()}</span><b>${us > th ? "W" : "L"} ${us}-${th}</b></div></div>`; }
    } else if (L && !L.bye) {
      const home = L.h === me, us = home ? L.hs : L.as, them = home ? L.as : L.hs, o = home ? L.a : L.h, won = us > them;
      h += `<div class="fr-wkres ${won ? "w" : "l"}">${HAS_GM ? GM.img(NAME[me], won ? "happy" : (us + 14 <= them ? "angry" : "disappointed"), 64) : ""}
        <div><span class="fr-eyebrow">WEEK ${L.week} · ${home ? "VS" : "@"} ${esc(short(o)).toUpperCase()}</span><b>${won ? "W" : "L"} ${us}-${them}</b>${L.star ? `<em>⭐ ${esc(L.star)}</em>` : ""}</div></div>`;
    } else if (L && L.bye) h += `<div class="fr-wkres"><div><span class="fr-eyebrow">WEEK ${L.week}</span><b>Bye week</b></div></div>`;
    if (LEAGUE) h += onlineHome() + friendsHTML() + (season.po ? playoffHTML() : "");
    else h += `<div class="fh-next"><span>WEEK ${wk} · ${r.w}-${r.l}</span><b>${g ? `${g[2] === me ? "vs" : "@"} ${esc(NAME[opp])}` : "Bye week"}</b>
      ${g ? `<p class="fr-nextsub">${esc(short(opp))}: ${season.rec[opp].w}-${season.rec[opp].l} · team ${strength(opp).ovr} OVR · you ${strength(me).ovr}</p>` : ""}
      <button class="fh-go" data-act="week">${g ? `Play week ${wk} →` : "Skip the bye week →"}</button>
      <div class="fr-simrow">${wk <= DEADLINE ? `<button class="secondary" data-act="simdl">Sim to deadline</button>` : ""}<button class="secondary" data-act="simall">Sim to playoffs</button></div></div>`;
    h += `<p class="in-note fr-deadline">${wk <= DEADLINE ? `🔁 Trades are open until the deadline after week ${DEADLINE}${liveOffers().length ? ` · <b>${liveOffers().length} offer${liveOffers().length > 1 ? "s" : ""} waiting</b>` : ""}.` : "The trade deadline has passed. Trades open again in the offseason."}</p>`;
    h += `<h2 class="fr-h2">${esc(DIV_OF[me])}</h2><ol class="fr-divmini">${div.map((t) => `<li class="${t === me ? "me" : ""}" data-lteam="${t}">${gm(t, "neutral", 26)}<span>${esc(short(t))}</span><b>${season.rec[t].w}-${season.rec[t].l}</b></li>`).join("")}</ol>`;
    if (season.mine.length) h += `<h2 class="fr-h2">Your ${year} games</h2><ol class="fr-games">${season.mine.slice().reverse().map(row).join("")}</ol>`;
    h += `<div class="bz-buttons"><button class="secondary" id="fr-again">➕ New franchise</button><button class="secondary" id="fr-loadh">📂 Load a franchise</button></div>`;
    if (LEAGUE) h += leagueMenuHTML();
    return h;
  }

  function showSeason() {
    wideScreen(false);
    STR = {};
    for (const t in rosters) STR[t] = strength(t);
    const rec = {};
    for (const t in rosters) rec[t] = { w: 0, l: 0, pf: 0, pa: 0, dw: 0, dl: 0 };
    const mine = [];
    for (const t in rosters) for (const p of rosters[t]) p.sea = blank();
    for (const p of pool) delete p.sea;
    for (const [week, a, h] of D.schedule) {
      const g = playGame(a, h, false);
      boxGame(g, week);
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

  // ---------- season awards (same idea as Career: a running QB's rushing counts toward MVP) ----------
  function seasonAwards(rec) {
    const all = [];
    for (const t in rosters) for (const p of rosters[t]) if (p.sea && p.sea.g >= 8) all.push([p, t]);
    const OFF = { QB: 1, RB: 0.85, WR: 0.8, TE: 0.8 };
    const offScore = (p) => p.slot === "QB" ? (p.sea.py + p.sea.ry * 1.5) / 25 + (p.sea.ptd + p.sea.rtd) * 4 - p.sea.int * 2
      : ((p.sea.ry + p.sea.rcy) / 10 + (p.sea.rtd + p.sea.rctd) * 6 + p.sea.rec * 0.5) * OFF[p.slot];
    const defScore = (p) => p.sea.sk * 4.5 + p.sea.dint * 6 + p.sea.tk * 0.12;
    const best = (list, f) => list.slice().sort((a, b) => f(b) - f(a))[0];
    const offense = all.filter(([p]) => OFF[p.slot]), defense = all.filter(([p]) => !OFF[p.slot]);
    const out = [];
    const put = (a, x) => { if (!x) return; const [p, t] = x; out.push({ a, id: p.id, n: p.name, t, s: p.slot, line: statLine(p.sea) }); (p.awards = p.awards || []).push(`${year} ${a}`); };
    const mvp = best(offense, ([p, t]) => offScore(p) * (p.slot === "QB" ? 1 : 0.9) + rec[t].w * 6);
    put("MVP", mvp);
    put("Offensive Player of the Year", best(offense.filter((x) => x !== mvp), ([p]) => offScore(p)));
    put("Defensive Player of the Year", best(defense, ([p]) => defScore(p)));
    const rookies = all.filter(([p]) => p.rookieYear === year);
    put("Offensive Rookie of the Year", best(rookies.filter(([p]) => OFF[p.slot]), ([p]) => offScore(p)));
    put("Defensive Rookie of the Year", best(rookies.filter(([p]) => !OFF[p.slot]), ([p]) => defScore(p)));
    return out;
  }
  function awardsHTML(list) {
    if (!list || !list.length) return "";
    const icon = { MVP: "🏆" };
    return `<h2 class="fr-h2">${year} awards</h2><ol class="fr-awards">${list.map((x) => `<li class="${x.t === me ? "me" : ""}">${gm(x.t, "happy", 30)}<div><span>${icon[x.a] || "🏅"} ${esc(x.a)}</span><b>${esc(x.n)} <em>${x.s} · ${esc(short(x.t))}</em></b><small>${esc(x.line)}</small></div></li>`).join("")}</ol>`;
  }

  // how one team's year went
  function outcome(t) {
    const { rec, po } = season;
    const conf = DIV_OF[t].slice(0, 3);
    const seed = po.seeds[conf].indexOf(t) + 1;
    const myGames = po.log.filter((g) => g.a === t || g.h === t);
    const lastG = myGames[myGames.length - 1];
    const r = rec[t];
    const div = ranked(DIVS[DIV_OF[t]], rec);
    let result, mood, short_;
    if (po.champ === t) { result = "Super Bowl champions"; mood = "happy"; short_ = "won the Super Bowl"; }
    else if (!seed) { result = "Missed the playoffs"; mood = r.w <= 5 ? "angry" : "disappointed"; short_ = "missed the playoffs"; }
    else {
      const rn = ROUND_NAMES[lastG.round];
      result = lastG.round === 3 ? "Lost the Super Bowl" : `Lost in the ${rn} round`.replace("Conference Championship round", "Conference Championship");
      mood = lastG.round >= 2 ? "disappointed" : "shocked";
      short_ = result.toLowerCase();
    }
    const record = `${r.w}-${r.l}`;
    const text = `${record}, ${short_}`;
    return { record, result, short_, mood, text, seed, conf, divPos: div.indexOf(t), pf: r.pf, pa: r.pa, playoffGames: myGames.length };
  }
  const countSeason = () => { try { window.BHG && BHG.countEvent(season.po.champ === me ? "franchise-season-sb" : "franchise-season", "Franchise season finished"); } catch (e) { /* ignore */ } };
  function logSeason() {
    const { rec, po } = season, sb = po.log.find((g) => g.round === 3);
    season.awards = seasonAwards(rec);
    leagueHist.push({ year, champ: po.champ, runner: sb ? (sb.a === po.champ ? sb.h : sb.a) : null, leaders: closeSeasonStats(), awards: season.awards,
      rec: Object.fromEntries(Object.keys(rec).map((t) => [t, [rec[t].w, rec[t].l, rec[t].pf, rec[t].pa]])) });
  }
  function finishSeason() {
    const { rec } = season;
    const po = season.po = season.po || playoffs(rec);
    const r = rec[me], sum = outcome(me), { record, short_, text } = sum;
    countSeason();
    if (!season.done) {                                // only once, even if you reopen the results
      lastRec = rec; lastChamp = po.champ;
      history.push({ year, record, result: short_, champ: po.champ === me });
      logSeason();
      saveBest(text, r.w, po.champ === me, sum.playoffGames);
      season.done = true;
      saveGame("results");
    }
    season.sum = sum;
    stage = "results"; hub.tab = "home"; hub.sel = null; tr = null;
    renderHub(true);
  }


  // ---------- 5. the offseason: everyone gets a year older ----------

  const PEAK = { QB: 30, RB: 25, WR: 27, TE: 28, OT: 28, IOL: 28, EDGE: 27, IDL: 27, LB: 26, CB: 26, S: 27 };
  const MAXR = { QB: 99, WR: 99, EDGE: 99, RB: 97, TE: 97, OT: 97, CB: 97, IDL: 97, IOL: 95, LB: 95, S: 95 };
  const rnd = (a, b) => a + RNG() * (b - a);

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
    return RNG() < chance;
  }

  let offseasonInfo = null;

  // computer GMs keep the guys worth the money, and let the rest walk
  function cpuContracts(t, expired) {
    for (const p of rosters[t].filter((x) => x.expiring).sort((a, b) => b.rating - a.rating)) {
      if (p.rating >= repl[p.slot] - 1 && p.ask.sal <= capSpace(t) - MIN_SAL * spotsLeft(t)) resign(p);
      else { letGo(t, p); expired.push({ t, p }); }
    }
  }
  function newYear() {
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
      if (!held(t)) cpuContracts(t, expired);
    }
    pool.sort((a, b) => b.rating - a.rating);
    // worst record picks first in the rookie draft and fills its holes first in free agency; the champ goes last
    const worstFirst = Object.keys(rosters).sort((a, b) => (lastRec[a].w - lastRec[b].w) || (lastRec[a].pf - lastRec[a].pa) - (lastRec[b].pf - lastRec[b].pa));
    if (lastChamp) { worstFirst.splice(worstFirst.indexOf(lastChamp), 1); worstFirst.push(lastChamp); }
    offseasonInfo = { retired, expired, worstFirst, phase: "contracts", rookies: [] };
    stage = "offseason";
  }
  function offseason() {
    newYear();
    offseasonInfo.offersIn = genOffers();
    hub.tab = "home"; hub.sel = null; tr = null;
    renderHub(true);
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
  function evalTrade(t, giveP, getP, giveK, getK, x = me) {
    const vin = giveP.reduce((n, p) => n + tradeValue(p) * (startsFor(t, p, getP) ? 1.1 : 0.8), 0) + giveK.reduce((n, k) => n + pickValue(k), 0);
    const vout = getP.reduce((n, p) => n + tradeValue(p), 0) + getK.reduce((n, k) => n + pickValue(k), 0);
    const pay = (q, out, inn) => payroll(q) - out.reduce((n, p) => n + p.sal, 0) + inn.reduce((n, p) => n + p.sal, 0);
    const myPay = pay(x, giveP, getP), theirPay = pay(t, getP, giveP);
    const mySize = rosters[x].length - giveP.length + getP.length, theirSize = rosters[t].length - getP.length + giveP.length;
    const any = giveP.length + getP.length + giveK.length + getK.length;
    let problem = "";
    if (!any) problem = "Pick players or picks on both sides.";
    else if (settings.cap && myPay > CAP && myPay > payroll(x)) problem = `You'd be ${money(myPay - CAP)} over the cap.`;
    else if (settings.cap && theirPay > CAP && theirPay > payroll(t)) problem = `They'd be ${money(theirPay - CAP)} over the cap.`;
    else if (mySize > 22 + BENCH) problem = `You'd have ${mySize} players (30 max).`;
    else if (theirSize > 22 + BENCH) problem = `They'd have ${theirSize} players (30 max).`;
    const need = tradeMargin() * Math.abs(vout) + 0.5;   // how much they want to win the deal by (trade difficulty)
    const gap = vout + need - vin;
    const ratio = gap <= 0 ? 1.08 : vout + need > 0 ? Math.max(0, vin) / (vout + need) * 1.08 : 0;
    return { vin, vout, gap, ratio, ok: !problem && any > 0 && gap <= 0, problem, myPay, theirPay };
  }
  function executeTrade(t, giveP, getP, giveK, getK, x = me) {
    for (const p of giveP) { rosters[x].splice(rosters[x].indexOf(p), 1); rosters[t].push(p); p.team = t; p.change = 0; }
    for (const p of getP) { rosters[t].splice(rosters[t].indexOf(p), 1); rosters[x].push(p); p.team = x; p.change = 0; }
    for (const k of giveK) k.owner = t;
    for (const k of getK) k.owner = x;
    recalcOpen(x); recalcOpen(t); strRank = null;
    const row = { t, got: [...getP.map((p) => p.name), ...getK.map((k) => `${k.year} R${k.round} pick`)], gave: [...giveP.map((p) => p.name), ...giveK.map((k) => `${k.year} R${k.round} pick`)] };
    if (LEAGUE) (tctx().all = tctx().all || []).push(Object.assign({ x }, row));
    else {
      (tctx().trades = tctx().trades || []).push(row);
      // offers that involved anyone who just moved are off the table
      tctx().offersIn = (tctx().offersIn || []).filter((o) => o.t !== t && rosters[me].some((p) => p.id === o.want));
    }
    if (stage === "season") for (const q of [x, t]) STR[q] = strength(q);
  }

  // ----- computer teams calling you -----
  function genOffers() {
    const out = [];
    strRank = null;
    const mine = rosters[me].filter((p) => !p.expiring);
    const teams = Object.keys(rosters).filter((t) => t !== me && !held(t)).sort(() => RNG() - 0.5);
    for (const t of teams) {
      if (out.length >= 3) break;
      if (RNG() < 0.55) continue;
      const targets = mine.filter((p) => p.rating >= weakestStarter(t, p.slot) + 4 && tradeValue(p) > 8 && !out.some((o) => o.want === p.id))
        .sort((a, b) => tradeValue(b) - tradeValue(a)).slice(0, 4);
      if (!targets.length) continue;
      const want = targets[Math.floor(RNG() * targets.length)];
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
    const list = (tctx().offersIn || []).map((o, i) => ({ o, i, x: offerParts(o) })).filter((r) => r.x.valid);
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
      const o = tctx().offersIn[Number(b.dataset.i)], x = offerParts(o);
      if (!x.valid) return;
      const r = evalTrade(o.t, [x.want], x.getP, [], x.getK);
      if (r.problem) { hub.msg = r.problem; renderHub(); return; }
      if (LEAGUE) { const n = (tctx().all || []).length; return act({ k: "t", t: o.t, gp: [o.want], rp: o.getP, gk: [], rk: o.getK }, () => ((tctx().all || []).length > n ? `Trade done with the ${short(o.t)}.` : "That one fell through.")); }
      executeTrade(o.t, [x.want], x.getP, [], x.getK);
      hub.msg = `Trade done with the ${short(o.t)}.`; renderHub();
    }));
    app.querySelectorAll(".fr-oin-no").forEach((b) => b.addEventListener("click", () => {
      const o = tctx().offersIn.splice(Number(b.dataset.i), 1)[0];
      if (LEAGUE && o) { ON.no.push(`${o.t}-${o.want}`); try { sessionStorage.setItem(`bhg-no-${LEAGUE}`, JSON.stringify({ [ON.step]: ON.no })); } catch (e) { /* fine */ } }
      renderHub();
    }));
    app.querySelectorAll(".fr-oin-counter").forEach((b) => b.addEventListener("click", () => {
      const o = tctx().offersIn[Number(b.dataset.i)];
      tr = { t: o.t, give: new Set([o.want]), get: new Set(o.getP), giveK: new Set(), getK: new Set(o.getK), msg: "Their offer. Change it and see what they say." };
      hub.tradeSide = "give"; setTab("trades");
    }));
  }
  const alertLine = (msg) => { const q = app.querySelector(".fr-quote"); if (q) q.textContent = msg; app.scrollIntoView({ block: "start" }); };

  // ----- your trade screen -----
  let tr = null;   // { t, give, get, giveK, getK (Sets of ids), msg }

  function openTrade(t) {
    const teams = Object.keys(rosters).filter((x) => x !== me).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    tr = { t: t || (tr && tr.t) || teams[0], give: new Set(), get: new Set(), giveK: new Set(), getK: new Set(), msg: "" };
    strRank = null;
    setTab("trades");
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
    renderHub();
  }
  function doTrade() {
    const m = tradeMath(), ids = (l) => l.map((x) => x.id);
    if (LEAGUE && uidOf(tr.t) && !m.problem) return newOffer({ id: Math.random().toString(36).slice(2, 10), u: ON.uid, to: uidOf(tr.t), gp: ids(m.give), rp: ids(m.get), gk: ids(m.giveK), rk: ids(m.getK) });
    if (m.problem) { tr.msg = m.problem; return renderHub(); }
    if (!m.ok) { tr.msg = m.ratio >= 0.9 ? "They said no, but it's close. Add a little more." : "They laughed. Not even close."; return renderHub(); }
    const t = tr.t;
    if (LEAGUE) { const n = (tctx().all || []).length; tr = null; return act({ k: "t", t, gp: ids(m.give), rp: ids(m.get), gk: ids(m.giveK), rk: ids(m.getK) }, () => ((tctx().all || []).length > n ? `Trade done with the ${short(t)}.` : "That one fell through. Somebody moved first.")); }
    executeTrade(tr.t, m.give, m.get, m.giveK, m.getK);
    tr = null; hub.msg = `Trade done with the ${short(t)}.`;
    renderHub();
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
  const interest = (p) => Object.keys(rosters).filter((t) => !held(t) && wants(t, p)).length;
  const teamPull = (t) => 1 + ((STR[t] ? STR[t].ovr : 78) - 78) * 0.012;   // good teams are a little easier to sign with

  function runFaDay() {
    const bids = new Map();                          // player -> [{t, sal}]
    const bid = (t, p, sal) => { if (!bids.has(p)) bids.set(p, []); bids.get(p).push({ t, sal: r1(sal) }); };
    for (const [t, offers] of LEAGUE ? ON.people.map((t) => [t, bidsOf(t)]) : [[me, myOffers()]])
      for (const id in offers) { const p = pool.find((x) => x.id === Number(id)); if (p) bid(t, p, offers[id]); }
    // computer teams go after the best player they can pay at each open spot
    updateReplacement();
    for (const t in rosters) {
      if (held(t)) continue;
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
      const people = offers.filter((o) => held(o.t));       // w: whose result this is
      if (best) {
        p.ask = { sal: best.sal, yrs: p.ask.yrs };
        sign(best.t, p); p.change = 0;
        if (LEAGUE || best.t !== me) p.team = best.t;
        for (const o of people) log.mine.push(o === best ? { w: o.t, p, won: true, sal: best.sal } : { w: o.t, p, won: false, t: best.t, sal: best.sal, my: o.sal });
        if (p.rating >= 80 && (LEAGUE || best.t !== me)) log.league.push({ p, t: best.t, sal: best.sal, n: offers.length });
      } else for (const o of people) log.mine.push({ w: o.t, p, won: false, none: true });
    }
    // nobody signed yet gets a little cheaper each day
    for (const p of pool) p.ask = { sal: r1(Math.max(MIN_SAL, p.ask.sal * 0.9)), yrs: p.ask.yrs };
    offseasonInfo.offers = {};
    offseasonInfo.faLog = log;
    offseasonInfo.faDay++;
    if (offseasonInfo.faDay > FA_DAYS) for (const t in rosters) {    // last day: everyone fills up with what's left
      if (held(t)) continue;
      fillTeam(t);
      while (rosters[t].length > 22 + BENCH) { const b = bench(t).sort((a, c) => a.rating - c.rating)[0]; if (!b) break; letGo(t, b); }
    }
    pool.sort((a, b) => b.rating - a.rating);
  }
  function resolveFaDay() { runFaDay(); renderHub(); }

  function faLogHTML() {
    const lg = offseasonInfo.faLog;
    if (!lg) return "";
    const day = offseasonInfo.faDay - 1;
    const mine = lg.mine.filter((x) => !x.w || x.w === me).map((x) => x.won
      ? `<li class="win"><b>${esc(x.p.name)}</b> signed with you · ${money(x.sal)} · ${x.p.ask ? "" : `${x.p.yrs} yr${x.p.yrs > 1 ? "s" : ""}`}</li>`
      : x.none ? `<li class="loss"><b>${esc(x.p.name)}</b> didn't sign anywhere yet</li>`
      : `<li class="loss"><b>${esc(x.p.name)}</b> picked the ${esc(short(x.t))} · ${money(x.sal)}${x.sal > x.my ? ` (${money(x.sal - x.my)} more than you)` : " (liked their team more)"}</li>`).join("");
    const league = lg.league.filter((x) => x.t !== me).slice(0, 6).map((x) => `<li>${gm(x.t, "happy", 22)}<span><b>${esc(x.p.name)}</b> ${pos(x.p.slot)} ${x.p.rating} → ${esc(short(x.t))}${who(x.t)} · ${money(x.sal)}${x.n > 1 ? ` · ${x.n} teams bid` : ""}</span></li>`).join("");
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
      ${LEAGUE ? `<button class="start gm-wide" data-act="tab:home">Done with day ${day}? Ready up on Home →</button>` : `<button class="start gm-wide" id="fr-endday">Finish day ${day} →</button>`}
      <div class="fr-chips" role="group" aria-label="Filter by position">
        ${["All", ...ORDER].map((sl) => `<button class="fr-chip fr-fachip${sl === faFilter ? " on" : ""}" data-f="${sl}">${sl === "All" ? "" : `<b class="fr-dot" data-p="${sl}"></b>`}${sl}${sl !== "All" && open[me][sl] ? ` <i>${open[me][sl]}</i>` : ""}</button>`).join("")}
      </div>
      <ol class="fr-board fr-market">${list.map((p) => {
        const n = interest(p);
        return `<li class="fr-row"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"${tapCard(p)}><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">Asking ${money(p.ask.sal)} · ${p.ask.yrs} yr${p.ask.yrs > 1 ? "s" : ""}</span><span class="fr-why">${n ? `🔥 ${n} other team${n > 1 ? "s" : ""} interested` : "No other team interested yet"}${open[me][p.slot] ? "" : " · would go to your bench"}</span></span>${offerBtns(p)}</li>`;
      }).join("")}</ol>`;
  }

  // ---------- the franchise hub: one header, five tabs ----------
  // Home (what's next), Team (depth chart / field / list), Trades, Signings, League.
  // Tapping things keeps you where you are; only switching tabs goes back to the top.

  let stage = "results";                       // "season" (week by week), "results" (season just ended) or "offseason"
  const hub = { tab: "home", teamView: "depth", side: "off", sel: null, sort: null, msg: "", league: "standings", lteam: null, lq: "", lpos: "All", lsort: { k: "rating", dir: -1 } };
  let leagueHist = [];          // [{year, champ, runner, rec: {team: [w, l, pf, pa]}}]
  const TABS = [["home", "Home"], ["team", "Team"], ["trades", "Trades"], ["signings", "Signings"], ["league", "League"]];
  const lastName = (n) => { const parts = n.split(" "); const tail = parts.slice(1).filter((w) => !/^(Jr\.?|Sr\.?|II|III|IV|V)$/.test(w)); return tail.join(" ") || n; };
  const ovrBox = (r, extra) => `<span class="fr-ovr${r >= 90 ? " elite" : r >= 80 ? " good" : ""}${extra || ""}">${r}</span>`;
  const yrs = (n) => `${n} yr${n > 1 ? "s" : ""}`;

  const phase = () => (offseasonInfo ? offseasonInfo.phase : "contracts");
  const expiringMine = () => rosters[me].filter((p) => p.expiring).sort((a, b) => b.rating - a.rating);
  const holesMine = () => ORDER.reduce((n, s) => n + open[me][s], 0);
  const liveOffers = () => (tradesOpen() && tctx() ? (tctx().offersIn || []).filter((o) => offerParts(o).valid) : []);

  // the one thing to do next, as a big button
  function nextStep() {
    if (stage === "results") return { kicker: "SEASON OVER", title: `Start the ${year + 1} offseason`, btn: `Next season: ${year + 1} →`, act: "offseason" };
    const ph = phase(), exp = expiringMine().length, holes = holesMine(), extra = rosters[me].length - 22 - BENCH;
    if (ph === "contracts") {
      if (exp) return { kicker: "STEP 1 · CONTRACTS", title: `${exp} contract${exp > 1 ? "s are" : " is"} up`, btn: "Re-sign or let go →", act: "tab:signings" };
      return { kicker: "STEP 2 · ROOKIE DRAFT", title: `The ${year} rookie draft`, btn: "Go to the draft →", act: "rookies" };
    }
    if (faDay() <= FA_DAYS) return { kicker: `STEP 3 · FREE AGENCY`, title: `Day ${faDay()} of ${FA_DAYS}${holes ? ` · ${holes} open spot${holes > 1 ? "s" : ""}` : ""}`, btn: "Make offers →", act: "tab:signings" };
    if (holes) return { kicker: "ALMOST THERE", title: `Fill ${holes} open spot${holes > 1 ? "s" : ""}`, btn: "Sign free agents →", act: "tab:signings" };
    if (extra > 0) return { kicker: "ROSTER LIMIT", title: `Release ${extra} player${extra > 1 ? "s" : ""}`, btn: "Go to your team →", act: "tab:team" };
    return { kicker: "READY", title: `Play the ${year} season`, btn: `Play the ${year} season →`, act: "play" };
  }

  function hubHeader() {
    const statusLine = stage === "season" && season.po ? `${year} · ${ROUND_NAMES[season.po.round]} · ${season.rec[me].w}-${season.rec[me].l}` : stage === "season" ? `${year} · Week ${Math.min(season.wk, LAST_WEEK())} · ${season.rec[me].w}-${season.rec[me].l}`
      : stage === "results"
      ? `${year} · ${season.sum.record} · ${season.sum.result}`
      : `${year} offseason · ${{ contracts: "Contracts", draft: "Rookie draft", fa: faDay() <= FA_DAYS ? `Free agency day ${faDay()}` : "Free agency" }[phase()]}`;
    const mood = stage === "results" ? season.sum.mood : stage === "season" && season.last && !season.last.bye ? (((season.last.h === me) ? season.last.hs > season.last.as : season.last.as > season.last.hs) ? "happy" : "disappointed") : "neutral";
    const badges = { trades: liveOffers().length + (LEAGUE ? friendOffers().filter((o) => o.to === ON.uid).length : 0), signings: stage === "offseason" ? (expiringMine().length || (phase() === "fa" ? holesMine() : 0)) : 0 };
    return `<div class="fh">
      <div class="fh-top">
        ${HAS_GM ? `<span class="fh-gm">${GM.img(NAME[me], mood, 48)}</span>` : ""}
        <div class="fh-name"><b>${esc(NAME[me])}</b><span>${esc(statusLine)}</span></div>
        <div class="fh-cap">${settings.cap ? `Cap space<b class="${capSpace(me) < 10 ? "low" : ""}">${money(capSpace(me))}</b>` : `Payroll<b>${money(payroll(me))}</b>`}</div>
      </div>
      <nav class="fh-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="fh-tab${hub.tab === k ? " on" : ""}" data-tab="${k}">${l}${badges[k] ? `<i>${badges[k]}</i>` : ""}</button>`).join("")}</nav>
    </div>`;
  }

  function renderHub(toTop) {
    wideScreen(true);
    if (!LEAGUE) saveGame(stage === "results" ? "results" : stage === "season" ? "inseason" : "offseason");
    const y = window.scrollY;
    const body = { home: homeTab, team: teamTab, trades: tradesTab, signings: signingsTab, league: leagueTab }[hub.tab]();
    app.innerHTML = `${hubHeader()}<div class="fh-body">${hub.msg ? `<p class="fh-msg">${esc(hub.msg)}</p>` : ""}${body}</div>${hub.sel != null ? playerSheet() : ""}`;
    hub.msg = "";
    bindHub(); if (LEAGUE) bindOnline();
    if (toTop) { const top = app.getBoundingClientRect().top + window.scrollY - 61; window.scrollTo(0, Math.max(0, top)); }
    else window.scrollTo(0, y);
  }
  const setTab = (t) => { hub.tab = t; hub.sel = null; renderHub(true); };

  // ----- Home -----
  function homeTab() {
    if (stage === "season") return seasonHomeTab();
    const nx = nextStep();
    const rings = history.filter((h) => h.champ).length;
    const last = history[history.length - 1];
    const myPicks = picks.filter((k) => k.owner === me).sort((a, b) => a.year - b.year || a.round - b.round);
    const rank = Object.keys(rosters).map((t) => [t, strength(t).ovr]).sort((a, b) => b[1] - a[1]);
    const myRank = rank.findIndex(([t]) => t === me) + 1;
    let h = "";
    if (stage === "offseason") h += `<ol class="fr-steps">${[["contracts", "Contracts"], ["draft", "Rookie draft"], ["fa", "Free agency"]].map(([k, l], i) => `<li class="${k === phase() ? "on" : (phase() === "fa" || (phase() === "draft" && i === 0)) ? "done" : ""}">${i + 1}. ${l}</li>`).join("")}</ol>`;
    if (stage === "results") {
      const sm = season.sum;
      h += `<div class="fr-result fh-result">
        ${HAS_GM ? `<div class="fr-result-gm">${GM.img(NAME[me], sm.mood, 120)}</div>` : ""}
        <span class="fr-eyebrow">${year} SEASON${history.length > 1 ? ` · YEAR ${history.length}` : ""}</span>
        <h2 class="fr-big">${sm.record}</h2>
        <p class="fr-headline">${sm.result}${season.po.champ === me ? " 🏆" : ""}</p>
        <p class="in-note">${sm.divPos + 1}${["st", "nd", "rd", "th"][Math.min(3, sm.divPos)]} in the ${DIV_OF[me]}${sm.seed ? ` · ${sm.conf} #${sm.seed} seed` : ""} · ${sm.pf} points for, ${sm.pa} against</p>
      </div>`;
    }
    if (LEAGUE) h += onlineHome() + friendsHTML();
    else h += `<div class="fh-next"><span>${nx.kicker}</span><b>${esc(nx.title)}</b><button class="fh-go" data-act="${nx.act}">${esc(nx.btn)}</button></div>`;
    h += `<div class="fh-tiles">
      <button class="fh-tile" data-act="tab:league"><span>Last season</span><b>${last ? `${last.record}` : "-"}</b><em>${last ? esc(last.result) : ""}</em></button>
      <button class="fh-tile" data-act="tab:team"><span>Team rating</span><b>${STR[me] ? strength(me).ovr : "-"}</b><em>${myRank}${["st", "nd", "rd"][myRank - 1] || "th"} in the league</em></button>
      <button class="fh-tile" data-act="tab:trades"><span>Trade offers</span><b>${liveOffers().length}</b><em>${stage === "offseason" ? "tap to see them" : "in the offseason"}</em></button>
      <button class="fh-tile" data-act="tab:trades"><span>Your picks</span><b>${myPicks.filter((k) => k.round === 1).length} first${myPicks.filter((k) => k.round === 1).length === 1 ? "" : "s"}</b><em>${myPicks.length} picks in 2 drafts</em></button>
    </div>`;
    if (stage === "results") {
      h += `<div class="bz-buttons"><button class="secondary" id="fr-share">Share</button>${LEAGUE ? "" : `<button class="secondary" id="fr-again">New franchise</button><button class="secondary" id="fr-loadh">Load</button>`}</div><p class="in-note" id="fr-share-note" role="status"></p>`;
      const po = season.po, myGames = po.log.filter((g) => g.a === me || g.h === me);
      const gameRow = (g, label) => { const home = g.h === me, us = home ? g.hs : g.as, them = home ? g.as : g.hs, opp = home ? g.a : g.h; return `<li class="${us > them ? "win" : "loss"}"><span class="fr-wk">${label}</span>${gm(opp, us > them ? "disappointed" : "happy", 26)}<span class="fr-opp">${home ? "vs" : "@"} ${esc(short(opp))}${g.star ? `<i class="fh-gstar">${esc(g.star)}</i>` : ""}</span><b>${us > them ? "W" : "L"} ${us}-${them}</b></li>`; };
      h += awardsHTML(season.awards);
      if (LEAGUE) h += playoffHTML();
      else if (myGames.length) h += `<h2 class="fr-h2">Your playoff run</h2><ol class="fr-games">${myGames.map((g) => gameRow(g, ROUND_NAMES[g.round].replace("Conference Championship", "Conf. title"))).join("")}</ol>`;
      h += `<details class="fh-more"><summary>Your ${year} games</summary><ol class="fr-games">${season.mine.map((g) => gameRow(g, `W${g.week}`)).join("")}</ol></details>`;
    } else {
      // what changed this offseason, kept short
      const mine = rosters[me];
      const gone = offseasonInfo.retired.filter((x) => x.t === me).map((x) => x.p);
      const up = mine.filter((p) => p.change > 0).sort((a, b) => b.change - a.change).slice(0, 6);
      const down = mine.filter((p) => p.change < 0).sort((a, b) => a.change - b.change).slice(0, 6);
      const chip = (p, cls, txt) => `<li class="fh-chip ${cls}">${pos(p.slot)} ${esc(lastName(p.name))} <b>${txt}</b></li>`;
      if (gone.length || up.length || down.length) {
        h += `<h2 class="fr-h2">Offseason report</h2>`;
        if (up.length) h += `<p class="fh-sub">Got better</p><ul class="fh-chips">${up.map((p) => chip(p, "up", `+${p.change} → ${p.rating}`)).join("")}</ul>`;
        if (down.length) h += `<p class="fh-sub">Slowed down</p><ul class="fh-chips">${down.map((p) => chip(p, "down", `${p.change} → ${p.rating}`)).join("")}</ul>`;
        if (gone.length) h += `<p class="fh-sub">Retired</p><ul class="fh-chips">${gone.map((p) => chip(p, "down", `age ${p.age}`)).join("")}</ul>`;
      }
      if (offseasonInfo.rookies.length) h += `<p class="fh-sub">Your rookies</p><ul class="fh-chips">${offseasonInfo.rookies.map((p) => chip(p, "up", `${p.rating} · pot ${p.pot}`)).join("")}</ul>`;
    }
    if (history.length > 1) h += `<details class="fh-more"><summary>Franchise history${rings ? ` · ${rings} ring${rings > 1 ? "s" : ""} 🏆` : ""}</summary><ol class="fr-hist">${history.slice().reverse().map((x) => `<li class="${x.champ ? "champ" : ""}"><span>${x.year}</span><b>${x.record}</b><span>${esc(x.result)}${x.champ ? " 🏆" : ""}</span></li>`).join("")}</ol></details>`;
    if (LEAGUE) return h + leagueMenuHTML();
    h += `<h2 class="fr-h2">Settings</h2>${settingsHTML()}`;
    if (stage === "offseason") h += `<div class="bz-buttons"><button class="secondary" id="fr-again">➕ New franchise</button><button class="secondary" id="fr-loadh">📂 Load a franchise</button></div>`;
    return h;
  }

  // ----- Team: depth chart, field, or list -----
  function teamTab() {
    const views = [["depth", "Depth chart"], ["field", "Field"], ["list", "List"]];
    const st = new Set(starters(me));
    const n = rosters[me].length, extra = n - 22 - BENCH;
    let h = `<div class="fr-seg fh-seg">${views.map(([k, l]) => `<button class="fr-segb${hub.teamView === k ? " on" : ""}" data-view="${k}">${l}</button>`).join("")}</div>
      <p class="fh-sub fh-sum">${st.size}/22 starters · ${n - st.size} on the bench · team rating <b>${strength(me).ovr}</b> · payroll ${money(payroll(me))}</p>
      ${extra > 0 ? `<p class="fh-msg">Too many players: release ${extra} (tap a player, then Release).</p>` : ""}`;
    if (hub.teamView === "depth") h += depthChart(st);
    else if (hub.teamView === "field") h += fieldView(st);
    else h += listView(me, st);
    return h + `<p class="in-note">Tap any player for his details${stage === "offseason" ? ", to trade him or release him" : ""}.</p>`;
  }
  const bySlot = (sl) => rosters[me].filter((p) => p.slot === sl).sort((a, b) => b.rating - a.rating);
  function depthChart() {
    const group = (title, slots) => `<p class="fh-sub">${title}</p><div class="fh-dc">${slots.map((sl) => {
      const all = bySlot(sl), stt = all.slice(0, D.slots[sl]), bn = all.slice(D.slots[sl]);
      const open_ = D.slots[sl] - stt.length;
      return `<div class="fh-dcrow"><div class="fh-dcpos">${pos(sl)}</div><div class="fh-dcmain">
        <div class="fh-dcst">${stt.map((p) => `<button class="fh-dcp" data-pid="${p.id}"><b>${esc(lastName(p.name))}${p.rookieYear === year ? '<em class="fh-r">R</em>' : ""}${p.expiring ? '<em class="fh-x">$</em>' : ""}</b><span><strong>${p.rating}</strong> · ${p.age} · ${money(p.sal)}</span></button>`).join("")}${Array.from({ length: open_ }, () => `<span class="fh-dcp empty">Open</span>`).join("")}</div>
        ${bn.length ? `<div class="fh-dcbn">${bn.map((p) => `<button class="fh-bn" data-pid="${p.id}">${esc(lastName(p.name))} <b>${p.rating}</b></button>`).join("")}</div>` : ""}
      </div></div>`;
    }).join("")}</div>`;
    return group("Offense", ["QB", "RB", "WR", "TE", "OT", "IOL"]) + group("Defense", ["EDGE", "IDL", "LB", "CB", "S"]);
  }
  // where each starter lines up (x, y in % of the field)
  const FORM = {
    off: [["WR", 0, 9, 50], ["WR", 1, 91, 50], ["WR", 2, 22, 68], ["OT", 0, 22, 28], ["IOL", 0, 36, 28], ["IOL", 1, 50, 28], ["IOL", 2, 64, 28], ["OT", 1, 78, 28], ["TE", 0, 78, 68], ["QB", 0, 50, 54], ["RB", 0, 50, 82]],
    def: [["EDGE", 0, 16, 26], ["IDL", 0, 38, 26], ["IDL", 1, 62, 26], ["EDGE", 1, 84, 26], ["LB", 0, 36, 50], ["LB", 1, 64, 50], ["CB", 0, 8, 44], ["CB", 1, 92, 44], ["CB", 2, 80, 64], ["S", 0, 30, 82], ["S", 1, 70, 82]],
  };
  function fieldView() {
    const side = hub.side;
    const dots = FORM[side].map(([sl, i, x, y]) => {
      const p = bySlot(sl)[i];
      return p ? `<button class="fh-fp" data-pid="${p.id}" data-p="${sl}" style="left:${x}%;top:${y}%"><span class="fh-dot">${p.rating}</span><b>${esc(lastName(p.name))}</b></button>`
        : `<span class="fh-fp" data-p="${sl}" style="left:${x}%;top:${y}%"><span class="fh-dot open">?</span><b>Open ${sl}</b></span>`;
    }).join("");
    const benchSlots = side === "off" ? ["QB", "RB", "WR", "TE", "OT", "IOL"] : ["EDGE", "IDL", "LB", "CB", "S"];
    const bn = benchSlots.flatMap((sl) => bySlot(sl).slice(D.slots[sl]));
    return `<div class="fr-seg fh-seg fh-side">${[["off", "Offense"], ["def", "Defense"]].map(([k, l]) => `<button class="fr-segb${side === k ? " on" : ""}" data-side="${k}">${l}</button>`).join("")}</div>
      <div class="fh-field">${dots}</div>
      ${bn.length ? `<p class="fh-sub">Bench</p><div class="fh-dcbn">${bn.map((p) => `<button class="fh-bn" data-pid="${p.id}">${pos(p.slot)} ${esc(lastName(p.name))} <b>${p.rating}</b></button>`).join("")}</div>` : ""}`;
  }
  function listView(t, st) {
    const cols = [["slot", "Pos"], ["name", "Player"], ["rating", "Ovr"], ["pot", "Pot"], ["age", "Age"], ["sal", "$"], ["yrs", "Yr"]];
    let rows = rosters[t].slice();
    if (hub.sort) {
      const { k, dir } = hub.sort;
      rows.sort((a, b) => (k === "name" ? lastName(a.name).localeCompare(lastName(b.name)) : k === "slot" ? ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot) || b.rating - a.rating : a[k] - b[k]) * dir);
    } else rows.sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot) || (st.has(b) - st.has(a)) || b.rating - a.rating);
    return `<div class="fh-tablewrap"><table class="fh-table"><thead><tr>${cols.map(([k, l]) => `<th data-sort="${k}" class="${hub.sort && hub.sort.k === k ? "on" : ""}${["rating", "pot", "age", "sal", "yrs"].includes(k) ? " num" : ""}">${l}${hub.sort && hub.sort.k === k ? (hub.sort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>
      ${rows.map((p) => `<tr data-pid="${p.id}" class="${st.has(p) ? "" : "bn"}"><td>${pos(p.slot)}</td><td class="nm">${esc(p.name)}${p.rookieYear === year ? '<em class="fh-r">R</em>' : ""}</td><td class="num o">${p.rating}</td><td class="num">${p.pot}</td><td class="num">${p.age}</td><td class="num">${p.expiring ? "up" : money(p.sal).replace(".0M", "M")}</td><td class="num">${p.expiring ? "-" : p.yrs}</td></tr>`).join("")}
    </tbody></table></div><p class="in-note">Tap a column to sort. Faded rows are on the bench.</p>`;
  }
  // last season and career in the franchise, or the real stat line before the first season
  function statsBlock(p) {
    const lines = [];
    if (p.awards && p.awards.length) lines.push(`<p class="fh-sl fr-paw">${p.awards.slice().reverse().map((a) => `<span class="cr-lgc">🏅 ${esc(a)}</span>`).join(" ")}</p>`);
    if (p.sea && p.sea.g) lines.push(`<p class="fh-sl"><span>${stage === "offseason" ? year - 1 : year}</span>${esc(statLine(p.sea) || `${p.sea.g} games`)}</p>`);
    if (p.car && p.car.g && (!p.sea || p.car.g > p.sea.g)) lines.push(`<p class="fh-sl"><span>Career</span>${esc(statLine(p.car) || `${p.car.g} games`)} <i>(${p.car.g} games)</i></p>`);
    if (!lines.length && p.line) lines.push(`<p class="in-note">${esc(p.line)}</p>`);
    return lines.join("");
  }
  function playerSheet() {
    let p = null, owner = null;
    for (const t in rosters) { const x = rosters[t].find((y) => y.id === hub.sel); if (x) { p = x; owner = t; break; } }
    if (!p) { hub.sel = null; return ""; }
    const isStarter = starters(owner).includes(p);
    const canAct = stage === "offseason" && phase() !== "draft";
    const canTrade = canAct || (stage === "season" && tradesOpen());
    if (owner !== me) return `<div class="fh-sheet-bg" id="fh-close"></div><div class="fh-sheet" role="dialog" aria-label="${esc(p.name)}">
      <div class="fh-sheet-top">${ovrBox(p.rating)}<div><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} ${esc(short(owner))} · ${isStarter ? "Starter" : "Bench"} · Age ${p.age} · ${potTag(p)}</span></div><button class="fh-x-btn" id="fh-close2" aria-label="Close">✕</button></div>
      <div class="fh-facts">
        <div><span>Contract</span><b>${p.expiring ? "Up this year" : `${money(p.sal)} · ${yrs(p.yrs)} left`}</b>${p.rkBase ? "<em>Rookie deal</em>" : ""}</div>
        <div><span>Potential</span><b>${p.pot}</b><em>${p.pot - p.rating > 0 ? `+${p.pot - p.rating} to grow` : "Maxed out"}</em></div>
        <div><span>Trade value</span><b>${Math.max(0, Math.round(tradeValue(p)))}</b><em>${esc(short(owner))}${/s$/.test(short(owner)) ? "'" : "'s"} ${p.slot} #${rosters[owner].filter((x) => x.slot === p.slot).sort((a, b) => b.rating - a.rating).indexOf(p) + 1}</em></div>
      </div>
      ${skillsHTML(p)}
      ${statsBlock(p)}
      ${canTrade && !p.expiring ? `<div class="bz-buttons"><button class="start" id="fh-trade-for" data-pid="${p.id}" data-team="${owner}">Trade for him</button><button class="secondary" data-lteam="${owner}">See the ${esc(short(owner))}</button></div>`
        : `<div class="bz-buttons"><button class="secondary" data-lteam="${owner}">See the ${esc(short(owner))}</button></div><p class="in-note">${p.expiring ? "His contract is up: he can't be traded right now." : stage === "season" ? "The trade deadline has passed." : "Trades open in the offseason."}</p>`}
    </div>`;
    return `<div class="fh-sheet-bg" id="fh-close"></div><div class="fh-sheet" role="dialog" aria-label="${esc(p.name)}">
      <div class="fh-sheet-top">${ovrBox(p.rating)}<div><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} ${isStarter ? "Starter" : "Bench"} · Age ${p.age} · ${potTag(p)}</span></div><button class="fh-x-btn" id="fh-close2" aria-label="Close">✕</button></div>
      <div class="fh-facts">
        <div><span>Contract</span><b>${p.expiring ? `Up · asking ${money(p.ask.sal)}` : `${money(p.sal)} · ${yrs(p.yrs)} left`}</b>${p.rkBase ? "<em>Rookie deal</em>" : ""}</div>
        <div><span>Potential</span><b>${p.pot}</b><em>${p.pot - p.rating > 0 ? `+${p.pot - p.rating} to grow` : "Maxed out"}</em></div>
        <div><span>Trade value</span><b>${Math.max(0, Math.round(tradeValue(p)))}</b><em>${p.change ? `${p.change > 0 ? "+" : ""}${p.change} this offseason` : ""}</em></div>
      </div>
      ${skillsHTML(p)}
      ${statsBlock(p)}
      ${canAct ? `<div class="bz-buttons">${p.expiring ? `<button class="start" data-act="tab:signings">Re-sign or let go</button>` : `<button class="start" id="fh-trade-him" data-pid="${p.id}">Trade him</button><button class="secondary" id="fh-release" data-pid="${p.id}">Release</button>`}</div>`
        : canTrade ? `<div class="bz-buttons"><button class="start" id="fh-trade-him" data-pid="${p.id}">Trade him</button></div><p class="in-note">Releases open in the offseason.</p>`
        : `<p class="in-note">${stage === "season" ? "The trade deadline has passed. Trades open again in the offseason." : "Trades and releases open in the offseason."}</p>`}
    </div>`;
  }

  // ----- Trades -----
  function tradesTab() {
    if (stage === "season" && (!tradesOpen() || season.po)) return `<div class="fh-empty">The trade deadline (after week ${DEADLINE}) has passed. Trades open again in the offseason.</div>`;
    if (stage !== "offseason" && stage !== "season") return `<div class="fh-empty">Trades open in the offseason. Start it from Home.</div>`;
    const ctx = tctx();
    let h = (stage === "season" ? `<p class="in-note fr-deadline">🔁 In-season trades: open until the deadline after week ${DEADLINE}. You're in week ${season.wk}.</p>` : "")
      + (LEAGUE ? friendOffersHTML() : "") + (offersInHTML() || `<p class="fh-sub">No ${LEAGUE ? "computer teams are calling" : "trade offers"} right now. ${LEAGUE ? "" : stage === "season" ? "Teams call at the start of the season and again around week 5." : "Teams call at the start of the offseason and when free agency opens."}</p>`);
    if (LEAGUE) h += leagueTradesHTML();
    else if ((ctx.trades || []).length) h += `<h2 class="fr-h2">Your trades</h2><ol class="fr-feed">${ctx.trades.map((x) => `<li>${gm(x.t, "happy", 26)}<span>With the <b>${esc(short(x.t))}</b>: got ${x.got.map(esc).join(", ") || "nothing"} · gave ${x.gave.map(esc).join(", ") || "nothing"}</span></li>`).join("")}</ol>`;
    if (stage === "offseason" && phase() === "draft") return h;
    if (!tr) { const teams = Object.keys(rosters).filter((x) => x !== me).sort((a, b) => (LEAGUE ? !!ownerOf(b) - !!ownerOf(a) : 0) || (NAME[a] || a).localeCompare(NAME[b] || b)); tr = { t: teams[0], give: new Set(), get: new Set(), giveK: new Set(), getK: new Set(), msg: "" }; }
    return h + `<h2 class="fr-h2">Build a trade</h2>` + tradeBuilderHTML();
  }

  // ----- Signings -----
  function signingsTab() {
    if (stage !== "offseason") return `<div class="fh-empty">Re-signing and free agency open in the offseason.${stage === "season" ? " Finish the season first." : " Start it from Home."}</div>`;
    const ph = phase();
    const row = (p, extra) => `<li class="fr-row"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"${tapCard(p)}><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span>${p.ask ? `<span class="fr-money">Asking ${money(p.ask.sal)} · ${yrs(p.ask.yrs)}</span>` : ""}</span>${extra}</li>`;
    if (ph === "contracts") {
      const exp = expiringMine();
      if (!exp.length) return `<div class="fh-empty">No contracts left to decide. Free agency opens after the rookie draft.${LEAGUE ? "" : `<br><br><button class="start" data-act="rookies">Go to the ${year} rookie draft →</button>`}</div>`;
      return `<h2 class="fr-h2">Contracts up · ${exp.length}</h2><p class="in-note">Their old deals are off your cap. Re-sign them at what they're asking, or let them go. Free agency opens after the rookie draft.</p>
        <ol class="fr-board">${exp.map((p) => row(p, `<span class="fr-deal">${p.ask.sal <= capSpace(me) - MIN_SAL * spotsLeft(me) ? `<button class="fr-draft fr-resign" data-id="${p.id}">Re-sign</button>` : `<span class="fr-nocap">Over<br>cap</span>`}<button class="fr-letgo fr-walk" data-id="${p.id}">Let go</button></span>`)).join("")}</ol>`;
    }
    if (ph === "draft") return `<div class="fh-empty">Free agency opens after the rookie draft.</div>`;
    if (faDay() <= FA_DAYS) return faLogHTML() + marketHTML();
    // after day 3: whoever's left, signed on the spot
    const holes = ORDER.filter((s) => open[me][s] > 0);
    if (!holes.length) return faLogHTML() + `<div class="fh-empty">Free agency is over and your starting lineup is full.${LEAGUE ? "" : `<br><br><button class="start" data-act="play">Play the ${year} season →</button>`}</div>`;
    const fa = (sl) => { const all = pool.filter((p) => p.slot === sl); const ok = all.filter((p) => canAfford(me, p)).slice(0, 6); const big = all.filter((p) => !canAfford(me, p) && p.rating > (ok[0] ? ok[0].rating : 0)).slice(0, 2); return [...big, ...ok]; };
    return faLogHTML() + `<h2 class="fr-h2">Fill your open spots</h2><p class="in-note">Free agency's over. Whoever's left signs on the spot at their asking price.</p>
      <button class="secondary gm-wide" id="fr-autosign">Sign the best ones I can afford</button>` +
      holes.map((s) => `<h3 class="fr-round">${s} · ${open[me][s]} open</h3><ol class="fr-board">${fa(s).map((p) => row(p, canAfford(me, p) ? `<button class="fr-draft fr-sign" data-id="${p.id}">Sign</button>` : `<span class="fr-nocap">Over<br>cap</span>`)).join("")}</ol>`).join("");
  }

  // ----- League: standings, every roster, every player, records -----
  function leagueTab() {
    const views = [["standings", "Standings"], ["rosters", "Rosters"], ["players", "Players"], ["records", "Records"]];
    const body = { standings: leagueStandings, rosters: leagueRosters, players: leaguePlayers, records: leagueRecords }[hub.league]();
    return `<div class="fr-seg fh-seg fh-seg4">${views.map(([k, l]) => `<button class="fr-segb${hub.league === k ? " on" : ""}" data-lview="${k}">${l}</button>`).join("")}</div>${body}`;
  }
  const teamsAZ = () => Object.keys(rosters).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
  function leagueStandings() {
    const rec = stage === "season" ? season.rec : lastRec || (season && season.rec);
    const champ = lastChamp || (season && season.po && season.po.champ);
    const power = Object.keys(rosters).map((t) => [t, strength(t).ovr]).sort((a, b) => b[1] - a[1]);
    let h = "";
    if (champ) h += `<h2 class="fr-h2">Last champion</h2><div class="fr-champ">${gm(champ, "happy", 44)}<span><b>${esc(NAME[champ])}</b><span>${rec ? `${rec[champ].w}-${rec[champ].l}` : ""}</span></span></div>`;
    if (rec) h += `<h2 class="fr-h2">${year - (stage === "offseason" ? 1 : 0)} standings${stage === "season" ? ` · through week ${season.wk - 1}` : ""}</h2><div class="fh-divs">${Object.keys(DIVS).map((d) => `<div class="fh-div"><h3>${d}</h3><ol>${ranked(DIVS[d], rec).map((t) => `<li class="${t === me ? "me" : ""}" data-lteam="${t}"><span>${esc(short(t))}${who(t)}</span><b>${rec[t].w}-${rec[t].l}</b></li>`).join("")}</ol></div>`).join("")}</div>`;
    h += `<h2 class="fr-h2">Power rankings · right now</h2><ol class="fh-power">${power.map(([t, o], i) => `<li class="${t === me ? "me" : ""}" data-lteam="${t}"><span>${i + 1}</span>${gm(t, "neutral", 24)}<b>${esc(short(t))}${who(t)}</b><em>${o}</em></li>`).join("")}</ol>`;
    if (stage === "offseason") {
      const bigRet = offseasonInfo.retired.slice().sort((a, b) => b.p.rating - a.p.rating).slice(0, 8);
      if (bigRet.length) h += `<h2 class="fr-h2">Retirements</h2><ol class="fr-feed">${bigRet.map((x) => `<li>${gm(x.t, "disappointed", 26)}<span><b>${esc(x.p.name)}</b> · ${x.p.slot} ${x.p.rating} · ${esc(short(x.t))} · age ${x.p.age}</span></li>`).join("")}</ol>`;
    }
    return h + `<p class="in-note">Tap a team to see its roster.</p>`;
  }
  function leagueRosters() {
    const t = hub.lteam && rosters[hub.lteam] ? hub.lteam : teamsAZ().find((x) => x !== me);
    hub.lteam = t;
    const rec = lastRec && lastRec[t];
    const st = new Set(starters(t));
    return `<select class="fr-select" id="fh-lteam" aria-label="Team">${teamsAZ().map((x) => `<option value="${x}"${x === t ? " selected" : ""}>${x === me ? "Your team · " : ""}${esc(NAME[x] || x)}${LEAGUE && x !== me && ownerOf(x) ? ` · ${esc(ownerOf(x))}` : ""}</option>`).join("")}</select>
      <div class="fh-tcard">${gm(t, "neutral", 44)}<div><b>${esc(NAME[t])}</b><span>Team rating <strong>${strength(t).ovr}</strong>${rec ? ` · ${rec.w}-${rec.l} last season` : ""} · payroll ${money(payroll(t))} · ${rosters[t].length} players</span></div></div>
      ${listView(t, st)}
      ${stage === "offseason" ? `<h3 class="fr-round">Their draft picks</h3><p class="in-note">${picks.filter((k) => k.owner === t).sort((a, b) => a.year - b.year || a.round - b.round).map((k) => `${k.year} R${k.round}${pickFrom(k)}`).join(" · ") || "none"}</p>` : ""}`;
  }
  function playersMatching() {
    const q = hub.lq.trim().toLowerCase();
    const all = [];
    for (const t in rosters) for (const p of rosters[t]) {
      if (hub.lpos !== "All" && p.slot !== hub.lpos) continue;
      if (q && !p.name.toLowerCase().includes(q) && !(NAME[t] || "").toLowerCase().includes(q)) continue;
      all.push([p, t]);
    }
    const { k, dir } = hub.lsort;
    all.sort(([a, ta], [b, tb]) => (k === "name" ? lastName(a.name).localeCompare(lastName(b.name)) : k === "team" ? short(ta).localeCompare(short(tb)) : a[k] - b[k]) * dir || b.rating - a.rating);
    return all;
  }
  function playersTableHTML() {
    const rows = playersMatching();
    const cols = [["slot", "Pos"], ["name", "Player"], ["team", "Team"], ["rating", "Ovr"], ["pot", "Pot"], ["age", "Age"], ["sal", "$"]];
    const head = cols.map(([k, l]) => `<th data-lsort="${k}" class="${hub.lsort.k === k ? "on" : ""}${["rating", "pot", "age", "sal"].includes(k) ? " num" : ""}">${l}${hub.lsort.k === k ? (hub.lsort.dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("");
    return `<p class="fh-sub fh-sum">${rows.length} player${rows.length === 1 ? "" : "s"}${rows.length > 150 ? " · showing the first 150" : ""}</p>
      <div class="fh-tablewrap"><table class="fh-table"><thead><tr>${head}</tr></thead><tbody>
      ${rows.slice(0, 150).map(([p, t]) => `<tr data-pid="${p.id}" class="${t === me ? "mine" : ""}"><td>${pos(p.slot)}</td><td class="nm">${esc(p.name)}${p.rookieYear === year ? '<em class="fh-r">R</em>' : ""}</td><td class="tm">${esc(short(t))}</td><td class="num o">${p.rating}</td><td class="num">${p.pot}</td><td class="num">${p.age}</td><td class="num">$${p.sal < 1.5 ? p.sal.toFixed(1) : Math.round(p.sal)}M</td></tr>`).join("")}
      </tbody></table></div>`;
  }
  function leaguePlayers() {
    return `<input class="fh-search" id="fh-lq" type="search" placeholder="Search a player or team" value="${esc(hub.lq)}" autocomplete="off">
      <div class="fr-chips" role="group" aria-label="Position">${["All", ...ORDER].map((sl) => `<button class="fr-chip${sl === hub.lpos ? " on" : ""}" data-lpos="${sl}">${sl === "All" ? "" : `<b class="fr-dot" data-p="${sl}"></b>`}${sl}</button>`).join("")}</div>
      <div id="fh-plist">${playersTableHTML()}</div>
      <p class="in-note">Tap a player for his details${stage === "offseason" ? " and to trade for him" : ""}. Your players are highlighted.</p>`;
  }
  // the real NFL record book, regular season, through the 2025 season (checked against two sources each)
  const NFL_REC = {
    game: { py: [554, "Norm Van Brocklin", "Rams · 1951 vs Yanks"], ptd: [7, "8 QBs tied", "last: Drew Brees · 2015"],
      ry: [296, "Adrian Peterson", "Vikings · 2007 vs Chargers"], rtd: [6, "Ernie Nevers & Alvin Kamara", "Cardinals 1929 · Saints 2020"],
      rec: [21, "Brandon Marshall", "Broncos · 2009 vs Colts"], rcy: [336, "Flipper Anderson", "Rams · 1989 vs Saints"],
      rctd: [5, "Jerry Rice, Kellen Winslow, Bob Shaw", "tied"], sk: [7, "Derrick Thomas", "Chiefs · 1990 vs Seahawks"],
      dint: [4, "19 players tied", "last: DeAngelo Hall · 2010"], tk: [24, "Luke Kuechly & David Harris", "Panthers 2013 · Jets 2007"] },
    season: { py: [5477, "Peyton Manning", "Broncos · 2013"], ptd: [55, "Peyton Manning", "Broncos · 2013"],
      ry: [2105, "Eric Dickerson", "Rams · 1984"], rtd: [28, "LaDainian Tomlinson", "Chargers · 2006"],
      rec: [149, "Michael Thomas", "Saints · 2019"], rcy: [1964, "Calvin Johnson", "Lions · 2012"],
      rctd: [23, "Randy Moss", "Patriots · 2007"], sk: [23, "Myles Garrett", "Browns · 2025"],
      dint: [14, "Night Train Lane", "Rams · 1952"], tk: [214, "Hardy Nickerson", "Buccaneers · 1993"] },
    career: { py: [89214, "Tom Brady", "2000-2022"], ptd: [649, "Tom Brady", "2000-2022"],
      ry: [18355, "Emmitt Smith", "1990-2004"], rtd: [164, "Emmitt Smith", "1990-2004"],
      rec: [1549, "Jerry Rice", "1985-2004"], rcy: [22895, "Jerry Rice", "1985-2004"],
      rctd: [197, "Jerry Rice", "1985-2004"], sk: [200, "Bruce Smith", "1985-2003"],
      dint: [81, "Paul Krause", "1964-1979"], tk: [2059, "Ray Lewis", "1996-2012"] },
  };
  function statRecordsHTML() {
    const types = [["leaders", "Leaders"], ["game", "Game"], ["season", "Season"], ["career", "Career"]];
    const ty = hub.rtype || "leaders", k = hub.rstat || "py";
    const last = leagueHist[leagueHist.length - 1];
    let list;
    if (ty === "leaders") list = (last && last.leaders && last.leaders[k]) || [];
    else list = (statRec[ty] && statRec[ty][k]) || [];
    const label = STATS.find((x) => x[0] === k)[1];
    // game/season/career: the NFL record sits in the list where it ranks; your players who beat it go above it
    const nfl = ty !== "leaders" && NFL_REC[ty] && NFL_REC[ty][k];
    const rows = nfl ? [...list.slice(0, 10).map((e, i) => ({ ...e, r: i + 1 })), { nfl: true, v: nfl[0], n: nfl[1], d: nfl[2] }]
      .sort((a, b) => b.v - a.v || (a.nfl ? 1 : 0) - (b.nfl ? 1 : 0)) : [];
    const sub = (e) => ty === "game" ? `${e.y} · wk ${e.w} vs ${esc(short(e.o))}` : ty === "season" ? `${e.y}` : ty === "career" ? "career" : `${last ? last.year : ""}`;
    return `<h2 class="fr-h2">Player stats</h2>
      <div class="fr-seg fh-seg fh-seg4">${types.map(([x, l]) => `<button class="fr-segb${ty === x ? " on" : ""}" data-rtype="${x}">${l}</button>`).join("")}</div>
      <div class="fr-chips" role="group" aria-label="Stat">${STATS.map(([x, l]) => `<button class="fr-chip${x === k ? " on" : ""}" data-rstat="${x}">${l}</button>`).join("")}</div>
      <p class="fh-sub">${ty === "leaders" ? `${last ? last.year : ""} leaders` : ty === "game" ? "Most in a game" : ty === "season" ? "Most in a season" : "Most in a career"} · ${label}</p>
      ${nfl ? `<ol class="fh-statlist">${rows.map((e) => e.nfl
          ? `<li class="nfl"><span>NFL</span><b>${esc(e.n)}</b><em>${esc(e.d)}</em><strong>${e.v.toLocaleString()}</strong></li>`
          : `<li class="${e.t === me ? "me" : ""}${e.v >= nfl[0] ? " beat" : ""}" data-pid="${e.id}"><span>${e.r}</span><b>${esc(e.n)}</b><em>${e.v > nfl[0] ? "🏆 New NFL record · " : e.v === nfl[0] ? "Ties the NFL record · " : ""}${esc(short(e.t))} · ${sub(e)}</em><strong>${e.v.toLocaleString()}</strong></li>`).join("")}</ol>
          ${list.length ? "" : `<div class="fh-empty">${leagueHist.length || ty === "game" ? "Nobody in your franchise yet." : "Your franchise's stats start with the next season you play."}</div>`}
          <p class="fh-recnote">NFL = the real NFL record, regular season, through 2025.${k === "tk" ? " Tackles are unofficial, tracked since 1987." : ""}${ty === "career" ? " Careers here count games in your franchise." : ""}</p>`
        : list.length ? `<ol class="fh-statlist">${list.slice(0, 10).map((e, i) => `<li class="${e.t === me ? "me" : ""}" data-pid="${e.id}"><span>${i + 1}</span><b>${esc(e.n)}</b><em>${esc(short(e.t))} · ${sub(e)}</em><strong>${e.v.toLocaleString()}</strong></li>`).join("")}</ol>`
        : `<div class="fh-empty">${leagueHist.length ? "Nobody yet." : "Stats start with the next season you play."}</div>`}`;
  }
  function leagueRecords() {
    const seasons = leagueHist.slice();
    if (!seasons.length) return statRecordsHTML() + `<div class="fh-empty">Team records start after your first season in this franchise.</div>`;
    const last = seasons[seasons.length - 1];
    const titles = {};
    seasons.forEach((x) => { titles[x.champ] = (titles[x.champ] || 0) + 1; });
    const all = seasons.flatMap((x) => Object.entries(x.rec).map(([t, r]) => ({ t, y: x.year, w: r[0], l: r[1], pf: r[2], pa: r[3] })));
    const best = (f, lo) => all.slice().sort((a, b) => (lo ? f(a) - f(b) : f(b) - f(a)))[0];
    const recRow = (label, x, val) => `<li><span>${label}</span><b>${esc(short(x.t))} · ${x.y}</b><em>${val}</em></li>`;
    const stats = Object.entries(last.rec).map(([t, r]) => ({ t, w: r[0], l: r[1], pf: r[2], pa: r[3] }));
    const rank = (k, lo) => stats.slice().sort((a, b) => (lo ? a[k] - b[k] : b[k] - a[k])).map((x) => x.t);
    const off = rank("pf"), def = rank("pa", true);
    return statRecordsHTML() + `<h2 class="fr-h2">Champions</h2><ol class="fh-champs">${seasons.slice().reverse().map((x) => `<li class="${x.champ === me ? "me" : ""}"><span>${x.year}</span>${gm(x.champ, "happy", 26)}<b>${esc(short(x.champ))}</b><em>${x.runner ? `beat the ${esc(short(x.runner))}` : ""}</em></li>`).join("")}</ol>
      <h2 class="fr-h2">Titles</h2><ol class="fh-power">${Object.entries(titles).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<li class="${t === me ? "me" : ""}">${gm(t, "happy", 24)}<b>${esc(short(t))}</b><em>${n} 🏆</em></li>`).join("")}</ol>
      <h2 class="fr-h2">Team records · since ${seasons[0].year}</h2>
      <ol class="fh-recs">
        ${recRow("Best record", best((x) => x.w), `${best((x) => x.w).w}-${best((x) => x.w).l}`)}
        ${recRow("Most points", best((x) => x.pf), `${best((x) => x.pf).pf} pts`)}
        ${recRow("Best defense", best((x) => x.pa, true), `${best((x) => x.pa, true).pa} allowed`)}
        ${recRow("Best point differential", best((x) => x.pf - x.pa), `+${best((x) => x.pf - x.pa).pf - best((x) => x.pf - x.pa).pa}`)}
        ${recRow("Worst record", best((x) => x.w, true), `${best((x) => x.w, true).w}-${best((x) => x.w, true).l}`)}
      </ol>
      <h2 class="fr-h2">${last.year} team stats</h2>
      <div class="fh-tablewrap"><table class="fh-table fh-tstats"><thead><tr><th>Team</th><th class="num">W-L</th><th class="num">Pts</th><th class="num">Allowed</th><th class="num">Off</th><th class="num">Def</th></tr></thead><tbody>
        ${stats.sort((a, b) => b.w - a.w || (b.pf - b.pa) - (a.pf - a.pa)).map((x) => `<tr class="${x.t === me ? "mine" : ""}" data-lteam="${x.t}"><td class="nm">${esc(short(x.t))}</td><td class="num o">${x.w}-${x.l}</td><td class="num">${x.pf}</td><td class="num">${x.pa}</td><td class="num">#${off.indexOf(x.t) + 1}</td><td class="num">#${def.indexOf(x.t) + 1}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="in-note">Off and Def rank every team by points scored and points allowed.</p>`;
  }

  // ----- one place for every tap in the hub -----
  function bindHub() {
    app.querySelectorAll(".fh-tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    app.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const a = b.dataset.act;
      if (a.startsWith("tab:")) return setTab(a.slice(4));
      if (a === "offseason") return offseason();
      if (a === "rookies") return startRookieDraft();
      if (a === "play") {
        if (rosters[me].length > 22 + BENCH || holesMine()) return;
        updateReplacement();
        for (const t in rosters) if (t !== me) fillTeam(t);
        return startSeason();
      }
      if (a === "week") { playWeek(); if (seasonOver()) return endRegular(); return renderHub(true); }
      if (a === "simdl") return simWeeks(DEADLINE);
      if (a === "simall") return simWeeks(99);
    }));
    // league views
    app.querySelectorAll("[data-lview]").forEach((b) => b.addEventListener("click", () => { hub.league = b.dataset.lview; renderHub(); }));
    app.querySelectorAll("[data-lteam]").forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); hub.lteam = el.dataset.lteam; hub.league = "rosters"; hub.sel = null; hub.tab = "league"; hub.sort = null; renderHub(true); }));
    const lteam = $("fh-lteam");
    if (lteam) lteam.addEventListener("change", () => { hub.lteam = lteam.value; hub.sort = null; renderHub(); });
    app.querySelectorAll("[data-rtype]").forEach((b) => b.addEventListener("click", () => { hub.rtype = b.dataset.rtype; renderHub(); }));
    app.querySelectorAll("[data-rstat]").forEach((b) => b.addEventListener("click", () => { hub.rstat = b.dataset.rstat; renderHub(); }));
    app.querySelectorAll("[data-lpos]").forEach((b) => b.addEventListener("click", () => { hub.lpos = b.dataset.lpos; renderHub(); }));
    const bindPlist = () => {
      app.querySelectorAll("#fh-plist [data-lsort]").forEach((th) => th.addEventListener("click", () => {
        const k = th.dataset.lsort, asc = k === "name" || k === "team" || k === "slot";
        hub.lsort = hub.lsort.k === k ? { k, dir: -hub.lsort.dir } : { k, dir: asc ? 1 : -1 };
        $("fh-plist").innerHTML = playersTableHTML(); bindPlist();
      }));
      app.querySelectorAll("#fh-plist [data-pid]").forEach((el) => el.addEventListener("click", () => { hub.sel = Number(el.dataset.pid); renderHub(); }));
    };
    const lq = $("fh-lq");
    if (lq) {
      lq.addEventListener("input", () => { hub.lq = lq.value; $("fh-plist").innerHTML = playersTableHTML(); bindPlist(); });
      bindPlist();
    }
    const tf = $("fh-trade-for");
    if (tf) tf.addEventListener("click", () => {
      const t = tf.dataset.team, id = Number(tf.dataset.pid);
      tr = { t, give: new Set(), get: new Set([id]), giveK: new Set(), getK: new Set(), msg: "Now pick what you'd give, or tap Make it work." };
      hub.tradeSide = "give"; hub.sel = null; setTab("trades");
    });
    // team views
    app.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { hub.teamView = b.dataset.view; renderHub(); }));
    app.querySelectorAll("[data-side]").forEach((b) => { if (b.classList.contains("fr-segb")) b.addEventListener("click", () => { hub.side = b.dataset.side; renderHub(); }); });
    app.querySelectorAll("[data-sort]").forEach((th) => th.addEventListener("click", () => {
      const k = th.dataset.sort;
      hub.sort = hub.sort && hub.sort.k === k ? (hub.sort.dir === (k === "name" || k === "slot" ? 1 : -1) ? { k, dir: -hub.sort.dir } : null) : { k, dir: k === "name" || k === "slot" ? 1 : -1 };
      renderHub();
    }));
    app.querySelectorAll("[data-pid]").forEach((el) => { if (!el.id && !el.closest("#fh-plist")) el.addEventListener("click", () => { hub.sel = Number(el.dataset.pid); renderHub(); }); });
    const close = () => { hub.sel = null; renderHub(); };
    ["fh-close", "fh-close2"].forEach((id) => { const el = $(id); if (el) el.addEventListener("click", close); });
    const th = $("fh-trade-him");
    if (th) th.addEventListener("click", () => {
      const id = Number(th.dataset.pid);
      if (!tr) tradesTab();
      tr.give = new Set([id]); tr.msg = "Now pick what you want back.";
      hub.sel = null; setTab("trades");
    });
    const rel = $("fh-release");
    if (rel) rel.addEventListener("click", () => {
      const p = rosters[me].find((x) => x.id === Number(rel.dataset.pid));
      if (!p) return;
      if (rel.dataset.armed !== "1") { rel.dataset.armed = "1"; rel.textContent = "Tap again to release"; return; }
      if (LEAGUE) { hub.sel = null; return act({ k: "rel", p: p.id }, () => `${p.name} released.`); }
      letGo(me, p); pool.sort((a, c) => c.rating - a.rating);
      hub.sel = null; hub.msg = `${p.name} released.`; renderHub();
    });
    // signings
    app.querySelectorAll(".fr-resign").forEach((b) => b.addEventListener("click", () => { const p = rosters[me].find((x) => x.id === Number(b.dataset.id)); if (p && p.expiring && LEAGUE) act({ k: "rs", p: p.id }); else if (p && p.expiring) { resign(p); renderHub(); } }));
    app.querySelectorAll(".fr-walk").forEach((b) => b.addEventListener("click", () => { const p = rosters[me].find((x) => x.id === Number(b.dataset.id)); if (p && p.expiring && LEAGUE) act({ k: "lg", p: p.id }); else if (p && p.expiring) { letGo(me, p); pool.sort((a, c) => c.rating - a.rating); renderHub(); } }));
    app.querySelectorAll(".fr-sign").forEach((b) => b.addEventListener("click", () => { const p = pool.find((x) => x.id === Number(b.dataset.id)); if (p && LEAGUE) act({ k: "sg", p: p.id }, () => (rosters[me].some((x) => x.id === p.id) ? "" : `Somebody signed ${p.name} first.`)); else if (p && open[me][p.slot] && canAfford(me, p)) { sign(me, p); p.change = 0; renderHub(); } }));
    const auto = $("fr-autosign");
    if (auto) auto.addEventListener("click", () => {
      if (LEAGUE) return act({ k: "sa" });
      for (const s of ORDER.slice().sort((a, b) => POS_W[b] - POS_W[a])) while (open[me][s] > 0) {
        const p = pool.find((x) => x.slot === s && canAfford(me, x)) || pool.filter((x) => x.slot === s).sort((a, b) => price(a) - price(b))[0];
        if (!p) break; sign(me, p); p.change = 0;
      }
      renderHub();
    });
    app.querySelectorAll(".fr-offer[data-id]").forEach((b) => b.addEventListener("click", () => { const p = pool.find((x) => x.id === Number(b.dataset.id)), sal = Number(b.dataset.sal); if (p && canOffer(sal, p)) { myOffers()[p.id] = sal; if (LEAGUE) sendBids(); else renderHub(); } }));
    app.querySelectorAll(".fr-cancel").forEach((b) => b.addEventListener("click", () => { delete myOffers()[b.dataset.id]; if (LEAGUE) sendBids(); else renderHub(); }));
    app.querySelectorAll(".fr-fachip").forEach((b) => b.addEventListener("click", () => { faFilter = b.dataset.f; renderHub(); }));
    const endDay = $("fr-endday");
    if (endDay) endDay.addEventListener("click", () => { resolveFaDay(); });
    // trades
    bindOffersIn();
    if (hub.tab === "trades" && tr && $("fr-trade-team")) bindTradeBuilder();
    // home
    bindSettings(() => renderHub());
    const again = $("fr-again");
    if (again) again.addEventListener("click", newFranchise);              // your franchise stays saved, so no "are you sure"
    const loadH = $("fr-loadh");
    if (loadH) loadH.addEventListener("click", () => { showLoad(); window.scrollTo(0, 0); });
    const shareBtn = $("fr-share");
    if (shareBtn) shareBtn.addEventListener("click", () => share(season.sum.text, season.sum.record, season.sum.result, season.sum.mood));
  }

  // the trade builder, shown inside the Trades tab
  function tradeBuilderHTML() {
    const teams = Object.keys(rosters).filter((x) => x !== me).sort((a, b) => (NAME[a] || a).localeCompare(NAME[b] || b));
    if (LEAGUE) teams.sort((a, b) => !!ownerOf(b) - !!ownerOf(a));                       // friends first
    const m = tradeMath(), pal = LEAGUE ? ownerOf(tr.t) && uidOf(tr.t) : null;
    const anything = m.give.length + m.get.length + m.giveK.length + m.getK.length;
    const verdict = !anything ? "" : m.problem ? m.problem : pal ? `Send it and see what ${ownerOf(tr.t)} says.` : m.ok ? "They'd say yes 🤝" : m.ratio >= 0.9 ? "Close. Add a little more." : m.ratio >= 0.6 ? "They want a lot more." : "Not even close.";
    const meter = Math.max(0, Math.min(100, (m.ratio / 1.08) * 100));
    const mood = pal ? "neutral" : m.ok ? "happy" : m.ratio >= 0.9 ? "neutral" : anything ? "angry" : "neutral";
    const row = (p, side, sel) => `<li class="fr-row fr-trow${sel ? " sel" : ""}" data-tid="${p.id}" data-tside="${side}"><span class="fr-ovr${p.rating >= 90 ? " elite" : p.rating >= 80 ? " good" : ""}">${p.rating}</span><span class="fr-who"><b>${esc(p.name)}${rkTag(p)}</b><span>${pos(p.slot)} Age ${p.age} · ${potTag(p)}</span><span class="fr-money">${p.expiring ? "Contract up: can't be traded" : `${money(p.sal)} · ${yrs(p.yrs)}${p.rkBase ? " · rookie deal" : ""}`}</span></span><span class="fr-tick">${sel ? "✓" : "+"}</span></li>`;
    const krow = (k, side, sel) => `<li class="fr-row fr-trow fr-krow${sel ? " sel" : ""}" data-k="${k.id}" data-tside="${side}"><span class="fr-ovr fr-kicon">R${k.round}</span><span class="fr-who"><b>${pickLabel(k)} pick${pickFrom(k)}</b><span>${k.year === year ? "This year's rookie draft" : "Next year's draft"}</span></span><span class="fr-tick">${sel ? "✓" : "+"}</span></li>`;
    const list = (t, side, set) => rosters[t].slice().sort((a, b) => b.rating - a.rating).map((p) => row(p, side, set.has(p.id))).join("");
    const klist = (t, side, set) => picks.filter((k) => k.owner === t).sort((a, b) => a.year - b.year || a.round - b.round).map((k) => krow(k, side, set.has(k.id))).join("");
    const names = (ps, ks) => [...ps.map((p) => esc(p.name)), ...ks.map((k) => `${k.year} R${k.round} pick`)].join(", ") || "-";
    const side = hub.tradeSide || "get";
    return `
      <select class="fr-select" id="fr-trade-team" aria-label="Trade with">${teams.map((t) => `<option value="${t}"${t === tr.t ? " selected" : ""}>${esc(NAME[t] || t)}${LEAGUE && ownerOf(t) ? ` · ${esc(ownerOf(t))}` : ""}${settings.cap ? ` · ${money(capSpace(t))} cap space` : ""}</option>`).join("")}</select>
      <div class="fr-tradebox fh-tradebox">
        <div class="fh-tb-top">${HAS_GM ? GM.img(NAME[tr.t], mood, 52) : ""}<span class="fh-tb-say">${esc(tr.msg || verdict || "Tap players or picks to build a deal.")}</span></div>
        <div><span>You get</span><b>${names(m.get, m.getK)}</b></div>
        <div><span>You give</span><b>${names(m.give, m.giveK)}</b></div>
        ${pal ? "" : `<div class="fr-meter${m.ok ? " ok" : ""}"><i style="width:${meter.toFixed(0)}%"></i></div>`}
        ${settings.cap ? `<div class="fr-tradecap">Your cap space after: <b>${money(CAP - m.myPay)}</b></div>` : ""}
        <div class="bz-buttons">
          <button class="secondary" id="fr-tr-work"${pal ? " hidden" : ""}${anything && !m.ok ? "" : " disabled"}>Make it work</button>
          <button class="start" id="fr-tr-go"${anything ? "" : " disabled"}>${pal ? `Send to ${esc(ownerOf(tr.t))}` : "Propose trade"}</button>
        </div>
      </div>
      <div class="fr-seg fh-seg">${[["get", `Their side${m.get.length + m.getK.length ? ` (${m.get.length + m.getK.length})` : ""}`], ["give", `Your side${m.give.length + m.giveK.length ? ` (${m.give.length + m.giveK.length})` : ""}`]].map(([k, l]) => `<button class="fr-segb${side === k ? " on" : ""}" data-tsidebtn="${k}">${l}</button>`).join("")}</div>
      ${side === "get"
        ? `<ol class="fr-board">${list(tr.t, "get", tr.get)}</ol><h3 class="fr-round">Their draft picks</h3><ol class="fr-board">${klist(tr.t, "get", tr.getK) || `<li class="in-note">No picks left.</li>`}</ol>`
        : `<ol class="fr-board">${list(me, "give", tr.give)}</ol><h3 class="fr-round">Your draft picks</h3><ol class="fr-board">${klist(me, "give", tr.giveK) || `<li class="in-note">No picks left.</li>`}</ol>`}`;
  }
  function bindTradeBuilder() {
    $("fr-trade-team").addEventListener("change", (e) => { tr = { t: e.target.value, give: new Set(), get: new Set(), giveK: new Set(), getK: new Set(), msg: "" }; renderHub(); });
    app.querySelectorAll("[data-tsidebtn]").forEach((b) => b.addEventListener("click", () => { hub.tradeSide = b.dataset.tsidebtn; renderHub(); }));
    app.querySelectorAll(".fr-trow").forEach((li) => li.addEventListener("click", () => {
      const side = li.dataset.tside;
      if (li.dataset.k) { const set = side === "give" ? tr.giveK : tr.getK; if (set.has(li.dataset.k)) set.delete(li.dataset.k); else set.add(li.dataset.k); }
      else {
        const id = Number(li.dataset.tid), set = side === "give" ? tr.give : tr.get;
        const p = rosters[side === "give" ? me : tr.t].find((x) => x.id === id);
        if (!p || p.expiring) return;
        if (set.has(id)) set.delete(id); else set.add(id);
      }
      tr.msg = ""; renderHub();
    }));
    $("fr-tr-work").addEventListener("click", makeItWork);
    $("fr-tr-go").addEventListener("click", doTrade);
  }

  // ---------- 6. the rookie draft ----------
  // Made-up college prospects: invented names, real schools. 3 rounds, worst record first, every round.

  const RK_ROUNDS = 3, CLASS_SIZE = 160;
  const FIRST = ["Jalen", "Marcus", "Tyler", "Caleb", "Deshawn", "Brady", "Malik", "Trey", "Isaiah", "Cole", "Jordan", "Darius", "Nolan", "Xavier", "Quincy", "Elijah", "Bryce", "Damon", "Kendrick", "Luke", "Terrance", "Owen", "Jamarcus", "Devin", "Grant", "Rashad", "Carson", "Tobias", "Andre", "Miles", "Keon", "Brock", "Zion", "Reggie", "Hunter", "Dominic", "Cam", "Javion", "Wyatt", "Trevon", "Nate", "Elias", "Kobe", "Tre'Shaun", "Amari", "Gavin", "Jace", "Kellen", "Mason", "Bo", "Dante", "Roman", "Silas", "Tavion", "Corey", "Josiah", "Kai", "Landon", "Omar", "Ty"];
  const LAST = ["Whitfield", "Okafor", "Brannigan", "Castellano", "Pruitt", "Dawkins-Lee", "Marrow", "Fontaine", "Holloway", "Kessler", "Ambrose", "Vickers", "Oduya", "Strickland", "Pemberton", "Rourke", "Galloway", "Tillman", "Beaumont", "Okonjo", "Thibault", "Merriweather", "Calloway", "Lindqvist", "Bramble", "Ashby", "Rutledge", "Mbeki", "Hargrove", "Stanton", "Delacroix", "Yarbrough", "Quarles", "Winslow", "Fairbanks", "Abernathy", "Kincaid", "Lovell", "Mayfield-Ross", "Oyelaran", "Sutter", "Prescott-Hall", "Nwankwo", "Draper", "Haskins-Bell", "Coldwell", "Rainey", "Bellamy", "Tolliver", "Ingram-Wade", "Sorensen", "Lockhart", "Emeka", "Varner", "Gentry", "Halsey", "Burrell", "Achebe", "Crandall", "Wexford"];
  const SCHOOLS = ["Alabama", "Georgia", "Ohio State", "Michigan", "LSU", "Texas", "Oregon", "Clemson", "Penn State", "Notre Dame", "USC", "Florida State", "Miami", "Tennessee", "Oklahoma", "Texas A&M", "Ole Miss", "Auburn", "Washington", "Utah", "Iowa", "Wisconsin", "Florida", "Missouri", "Kansas State", "Arizona State", "Louisville", "Boise State", "TCU", "Duke", "Baylor", "Minnesota", "Colorado", "South Carolina", "Kentucky", "Iowa State", "SMU", "Toledo", "North Dakota State", "Jackson State"];
  const CLASS_MIX = { QB: 9, RB: 12, WR: 22, TE: 10, OT: 15, IOL: 17, EDGE: 16, IDL: 15, LB: 14, CB: 18, S: 12 };
  let nextId = 0;
  const pick1 = (a) => a[Math.floor(RNG() * a.length)];

  function makeClass() {
    const taken = new Set(D.players.map((x) => x[0]));
    for (const t in rosters) rosters[t].forEach((p) => taken.add(p.name));
    pool.forEach((p) => taken.add(p.name));
    const slots = [];
    for (const sl of ORDER) for (let i = 0; i < CLASS_MIX[sl]; i++) slots.push(sl);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    return slots.map((slot, i) => {
      let name; do name = `${pick1(FIRST)} ${pick1(LAST)}`; while (taken.has(name)); taken.add(name);
      const top = 1 - i / CLASS_SIZE;                     // the class is ordered best prospect first
      const rating = Math.max(45, Math.min(82, Math.round(50 + 28 * Math.pow(top, 1.8) + rnd(-3, 3))));
      const pot = Math.min(MAXR[slot], Math.round(rating + rnd(6, 22) * (0.6 + 0.6 * top)));
      const age = RNG() < 0.3 ? 21 : RNG() < 0.7 ? 22 : 23;
      return { id: nextId++, name, team: "Rookie", slot, rating, pot, age, school: pick1(SCHOOLS), line: "", sal: MIN_SAL, yrs: 4, change: 0, rookie: true };
    }).sort((a, b) => (b.rating + 0.4 * b.pot) - (a.rating + 0.4 * a.pot));
  }

  let rk = null;   // { order, pick, cls, picks }

  function newRookies() {
    rk = { order: offseasonInfo.worstFirst, pick: 0, cls: makeClass(), picks: [] };
    offseasonInfo.phase = "draft";
  }
  function startRookieDraft() {
    newRookies();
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
    if (t === me && !LEAGUE) offseasonInfo.rookies.push(p);
    rk.pick++;
  }
  function rkBest(t) {
    if (!rkRoom(t) || !rkCanAfford(t, rk.pick)) return null;             // no room or no money: pass
    let best = null, bv = -1e9;
    for (const p of rk.cls.slice(0, 40)) {
      const startNow = open[t][p.slot] > 0 || rosters[t].filter((x) => x.slot === p.slot).every((x) => x.rating < p.rating);
      const v = (1 + POS_W[p.slot]) / 2 * (p.rating - 55) + 0.5 * (p.pot - p.rating) + (startNow ? 8 : 0) + rnd(-3, 3);
      if (v > bv) { bv = v; best = p; }
    }
    return best;
  }
  function rkCpu(t) { const p = rkBest(t); if (p) rkTake(t, p); else rk.pick++; }
  function runRookiesToMe() {
    while (rk.pick < 32 * RK_ROUNDS && rkTeam(rk.pick) !== me) rkCpu(rkTeam(rk.pick));
    if (rk.pick >= 32 * RK_ROUNDS) return finishRookieDraft();
    saveGame("rookie");
    renderRookieDraft();
    app.scrollIntoView({ block: "start" });
  }
  function closeRookies() {
    // the rest of the class are undrafted free agents
    for (const p of rk.cls) { p.line = `${p.school} · undrafted`; p.ask = { sal: MIN_SAL, yrs: 2 }; pool.push(p); }
    rk.cls = [];
    pool.sort((a, b) => b.rating - a.rating);
    // computer teams over the roster limit cut their lowest-rated bench players
    for (const t in rosters) {
      if (held(t)) continue;
      while (rosters[t].length > 22 + BENCH) { const b = bench(t).sort((a, c) => a.rating - c.rating)[0]; if (!b) break; letGo(t, b); }
    }
    updateReplacement();
    offseasonInfo.phase = "fa";
    offseasonInfo.faDay = 1; offseasonInfo.offers = {}; offseasonInfo.faLog = null;
    // this year's picks are used up; next-next year's picks are added
    picks = picks.filter((k) => k.year !== year); addPickYear(year + 2); strRank = null;
    stage = "offseason";
  }
  function finishRookieDraft() {
    closeRookies();
    offseasonInfo.offersIn = genOffers();
    hub.tab = "home"; hub.sel = null; tr = null;
    renderHub(true);
  }

  let rkFilter = "All";
  function renderRookieDraft() {
    wideScreen(false);
    const n = rk.pick, round = Math.floor(n / 32) + 1;
    const myStarterAt = (sl) => rosters[me].filter((x) => x.slot === sl).sort((a, b) => b.rating - a.rating).slice(0, D.slots[sl]);
    const wouldStart = (p) => { const st = myStarterAt(p.slot); return st.length < D.slots[p.slot] || st[st.length - 1].rating < p.rating; };
    const list = rk.cls.filter((p) => rkFilter === "All" || p.slot === rkFilter).slice().sort(sortBy === "pot" ? (a, b) => b.pot - a.pot || b.rating - a.rating : (a, b) => b.rating - a.rating || b.pot - a.pot).slice(0, 40);
    const turn = LEAGUE ? rkTeam(n) : me, mineNow = turn === me && !(LEAGUE && ON.busy);
    const ok = mineNow && rkRoom(me) && rkCanAfford(me, n);
    const nextMine = (() => { for (let k = n + 1; k < 32 * RK_ROUNDS; k++) if (rkTeam(k) === me) return k + 1; return null; })();
    app.innerHTML = `
      <div class="fr-clock">
        <div class="fr-clock-text">
          <span class="fr-eyebrow">${year} ROOKIE DRAFT · ROUND ${round} · PICK ${n + 1}${rkOrig(n) !== me ? ` (FROM ${esc(short(rkOrig(n))).toUpperCase()})` : ""}</span>
          <b>${LEAGUE ? (turn === me ? "Your pick!" : esc(ownerOf(turn) || short(turn))) : esc(NAME[me])}</b>
          <span class="fr-quote">${esc(turn !== me ? `Picking for the ${short(turn)}.` : !rkRoom(me) ? "Roster's full. Release somebody after the draft, or pass." : `This pick costs ${money(rkPay(n))} this year, rising to ${money(rkHit(rkPay(n), 3))} by year 4.`)}</span>
        </div>
        ${LEAGUE ? `<b class="fr-timer" id="fr-timer"></b>` : HAS_GM ? `<div class="fr-clock-gm">${GM.img(NAME[me], "neutral", 84)}</div>` : ""}
      </div>
      ${capBar(me)}
      <div class="fr-chips" role="group" aria-label="Filter by position">
        ${["All", ...ORDER].map((sl) => `<button class="fr-chip${sl === rkFilter ? " on" : ""}" data-f="${sl}">${sl === "All" ? "" : `<b class="fr-dot" data-p="${sl}"></b>`}${sl}</button>`).join("")}
      </div>
      <div class="fr-sort" role="group" aria-label="Sort by">Sort: ${[["rating", "Rating"], ["pot", "Potential"]].map(([k, l]) => `<button class="fr-sortb${sortBy === k ? " on" : ""}" data-s="${k}">${l}</button>`).join("")}</div>
      <ol class="fr-board">${list.map((p) => `
        <li class="fr-row">
          <span class="fr-ovr${p.rating >= 80 ? " good" : ""}">${p.rating}</span>
          <span class="fr-who"${tapCard(p)}><b>${esc(p.name)}</b><span>${pos(p.slot)} ${esc(p.school)} · Age ${p.age} · ${potTag(p)}</span><span class="fr-why">${wouldStart(p) ? "Would start for you" : `Your ${p.slot}s: ${myStarterAt(p.slot).map((x) => x.rating).join(", ")}`}</span></span>
          ${ok ? `<button class="fr-draft" data-id="${p.id}">Draft</button>` : ""}
        </li>`).join("")}</ol>
      <div class="bz-buttons">
        <button class="secondary" id="rk-pass"${mineNow ? "" : " disabled"}>Pass on this pick</button>
        <button class="secondary" id="rk-auto">${LEAGUE ? `⚡ Auto-pick: ${myAuto() ? "On" : "Off"}` : "Auto-draft for me"}</button>
      </div>
      ${nextMine ? `<p class="in-note">Your next pick: #${nextMine}</p>` : ""}
      ${rk.picks.length ? `<h2 class="fr-h2">Picks so far</h2><ol class="fr-feed fr-allpicks">${rk.picks.slice(-12).reverse().map((x) => `<li class="${x.t === me ? "mine" : ""}">${gm(x.t, "neutral", 26)}<span><b>${x.n}. ${esc(short(x.t))}${who(x.t)}</b> ${pos(x.p.slot)} ${esc(x.p.name)} · <span class="fr-r">${x.p.rating}</span> (pot ${x.p.pot})</span></li>`).join("")}</ol>` : ""}`;
    app.querySelectorAll(".fr-chip").forEach((b) => b.addEventListener("click", () => { rkFilter = b.dataset.f; renderRookieDraft(); }));
    app.querySelectorAll(".fr-sortb").forEach((b) => b.addEventListener("click", () => { sortBy = b.dataset.s; renderRookieDraft(); }));
    app.querySelectorAll(".fr-draft").forEach((b) => b.addEventListener("click", () => {
      const p = rk.cls.find((x) => x.id === Number(b.dataset.id));
      if (LEAGUE) return p && ok && sendRk(p);
      if (p && rkTeam(rk.pick) === me && ok) { rkTake(me, p); runRookiesToMe(); }
    }));
    if (LEAGUE) { $("rk-pass").addEventListener("click", () => sendRk(null)); $("rk-auto").addEventListener("click", rkAuto); rkTick(); return; }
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
