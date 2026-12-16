/*
  College Career: create a high school recruit, pick a school from your offers, play up to four college seasons
  week by week, win awards (all the way to the Heisman), work the transfer portal, then declare for the NFL Draft
  and carry your player into the pro Career (career.html?from=college).

  Schools: games/schools.js (shared with The Process). Saved on this device (localStorage "bhg-college-save").
*/
(function () {
  "use strict";
  const app = document.getElementById("cc-app");
  if (!app || !window.CFB_SCHOOLS) return;
  const SCHOOLS = window.CFB_SCHOOLS;
  const RAW = (() => { try { return JSON.parse(document.getElementById("pr-data").textContent); } catch (e) { return {}; } })();
  // Story Mode (games/story.html, story.js sets window.BHG_STORY): Tyrese Omah's story on this engine, with its own saves
  const STORY = window.BHG_STORY || null;
  const SAVE = STORY ? "bhg-story-save" : "bhg-college-save", HANDOFF = "bhg-college-to-pro";

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const norm = (m, sd) => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pois = (m) => { m = Math.max(0, m); let k = 0, p = Math.exp(-m), s = p; const u = Math.random(); while (u > s && k < 20) { k++; p *= m / k; s += p; } return k; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const fmt = (n) => Math.round(n).toLocaleString();
  const stars = (n) => `<em class="pr-stars">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></em>`;
  const count = (k, l) => { try { window.BHG && BHG.countEvent(k, l); } catch (e) { /* ignore */ } };
  const buzz = (type) => { try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && (type ? C.Haptics.notification({ type }) : C.Haptics.impact({ style: "MEDIUM" })); } catch (e) { /* ignore */ } };
  const NAME = (t) => SCHOOLS[t][0], ABBR = (t) => SCHOOLS[t][1], CONF = (t) => SCHOOLS[t][2], PR = (t) => (C && C.pr ? C.pr[t] : SCHOOLS[t][3]);
  const badge = (t, big) => `<span class="pr-badge${big ? " big" : ""}" style="background:${SCHOOLS[t][4]}">${esc(ABBR(t))}</span>`;
  const YR = ["", "Freshman", "Sophomore", "Junior", "Senior"];
  const lastRS = () => { const L = C.me.seasons[C.me.seasons.length - 1]; return !!(L && L.rs); };
  const yrName = (m) => (m.rsUsed || (C && C.me === m && C.season && C.season.rs) ? "RS " : "") + YR[Math.min(4, m.yr)];

  // ---------- positions (same styles as the pro Career) ----------
  const POS = {
    QB: { name: "Quarterback", arch: [["pocket", "Pocket passer", "Accurate, few picks"], ["dual", "Dual threat", "Runs for yards and TDs"], ["gun", "Gunslinger", "Big arm, big plays, more picks"], ["fg", "Strong-arm field general", "Elite arm, elite football IQ", 1]] },
    RB: { name: "Running back", arch: [["power", "Power back", "Goal-line TDs"], ["speed", "Speed back", "Big runs"], ["receiving", "Receiving back", "Catches out of the backfield"], ["elusive", "Elusive back", "Breakaway runs, Barry Sanders style", 1]] },
    WR: { name: "Wide receiver", arch: [["deep", "Deep threat", "Big yards per catch"], ["route", "Route runner", "Lots of catches"], ["red", "Red zone target", "Touchdowns"]] },
    TE: { name: "Tight end", arch: [["receiving", "Receiving TE", "A big target"], ["block", "Blocking TE", "Coaches love him"], ["hybrid", "Hybrid", "Bit of both"]] },
    EDGE: { name: "Edge rusher", arch: [["speed", "Speed rusher", "Sacks"], ["power", "Power rusher", "Sacks and stops"], ["stand", "Stand-up rusher", "Sacks and coverage"]] },
    IDL: { name: "Defensive tackle", arch: [["pass", "Pass rusher", "Sacks from the middle"], ["nose", "Run stuffer", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] },
    LB: { name: "Linebacker", arch: [["tackle", "Tackling machine", "Tackles"], ["rush", "Blitzer", "Sacks"], ["cover", "Coverage LB", "Picks and pass breakups"]] },
    CB: { name: "Cornerback", arch: [["ballhawk", "Ballhawk", "Interceptions"], ["lockdown", "Lockdown", "Pass breakups"], ["physical", "Physical", "Tackles"]] },
    S: { name: "Safety", arch: [["ballhawk", "Ballhawk", "Interceptions"], ["box", "Box safety", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] },
  };
  // two-way players: your second position (Travis Hunter style). It plays about half the snaps and has its own 8 skills.
  const TWO = { WR: "CB", CB: "WR", RB: "LB", LB: "RB", TE: "EDGE", EDGE: "TE", QB: "S", S: "WR" };
  const SNAP2 = 0.5;
  const posLabel = (m) => m.pos + (m.pos2 ? "/" + m.pos2 : "");
  const side2 = (m) => ({ pos: m.pos2, arch: m.arch2 });
  const baseOf = (m) => BASE[m.pos] + (m.pos2 ? BASE[m.pos2] * SNAP2 : 0);
  const AWARD = { QB: "Davey O'Brien Award", RB: "Doak Walker Award", WR: "Biletnikoff Award", TE: "Mackey Award", LB: "Butkus Award", CB: "Thorpe Award", S: "Thorpe Award", EDGE: "Nagurski Trophy", IDL: "Nagurski Trophy" };
  const BASE = { QB: 24, RB: 19, WR: 17, TE: 11, EDGE: 9, IDL: 6.5, LB: 10.5, CB: 8, S: 9.5 };      // fantasy-style points a game from an All-American
  const START = { 5: 72, 4: 66, 3: 60, 2: 55 };

  // ---------- skills: the same system as the pro Career. Your style sets each skill's max and how much it counts ----------
  const SKILLS = {
    QB: ["Arm strength", "Accuracy", "Vision", "Speed", "Deep ball", "Pocket presence", "Throw on the run", "Acceleration"],
    RB: ["Speed", "Power", "Elusiveness", "Hands", "Vision", "Acceleration", "Ball security", "Pass blocking"],
    WR: ["Speed", "Hands", "Route running", "Release", "Acceleration", "Catch in traffic", "Jumping", "Run after catch"],
    TE: ["Hands", "Route running", "Blocking", "Strength", "Speed", "Catch in traffic", "Run after catch", "Acceleration"],
    EDGE: ["Speed", "Power", "Pass rush moves", "Tackling", "Acceleration", "Run stopping", "Pursuit", "Strength"],
    IDL: ["Power", "Pass rush moves", "Run stopping", "Acceleration", "Strength", "Block shedding", "Tackling", "Speed"],
    LB: ["Tackling", "Coverage", "Blitzing", "Speed", "Acceleration", "Play recognition", "Hit power", "Block shedding"],
    CB: ["Speed", "Man coverage", "Ball skills", "Press", "Acceleration", "Zone coverage", "Tackling", "Jumping"],
    S: ["Speed", "Man coverage", "Ball skills", "Tackling", "Zone coverage", "Hit power", "Play recognition", "Acceleration"]
  };
  const STYLE_SKILLS = {
    QB: { pocket: [1, 5, 2, 4, 0, 7, 6, 3], dual: [3, 6, 1, 2, 0, 4, 7, 5], gun: [0, 4, 2, 1, 7, 6, 5, 3], fg: [0, 2, 5, 1, 4, 6, 7, 3] },
    RB: { power: [1, 6, 4, 2, 0, 7, 5, 3], speed: [0, 5, 2, 4, 1, 3, 6, 7], receiving: [3, 2, 5, 0, 4, 6, 7, 1], elusive: [0, 5, 2, 3, 6, 4, 1, 7] },
    WR: { deep: [0, 4, 1, 6, 3, 2, 7, 5], route: [2, 1, 3, 4, 7, 5, 0, 6], red: [1, 5, 6, 3, 2, 0, 7, 4] },
    TE: { receiving: [0, 1, 5, 4, 6, 7, 3, 2], block: [2, 3, 0, 5, 1, 7, 6, 4], hybrid: [0, 2, 1, 3, 5, 4, 6, 7] },
    EDGE: { speed: [0, 4, 2, 6, 3, 1, 5, 7], power: [1, 7, 2, 5, 3, 0, 6, 4], stand: [0, 2, 6, 3, 4, 5, 1, 7] },
    IDL: { pass: [1, 3, 0, 5, 4, 7, 6, 2], nose: [2, 4, 0, 5, 6, 1, 3, 7], hybrid: [0, 1, 2, 5, 3, 4, 6, 7] },
    LB: { tackle: [0, 4, 5, 3, 6, 7, 1, 2], rush: [2, 3, 7, 0, 6, 4, 5, 1], cover: [1, 3, 5, 0, 4, 6, 2, 7] },
    CB: { ballhawk: [2, 1, 5, 0, 7, 4, 6, 3], lockdown: [1, 3, 0, 4, 5, 2, 7, 6], physical: [3, 1, 6, 0, 2, 4, 5, 7] },
    S: { ballhawk: [2, 1, 4, 0, 6, 7, 3, 5], box: [3, 5, 0, 7, 1, 6, 2, 4], hybrid: [1, 3, 2, 0, 4, 6, 7, 5] }
  };

  // Speed and Acceleration show first, then the rest by how much they matter at your position
  const SK_ORDER = { QB: [3, 7, 1, 0, 2, 5, 4, 6], RB: [0, 5, 2, 4, 1, 6, 3, 7], WR: [0, 4, 2, 1, 3, 5, 7, 6], TE: [4, 7, 0, 1, 2, 5, 3, 6],
    EDGE: [0, 4, 2, 1, 5, 3, 6, 7], IDL: [7, 3, 0, 1, 2, 5, 4, 6], LB: [3, 4, 0, 5, 1, 7, 2, 6], CB: [0, 4, 1, 5, 2, 3, 6, 7], S: [0, 7, 4, 6, 2, 3, 1, 5] };
  // [speed slot, acceleration slot, speed max, acceleration max, speed and acceleration vs your overall at the start]
  // corners and receivers are the fastest; backs and pass rushers are quicker than they are fast; big men top out lower
  const SPD = { QB: [3, 7, 88, 90, -5, -3], RB: [0, 5, 97, 99, 2, 5], WR: [0, 4, 99, 97, 5, 2], TE: [4, 7, 90, 88, -2, -3], EDGE: [0, 4, 92, 95, 0, 3],
    IDL: [7, 3, 80, 90, -8, 1], LB: [3, 4, 91, 93, 0, 1], CB: [0, 4, 99, 98, 5, 3], S: [0, 7, 96, 94, 2, 0] };
  function spdCaps(pos, cap) { const z = SPD[pos]; if (z) { cap[z[0]] = z[2]; cap[z[1]] = z[3]; } return cap; }
  // 8 skills per build. Skill points come in twice as fast as before, so you climb at the same pace.
  const ARCH_CAP = [99, 99, 97, 94, 92, 88, 85, 80], ARCH_W = [0.2, 0.17, 0.15, 0.13, 0.11, 0.09, 0.08, 0.07];
  const OFF8 = [7, 4, 2, 0, -2, -4, -7, -10];
  function skillPlan(m) {
    const order = (STYLE_SKILLS[m.pos] || {})[m.arch] || [0, 1, 2, 3, 4, 5, 6, 7], cap = Array(8).fill(99), w = Array(8).fill(0.125);
    order.forEach((sk, i) => { cap[sk] = ARCH_CAP[i]; w[sk] = ARCH_W[i]; });
    spdCaps(m.pos, cap);
    if (m.arch === "elusive") { cap[0] = 99; cap[5] = 99; cap[2] = 99; }   // elite speed, acceleration and elusiveness
    if (m.arch === "fg") { cap[0] = 99; cap[2] = 99; }                     // elite arm and football IQ
    return { cap, w, order };
  }
  const ovrOf = (sk, m) => { const P = skillPlan(m); return clamp(Math.round(sk.reduce((a, v, i) => a + P.w[i] * Math.min(99, v * 99 / P.cap[i]), 0)), 40, 99); };
  const skillCost = (v) => (v < 78 ? 1 : v < 86 ? 2 : v < 93 ? 3 : 4);
  function initSkills(m) {
    const { order, cap } = skillPlan(m), off = OFF8, target = m.rating;
    m.skills = Array(8).fill(0);
    order.forEach((sk, i) => { m.skills[sk] = clamp(m.rating + off[i], 40, cap[sk]); });
    const z = SPD[m.pos]; if (z) { m.skills[z[0]] = clamp(m.skills[z[0]] + z[4], 40, cap[z[0]]); m.skills[z[1]] = clamp(m.skills[z[1]] + z[5], 40, cap[z[1]]); }
    for (let k = 0; k < 6; k++) { const d = target - ovrOf(m.skills, m); if (!d) break; m.skills = m.skills.map((v, i) => clamp(v + d, 40, cap[i])); }
    m.sp = m.sp || 0; m.abil = m.abil || {};
    m.rating = ovrOf(m.skills, m);
  }
  // careers from before 8 skills: add the four new ones and keep your overall the same
  function grow8(m) {
    if (!m || !m.skills || m.skills.length >= 8) return;
    const { order, cap } = skillPlan(m), target = m.rating;
    for (let i = 4; i < 8; i++) m.skills[i] = clamp(target + OFF8[order.indexOf(i)], 40, cap[i]);
    for (let k = 0; k < 8; k++) { const d = target - ovrOf(m.skills, m); if (!d) break; m.skills = m.skills.map((v, i) => (i < 4 ? v : clamp(v + d, 40, cap[i]))); }
    m.rating = ovrOf(m.skills, m);
  }
  // how each skill moves your stats (per point above or below your overall)
  const SKILL_FX = {
    QB: [[["py", 0.006], ["ptd", 0.006]], [["cmp", 0.005], ["int", -0.025]], [["int", -0.018], ["ptd", 0.012]], [["ry", 0.012]], [["py", 0.006]], [["int", -0.015], ["cmp", 0.003]], [["ry", 0.006], ["py", 0.002]], [["ry", 0.006]]],
    RB: [[["ry", 0.008]], [["rtd", 0.025]], [["ry", 0.006]], [["rec", 0.035], ["rcy", 0.035]], [["ry", 0.006]], [["ry", 0.005]], [], []],
    WR: [[["rcy", 0.009]], [["rec", 0.012]], [["rec", 0.009], ["rcy", 0.006]], [["rcy", 0.005], ["rctd", 0.018]], [["rcy", 0.006]], [["rctd", 0.012], ["rec", 0.003]], [["rctd", 0.012]], [["rcy", 0.007]]],
    TE: [[["rec", 0.012]], [["rcy", 0.009]], [], [["rctd", 0.022]], [["rcy", 0.006]], [["rec", 0.005], ["rctd", 0.01]], [["rcy", 0.006]], [["rctd", 0.012]]],
    EDGE: [[["sck", 0.022]], [["sck", 0.01], ["tkl", 0.008]], [["sck", 0.022]], [["tkl", 0.016]], [["sck", 0.015]], [["tkl", 0.012]], [["tkl", 0.01]], [["sck", 0.008], ["tkl", 0.006]]],
    IDL: [[["tkl", 0.01], ["sck", 0.01]], [["sck", 0.022]], [["tkl", 0.02]], [["sck", 0.016]], [["tkl", 0.01]], [["tkl", 0.01], ["sck", 0.008]], [["tkl", 0.012]], [["tkl", 0.008]]],
    LB: [[["tkl", 0.016]], [["dint", 0.03], ["pbu", 0.02]], [["sck", 0.03]], [["tkl", 0.008]], [["tkl", 0.012]], [["dint", 0.02], ["pbu", 0.012]], [["tkl", 0.006]], [["tkl", 0.008]]],
    CB: [[["pbu", 0.01]], [["pbu", 0.022]], [["dint", 0.035]], [["tkl", 0.02], ["pbu", 0.008]], [["pbu", 0.008]], [["dint", 0.02], ["pbu", 0.01]], [["tkl", 0.015]], [["dint", 0.015]]],
    S: [[["tkl", 0.006], ["dint", 0.01]], [["pbu", 0.022]], [["dint", 0.035]], [["tkl", 0.016]], [["dint", 0.02], ["pbu", 0.01]], [["tkl", 0.008]], [["pbu", 0.012]], [["tkl", 0.01]]],
  };
  // abilities: two choices at 75, 82, 88 and 94 overall. [id, name, what it does]
  const AB_GROUP = { QB: "qb", RB: "rb", WR: "rec", TE: "rec", EDGE: "dl", IDL: "dl", LB: "lb", CB: "db", S: "db" };
  const ABIL = {
    qb: [[75, [["yds", "Deep Ball", "+12% passing yards"], ["scramble", "Scrambler", "+40% rushing yards"]]], [82, [["td", "Red Zone Maestro", "More touchdown passes"], ["secure", "Ball Security", "35% fewer interceptions"]]],
      [88, [["team", "Field General", "Your whole team plays better"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]], [94, [["unstop", "Heisman Moment", "+3 rating every game"], ["yds2", "Air Raid", "+15% passing yards every game"]]]],
    rb: [[75, [["yds", "Breakaway", "+12% rushing yards"], ["vol", "Workhorse", "More carries every game"]]], [82, [["td", "Goal Line Back", "More rushing touchdowns"], ["rec", "Pass Catcher", "+50% catches out of the backfield"]]],
      [88, [["team", "Team Captain", "Your whole team plays better"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]], [94, [["unstop", "Bell Cow", "+3 rating every game"], ["yds2", "Home Run Hitter", "+15% rushing yards every game"]]]],
    rec: [[75, [["yds", "Deep Threat", "+12% receiving yards"], ["vol", "Route Technician", "+15% catches"]]], [82, [["td", "Contested Catch", "More touchdown catches"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]],
      [88, [["vol2", "Alpha Receiver", "+8% catches and yards"], ["team", "Team Captain", "Your whole team plays better"]]], [94, [["unstop", "Target Hog", "+3 rating every game"], ["td2", "Jump Ball King", "A good shot at an extra TD every game"]]]],
    dl: [[75, [["sack", "Speed Rush", "More sacks"], ["tkl", "Run Stopper", "More tackles"]]], [82, [["ff", "Strip Sack", "More forced fumbles"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]],
      [88, [["wreck", "Relentless Motor", "More tackles and sacks"], ["team", "Team Captain", "Your whole team plays better"]]], [94, [["sack2", "Sack Master", "A good shot at an extra sack every game"], ["unstop", "Unstoppable", "+3 rating every game"]]]],
    lb: [[75, [["tkl", "Tackling Machine", "More tackles"], ["sack", "Blitzer", "More sacks"]]], [82, [["int", "Coverage Backer", "More interceptions and pass breakups"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]],
      [88, [["wreck", "Instincts", "More tackles, sacks and picks"], ["team", "Green Dot", "Your whole team plays better"]]], [94, [["tkl2", "Sideline to Sideline", "2 more tackles every game"], ["unstop", "Unstoppable", "+3 rating every game"]]]],
    db: [[75, [["pbu", "Shutdown", "More pass breakups"], ["int", "Ballhawk", "More interceptions"]]], [82, [["tkl", "Physical", "More tackles"], ["clutch", "Big Game", "+4 rating in title games, bowls and the playoff"]]],
      [88, [["cover", "Mirror Technique", "More pass breakups and picks"], ["team", "Team Captain", "Your whole team plays better"]]], [94, [["int2", "Ball Magnet", "A good shot at an extra INT every game"], ["unstop", "Unstoppable", "+3 rating every game"]]]],
  };
  const milestones = () => ABIL[AB_GROUP[C.me.pos]];
  const abInfo = (id) => { for (const [, o] of milestones()) for (const x of o) if (x[0] === id) return x; return [id, id, ""]; };
  const has = (id) => Object.values(C.me.abil || {}).includes(id);
  const pendingAb = () => milestones().find(([t]) => C.me.rating >= t && !C.me.abil[t]);
  function addXP(n) { const me = C.me; me.xp = (me.xp || 0) + n; let g = 0; while (me.xp >= 5) { me.xp -= 5; me.sp = (me.sp || 0) + 1; g++; } return g; }
  function upgrade2(i) {
    const me = C.me, c = skillCost(me.skills2[i]), P = skillPlan(side2(me));
    if ((me.sp || 0) < c || me.skills2[i] >= P.cap[i]) return;
    const before = me.rating2;
    me.sp -= c; me.skills2[i]++; me.rating2 = ovrOf(me.skills2, side2(me));
    if (me.rating2 > before) C.flash = `${me.pos2} rating up to ${me.rating2}!`;
  }
  // auto upgrade: spend every point where it raises the overall the most (on the side you're looking at)
  function autoUp(second) {
    const me = C.me, sm = second ? side2(me) : me, SK = second ? me.skills2 : me.skills, P = skillPlan(sm);
    const before = second ? me.rating2 : me.rating, was = starter(); let spent = 0;
    for (let k = 0; k < 500; k++) {
      let best = -1, val = 0;
      SK.forEach((v, i) => { const c = skillCost(v); if (v < P.cap[i] && c <= (me.sp || 0)) { const g = (P.w[i] * 99 / P.cap[i]) / c; if (g > val) { val = g; best = i; } } });
      if (best < 0) break;
      const c = skillCost(SK[best]); me.sp -= c; spent += c; SK[best]++;
    }
    const now = ovrOf(SK, sm);
    if (second) me.rating2 = now; else me.rating = now;
    const dc = C.season && C.season.dc;
    if (!second && dc && !dc.won && me.rating > dc.r && C.phase === "season") { dc.won = true; dc.meter = 100; }
    C.flash = spent ? `Auto upgrade: ${spent} point${spent > 1 ? "s" : ""} spent${now > before ? `, ${second ? me.pos2 + " " : ""}rating up to ${now}!` : "."}${!second && pendingAb() ? " New ability unlocked: pick it below." : ""}${!second && !was && starter() && C.phase === "season" ? " You're the starter now!" : ""}` : "No skill points to spend.";
  }
  function initTwoWay(m) {
    const o = { pos: m.pos2, arch: m.arch2 || POS[m.pos2].arch[0][0], rating: Math.max(40, m.rating - 5) };
    initSkills(o); m.arch2 = o.arch; m.skills2 = o.skills; m.rating2 = ovrOf(o.skills, o);
  }
  function upgrade(i) {
    const me = C.me, c = skillCost(me.skills[i]);
    if ((me.sp || 0) < c || me.skills[i] >= skillPlan(me).cap[i]) return;
    const was = starter(), before = me.rating;
    me.sp -= c; me.skills[i]++; me.rating = ovrOf(me.skills, me);
    const dc = C.season && C.season.dc;
    if (dc && !dc.won && me.rating > dc.r && C.phase === "season") { dc.won = true; dc.meter = 100; }
    if (me.rating > before) C.flash = `Rating up to ${me.rating}!${pendingAb() ? " New ability unlocked: pick it below." : ""}${!was && starter() && C.phase === "season" ? ` You passed ${dc ? dc.n : "the starter"} on the depth chart. You're the starter now!` : ""}`;
  }

  let C = null, ui = { f: null, menu: true, tab: "home", stv: "log" };
  const blank = () => ({ g: 0, att: 0, cmp: 0, py: 0, ptd: 0, int: 0, car: 0, ry: 0, rtd: 0, rec: 0, rcy: 0, rctd: 0, tkl: 0, sck: 0, dint: 0, pbu: 0, ff: 0 });
  const add = (a, b) => { for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; };
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(C)); } catch (e) { /* ignore */ } };
  const load = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE));
      if (!s || s.v !== 1) return null;
      if (s.me && !s.me.skills) { const keep = C; C = s; initSkills(s.me); C = keep; }       // saves from before skills
      return s;
    } catch (e) { return null; }
  };

  // ---------- the depth chart: who starts ----------
  const startLine = (t) => 58 + PR(t) * 4.5;                   // rating you need to start there
  const starter = () => (C && C.season && C.season.rs ? false : C && C.season && C.season.dc ? C.season.dc.won : C.me.school == null ? true : C.me.rating >= startLine(C.me.school));   // in high school you always start
  const dcGap = () => (C.season && C.season.dc ? C.season.dc.r - C.me.rating : 0);

  // ---------- offers ----------
  function makeOffers(st, transfer) {
    const want = transfer ? clamp(Math.round(2 + transfer * 2.2), 2, 5) : st;
    const all = SCHOOLS.map((s, i) => i).filter((t) => !C || t !== C.me.school);
    const pool = shuffle(all.filter((t) => Math.abs(PR(t) - want) <= 1));
    const out = pool.slice(0, 5);
    if (want >= 4) { const dream = shuffle(all.filter((t) => PR(t) === 5 && !out.includes(t)))[0]; if (dream != null) out[0] = dream; }
    return out.sort((a, b) => PR(b) - PR(a)).map((t) => ({ t, nil: Math.round((PR(t) * 18 + (transfer ? transfer * 40 : st * 12)) * rnd(0.7, 1.3)) * 1000 }));
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // =================== the league: all 68 schools play every week (like the pro Career's NFL) ===================
  const CONFS = ["SEC", "Big Ten", "ACC", "Big 12"];
  const POOL = (t) => (CONF(t) === "Independent" ? "ACC" : CONF(t));
  const NPC_SLOTS = ["QB", "RB", "WR", "WR", "TE", "EDGE", "IDL", "LB", "CB", "S"];
  function matching(list, ok) {
    for (let k = 0; k < 400; k++) {
      const l = shuffle(list.slice()), out = [];
      let fail = false;
      while (l.length) { const a = l.shift(), j = l.findIndex((b) => ok(a, b)); if (j < 0) { fail = true; break; } out.push([a, l.splice(j, 1)[0]]); }
      if (!fail) return out;
    }
    return null;
  }
  function makeSchedule() {
    const N = SCHOOLS.length, all = [...Array(N).keys()];
    for (let attempt = 0; attempt < 60; attempt++) {
      const played = new Set(), key = (a, b) => (a < b ? a + "-" + b : b + "-" + a), weeks = [];
      let bad = false;
      for (let w = 0; w < 12 && !bad; w++) {
        let games = [];
        if (w < 3) { const m = matching(all, (a, b) => POOL(a) !== POOL(b) && !played.has(key(a, b))); if (!m) { bad = true; break; } games = m; }
        else for (const c of CONFS) { const m = matching(all.filter((t) => POOL(t) === c), (a, b) => !played.has(key(a, b))); if (!m) { bad = true; break; } games.push(...m); }
        for (const [a, b] of games) played.add(key(a, b));
        weeks.push(games.map(([a, b]) => (Math.random() < 0.5 ? [a, b, null, null] : [b, a, null, null])));
      }
      if (!bad) return weeks;
    }
    throw new Error("schedule");
  }
  function makePlayers() {
    const out = [], idx = new Map(SCHOOLS.map((s, i) => [s[0], i]));
    const real = {};
    if (C.year === 2026 && RAW.players) for (const [n, p, school, rank, , , cr] of RAW.players.concat((RAW.roster || []).map(([n, p, s, r]) => [n, p, s, 0, "", 0, r]))) {
      const t = idx.get(school); if (t == null || !POS[p]) continue;
      (real[t + p] = real[t + p] || []).push({ n, r: cr || Math.round(91 - 19 * Math.min(rank - 1, 367) / 367), real: 1 });
    }
    SCHOOLS.forEach((s, t) => {
      const used = {};
      for (const p of NPC_SLOTS) {
        const list = (real[t + p] || []).sort((a, b) => b.r - a.r), k = used[p] || 0; used[p] = k + 1;
        const r0 = list[k];
        const r = r0 ? r0.r : Math.round(clamp(norm(58 + PR(t) * 4.2, 4.5) + (Math.random() < 0.04 ? 8 : 0) - (k > 0 ? 6 : 0), 52, 93));
        out.push({ n: r0 ? r0.n : `${pick(FIRST)} ${pick(LAST)}`, t, p, a: pick(POS[p].arch)[0], r, st: blank(), real: r0 ? 1 : 0 });
      }
    });
    return out;
  }
  const FIRST = ["Jalen", "Marcus", "Tyler", "Caleb", "Jordan", "Malik", "Trey", "DeShawn", "Brody", "Cole", "Isaiah", "Xavier", "Kendrick", "Cam", "Drew", "Elijah", "Jaylen", "Bryce", "Kyler", "Darius", "Andre", "Devin", "Mason", "Carter", "Ty", "Jace", "Micah", "Zion", "Nico", "Luke", "Garrett", "Kobe", "Amari", "Javon", "Dante", "Colby", "Keon", "Roman", "Tate", "Landon", "Josiah", "Chase", "Eli", "Grant", "Kai", "Lamar", "Nate"];
  const LAST = ["Johnson", "Williams", "Carter", "Brooks", "Mitchell", "Hayes", "Coleman", "Reed", "Bennett", "Holloway", "Pruitt", "McCoy", "Dawson", "Fields", "Grimes", "Jennings", "Kirkland", "Lockett", "Mosley", "Nash", "Pittman", "Rhodes", "Sutton", "Tatum", "Vance", "Whitfield", "Yates", "Barrow", "Crowder", "Dupree", "Ellison", "Gaines", "Harper", "Knox", "Langston", "Merritt", "Norwood", "Polk", "Ransom", "Stokes", "Underwood", "Wilder", "Bridges", "Cobb", "Darby", "Ferrell", "Hardin", "Ingram", "Kemp", "Lyons"];

  function newSeason(share) {
    const me = C.me, t = me.school;
    C.pr = C.pr || SCHOOLS.map((s) => s[3]);
    if (share) { C.lg = JSON.parse(JSON.stringify(share.lg)); C.pr = share.pr.slice(); }
    else C.lg = { tr: SCHOOLS.map((s, i) => 60 + PR(i) * 4 + norm(0, 2.5)), sched: makeSchedule(), rec: SCHOOLS.map(() => ({ w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0 })), pl: makePlayers(), post: null, heis: null };
    const games = C.lg.sched.map((wk, w) => { const g = wk.find(([a, h]) => a === t || h === t); return { wk: w, o: g[0] === t ? g[1] : g[0], home: g[1] === t, conf: w >= 3 && CONF(t) !== "Independent" && CONF(g[0] === t ? g[1] : g[0]) !== "Independent", res: null, line: null }; });
    const promised = C.promise === t || (STORY && !me.seasons.length);   // Story Mode: both boys start their first college season
    if (promised) C.lg.pl.filter((p) => p.t === t && p.p === me.pos && !p.real).forEach((p, k) => { p.r = Math.min(p.r, me.rating - 2 - k * 2); });
    C.promise = null;
    C.season = { year: C.year, games, wk: 0, w: 0, l: 0, sea: blank(), post: [], postStep: null, confW: false, champ: false, buff: {}, hb: 0, hr: 0 };
    // the depth chart: the guy you have to beat out at your position
    const ahead = C.lg.pl.filter((p) => p.t === t && p.p === me.pos).sort((a, b) => b.r - a.r)[0];
    if (ahead) C.season.dc = { n: ahead.n, r: ahead.r, won: promised || me.rating >= ahead.r, meter: promised ? 100 : 0 };
    C.phase = "season"; C.last = null;
  }
  function teamRating() {
    const me = C.me, t = me.school, base = C.lg ? C.lg.tr[t] : 60 + PR(t) * 4;
    const vs = C.season && C.season.dc ? C.season.dc.r : startLine(t);
    return base + (starter() ? (me.rating - vs) * (me.pos === "QB" ? 0.45 : 0.18) + (me.pos === "QB" ? 1.5 : 0.5) + (has("team") ? 1.6 : 0) : 0);
  }
  // Story Mode in college: the other boy lifts his team too (same school or not)
  const inCol = (X) => X && X.me && X.me.school != null && X.season && (X.phase === "season" || X.phase === "post");
  function boostOf(X) { const keep = C; C = X; const r = teamRating() - C.lg.tr[C.me.school]; C = keep; return r; }
  const teamR = (t) => { const o = duo(), b = inCol(o) && o.me.school === t && o.season.year === C.season.year ? boostOf(o) : 0; return (t === C.me.school ? teamRating() : C.lg.tr[t]) + b; };
  // one league for both boys: every score the first boy's week makes is replayed for the other (keyed by stage and matchup)
  let SREC = null, SREP = null;
  // Story Mode, the boys' first college season: they start, and it ends with Virginia Tech vs UVA for the national title
  const firstCol = () => !!(STORY && C && C.me.school != null && !C.me.seasons.length);
  const vaTeams = () => [SCHOOLS.findIndex((x) => x[0] === "Virginia Tech"), SCHOOLS.findIndex((x) => x[0] === "Virginia")];
  const sKey = (a, h) => `${C.phase === "season" ? "w" + C.season.wk : "p" + (C.lg.post ? C.lg.post.step + C.lg.post.round : "")}|${a}|${h}`;
  function simScore(a, h, neutral) {
    if (SREP && SREP.has(sKey(a, h))) return SREP.get(sKey(a, h)).slice();
    let r = simScore0(a, h, neutral);
    if (firstCol()) { const V = vaTeams(), fa = V.includes(a), fh = V.includes(h); if (fa !== fh && (fa ? r[0] < r[1] : r[1] < r[0])) r = [r[1], r[0]]; }   // Tech and UVA beat everyone else
    if (SREC) { SREC.set(sKey(a, h), r.slice()); SREC.set(sKey(h, a), [r[1], r[0]]); }   // neutral sites: either team order finds it
    return r;
  }
  function simScore0(a, h, neutral) {
    const A = teamR(a), H = teamR(h), e = neutral ? 0 : 1.5;
    let sa = Math.max(0, Math.round(norm(27 + (A - H) * 0.65 - e, 8.5))), sh = Math.max(0, Math.round(norm(27 + (H - A) * 0.65 + e, 8.5)));
    const snap = (x) => (x === 1 ? 0 : x === 4 || x === 5 ? 3 : x); sa = snap(sa); sh = snap(sh);
    if (sa === sh) { if (Math.random() < 0.5 + (A - H) * 0.02) sa += pick([3, 7]); else sh += pick([3, 7]); }
    return [sa, sh];
  }
  function record(a, h, sa, sh, conf) {
    const R = C.lg.rec, aw = sa > sh;
    R[a].pf += sa; R[a].pa += sh; R[h].pf += sh; R[h].pa += sa;
    R[aw ? a : h].w++; R[aw ? h : a].l++;
    if (conf) { R[aw ? a : h].cw++; R[aw ? h : a].cl++; }
  }
  // the stars on every other team put up numbers too (leaders and the Heisman race)
  function npcGame(t, won) {
    const me = C.me, mineSits = t === me.school && starter(), o = duo();
    const oSits = inCol(o) && o.me.school === t && !o.season.rs && (o.season.dc ? o.season.dc.won : true);
    let skipped = false, oSkipped = false; const seenWR = {};
    for (const p of C.lg.pl) {
      if (p.t !== t) continue;
      if (mineSits && p.p === me.pos && !skipped && (!C.season.dc || p.n === C.season.dc.n)) { skipped = true; continue; }
      if (oSits && p.p === o.me.pos && !oSkipped && (!o.season.dc || p.n === o.season.dc.n)) { oSkipped = true; continue; }
      if (Math.random() < 0.06) continue;
      const L = baseLine(p.p, p.a, p.r, true, won);
      if (p.p === "WR" && seenWR[t]) { L.rec = Math.round(L.rec * 0.7); L.rcy = Math.round(L.rcy * 0.7); L.rctd = Math.round(L.rctd * 0.7); }
      if (p.p === "WR") seenWR[t] = 1;
      add(p.st, L);
    }
  }
  // your game
  function playGame(g, isPost) {
    const me = C.me;
    let us, them;
    if (g.home) { const r = simScore(g.o, me.school, !!g.neutral); us = r[1]; them = r[0]; }
    else { const r = simScore(me.school, g.o, !!g.neutral); us = r[0]; them = r[1]; }
    const s = C.season, st = starter(), won = us > them, B = s.buff || (s.buff = {});
    if (s.rs) {   // redshirting: you practice all week, but you don't play
      g.res = [us, them]; g.line = blank(); g.st = false; g.rs = true; g.gr = null;
      if (won) s.w++; else s.l++;
      g.sp = addXP(9 * (B.xp ? 1.3 : 1));
      buzz(won ? "SUCCESS" : null);
      return won;
    }
    const line = statLine(st, won, { post: isPost, fresh: B.fresh > 0 });
    if (B.fresh > 0) B.fresh--;
    g.res = [us, them]; g.line = line; g.st = st;
    const gr = gradeOf(line); g.gr = st ? gr.g : null;
    add(s.sea, line);
    if (won) s.w++; else s.l++;
    g.sp = addXP(((st ? 7 : 4) + Math.min(2.2, gr.x) * 6 + (won ? 2 : 0)) * 1.15 * (B.xp ? 1.3 : 1));
    me.hype = clamp((me.hype || 0) + (gr.x - 0.6) * 4 + (won ? 1 : -0.5) + (g.gameday ? (won ? 4 : -2) : 0), 0, 100);
    // Gameday: the whole country is watching
    if (g.gameday) {
      s.hb = (s.hb || 0) + (points(line, me.pos) * HW[me.pos] + (me.pos2 ? points(line, me.pos2) * HW[me.pos2] : 0)) * 0.45;
      if (won) { me.sp = (me.sp || 0) + 4; g.sp += 4; me.cash = (me.cash || 0) + 10000; g.gdWin = 1; }
    }
    // the depth chart battle: every week you push the guy ahead of you
    const dc = s.dc;
    if (dc && !dc.won && !isPost) {
      dc.meter = clamp(dc.meter + clamp(10 + (me.rating - dc.r) * 3 + (gr.x - 0.5) * 14, 3, 35), 0, 100);
      if (dc.meter >= 100 || me.rating > dc.r) { dc.won = true; C.flash = `🔥 You beat out ${dc.n} for the starting job! You start next week.`; }
    }
    buzz(won ? "SUCCESS" : null);
    return won;
  }
  function gradeOf(L) {
    const x = ptsMe(L) / (baseOf(C.me) * 0.8);
    return { x, g: x >= 2.1 ? "A+" : x >= 1.6 ? "A" : x >= 1.3 ? "B+" : x >= 1.05 ? "B" : x >= 0.8 ? "C+" : x >= 0.55 ? "C" : x >= 0.3 ? "D" : "F" };
  }
  function playWeek() {
    const s = C.season, lg = C.lg, wk = s.wk, mine = s.games[wk], me = C.me.school;
    for (const g of lg.sched[wk]) {
      const conf = wk >= 3 && CONF(g[0]) !== "Independent" && CONF(g[1]) !== "Independent";
      if (g[0] === me || g[1] === me) {
        mine.gameday = isGameday(mine);
        playGame(mine, false);
        const [us, them] = mine.res; g[2] = g[0] === me ? us : them; g[3] = g[0] === me ? them : us;
      } else { const r = simScore(g[0], g[1]); g[2] = r[0]; g[3] = r[1]; }
      record(g[0], g[1], g[2], g[3], conf);
      npcGame(g[0], g[2] > g[3]); npcGame(g[1], g[3] > g[2]);
    }
    s.wk++;
    C.last = mine;
    // Heisman campaign: where you moved this week
    const H = heismanRace(), hi = H.findIndex((r) => r.me) + 1;
    s.hrPrev = s.hr || 0; s.hr = hi;
    if (s.wk >= 12) startPost();
  }

  // ---------- Story Mode: both boys in college, one league ----------
  const colSync = () => { const o = duo(); return !!(inCol(C) && inCol(o) && o.season.year === C.season.year && o.phase === C.phase && o.season.wk === C.season.wk && JSON.stringify(o.lg.post && [o.lg.post.step, o.lg.post.round]) === JSON.stringify(C.lg.post && [C.lg.post.step, C.lg.post.round])); };
  function heisMe(X) { for (const x of (X.lg.heis || [])) x.me = x.n === X.me.name; }
  function duoCol(step) {
    if (!colSync()) return step();
    const before = JSON.stringify(C.lg), wasCcg = C.lg.post && C.lg.post.step === "ccg";
    const rec = new Map(); SREC = rec;
    try { step(); } finally { SREC = null; }
    swapDuo();
    try { C.lg = JSON.parse(before); SREP = rec; step(); }
    finally { SREP = null; C.lg = JSON.parse(JSON.stringify(C.duo.other.lg)); swapDuo(); }   // same league numbers for both, and never left swapped
    if (wasCcg) {                                                   // the Heisman finalists, with both boys' final numbers
      const race = heismanRace(), o = duo();
      C.lg.heis = race.slice(0, 4).map((r) => ({ n: r.n, t: r.t, p: r.p }));
      o.lg.heis = JSON.parse(JSON.stringify(C.lg.heis));
      for (const X of [C, o]) { heisMe(X); X.ceremony = X.lg.heis.some((x) => x.me) ? "invite" : null; }
    } else heisMe(duo());
  }
  function aliveOf(X) {
    const keep = C; C = X;
    const P = C.lg.post, m = C.me.school;
    const r = C.phase === "post" && P && (P.step === "ccg" || myPostGame() || (P.step === "playoff" && P.seeds.includes(m) && !P.rounds.some((r) => r.some((x) => (x[0] === m && x[2] < x[3]) || (x[1] === m && x[3] < x[2])))));
    C = keep; return !!r;
  }
  function startNext(share) { if (!lastRS()) C.me.yr++; C.year++; newSeason(share); C.last = null; }

  // ---------- rankings, standings, the Heisman race ----------
  function power(t) {
    const r = C.lg.rec[t], g = r.w + r.l, R = C.lg.tr[t];
    const margin = g ? (r.pf - r.pa) / g : 0;
    return r.w * 9 - r.l * 13 + (R - 72) * (g ? 0.9 : 2) + clamp(margin, -25, 25) * 0.12 + (PR(t) - 3) * (g ? 0.4 : 1.5);
  }
  const topTeams = (n) => SCHOOLS.map((s, i) => [i, power(i)]).sort((a, b) => b[1] - a[1]).slice(0, n || SCHOOLS.length).map((x) => x[0]);
  const rankOf = (t) => { const r = topTeams(25).indexOf(t); return r < 0 ? 0 : r + 1; };
  const rk = (t) => { const r = rankOf(t); return r ? `#${r} ` : ""; };
  function confTable(c) {
    const R = C.lg.rec;
    return SCHOOLS.map((s, i) => i).filter((t) => CONF(t) === c).sort((a, b) => (R[b].cw - R[b].cl) - (R[a].cw - R[a].cl) || (R[b].w - R[b].l) - (R[a].w - R[a].l) || power(b) - power(a));
  }
  const HW = { QB: 1.15, RB: 1.05, WR: 0.92, TE: 1, EDGE: 1.5, IDL: 1.8, LB: 1.3, CB: 1.5, S: 1.3 };
  // Gameday: both teams in the top 12 (or a top-5 team visiting), from week 3 on
  function isGameday(g) {
    if (!g || g.kind) return false;
    const a = rankOf(C.me.school), b = rankOf(g.o);
    return C.season.wk >= 2 && a && b && ((a <= 12 && b <= 12) || (Math.min(a, b) <= 5 && Math.max(a, b) <= 18));
  }
  function spread(g) {
    const d = (teamRating() - C.lg.tr[g.o]) * 0.9 + (g.neutral ? 0 : g.home ? 2.5 : -2.5), x = Math.round(Math.abs(d) * 2) / 2;
    return x < 1 ? "Pick'em" : d > 0 ? `${ABBR(C.me.school)} -${x}` : `${ABBR(g.o)} -${x}`;
  }
  function heismanRace() {
    const R = C.lg.rec, me = C.me;
    const score = (st, p, t) => points(st, p) * HW[p] + R[t].w * 13;
    const rows = C.lg.pl.filter((p) => p.st.g).map((p) => ({ n: p.n, t: p.t, p: p.p, v: score(p.st, p.p, p.t), st: p.st }));
    if (C.season.sea.g) rows.push({ n: me.name, t: me.school, p: me.pos, v: (score(C.season.sea, me.pos, me.school) + (C.season.hb || 0)) * (C.season.buff && C.season.buff.hype ? 1.12 : 1), st: C.season.sea, me: true });
    const o = duo(), os = o && o.season;
    if (inCol(o) && os.year === C.season.year && os.sea.g) rows.push({ n: o.me.name, t: o.me.school, p: o.me.pos, v: (score(os.sea, o.me.pos, o.me.school) + (os.hb || 0)) * (os.buff && os.buff.hype ? 1.12 : 1), st: os.sea });
    return rows.sort((a, b) => b.v - a.v);
  }
  const KEY = { QB: ["py", "ptd", "int", "ry"], RB: ["ry", "rtd", "rec", "rcy"], WR: ["rcy", "rec", "rctd"], TE: ["rcy", "rec", "rctd"], EDGE: ["sck", "tkl", "ff"], IDL: ["sck", "tkl", "ff"], LB: ["tkl", "sck", "dint", "pbu"], CB: ["dint", "pbu", "tkl"], S: ["tkl", "dint", "pbu"] };
  const STAT = { py: "Passing yards", ptd: "Passing TDs", int: "Interceptions", ry: "Rushing yards", rtd: "Rushing TDs", rec: "Catches", rcy: "Receiving yards", rctd: "Receiving TDs", tkl: "Tackles", sck: "Sacks", dint: "Interceptions", pbu: "Pass breakups", ff: "Forced fumbles" };
  function leaders(k) {
    const me = C.me, rows = C.lg.pl.map((p) => ({ n: p.n, t: p.t, p: p.p, v: p.st[k] || 0 }));
    rows.push({ n: me.name, t: me.school, p: me.pos, v: C.season.sea[k] || 0, me: true });
    const o = duo();
    // the other boy stays on the list all year (offseason too), as long as it's the same season
    if (o && o.me && o.me.school != null && o.season && o.season.sea && o.season.year === C.season.year) rows.push({ n: o.me.name, t: o.me.school, p: o.me.pos, v: o.season.sea[k] || 0, duo: true });
    return rows.sort((a, b) => b.v - a.v);
  }
  function heisLine(st, p) {
    if (p === "QB") return `${fmt(st.py)} yds · ${st.ptd} TD${st.ry > 200 ? ` · ${fmt(st.ry)} rush` : ""}`;
    if (p === "RB") return `${fmt(st.ry)} rush yds · ${st.rtd + st.rctd} TD`;
    if (p === "WR" || p === "TE") return `${st.rec} rec · ${fmt(st.rcy)} yds · ${st.rctd} TD`;
    return `${st.tkl} tkl · ${st.sck} sacks · ${st.dint} INT`;
  }

  // ---------- postseason: title games, the Heisman, the 12-team playoff, bowls ----------
  const ROUNDS = ["Playoff first round", "Playoff quarterfinal", "Playoff semifinal", "National Championship"];
  function startPost() {
    C.lg.post = { step: "ccg", ccg: CONFS.map((c) => { const t = confTable(c); return [t[0], t[1], c]; }), champs: [], seeds: null, rounds: [], round: 0, champ: null };
    C.phase = "post";
    const mine = C.lg.post.ccg.find(([a, b]) => a === C.me.school || b === C.me.school);
    C.season.next = mine ? { kind: `${mine[2]} Championship`, o: mine[0] === C.me.school ? mine[1] : mine[0], neutral: true, res: null } : null;
  }
  function myPostGame() { return C.season.next && !C.season.next.res ? C.season.next : null; }
  // plays the next postseason step for everyone (your game included)
  function advancePost() {
    const P = C.lg.post, s = C.season, me = C.me.school;
    if (P.step === "ccg") {
      P.ccgRes = [];
      for (const [a, b, c] of P.ccg) {
        let sa, sb;
        if (a === me || b === me) { const g = s.next; playGame(g, true); s.post.push(g); [sa, sb] = a === me ? g.res : [g.res[1], g.res[0]]; s.confW = a === me ? sa > sb : sb > sa; C.last = g; }
        else [sa, sb] = simScore(a, b, true);
        record(a, b, sa, sb, false); npcGame(a, sa > sb); npcGame(b, sb > sa);
        P.ccgRes.push([a, b, sa, sb, c]); P.champs.push(sa > sb ? a : b);
      }
      // the Heisman goes to the race leader after championship weekend
      const race = heismanRace(); C.lg.heis = race.slice(0, 4).map((r) => ({ n: r.n, t: r.t, p: r.p, me: !!r.me }));
      if (C.lg.heis.some((x) => x.me)) C.ceremony = "invite";
      // the field: 4 conference champions + 8 at-large, seeded by the ranking
      const order = topTeams(), field = new Set(P.champs);
      for (const t of order) { if (field.size >= 12) break; field.add(t); }
      P.seeds = order.filter((t) => field.has(t)).slice(0, 12);
      if (firstCol()) { const two = vaTeams().sort((x, y) => power(y) - power(x)); P.seeds = two.concat(P.seeds.filter((t) => !two.includes(t))).slice(0, 12); }   // the 1 and 2 seeds: opposite halves, so they meet in the final
      P.step = "playoff";
      const seed = P.seeds.indexOf(me);
      if (seed >= 0) C.flash = seed < 4 ? `🎉 You're in the playoff as the #${seed + 1} seed with a first-round bye!` : `🎉 You're in the 12-team playoff as the #${seed + 1} seed!`;
      else if (s.w >= 6) { const near = topTeams().filter((t) => t !== me && !P.seeds.includes(t) && C.lg.rec[t].w >= 6).sort((a, b) => Math.abs(power(a) - power(me)) - Math.abs(power(b) - power(me)))[0]; s.bowl = { kind: ["Citrus Bowl", "Gator Bowl", "Alamo Bowl", "Holiday Bowl", "Music City Bowl", "Las Vegas Bowl", "Pop-Tarts Bowl", "Liberty Bowl", "Sun Bowl"][(me * 7 + C.year) % 9], o: near, neutral: true, res: null }; }
      setNext();
      return;
    }
    if (P.step === "playoff") {
      if (s.bowl && !s.bowl.res) { playGame(s.bowl, true); s.post.push(s.bowl); C.last = s.bowl; }
      const games = roundGames(), out = [];
      for (const [a, h, neutral] of games) {
        let sa, sh;
        if (a === me || h === me) { const g = s.next; playGame(g, true); s.post.push(g); C.last = g; [sa, sh] = a === me ? g.res : [g.res[1], g.res[0]]; }
        else [sa, sh] = simScore(a, h, neutral);
        record(a, h, sa, sh, false); npcGame(a, sa > sh); npcGame(h, sh > sa);
        out.push([a, h, sa, sh]);
      }
      P.rounds.push(out); P.round++;
      if (P.round === 4) { const g = out[0]; P.champ = g[2] > g[3] ? g[0] : g[1]; P.step = "done"; s.champ = P.champ === me; }
      setNext();
    }
  }
  function roundGames() {
    const P = C.lg.post, s = P.seeds;
    if (P.round === 0) return [[s[11], s[4], false], [s[10], s[5], false], [s[9], s[6], false], [s[8], s[7], false]];
    const prev = P.rounds[P.round - 1].map((g) => (g[2] > g[3] ? g[0] : g[1]));
    if (P.round === 1) return [[prev[3], s[0], true], [prev[2], s[1], true], [prev[1], s[2], true], [prev[0], s[3], true]];
    if (P.round === 2) return [[prev[0], prev[3], true], [prev[1], prev[2], true]];
    return [[prev[0], prev[1], true]];
  }
  function setNext() {
    const P = C.lg.post, s = C.season, me = C.me.school;
    s.next = null;
    if (P.step !== "playoff") return;
    const g = roundGames().find(([a, h]) => a === me || h === me);
    if (g) s.next = { kind: ROUNDS[P.round], o: g[0] === me ? g[1] : g[0], home: g[1] === me && !g[2], neutral: g[2], res: null };
    else if (s.bowl && !s.bowl.res) s.next = s.bowl;
  }
  const seasonDone = () => C.phase === "post" && !myPostGame();
  function finishPost() { while (C.lg.post && C.lg.post.step !== "done") advancePost(); }

  function baseLine(pos, a, R, st, big) {
    const f = clamp(0.7 + (R - 65) * 0.025, 0.55, 1.5) * (st ? 1 : 0.22) * (big ? 1.08 : 1);
    const L = blank(); L.g = 1;
    switch (pos) {
      case "QB": {
        if (!st) { L.att = ri(0, 6); L.cmp = Math.round(L.att * 0.6); L.py = L.cmp * ri(7, 11); L.ptd = Math.random() < 0.15 ? 1 : 0; break; }
        L.att = Math.max(14, Math.round(norm(31, 5)));
        L.cmp = Math.round(L.att * clamp(0.56 + (R - 65) * 0.006 + (a === "pocket" ? 0.03 : a === "fg" ? 0.02 : 0) + rnd(-0.07, 0.07), 0.42, 0.82));
        L.py = Math.round(L.cmp * Math.max(6, norm(11.4 + (R - 70) * 0.08 + (a === "gun" || a === "fg" ? 1 : 0), 1.6)));
        L.ptd = pois(1.5 * f + (a === "gun" ? 0.3 : a === "fg" ? 0.3 : 0)); L.int = pois(a === "gun" ? 0.85 : a === "pocket" ? 0.45 : a === "fg" ? 0.5 : 0.6);
        L.car = a === "dual" ? ri(7, 13) : ri(1, 5); L.ry = Math.round(L.car * norm(a === "dual" ? 5.6 * f : 1.5, 2)); L.rtd = pois(a === "dual" ? 0.6 : 0.08);
        break;
      }
      case "RB":
        L.car = Math.round(Math.max(2, norm(18, 4)) * (st ? 1 : 0.3)); L.ry = Math.round(L.car * norm(4.6 + (f - 1) * 2.4 + (a === "speed" ? 0.45 : a === "elusive" ? 0.7 : 0), a === "elusive" ? 1.9 : 1.4));
        L.rtd = pois(1.05 * f + (a === "power" ? 0.35 : a === "elusive" ? -0.1 : 0)); L.rec = pois((1.8 + (a === "receiving" ? 1.6 : 0)) * (st ? 1 : 0.3)); L.rcy = Math.round(L.rec * Math.max(2, norm(8, 3))); L.rctd = pois((0.12 + (a === "receiving" ? 0.12 : 0)) * f);
        break;
      case "WR": case "TE": {
        const te = pos === "TE";
        L.rec = pois((te ? 3.1 : 5) * f + (a === "route" || (te && a === "receiving") ? 1.2 : 0) - (te && a === "block" ? 1.2 : 0));
        L.rcy = Math.round(L.rec * Math.max(4, norm((te ? 11.5 : 13.5) + (a === "deep" ? 3.2 : 0), 4)));
        L.rctd = pois((te ? 0.4 : 0.66) * f + (a === "red" ? 0.3 : 0));
        break;
      }
      case "EDGE": L.tkl = pois(3.2 * f); L.sck = pois(0.62 * f + (a === "speed" ? 0.15 : 0)); L.ff = pois(0.08 * f); if (a === "stand") L.pbu = pois(0.2); break;
      case "IDL": L.tkl = pois(3 * f + (a === "nose" ? 1.2 : 0)); L.sck = pois(0.33 * f + (a === "pass" ? 0.2 : 0)); break;
      case "LB": L.tkl = pois(7 * f + (a === "tackle" ? 1.6 : 0)); L.sck = pois(0.22 * f + (a === "rush" ? 0.35 : 0)); L.dint = pois(0.05 * f + (a === "cover" ? 0.08 : 0)); L.pbu = pois(0.3 * f + (a === "cover" ? 0.3 : 0)); break;
      case "CB": L.tkl = pois(3.4 * f + (a === "physical" ? 1 : 0)); L.dint = pois(0.17 * f + (a === "ballhawk" ? 0.12 : 0)); L.pbu = pois(0.9 * f + (a === "lockdown" ? 0.5 : 0)); break;
      default: L.tkl = pois(5.5 * f + (a === "box" ? 1.5 : 0)); L.dint = pois(0.14 * f + (a === "ballhawk" ? 0.12 : 0)); L.pbu = pois(0.6 * f); break;
    }
    return L;
  }
  function statLine(st, big, ctx) {
    ctx = ctx || {};
    const me = C.me, R = me.rating + (has("unstop") ? 3 : 0) + (ctx.post && has("clutch") ? 4 : 0) + (ctx.fresh ? 2 : 0);
    const L = baseLine(me.pos, me.arch, R, st, big);
    // your skills shape the line: a big arm throws for more, great hands catch more
    const fx = SKILL_FX[me.pos], mult = {};
    if (fx && me.skills) fx.forEach((list, i) => list.forEach(([k, per]) => { mult[k] = (mult[k] || 1) + per * (me.skills[i] - me.rating); }));
    // abilities
    const qb = me.pos === "QB", yk = qb ? "py" : me.pos === "RB" ? "ry" : "rcy";
    const bump = (k, x) => { mult[k] = (mult[k] || 1) * x; };
    if (st) {
      if (has("yds")) bump(yk, 1.12);
      if (has("yds2")) bump(yk, 1.15);
      if (has("vol")) { bump(qb ? "att" : me.pos === "RB" ? "car" : "rec", 1.15); if (me.pos === "RB") bump("ry", 1.1); }
      if (has("vol2")) { bump("rec", 1.08); bump("rcy", 1.08); }
      if (has("scramble")) bump("ry", 1.4);
      if (has("secure")) bump("int", 0.65);
      if (has("rec")) { bump("rec", 1.5); bump("rcy", 1.5); }
      if (has("td")) { const k = qb ? "ptd" : me.pos === "RB" ? "rtd" : "rctd"; L[k] += pois(0.25); }
      if (has("td2")) L.rctd += pois(0.45);
      if (has("sack")) L.sck += pois(0.2);
      if (has("sack2")) L.sck += pois(0.4);
      if (has("tkl")) L.tkl += pois(1.2);
      if (has("tkl2")) L.tkl += 2;
      if (has("int")) { L.dint += pois(0.08); L.pbu += pois(0.25); }
      if (has("int2")) L.dint += pois(0.22);
      if (has("pbu")) L.pbu += pois(0.45);
      if (has("cover")) { L.pbu += pois(0.3); L.dint += pois(0.06); }
      if (has("ff")) L.ff += pois(0.12);
      if (has("wreck")) { L.tkl += pois(1); L.sck += pois(0.15); if (me.pos === "LB") L.dint += pois(0.04); }
    }
    for (const k in mult) { const x = (L[k] || 0) * clamp(mult[k], 0.5, 1.8); L[k] = Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0); }
    if (me.pos2) addTwoWay(L, me.rating2 + (ctx.fresh ? 2 : 0) + (has("unstop") ? 3 : 0), big);
    if (L.cmp > L.att) L.cmp = L.att;
    if (qb && mult.att) { L.cmp = Math.min(L.att, Math.round(L.cmp * mult.att)); }
    if ((me.pos === "WR" || me.pos === "TE") && L.rec > 0) {             // keep catches realistic
      const floor = me.pos === "WR" ? 10 : 9;
      if (L.rcy / L.rec < floor) L.rec = Math.max(1, Math.round(L.rcy / floor));
      L.rec = Math.min(L.rec, 16);
    }
    return L;
  }
  // the other side of the ball: about half the snaps, shaped by your second set of skills
  function addTwoWay(L, R2, big) {
    const me = C.me, L2 = baseLine(me.pos2, me.arch2, R2, true, big), fx = SKILL_FX[me.pos2], mult = {};
    if (fx && me.skills2) fx.forEach((list, i) => list.forEach(([k, per]) => { mult[k] = (mult[k] || 1) + per * (me.skills2[i] - me.rating2); }));
    for (const k in L2) {
      if (k === "g") continue;
      const x = (L2[k] || 0) * SNAP2 * clamp(mult[k] || 1, 0.5, 1.8);
      L[k] = (L[k] || 0) + (k === "sck" ? Math.round(x * 2) / 2 : Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0));
    }
    if (L.cmp > L.att) L.cmp = L.att;
  }
  const ptsMe = (L) => points(L, C.me.pos) + (C.me.pos2 ? points(L, C.me.pos2) : 0);
  function points(L, pos) {
    pos = pos || C.me.pos;
    if (pos === "QB") return L.py / 25 + L.ptd * 4 - L.int * 2 + L.ry / 10 + L.rtd * 6;
    if (pos === "RB") return L.ry / 10 + L.rtd * 6 + L.rcy / 10 + L.rctd * 6 + L.rec * 0.5;
    if (pos === "WR" || pos === "TE") return L.rcy / 10 + L.rctd * 6 + L.rec;
    if (pos === "EDGE" || pos === "IDL") return L.tkl + L.sck * 5 + L.ff * 3 + L.pbu;
    if (pos === "LB") return L.tkl + L.sck * 4 + L.dint * 6 + L.pbu * 2;
    return L.tkl + L.dint * 7.5 + L.pbu * 2.6;
  }
  const lineText = (L) => [lineTextP(L, C.me.pos)].concat(C.me.pos2 ? [lineTextP(L, C.me.pos2)] : []).filter((x) => x && !/^0 tkl$|^0 rec, 0 yds$|^0 car, 0 yds$/.test(x)).join(" · ") || lineTextP(L, C.me.pos);
  const seasonText = (L) => seasonTextP(L, C.me.pos) + (C.me.pos2 ? ` · ${seasonTextP(L, C.me.pos2)}` : "");
  function lineTextP(L, p) {
    const out = [];
    if (p === "QB") { out.push(`${L.cmp}/${L.att}, ${fmt(L.py)} yds, ${L.ptd} TD${L.int ? `, ${L.int} INT` : ""}`); if (L.car && (L.ry >= 20 || L.rtd)) out.push(`${L.car} car, ${L.ry} rush yds${L.rtd ? `, ${L.rtd} TD` : ""}`); }
    else if (p === "RB") { out.push(`${L.car} car, ${fmt(L.ry)} yds${L.rtd ? `, ${L.rtd} TD` : ""}`); if (L.rec) out.push(`${L.rec} rec, ${L.rcy} yds${L.rctd ? `, ${L.rctd} TD` : ""}`); }
    else if (p === "WR" || p === "TE") out.push(`${L.rec} rec, ${fmt(L.rcy)} yds${L.rctd ? `, ${L.rctd} TD` : ""}`);
    else { out.push(`${L.tkl} tkl`); if (L.sck) out.push(`${L.sck} sack${L.sck > 1 ? "s" : ""}`); if (L.dint) out.push(`${L.dint} INT`); if (L.pbu) out.push(`${L.pbu} PBU`); if (L.ff) out.push(`${L.ff} FF`); }
    return out.join(" · ");
  }
  function seasonTextP(L, p) {
    if (p === "QB") return `${fmt(L.py)} pass yds · ${L.ptd} TD · ${L.int} INT${L.ry > 150 ? ` · ${fmt(L.ry)} rush yds · ${L.rtd} rush TD` : ""}`;
    if (p === "RB") return `${fmt(L.ry)} rush yds · ${L.rtd} TD · ${L.rec} rec · ${fmt(L.rcy)} rec yds`;
    if (p === "WR" || p === "TE") return `${L.rec} rec · ${fmt(L.rcy)} yds · ${L.rctd} TD`;
    return `${L.tkl} tkl · ${L.sck} sacks · ${L.dint} INT · ${L.pbu} PBU`;
  }

  // ---------- the end of a season ----------
  function closeSeason() {
    finishPost();
    C.ceremony = null;
    const s = C.season, me = C.me, L = s.sea, gp = L.g || 1;
    s.champ = C.lg.post.champ === me.school;
    const ratio = ptsMe(L) / gp / baseOf(me);
    const st = s.games.filter((g) => g.st).length >= 6;
    const aw = [];
    if (st && me.yr === 1 && ratio >= 0.75) aw.push("Freshman All-American");
    if (st && ratio >= 0.85) aw.push(`All-${CONF(me.school) === "Independent" ? "Independent" : CONF(me.school)}`);
    if (st && ratio >= 1.08) aw.push("All-American");
    if (st && ratio >= 1.25 && Math.random() < 0.7) aw.push(AWARD[me.pos]);
    // the Heisman went to the race leader after championship weekend
    const H = C.lg.heis || [], hi = H.findIndex((x) => x.me);
    let heis = "";
    if (hi === 0) { if (!aw.includes("All-American")) aw.push("All-American"); aw.push("Heisman Trophy"); heis = "won"; count("college-heisman", "College Career: Heisman"); }
    else if (hi > 0) heis = "finalist";
    s.heisWinner = H[0] || null;
    if (s.champ) aw.push("National champion");
    if (s.confW) aw.push(`${CONF(me.school)} champion`);
    for (const a of aw) me.awards.push({ y: s.year, a });
    add(me.car, L);
    const result = s.champ ? "🏆 National champions" : s.post.some((g) => g.kind.indexOf("Playoff") === 0 || g.kind === "National Championship") ? `Lost in the ${s.post[s.post.length - 1].kind.replace("Playoff ", "playoff ")}` : s.post.find((g) => /Bowl/.test(g.kind)) ? `${s.post.find((g) => /Bowl/.test(g.kind)).kind}: ${s.post.find((g) => /Bowl/.test(g.kind)).res[0] > s.post.find((g) => /Bowl/.test(g.kind)).res[1] ? "won" : "lost"}` : "No bowl";
    const nil = Math.round(((me.hype || 0) * 1800 + PR(me.school) * 15000 + aw.length * 25000) * rnd(0.8, 1.2) / 1000) * 1000;
    me.nil = (me.nil || 0) + nil; me.cash = (me.cash || 0) + nil;
    if (s.rs) me.rsUsed = true;
    me.seasons.push({ rs: !!s.rs, y: s.year, yr: me.yr, school: me.school, w: s.w, l: s.l, line: L, aw, heis, result, st, nil, rank: rankOf(me.school), hw: H[0] ? `${H[0].n} (${ABBR(H[0].t)})` : "", nc: C.lg.post.champ });
    // prestige moves with results, for every school
    const fin = topTeams(25);
    SCHOOLS.forEach((x, t) => {
      const r = C.lg.rec[t], pos = fin.indexOf(t);
      if (t === C.lg.post.champ || (pos >= 0 && pos < 4 && Math.random() < 0.6) || (pos >= 0 && pos < 12 && C.pr[t] <= 2 && Math.random() < 0.5)) C.pr[t] = Math.min(5, C.pr[t] + 1);
      else if (r.w <= 4 && C.pr[t] > 1 && Math.random() < 0.45) C.pr[t]--;
    });
    count("college-season", "College Career: season finished");
    // awards and spring practice: skill points to spend
    const awSP = aw.reduce((n, a) => n + (a === "Heisman Trophy" ? 6 : a === "All-American" || a === AWARD[me.pos] ? 3 : a.includes("champion") ? 3 : 2), 0);
    const spring = 12 + (me.stars >= 5 ? 3 : me.stars >= 4 ? 2 : 0) + (me.yr <= 2 ? 3 : 0);
    me.sp = (me.sp || 0) + (awSP + spring) * 2;
    C.grow = (awSP + spring) * 2;
    C.phase = "off";
  }

  // NFL projection: rating + what you won
  function stockBonus(me) {
    me = me || C.me; const has = (a) => me.awards.filter((x) => x.a === a).length;
    return has("Heisman Trophy") * 6 + has("All-American") * 2.5 + has(AWARD[me.pos]) * 2 + has("National champion") * 1;
  }
  const projScore = (me) => me.rating + stockBonus(me) + (me.pos === "QB" ? 2 : me.pos === "RB" ? -2 : 0);
  const projRaw = (me) => clamp(Math.round((100 - projScore(me)) / 28 * 224) + 1, 1, 270);
  function projPick() {
    const n = projRaw(C.me), o = duo();
    if (!o || !o.me || o.me.school == null || n > 224 || projRaw(o.me) !== n) return n;
    // Story Mode: the two boys are never projected at the same pick. The better prospect goes first (a tie goes to the QB).
    const a = projScore(C.me), b = projScore(o.me);
    return a > b || (a === b && C.me.pos === "QB") ? n : n + 1;
  }
  const projText = (n) => (n > 224 ? "Undrafted (you could still sign after the draft)" : `Round ${Math.ceil(n / 32)} (around pick ${n})`);

  // ---------- handing your player to the pro Career ----------
  function proFile() {
    const me = C.me;
    return {
      name: me.name, pos: me.pos, arch: me.arch, num: me.num, college: NAME(me.school), story: false, look: me.look,
      rating: clamp(Math.round(58 + (me.rating - 60) * 0.36), 60, 73),
      stock: clamp(Math.round(stockBonus() / 2), 0, 6),
      colAwards: me.awards.map((x) => `${x.y} ${x.a}`),
      colLine: seasonText(me.car), colRec: me.seasons.reduce((a, x) => [a[0] + x.w, a[1] + x.l], [0, 0]),
      legend: me.awards.some((x) => x.a === "Heisman Trophy") ? "Heisman winner" : me.awards.some((x) => x.a === "National champion") ? "National champion" : "",
      fam: (C.legacy && C.legacy.fam) || [], colHi: collegeHi(me),
      year: STORY && me.seasons.length ? me.seasons[me.seasons.length - 1].y + 1 : 0,   // Story Mode: the draft right after his last college season
    };
  }
  function goPro() {
    const me = C.me, f = proFile();
    let hand = f;
    if (STORY) {                                       // Story Mode: never the same draft pick as the other boy
      let taken = {}; try { taken = JSON.parse(localStorage.getItem("bhg-story-picks") || "{}"); } catch (e) { /* ignore */ }
      const run = (C.story && C.story.run) || (duo() && duo().story && duo().story.run) || Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      C.story = Object.assign(C.story || {}, { run }); if (duo()) duo().story = Object.assign(duo().story || {}, { run });   // one NFL league per story
      f.storyRun = run;
      f.storyKey = me.who; f.avoid = Object.keys(taken).filter((k) => k !== me.who).map((k) => taken[k]).filter(Boolean);
      const o = duo();
      if (o && o.phase === "done") {                  // both boys declared together: both go pro, same draft, same league
        swapDuo(); const g = proFile(); g.storyRun = run; g.storyKey = C.me.who; g.avoid = []; C.phase = "pro"; swapDuo();
        hand = [f, g];
      }
    }
    try { localStorage.setItem(HANDOFF, JSON.stringify(hand)); } catch (e) { /* ignore */ }
    C.phase = "pro"; saveAll();
    location.href = "career.html?from=college";
  }

  // =================== high school: sophomore, junior and senior years decide your star rating and your offers ===================
  const HSN = STORY ? 4 : 3;                                         // high school seasons you play
  const HSY = STORY ? ["", "freshman", "sophomore", "junior", "senior"] : ["", "sophomore", "junior", "senior"];
  const inHS = () => C && (C.phase === "hs" || C.phase === "hsoff" || C.phase === "hsdone");
  // Story Mode follows two boys on the same team. C is the one you're playing as; C.duo.other is the other one.
  const duo = () => (STORY && C && C.duo && C.duo.other) || null;
  function swapDuo() { const o = C.duo.other; delete C.duo; o.duo = { other: C }; C = o; }
  const pairOff = () => { const o = duo(); return o && o.me.school != null && o.phase === "off" && o.year === C.year ? o : null; };
  let FORCE = null, LASTRES = null, POQ = null;
  function poNext(x) {                               // playoff opponents: the same for both boys
    if (!POQ) return x;
    if (POQ.rec) { POQ.list.push(Object.assign({}, x)); return x; }
    return POQ.list.length ? Object.assign({}, POQ.list.shift(), { res: null }) : x;
  }
  // play the same high school step for both boys: same opponent, same final score, their own stat lines
  function duoRun(step) {
    if (!duo()) return step();
    POQ = { rec: true, list: [] }; FORCE = null; LASTRES = null;
    step();
    const res = LASTRES;
    swapDuo(); POQ.rec = false; FORCE = res;
    step();
    swapDuo(); FORCE = null; POQ = null;
  }
  const hsYr = () => (C.hs && C.hs.yr) || HSN;                     // saves from before: senior year
  const hsYear = () => C.year - (HSN + 1) + hsYr();
  const stateOf = (H) => (H.state ? `${H.state} state` : "state");                        // the calendar year of this high school season
  const TOWNS = ["Riverside", "Oak Hill", "Lincoln", "Central", "Westview", "Eastside", "Pine Ridge", "Valley", "Lakeview", "Northgate", "Southside", "Hillcrest", "Fairview", "Kingston", "Brookfield", "Clearwater", "Mesa Verde", "Red Rock", "Cedar Park", "Summit", "Harbor", "Ironwood", "Bayou", "Canyon"];
  const MASCOTS = ["Eagles", "Tigers", "Wildcats", "Bulldogs", "Panthers", "Knights", "Spartans", "Mustangs", "Rams", "Falcons", "Hornets", "Titans"];
  const STATES = ["Texas", "Florida", "Georgia", "California", "Ohio", "Alabama", "Louisiana", "Pennsylvania", "North Carolina", "Michigan"];
  const starsOf = (score) => (STORY ? 3 : clamp(Math.round(score / 20), 2, 5));   // Story Mode: Tyrese and Thomas stay 3-star recruits
  // national recruit rank from the recruiting score (5★ is about the top 32, 4★ the top 350, 3★ the top 2,000)
  const RK_PTS = [[25, 4200], [50, 2000], [70, 350], [90, 32], [114, 1]];
  function hsRank(score) {
    const x = clamp(score, 25, 110);
    for (let i = 1; i < RK_PTS.length; i++) {
      const [a, ra] = RK_PTS[i - 1], [b, rb] = RK_PTS[i];
      if (x <= b) return Math.max(1, Math.round(Math.exp(Math.log(ra) + (Math.log(rb) - Math.log(ra)) * (x - a) / (b - a))));
    }
    return 1;
  }
  const POS_SHARE = { QB: 0.07, RB: 0.08, WR: 0.14, TE: 0.05, EDGE: 0.09, IDL: 0.09, LB: 0.09, CB: 0.1, S: 0.08 };
  const posRank = (rk, pos) => Math.max(1, Math.round(rk * (POS_SHARE[pos] || 0.1)));
  const rkTag = () => { const H = C.hs; if (!H || !(inHS() || (C.phase === "offers" && C.me.school == null))) return ""; return ` <em class="cc-rk">#${fmt(hsRank(H.score))}</em>`; };
  function makeHS() {
    const town = STORY ? STORY.town : pick(TOWNS);
    return { name: STORY ? STORY.school : `${town} ${pick(MASCOTS)}`, state: STORY ? STORY.state || "" : pick(STATES), tr: 63 + rnd(-3, 4), wk: 0, w: 0, l: 0, sea: blank(), yr: 1, hist: [], car: blank(),
      games: hsSchedule(town), po: [], score: C.me.stars * 20, start: C.me.stars, offers: [], feed: [], done: false };
  }
  function hsSchedule(town) {
    return shuffle(TOWNS.filter((x) => x !== town)).slice(0, 10).map((o, i) => ({ o: `${o} ${pick(MASCOTS)}`, r: 54 + rnd(0, 18), home: i % 2 === 0, res: null }));
  }
  // ---------- Story Mode: one Pohama roster, shared by both boys (same names, same ratings) ----------
  const HSDEPTH = { QB: 2, RB: 2, WR: 4, TE: 2, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1 };
  const hsKid = (p, cl, H) => ({ p, n: `${pick(FIRST)} ${pick(LAST)}`, cl, r: Math.round(clamp(norm(H.tr - 6 + cl * 3, 3), 45, 78)) });
  function hsRosterNew(H) {
    const out = [{ p: "TE", n: "Fred Loosky", cl: 1, r: 85, fred: true }];
    for (const pos of Object.keys(HSDEPTH)) while (out.filter((x) => x.p === pos).length < HSDEPTH[pos]) out.push(hsKid(pos, ri(1, 4), H));
    for (const x of out) if ((x.p === "QB" || x.p === "RB") && !x.fred) { x.cl = Math.max(x.cl, 3); x.r = Math.max(x.r, 62); }   // freshman year: upperclassmen ahead of the boys
    return out;
  }
  function hsRosterAge(H) {                            // a new season: everyone moves up a class and gets better, seniors graduate, freshmen fill in
    const R = (H.roster || []).filter((x) => x.cl < 4).map((x) => Object.assign({}, x, { cl: x.cl + 1, r: x.fred ? 85 : Math.min(85, x.r + ri(2, 5)) }));
    for (const pos of Object.keys(HSDEPTH)) while (R.filter((x) => x.p === pos).length < HSDEPTH[pos]) R.push(hsKid(pos, 1, H));
    H.roster = R;
  }
  function hsRoster() {                                // older story saves: build it once, then give the other boy the same one
    const H = C.hs;
    if (!H.roster) { H.roster = hsRosterNew(H); const m = duo(); if (m && m.hs) m.hs.roster = JSON.parse(JSON.stringify(H.roster)); }
    for (const X of [C, duo()]) if (X && X.hs && X.hs.roster) for (const x of X.hs.roster) if (x.fred) { x.r = 85; delete x.size; }   // Fred Loosky is an 85 all four years
    return H.roster;
  }
  function hsTeamTab() {
    const H = C.hs, R = hsRoster(), m = duo(), CL = ["", "FR", "SO", "JR", "SR"], fr = hsYr() === 1;
    const boys = [C, m].filter(Boolean).map((X) => ({ p: X.me.pos, n: X.me.name, r: X.me.rating, cl: hsYr(), you: X === C, boy: true }));
    let h = `<div class="cr-card cc-school"><div class="cc-school-top"><div><b>${esc(H.name)}</b><span>${hsYear()} · Team rating ${Math.round(H.tr)}</span></div></div>
      <p class="in-note">${fr ? "Freshman year: Tyrese and Thomas are behind the upperclassmen on the depth chart." : "Tyrese and Thomas are the starters."} Both boys see this same roster.</p></div>
      <h2 class="fr-h2">Roster</h2><div class="cc-roster">${Object.keys(HSDEPTH).map((pos) => {
        const list = R.filter((x) => x.p === pos).slice().sort((a, b) => b.r - a.r), mine = boys.filter((b) => b.p === pos);
        for (const b of mine) list.splice(fr ? list.length : 0, 0, b);
        return `<div><h3 class="cc-rh">${pos}</h3><ol class="cr-div">${list.map((x) => `<li class="${x.boy ? "me" : ""}"><b>${esc(x.n)}${x.you ? " (you)" : ""} <small>${CL[Math.min(4, x.cl)]}</small></b><em>${x.r}</em></li>`).join("")}</ol></div>`;
      }).join("")}</div>`;
    return h;
  }
  function nextHSYear() {
    const H = C.hs;
    H.yr = hsYr() + 1; H.wk = 0; H.w = 0; H.l = 0; H.sea = blank(); H.po = []; H.title = false; H.aw = []; H.done = false;
    H.tr = clamp(H.tr + rnd(-2, 3), 58, 72); H.games = hsSchedule(H.name.split(" ")[0]); C.last = null;
    if (STORY) { if (!H.roster) H.roster = hsRosterNew(H); hsRosterAge(H); }
  }
  function hsGame(g) {
    const me = C.me, H = C.hs, mate = duo(), T = H.tr + (mate ? ((me.rating - 62) + (mate.me.rating - 62)) * 0.32 : (me.rating - 62) * 0.45);
    let us = Math.max(0, Math.round(norm(28 + (T - g.r) * 0.8 + (g.home ? 2 : -2), 10))), them = Math.max(0, Math.round(norm(24 + (g.r - T) * 0.8, 10)));
    if (us === them) us += 7;
    // Story Mode, freshman year: the boys sit all season, Pohama always reaches the state final (Chapter 2),
    // and the final picks up at halftime, down 28-6: Tyrese's kickoff-return TD and Thomas's 2-pt pass make it 28-14
    const fresh = STORY && hsYr() === 1, final1 = fresh && g.kind === "State championship";
    if (fresh && !FORCE) {
      if (final1) {
        us = 38; them = 35;                                     // the author's ending: Thomas to Tyrese for the game-winner
      } else if ((g.kind || H.l >= 2) && us <= them) [us, them] = [them + Math.round(rnd(3, 10)), us];
    }
    if (FORCE) [us, them] = FORCE;
    LASTRES = [us, them];
    const won = us > them;
    const mop = fresh && !g.kind && us - them >= 28;               // they only get in when Pohama is up big (28+)
    if (fresh && !final1 && !mop) {                             // on the sideline: practice, no stats
      g.res = [us, them]; g.line = blank(); g.st = false; g.bench = true; g.gr = null;
      if (won) H.w++; else H.l++;
      g.sp = addXP(2); C.last = g;
      return won;
    }
    const line = baseLine(me.pos, me.arch, me.rating + 13, true, won);
    if (mop) { for (const k of Object.keys(line)) if (k !== "g" && typeof line[k] === "number") line[k] = Math.round(line[k] * 0.3); g.mop = true; }
    if (final1) {                                               // one half of football
      for (const k of Object.keys(line)) if (k !== "g" && typeof line[k] === "number") line[k] = Math.round(line[k] * 0.55);
      if (me.pos === "RB") { line.rec = Math.max(1, line.rec); line.rctd = Math.max(1, line.rctd); line.rcy = Math.max(line.rcy, 12); }
      else { line.ptd = Math.max(1, line.ptd); line.cmp = Math.max(line.cmp, line.ptd); line.att = Math.max(line.att, line.cmp); }
      g.note = me.pos === "RB" ? "🏃 Took the 2nd-half kickoff all the way back for a touchdown · 🏆 Caught the game-winning TD from Thomas" : "🎯 2-point pass to TE Fred Loosky · 🏆 Threw the game-winning TD to Tyrese";
    }
    if (me.pos2) addTwoWay(line, me.rating2 + 13, won);
    for (const k of ["py", "ry", "rcy", "tkl"]) line[k] = Math.round((line[k] || 0) * 1.1);
    const gr = gradeOf(line);
    g.res = [us, them]; g.line = line; g.st = !mop; g.gr = gr.g;
    add(H.sea, line);
    if (won) H.w++; else H.l++;
    g.sp = addXP(((7 + Math.min(2.2, gr.x) * 6 + (won ? 2 : 0)) * (hsYr() < HSN ? 0.5 : 1.1)));   // you grow most as a senior
    const before = starsOf(H.score);
    H.rkPrev = hsRank(H.score);
    const damp = (STORY ? [0, 0.2, 0.35, 0.6, 1] : [0, 0.35, 0.6, 1])[hsYr()];                         // senior year counts the most
    H.score = clamp(H.score + ((gr.x - 0.85) * 6 + (won ? 1 : -0.6) + (g.kind ? 1.5 : 0)) * damp, STORY ? 50 : 25, STORY ? 69 : 110);
    const now = starsOf(H.score);
    if (now !== before) C.flash = now > before ? `⭐ Your recruiting stock is up: you're a ${now}★ recruit now!` : `📉 Scouts cooled off: you're a ${now}★ recruit now.`;
    // offers come in as you play well
    const want = now + (gr.x >= 1.6 ? 1 : 0);
    if (!STORY && Math.random() < 0.25 + Math.max(0, gr.x - 0.8) * 0.35) {
      const pool = SCHOOLS.map((x, i) => i).filter((t) => !H.offers.includes(t) && Math.abs(PR(t) - want) <= 1);
      const t = pool.length ? pick(pool) : null;
      if (t != null) { H.offers.push(t); H.feed.unshift(`🎉 ${NAME(t)} offered you a scholarship!`); }
    }
    C.last = g;
    buzz(won ? "SUCCESS" : null);
    return won;
  }
  function hsNext() { const H = C.hs; return H.wk < 10 ? H.games[H.wk] : H.po.find((g) => !g.res) || null; }
  function hsPlay() {
    const H = C.hs, g = hsNext();
    if (!g) return;
    const won = hsGame(g);
    if (H.wk < 10) {
      H.wk++;
      if (H.wk === 10) {
        if (H.w >= 7) { H.po.push(poNext({ o: `${pick(TOWNS)} ${pick(MASCOTS)}`, r: 64 + rnd(0, 6), home: true, kind: "State playoffs: 1st round", res: null })); C.flash = `🏈 ${H.w}-${H.l}: you're in the ${stateOf(H)} playoffs!`; }
        else hsFinish();
      }
      return;
    }
    const rounds = ["State playoffs: 1st round", "State semifinal", "State championship"], i = rounds.indexOf(g.kind);
    if (!won) return hsFinish();
    if (i === 2) { H.title = true; H.score += 6; return hsFinish(); }
    const soc = STORY && hsYr() === 1 && i === 1;                 // Story Mode: the freshman final is against Socia County
    H.po.push(poNext({ o: soc ? "Socia County" : `${pick(TOWNS)} ${pick(MASCOTS)}`, r: soc ? 72 : 66 + i * 3 + rnd(0, 5), home: i === 0, kind: rounds[i + 1], res: null }));
  }
  const schoolName = (X) => (X && X.me && SCHOOLS[X.me.school] ? SCHOOLS[X.me.school][0] : "");
  // Story Mode: numbers a chapter shows (Chapter 3's stat cards use each boy's junior season)
  function storyInfo() {
    const stats = {};
    [C, duo()].filter(Boolean).forEach((X) => { const j = ((X.hs && X.hs.hist) || []).find((h) => h.yr === 3); if (j && X.me.who) stats[X.me.who] = j.sea; });
    return { stats };
  }
  // Story Mode Chapter 2 plays right before the freshman state final, then the game picks up at halftime
  const needCh2 = () => STORY && C && C.phase === "hs" && hsYr() === 1 && !(C.story && C.story.s2) && STORY.has(2) && (hsNext() || {}).kind === "State championship";
  function playCh2() {
    const mark = (X) => { X.story = Object.assign(X.story || {}, { s2: 1 }); X.hs.feed = X.hs.feed || []; X.hs.feed.unshift("🏆 Down 28-6 at halftime of the state final, Coach finally put Tyrese and Thomas in."); };
    mark(C); if (duo()) mark(duo());
    saveAll();
    return STORY.play(2, () => { duoRun(hsPlay); saveAll(); draw(true); });
  }
  function spTo(m, target) {                          // fewest skill points to reach an overall (the same picks Auto upgrade makes)
    const P = skillPlan(m), SK = m.skills.slice(); let n = 0;
    for (let k = 0; k < 3000 && ovrOf(SK, m) < target; k++) {
      let best = -1, val = 0;
      SK.forEach((v, i) => { if (v < P.cap[i]) { const g = (P.w[i] * 99 / P.cap[i]) / skillCost(v); if (g > val) { val = g; best = i; } } });
      if (best < 0) break;
      n += skillCost(SK[best]); SK[best]++;
    }
    return n;
  }
  function hsFinish() {
    const H = C.hs, me = C.me, gp = H.sea.g || 1, x = ptsMe(H.sea) / gp / (baseOf(me) * 0.8);
    const aw = [];
    if (H.title) aw.push(H.state ? `${H.state} state champion` : "State champion");
    if (x >= 1.05 && !(STORY && hsYr() === 1)) aw.push("All-State");
    if (x >= 1.45 && H.w >= 8 && hsYr() === HSN) { aw.push(H.state ? `${H.state} Mr. Football` : "Mr. Football"); H.score += 4; }
    for (const a of aw) me.awards.push({ y: hsYear(), a: `${a} (HS)` });
    H.aw = aw; H.done = true;
    H.hist = H.hist || []; H.car = H.car || blank();
    H.hist.push({ yr: hsYr(), y: hsYear(), w: H.w, l: H.l, title: !!H.title, aw, sea: H.sea });
    add(H.car, H.sea);
    me.stars = starsOf(H.score); me.hsRank = hsRank(H.score);
    me.sp = (me.sp || 0) + (hsYr() < HSN ? 6 : 12);
    if (STORY && hsYr() === 1 && H.title) {          // Story Mode: the freshman state title earns enough points to reach 78 overall
      const need = spTo(me, 78);
      if (need > me.sp) me.sp = need;
      C.flash = `🏆 State champions! ${me.name.split(" ")[0]} has ${me.sp} skill points: enough to reach a 78 overall. Spend them in the Player tab.`;
    }
    C.phase = hsYr() < HSN ? "hsoff" : "hsdone";
  }
  function hsOffers() {
    const H = C.hs, me = C.me, base = makeOffers(me.stars);
    const mine = H.offers.filter((t) => PR(t) <= me.stars + 1).slice(-4).map((t) => ({ t, nil: Math.round((PR(t) * 18 + me.stars * 12) * rnd(0.7, 1.3)) * 1000 }));
    const all = [...mine, ...base.filter((x) => !mine.some((y) => y.t === x.t))].slice(0, 6);
    for (const x of all) x.start = expStarter(x.t) < me.rating;
    if (!all.some((x) => x.start)) {
      // the best program with no real player ahead of you promises you the job
      const ok = SCHOOLS.map((s, t) => t).filter((t) => realTop(t, me.pos) < me.rating - 1 && !all.some((x) => x.t === t)).sort((a, b) => PR(b) - PR(a));
      const low = SCHOOLS.map((s, t) => t).filter((t) => PR(t) <= Math.max(2, me.stars) && !all.some((x) => x.t === t)).sort((a, b) => realTop(a, me.pos) - realTop(b, me.pos) || PR(b) - PR(a));
      const t = ok.find((t) => PR(t) <= me.stars) ?? ok[ok.length - 1] ?? low[0];
      if (t != null) { all.pop(); all.push({ t, start: true, nil: Math.round((PR(t) * 18 + me.stars * 12) * rnd(0.9, 1.3)) * 1000 }); }
    }
    return all.sort((a, b) => PR(b.t) - PR(a.t));
  }
  // who you'd have to beat out: the best real player there (year one), or a typical starter for that program
  function realTop(t, pos) {
    let best = 0;
    if (C.year === 2026 && RAW.players) {
      for (const [n, p, school, rank, , , cr] of RAW.players) if (school === NAME(t) && p === pos) best = Math.max(best, cr || Math.round(91 - 19 * Math.min(rank - 1, 367) / 367));
      for (const [n, p, school, r] of RAW.roster || []) if (school === NAME(t) && p === pos) best = Math.max(best, r);
    }
    return best;
  }
  const expStarter = (t) => Math.max(realTop(t, C.me.pos), Math.round(58 + PR(t) * 4.2 + 4));

  // =================== NIL: money you actually spend ===================
  const SHOP = [
    ["trainer", "🏋️ Private trainer", "+6 skill points right now", () => Math.round(25000 * Math.pow(1.3, (C.me.bought || {}).trainer || 0) / 1000) * 1000, false],
    ["coach", "🎓 Personal position coach", "+30% XP for the rest of this season", () => 45000, true],
    ["fresh", "🧊 Recovery suite", "+2 rating in your next 3 games", () => 20000, true],
    ["hype", "🎥 Highlight producer", "+12% Heisman points this season", () => 35000, true],
  ];
  const money = (n) => `$${n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1000) + "K"}`;
  function shopHTML() {
    const me = C.me, inSeason = C.phase === "season" || C.phase === "post", B = (C.season && C.season.buff) || {};
    return `<h2 class="fr-h2">💰 NIL money: ${money(me.cash || 0)}</h2>
      <p class="in-note">You earn NIL money from your deals every season, more with hype, wins, awards and Gameday wins. Spend it here.</p>
      <div class="cc-shop">${SHOP.map(([k, n, d, price, season]) => {
        const c = price(), on = (k === "coach" && B.xp) || (k === "hype" && B.hype), need = season && !inSeason;
        const dis = on || need || (me.cash || 0) < c;
        return `<button class="cc-item" data-buy="${k}" ${dis ? "disabled" : ""}><b>${n}</b><span>${d}</span><em>${on ? "Active this season" : need ? "During the season" : k === "fresh" && B.fresh ? `${B.fresh} games left · ${money(c)}` : money(c)}</em></button>`;
      }).join("")}</div>`;
  }
  function buy(k) {
    const me = C.me, it = SHOP.find((x) => x[0] === k), c = it[3]();
    if ((me.cash || 0) < c) return;
    const B = C.season ? (C.season.buff = C.season.buff || {}) : {};
    me.cash -= c; me.bought = me.bought || {}; me.bought[k] = (me.bought[k] || 0) + 1;
    if (k === "trainer") me.sp = (me.sp || 0) + 6;
    if (k === "coach") B.xp = 1;
    if (k === "fresh") B.fresh = (B.fresh || 0) + 3;
    if (k === "hype") B.hype = 1;
    C.flash = `${it[1]}: done! ${it[2]}.`;
  }

  // =================== saves: up to 9 college careers, like the pro Career ===================
  const IDX = STORY ? "bhg-story-index" : "bhg-college-index", SLOT = (id) => `${STORY ? "bhg-story-slot-" : "bhg-college-slot-"}${id}`, MAX = 9;
  const idx = () => { try { return JSON.parse(localStorage.getItem(IDX) || "[]") || []; } catch (e) { return []; } };
  const setIdx = (l) => { try { localStorage.setItem(IDX, JSON.stringify(l)); } catch (e) { /* ignore */ } };
  function summary() {
    const me = C.me || {};
    return { id: C.id, name: me.name || "Your player", pos: me.pos || "", school: me.school, yr: me.yr || 1, year: C.year, rating: me.rating || 0, phase: C.phase, t: Date.now() };
  }
  function saveAll() {
    if (!C) return;
    if (!C.id) C.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    save();
    const l = idx().filter((x) => x.id !== C.id); l.unshift(summary()); setIdx(l);
  }
  function shelve() {                       // put the career you're playing on the shelf
    if (!C) return true;
    saveAll();
    try { localStorage.setItem(SLOT(C.id), JSON.stringify(C)); localStorage.removeItem(SAVE); } catch (e) { ui.msg = "Your device is out of space. Delete an old career first."; return false; }
    return true;
  }
  function newCareer() {
    if (C && !shelve()) return draw();
    if (idx().length >= MAX) { C = null; ui = freshUi({ load: true }); ui.msg = `You have ${MAX} college careers saved. Delete one to start another.`; return draw(); }
    C = null; ui = freshUi({ create: true }); ui.f = null; draw();
  }
  function loadCareer(id) {
    if (C && C.id === id) { ui = freshUi(); return draw(); }
    let next = null;
    try { next = JSON.parse(localStorage.getItem(SLOT(id)) || "null"); } catch (e) { next = null; }
    if (!next) { setIdx(idx().filter((x) => x.id !== id)); ui.msg = "That career couldn't be found."; return draw(); }
    if (C && !shelve()) return draw();
    try { localStorage.removeItem(SLOT(id)); } catch (e) { /* ignore */ }
    C = next; fixSave(C); ui = freshUi(); ui.msg = `Welcome back, ${C.me.name}.`; saveAll(); draw();
  }
  function deleteCareer(id) {
    try { localStorage.removeItem(SLOT(id)); } catch (e) { /* ignore */ }
    if (C && C.id === id) { try { localStorage.removeItem(SAVE); } catch (e) { /* ignore */ } C = null; }
    setIdx(idx().filter((x) => x.id !== id)); ui.del = null; ui.msg = "Career deleted."; draw();
  }
  function fixSave(s) {
    if (s.me && !s.me.skills) initSkills(s.me);
    if (s.me) grow8(s.me);
    if (s.me && s.me.skills && !s.me.spd1) {           // speed and acceleration now top out by position
      const me = s.me; me.spd1 = true;
      const P = skillPlan(me); me.skills = me.skills.map((v, i) => Math.min(v, P.cap[i])); me.rating = ovrOf(me.skills, me);
      if (me.skills2 && me.pos2) { const P2 = skillPlan(side2(me)); me.skills2 = me.skills2.map((v, i) => Math.min(v, P2.cap[i])); me.rating2 = ovrOf(me.skills2, side2(me)); }
    }
    if (s.me && !s.me.look) s.me.look = randLook();
    if (s.me && !s.me.abil) s.me.abil = {};
    if (s.me && s.me.school != null && (s.phase === "season" || s.phase === "post") && !s.lg) { const keep = C; C = s; newSeason(); C = keep; }   // saves from before the full league
  }
  const freshUi = (x) => Object.assign({ tab: "home", stv: "log", f: null }, x || {});

  // =================== your character: the same art as the pro Career ===================
  const ART = { w: 200, h: 290, k: 2, cols: 8, img: null, cache: {},
    base: { outfit: 0, hair: 8, hat: 17, beard: 23, glasses: 28 }, n: { outfit: 8, hair: 9, hat: 6, beard: 5, glasses: 4 },
    skin: ["#fdce95", "#eab986", "#ca874c", "#9b5e34", "#583216", "#362419"] };
  const TOPS = [...Array.from({ length: 9 }, (_, i) => ["hair", i]), ...Array.from({ length: 6 }, (_, i) => ["hat", i])];
  const LOOK_OPTS = [["top", "Hair/hat", TOPS.length], ["eyes", "Eyes", 6], ["brows", "Brows", 5], ["mouth", "Mouth", 6], ["beard", "Beard", 6], ["glasses", "Glasses", 5], ["outfit", "Outfit", 8]];
  const randLook = () => ({ skin: ri(0, 5), top: ri(0, TOPS.length - 1), eyes: pick([0, 0, 1, 3, 4]), brows: ri(0, 4), mouth: pick([0, 1, 3, 3]), beard: pick([0, 0, 0, 0, 1]), glasses: pick([0, 0, 0, 0, 1, 2]), outfit: ri(0, 7) });
  const DEFAULT_LOOK = { skin: 0, top: 0, eyes: 0, brows: 0, mouth: 3, beard: 0, glasses: 0, outfit: 0 };
  function moodLook(L, mood) {
    const x = Object.assign({}, DEFAULT_LOOK, L);
    if (mood === "happy") x.mouth = 1; else if (mood === "sad") { x.mouth = 5; x.brows = 4; } else if (mood === "mad") { x.mouth = 4; x.brows = 1; }
    return x;
  }
  function loadArt() { const im = new Image(); im.onload = () => { ART.img = im; draw(); }; im.src = "career-art.webp?v=3"; }
  const INK = "#161616";
  const shade = (hex, f) => "#" + hex.slice(1).match(/\w\w/g).map((h) => Math.round(parseInt(h, 16) * f).toString(16).padStart(2, "0")).join("");
  function drawFace(x, L) {
    const skin = ART.skin[L.skin] || ART.skin[0], lid = shade(skin, 0.9);
    const line = (w) => { x.lineWidth = w; x.strokeStyle = INK; x.lineCap = "round"; x.lineJoin = "round"; };
    const ell = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
    ell(100, 112, 66, 66); x.fillStyle = skin; x.fill(); line(2.4); x.stroke();
    const EY = 121;
    const eye = (cx, sgn) => {
      const big = L.eyes === 3, rx = big ? 22 : 20.5, ry = big ? 25 : 23;
      if (L.eyes === 5) { line(3); x.beginPath(); x.moveTo(cx - 9 * sgn, EY - 8); x.lineTo(cx + 8 * sgn, EY); x.lineTo(cx - 9 * sgn, EY + 8); x.stroke(); return; }
      ell(cx, EY, rx, ry); x.fillStyle = "#fff"; x.fill();
      if (L.eyes === 1 || L.eyes === 2) {
        x.save(); ell(cx, EY, rx, ry); x.clip(); x.fillStyle = lid; x.fillRect(cx - rx - 2, EY - ry - 2, rx * 2 + 4, ry + (L.eyes === 2 ? 6 : -2)); x.restore();
        line(2.2); x.beginPath(); x.moveTo(cx - rx + 1, EY + (L.eyes === 2 ? 4 : -4)); x.lineTo(cx + rx - 1, EY + (L.eyes === 2 ? 4 : -4)); x.stroke();
      }
      ell(cx, EY, rx, ry); line(2); x.stroke();
      const px = L.eyes === 4 ? cx + 7 : cx + 4 * sgn, py = L.eyes === 2 ? EY + 9 : L.eyes === 1 ? EY + 5 : EY + 1;
      ell(px, py, big ? 2.8 : 3.4, big ? 2.8 : 3.4); x.fillStyle = INK; x.fill();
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
  function avatarURL(look, mood, head) {
    if (!ART.img) return null;
    const L = moodLook(look, mood), key = JSON.stringify(L) + (head ? "h" : "f");
    if (ART.cache[key]) return ART.cache[key];
    const K = ART.k, c = document.createElement("canvas"); c.width = ART.w * K; c.height = ART.h * K;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    const part = (k, i) => { const j = ART.base[k] + clamp(i, 0, ART.n[k] - 1); x.drawImage(ART.img, (j % ART.cols) * ART.w * K, Math.floor(j / ART.cols) * ART.h * K, ART.w * K, ART.h * K, 0, 0, ART.w * K, ART.h * K); };
    part("outfit", L.outfit);
    x.save(); x.scale(K, K);
    const skin = ART.skin[L.skin] || ART.skin[0];
    for (const [cx, cy, r] of [[40, 208, 13.5], [163, 208, 13.5]]) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = skin; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke(); }
    drawFace(x, L); x.restore();
    if (L.beard > 0) part("beard", L.beard - 1);
    const top = TOPS[L.top] || TOPS[0]; part(top[0], top[1]);
    if (L.glasses > 0) part("glasses", L.glasses - 1);
    if (head) { const h = document.createElement("canvas"); h.width = h.height = 168 * K; h.getContext("2d").drawImage(c, 16 * K, 22 * K, 168 * K, 168 * K, 0, 0, 168 * K, 168 * K); return (ART.cache[key] = h.toDataURL("image/png")); }
    return (ART.cache[key] = c.toDataURL("image/png"));
  }
  function avatar(look, mood, size, head, fallback) {
    const u = look && avatarURL(look, mood, head);
    if (!u) return fallback || "";
    return `<img class="cr-av${head ? " head" : ""}" src="${u}" alt="" width="${head ? size : Math.round(size * ART.w / ART.h)}" height="${size}">`;
  }
  function jersey(size, mood, full) {
    if (STORY) { const P = STORY.art(C, schoolName(C)); return full ? `<img class="st-av" src="${P.avatar}" alt="" width="${Math.round(size * 0.62)}" height="${size}">`
      : `<span class="cr-head st-head" style="width:${size}px;height:${size}px"><img src="${P.head}" alt="" width="${size}" height="${size}"></span>`; }
    const me = C.me, img = me.look && avatar(me.look, mood || "neutral", full ? size * 1.45 : size, !full);
    if (img) return full ? img : `<span class="cr-head" style="width:${size}px;height:${size}px">${img}</span>`;
    return `<span class="cr-jersey" style="--jt:${me.school != null ? SCHOOLS[me.school][4] : "#2a3340"};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">${esc(me.num)}</span>`;
  }
  function lookEditor(L) {
    return `<div class="cr-look">
      <div class="cr-look-prev">${avatar(L, "neutral", 190, false, '<div class="cr-look-wait">Loading…</div>')}</div>
      <div class="cr-look-ctl">
        <p class="cr-lab">Skin tone</p>
        <div class="cr-skins">${ART.skin.map((c, i) => `<button class="cr-skin${L.skin === i ? " on" : ""}" style="background:${c}" data-skin="${i}" aria-label="Skin tone ${i + 1}"></button>`).join("")}</div>
        ${LOOK_OPTS.map(([k, l, n]) => { const none = (k === "beard" || k === "glasses"); return `<div class="cr-pick"><span>${l}</span><button data-lk="${k}" data-d="-1" aria-label="Previous">‹</button><b>${none && L[k] === 0 ? "None" : `${L[k] + (none ? 0 : 1)}/${none ? n - 1 : n}`}</b><button data-lk="${k}" data-d="1" aria-label="Next">›</button></div>`; }).join("")}
        <button class="cr-link" data-lk="random">🎲 Random look</button>
      </div></div>`;
  }

  // =================== screens (built like the pro Career) ===================
  function top() { const t = app.getBoundingClientRect().top + window.scrollY - 70; if (window.scrollY > t) window.scrollTo(0, Math.max(0, t)); }
  const msg = () => { const m = ui.msg || (C && C.flash); ui.msg = ""; if (C) C.flash = ""; return m ? `<p class="fh-msg">${esc(m)}</p>` : ""; };
  const status = () => C.phase === "hs" ? `${hsYear()} · High school ${HSY[hsYr()]} year` : C.phase === "hsoff" ? `${hsYear()} · Offseason` : C.phase === "hsdone" ? "Signing day" : C.phase === "season" ? `${C.year} · Week ${C.season.wk + 1}` : C.phase === "post" ? `${C.year} postseason` : C.phase === "off" || C.phase === "portal" ? `${C.year} offseason` : C.phase === "done" ? "Declared for the draft" : "";
  const role = () => (starter() ? "Starter" : "Backup");

  function menuView() {
    if (STORY) return STORY.menu({ live: C && C.me && C.phase !== "pro" ? C : null, saves: idx().length, year: C ? yrLabel() : "" });
    const l = idx(), live = C && C.me && C.phase !== "pro";
    return `<div class="cr-menu"><img src="college-cover.webp?v=2" alt="A college quarterback in an orange helmet about to throw while a defender in red closes in" width="1200" height="800" class="cr-procover">
      <span class="fr-eyebrow">COLLEGE CAREER</span><h2 class="fr-big">From recruit to first-rounder</h2>
      <p class="in-note">Pick your school, win the starting job, chase the Heisman and the national title. Then declare for the NFL Draft and take your player pro.</p>
      ${live ? `<button class="fh-go cr-menub" data-act="cont">▶ Continue: ${esc(C.me.name)}<small>${esc(C.me.pos)}${C.me.school != null ? ` · ${esc(NAME(C.me.school))}` : ""} · ${yrName(C.me)}</small></button>` : ""}
      <button class="${live ? "cr-menub alt" : "fh-go cr-menub"}" data-act="newc">➕ Start a new career</button>
      <button class="cr-menub alt" data-act="loadopen" ${l.length ? "" : "disabled"}>📂 Load a career${l.length ? ` (${l.length})` : ""}</button>
      <p class="in-note">Up to ${MAX} college careers saved on this device.</p>
      <a class="cr-link cc-back" href="career.html">← College or Pro?</a></div>`;
  }
  function careersView() {
    const l = idx();
    const sub = (c) => c.phase === "done" || c.phase === "pro" ? `Declared for the draft · ${c.rating} OVR` : `${c.school != null ? NAME(c.school) : "Picking a school"} · ${YR[c.yr]} · ${c.rating} OVR`;
    return `<div class="cr-saves"><h2 class="fr-h2">${STORY ? "Your saved stories" : "Your college careers"} <em class="cr-cnt">${l.length}/${MAX}</em></h2>
      ${l.length ? `<ol class="cr-savelist">${l.map((c) => `<li class="${C && C.id === c.id ? "on" : ""}">
        <div><b>${esc(c.name)} <em>${esc(c.pos)}</em></b><span>${esc(sub(c))}</span></div>
        <div class="cr-savebtns"><button class="fh-go" data-load="${esc(c.id)}">${C && C.id === c.id ? "Playing" : "Load"}</button>
        <button class="cr-link" data-del="${esc(c.id)}">${ui.del === c.id ? "Tap again to delete" : "Delete"}</button></div></li>`).join("")}</ol>` : `<div class="fh-empty">No saved careers yet.</div>`}
      <button class="fh-go cr-start" data-act="newc">➕ Start a new career</button>
      <button class="cr-link" data-act="menu">← Career menu</button></div>`;
  }
  // ---------- challenge careers: a set-up and one goal. Finish it for a badge ----------
  const CH = {
    walkon: { n: "🐘 Walk-on at Alabama", d: "A 2★ with one offer: walk on at Alabama. Goal: make All-American.", stars: 2, goal: "All-American" },
    small: { n: "🏚️ Small-school hero", d: "Only a 1★ program wants you. Goal: win a national title there.", goal: "a national title" },
    heisman: { n: "🏆 Heisman or bust", d: "A 3★ with one job. Goal: win the Heisman.", stars: 3, goal: "the Heisman" },
    round1: { n: "📈 2★ to Round 1", d: "Start as a 2★. Goal: declare as a projected first-round pick.", stars: 2, goal: "a Round 1 projection" },
  };
  const BADGES = "bhg-cc-badges";
  const badges = () => { try { return JSON.parse(localStorage.getItem(BADGES) || "{}") || {}; } catch (e) { return {}; } };
  function chDone() {
    const c = C.ch; if (!c || c.done || c.failed) return;
    c.done = C.year; C.flash = `🏅 Challenge complete: ${CH[c.id].n}!`; buzz("SUCCESS"); count("college-challenge", "College Career: challenge complete");
    const b = badges(); if (!b[c.id]) { b[c.id] = { y: C.year, n: C.me.name }; try { localStorage.setItem(BADGES, JSON.stringify(b)); } catch (e) { /* ignore */ } }
  }
  function chCheckSeason() {
    const c = C.ch, me = C.me; if (!c || c.done || c.failed) return;
    const yr = me.awards.filter((x) => x.y === C.year).map((x) => x.a);
    if ((c.id === "walkon" && yr.includes("All-American")) || (c.id === "small" && yr.includes("National champion")) || (c.id === "heisman" && yr.includes("Heisman Trophy"))) chDone();
  }
  function chCheckDeclare() {
    const c = C.ch; if (!c || c.done || c.failed) return;
    if (c.id === "round1" && projPick() <= 32) return chDone();
    c.failed = true; C.flash = `Challenge failed: no ${CH[c.id].goal}. Try again with a new career.`;
  }
  const chCard = () => { const c = C.ch; if (!c) return ""; return `<div class="cr-card cc-ch${c.done ? " on" : c.failed ? " off" : ""}"><p class="cr-eye">CHALLENGE</p><b>${esc(CH[c.id].n)}</b><p class="in-note">${c.done ? `🏅 Complete! You did it in ${c.done}.` : c.failed ? "❌ Failed this time." : `Goal: ${esc(CH[c.id].goal)}${c.id === "round1" ? " (check it when you declare)" : " before you leave school"}.`}</p></div>`; };

  // ---------- legacy: when a career ends, his son can start high school with the family name ----------
  const FAMILY = "bhg-family", NEXT = "bhg-legacy-next";
  const famLoad = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  function collegeHi(me) {
    const c = (a) => me.awards.filter((x) => x.a === a).length, out = [];
    if (c("Heisman Trophy")) out.push(`${c("Heisman Trophy") > 1 ? c("Heisman Trophy") + "× " : ""}Heisman`);
    if (c("National champion")) out.push(`${c("National champion")}× national champ`);
    if (c("All-American")) out.push(`${c("All-American")}× All-American`);
    return out.join(", ") || `${me.seasons.length} college seasons`;
  }
  function startLegacy() {
    const me = C.me, fam = (C.legacy && C.legacy.fam) || [];
    const last = me.name.trim().split(/\s+/).slice(-1)[0] || me.name.trim();
    const dad = { name: me.name, pos: posLabel(me), num: me.num, hi: collegeHi(me), school: me.school != null ? NAME(me.school) : "", gen: fam.length + 1 };
    try { localStorage.setItem(NEXT, JSON.stringify({ last, num: me.num, pos: me.pos, skin: me.look && me.look.skin, fam: fam.concat(dad) })); } catch (e) { /* ignore */ }
    newCareer();
  }
  const genName = (n) => ["", "1st", "2nd", "3rd"][n] || `${n}th`;
  function familyHTML() {
    const L = C.legacy; if (!L || !L.fam || !L.fam.length) return "";
    return `<h2 class="fr-h2">Family legacy</h2><ol class="cr-div cc-fam">${L.fam.map((x) => `<li><b>${genName(x.gen)} gen · ${esc(x.name)} <small>#${esc(x.num)} ${esc(x.pos)}</small></b><em>${esc(x.hi)}</em></li>`).join("")}<li class="me"><b>${genName(L.fam.length + 1)} gen · ${esc(C.me.name)} (you)</b><em>Writing it now</em></li></ol>`;
  }

  const yrLabel = () => (inHS() ? `${C.hs.name} · ${HSY[hsYr()][0].toUpperCase() + HSY[hsYr()].slice(1)}` : C.me.school != null ? `${NAME(C.me.school)} · ${yrName(C.me)}` : "Signing day");
  function storyCreate() {
    const card = (P) => `<div class="st-who"><img src="${P.avatar2}" alt="${esc(P.name)}, #${P.num}" width="198" height="320">
        <div><h2 class="st-name">${esc(P.name)}</h2><p class="st-sub">#${P.num} · ${esc(P.label)} · ${Math.floor(P.ht[0] / 12)}'${P.ht[0] % 12}", ${P.wt[0]} lbs</p><p class="st-text">${esc(P.blurb)}</p></div></div>`;
    return `<div class="st-create"><p class="st-eye">${esc(STORY.school.toUpperCase())} · FRESHMAN YEAR</p>
      ${STORY.players.map(card).join("")}
      <p class="in-note">You play as both of them. Switch between Tyrese and Thomas any time: same team, same games, their own careers.</p>
      <button class="fh-go cr-start st-go" data-act="offers">Start freshman year →</button>
      <button class="cr-link" data-act="menu">← Story menu</button></div>`;
  }
  function createView() {
    if (STORY) return storyCreate();
    if (!ui.f) {
      const nx = famLoad(NEXT);
      ui.f = { name: "", pos: "QB", arch: "pocket", num: "7", stars: 4, look: randLook(), mode: "", two: false };
      if (nx) { const f0 = ui.f; f0.name = `${pick(FIRST)} ${nx.last}`; f0.num = nx.num || "7"; f0.pos = nx.pos || "QB"; f0.arch = POS[f0.pos].arch[0][0]; if (nx.skin != null) f0.look.skin = nx.skin; f0.legacy = nx; }
    }
    const f = ui.f, chs = f.mode && CH[f.mode], dad = f.legacy && f.legacy.fam[f.legacy.fam.length - 1];
    const b = badges();
    return `<div class="cr-new">${lookEditor(f.look)}
      <div class="cr-form">
      <button class="cr-link cr-back" data-act="menu">← Career menu</button>
      ${dad ? `<div class="cr-card cc-legacy"><p class="cr-eye">👶 LEGACY · ${genName(f.legacy.fam.length + 1).toUpperCase()} GENERATION</p><b>Son of ${esc(dad.name)}</b><p class="in-note">${esc(dad.pos)} · ${esc(dad.hi)}. The family name gets you noticed: +1★ and a head start on your rating.</p><button class="cr-link" data-act="nolegacy">Start a regular career instead</button></div>`
        : `<p class="in-note">Create your recruit. Pick a school, win the job and play up to four college seasons, one week at a time.</p>`}
      <label class="cr-lab">Name<input id="cc-name" maxlength="24" placeholder="Your player's name" value="${esc(f.name)}"></label>
      <p class="cr-lab">Position</p>
      <div class="fr-chips cr-wrap">${Object.keys(POS).map((p) => `<button class="fr-chip${f.pos === p ? " on" : ""}" data-pos="${p}">${p}</button>`).join("")}</div>
      ${TWO[f.pos] ? `<button class="cr-fb cc-two${f.two ? " on" : ""}" data-act="two"><b>${f.two ? "✅" : "➕"} Two-way player: also play ${TWO[f.pos]}</b><span>Stats on both sides of the ball and a shot at more awards. Your skill points are split between two sets of skills, so it's harder.</span></button>` : ""}
      <p class="cr-lab">Style</p>
      <div class="cr-arch">${POS[f.pos].arch.filter((x) => !x[3]).map(([k, l, d]) => `<button class="cr-fb${f.arch === k ? " on" : ""}" data-arch="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>
      <label class="cr-lab">Jersey number<input id="cc-num" maxlength="2" inputmode="numeric" value="${esc(f.num)}"></label>
      <p class="cr-lab">Challenge <small class="cc-badgecnt">🏅 ${Object.keys(b).length}/${Object.keys(CH).length} badges</small></p>
      <div class="cr-arch cc-chs"><button class="cr-fb${!f.mode ? " on" : ""}" data-mode=""><b>🏈 Normal career</b><span>Pick your star rating and your school</span></button>${Object.entries(CH).map(([k, c]) => `<button class="cr-fb${f.mode === k ? " on" : ""}" data-mode="${k}"><b>${b[k] ? "🏅 " : ""}${c.n}</b><span>${c.d}</span></button>`).join("")}</div>
      ${chs && chs.stars ? `<p class="in-note">This challenge starts you as a ${chs.stars}★ recruit.</p>` : `<p class="cr-lab">Recruit rating (difficulty)</p>
      <div class="cr-arch">${[[5, "5★ blue-chipper", "Easy: every big program wants you"], [4, "4★ recruit", "Normal: good offers, earn the job"], [3, "3★ sleeper", "Hard: prove everyone wrong"], [2, "2★ walk-on", "Very hard: the long road"]]
        .map(([k, l, d]) => `<button class="cr-fb${f.stars === k ? " on" : ""}" data-stars="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>`}
      <p class="fh-msg cc-err" id="cc-msg" hidden></p>
      <button class="fh-go cr-start" data-act="offers">Start your high school career →</button></div></div>`;
  }
  function storySignView() {
    const vt = SCHOOLS.findIndex((x) => x[0] === "Virginia Tech"), uva = SCHOOLS.findIndex((x) => x[0] === "Virginia");
    const pair = [C, duo()].filter(Boolean), boy = (k) => { const X = pair.find((X) => X.me.who === k); return Object.assign({}, STORY.players.find((P) => P.key === k), X ? STORY.art(X, schoolName(X)) : {}); };
    const T = boy("tyrese"), Q = boy("thomas");
    return `<div class="st-sign"><p class="st-eye">SIGNING DAY · ${esc(STORY.school.toUpperCase())}</p>
      <h2 class="st-name">Where to next?</h2>
      <div class="st-offer"><div class="st-offh">${badge(vt)}<div><b>Virginia Tech</b><span>Coach Janklin · scholarship offer to both</span></div></div>
        <div class="st-duo">${[Q, T].map((P) => `<div><img src="${P.avatar}" alt="" width="124" height="200"><b>${esc(P.name)}</b><span>${P.key === "thomas" ? "✍️ Going to Tech" : "Deciding…"}</span></div>`).join("")}</div>
        <p class="st-text">Thomas already made up his mind: he wants Virginia Tech. Coach Janklin wants them both.</p></div>
      <div class="st-offer uva"><div class="st-offh">${badge(uva)}<div><b>Virginia</b><span>UVA's coach · scholarship offer to Tyrese</span></div></div>
        <p class="st-text">Virginia Tech's biggest rival wants Tyrese too. He'd be on his own, and he'd see Thomas every year in the rivalry game.</p></div>
      <h3 class="st-h">Tyrese's choice</h3>
      <div class="st-choice">
        <button class="fh-go st-go" data-ssign="vt"><b>Go to Tech together</b><small>Tyrese and Thomas, both Hokies</small></button>
        <button class="cr-menub alt" data-ssign="uva"><b>Go my own path</b><small>Tyrese signs with UVA, Thomas goes to Tech</small></button>
      </div></div>`;
  }
  function offersView(transfer) {
    if (STORY && C.ssign) return storySignView();
    const me = C.me;
    return `${transfer ? "" : `<div class="cr-card"><p class="cr-eye">SIGNING DAY · ${me.stars}★ ${esc(POS[me.pos].name.toUpperCase())}${C.hs ? ` · #${fmt(hsRank(C.hs.score))} NATIONALLY` : ""}</p><b>Your scholarship offers</b><p class="in-note">A better program wins more and gets you seen, but you'll have to beat out better players to start.</p></div>`}
      ${transfer ? `<div class="cr-card"><p class="cr-eye">TRANSFER PORTAL</p><b>These schools want you</b><p class="in-note">Pick one, or stay where you are.</p></div>` : ""}
      <ul class="pr-schools">${C.offers.map((x, i) => {
        const line = x.start != null ? expStarter(x.t) : startLine(x.t), st = x.start != null ? x.start : me.rating >= line, yrs = Math.max(1, Math.ceil((line - me.rating) / 5));
        return `<li><button class="pr-school${x.start ? " cc-start" : ""}" data-offer="${i}">${badge(x.t)}<span><b>${esc(NAME(x.t))}</b><small>${esc(CONF(x.t))} · ${st ? "✅ Day-one starter: the job is yours" : (yrs > 3 ? "Backup at first · a long road to start" : `Backup at first · starter in about ${yrs} year${yrs === 1 ? "" : "s"}`)} · NIL $${fmt(x.nil / 1000)}K</small></span>${stars(PR(x.t))}</button></li>`;
      }).join("")}</ul>
      ${transfer ? `<button class="cr-menub alt" data-act="stay">Stay at ${esc(NAME(me.school))}</button>` : ""}`;
  }

  function header() {
    const me = C.me, hs = inHS(), tabs = hs ? (STORY ? [["home", "Home"], ["stats", "Stats"], ["team", "Team"], ["player", "Player"]] : [["home", "Home"], ["stats", "Stats"], ["player", "Player"]]) : [["home", "Home"], ["league", "League"], ["stats", "Stats"], ["team", "Team"], ["player", "Player"]];
    if (hs && !tabs.some((x) => x[0] === ui.tab)) ui.tab = "home";
    return `<div class="fh cr-h">
      <div class="fh-top">${jersey(46)}
        <div class="fh-name"><b>${esc(me.name)}${rkTag()}</b><span>${posLabel(me)} · ${hs ? `${esc(C.hs.name)} · ${starsOf(C.hs.score)}★ recruit` : `${me.school != null ? esc(ABBR(me.school)) + " · " : ""}${C.phase === "season" || C.phase === "post" ? role() + " · " : ""}${yrName(me)}`}</span></div>
        <div class="cr-ovr"><b>${me.rating}</b><span>${me.sp ? `⭐ ${me.sp} pts` : "OVR"}</span></div>
      </div>
      <p class="cr-status">${status()}${STORY ? ` · ${STORY.size(C.me, C)}` : ""}</p>
      ${STORY && duo() ? STORY.switcher(C, duo()) : ""}
      <nav class="fh-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="fh-tab${ui.tab === k ? " on" : ""}" data-tab="${k}">${l}${k === "player" && (me.sp >= 1 || pendingAb()) ? "<i>!</i>" : ""}</button>`).join("")}</nav>
    </div>`;
  }
  function sidebar() {
    const me = C.me, s = C.season;
    return `<div class="cr-sidecard">
        <div class="cr-sideav">${jersey(230, C.last && C.last.res && C.last.res[0] < C.last.res[1] ? "mad" : "neutral", true)}</div>
        <b class="cr-sidename">${esc(me.name)}${rkTag()}</b>
        <span class="cr-sidesub">${posLabel(me)}${me.school != null ? ` · ${esc(NAME(me.school))} · ${yrName(me)}` : C.hs ? ` · ${esc(C.hs.name)} · HS ${HSY[hsYr()]}` : ""}</span>
        <div class="cr-sidenums"><div><b>${me.rating}${me.pos2 ? `<small class="cc-r2">/${me.rating2}</small>` : ""}</b><span>Overall</span></div><div><b>${me.sp || 0}</b><span>Skill pts</span></div><div><b>${s ? `${s.w}-${s.l}` : C.hs ? `${C.hs.w}-${C.hs.l}` : "-"}</b><span>Record</span></div></div>
        <p class="cr-status">💰 ${money(me.cash || 0)} NIL${C.hs && inHS() ? ` · ${starsOf(C.hs.score)}★ recruit` : ""}</p>
        <p class="cr-status">${status()}</p>
      </div>`;
  }
  function resultCard(g) {
    if (!g || !g.res) return "";
    const won = g.res[0] > g.res[1];
    const hsG = typeof g.o === "string", s = C.season;
    const eye = hsG ? `${g.kind ? esc(g.kind.toUpperCase()) : `WEEK ${C.hs.games.indexOf(g) + 1}`} · ${g.home ? "vs" : "@"} ${esc(g.o.toUpperCase())}`
      : `${g.gameday ? "🎙 GAMEDAY · " : ""}${g.kind ? esc(g.kind.toUpperCase()) : `WEEK ${s.games.indexOf(g) + 1}`} · ${g.kind || g.home ? "vs" : "@"} ${esc(rk(g.o))}${esc(NAME(g.o).toUpperCase())}`;
    const hmove = !hsG && s && s.hr && !g.kind && s.hr <= 15 ? `<p class="cc-hmove">${s.hrPrev && s.hr < s.hrPrev ? "📈" : s.hrPrev && s.hr > s.hrPrev ? "📉" : "➡️"} Heisman watch: <b>#${s.hr}</b>${s.hrPrev && s.hr !== s.hrPrev ? ` (${s.hr < s.hrPrev ? "▲" : "▼"}${Math.abs(s.hrPrev - s.hr)})` : ""}</p>` : "";
    return `<div class="cr-card cr-res ${won ? "w" : "l"}">
      <p class="cr-eye">${eye}</p>
      <div class="cr-score">${jersey(48, won ? "happy" : "mad")}<b>${won ? "W" : "L"} ${g.res[0]}-${g.res[1]}</b>${g.gr ? `<span class="cr-grade g${g.gr[0]}">${g.gr}</span>` : ""}</div>
      <p class="cr-line">${g.rs ? "🎽 Redshirting: you practiced all week and watched from the sideline." : g.bench ? "🪑 On the sideline: you put in the work at practice but didn't get in." : `${esc(lineText(g.line))}${g.mop ? " (got in with the game out of reach)" : g.st ? "" : " (off the bench)"}`}</p>
      ${g.note ? `<p class="cr-line">${esc(g.note)}</p>` : ""}
      ${g.sp ? `<p class="cr-up">⭐ +${g.sp} skill point${g.sp > 1 ? "s" : ""}${g.gdWin ? " · 🎙 Gameday win: +$10K NIL and a Heisman boost" : ""}</p>` : ""}
      ${hmove}
    </div>`;
  }
  function upBanner() {
    const me = C.me, pa = pendingAb();
    if (!pa && (me.sp || 0) < (C.phase === "hs" ? 1 : 3)) return "";
    return `<button class="cr-upb" data-tab="player">${pa ? `🔓 New ability unlocked at ${pa[0]}! Pick it →` : `⭐ You have ${me.sp} skill points. Upgrade your player →`}</button>`;
  }
  // under the next game: your season so far, where you rank, the Heisman race and your conference
  function snapshot() {
    const me = C.me, st = C.season.sea, k = KEY[me.pos], L = leaders(k[0]), i = L.findIndex((r) => r.me) + 1;
    const H = heismanRace(), hi = H.findIndex((r) => r.me) + 1;
    const c = CONF(me.school) === "Independent" ? null : CONF(me.school), R = C.lg.rec;
    return `<h2 class="fr-h2">${C.season.year} season</h2>
      <div class="cr-tiles">${k.slice(0, 4).map((x) => `<div><b>${fmt(st[x] || 0)}</b><span>${STAT[x]}</span></div>`).join("")}</div>
      ${st.g ? `<p class="cr-rankline">You're <b>#${i}</b> in the nation in ${esc(STAT[k[0]].toLowerCase())}</p>` : ""}
      ${st.g ? `<button class="cc-heisline" data-tab="league" data-lv="heisman">🏆 Heisman watch: ${hi && hi <= 10 ? `you're <b>#${hi}</b>${C.season.hrPrev && C.season.hrPrev !== hi ? ` (${hi < C.season.hrPrev ? "▲" : "▼"}${Math.abs(C.season.hrPrev - hi)})` : ""}` : "you're not in the top 10"} · leader ${esc(H[0].me ? "YOU" : H[0].n)} →</button>` : ""}
      ${c ? `<h2 class="fr-h2">${esc(c)}</h2><ol class="cr-div">${confTable(c).slice(0, 8).map((t) => `<li class="${t === me.school ? "me" : ""}"><b>${esc(rk(t))}${esc(NAME(t))}</b><em>${R[t].cw}-${R[t].cl} · ${R[t].w}-${R[t].l}</em></li>`).join("")}</ol>` : ""}`;
  }
  // one redshirt a career: sit (up to week 4 you can still change your mind) and keep the year of eligibility
  const canRS = () => C.phase === "season" && !C.me.rsUsed && C.season.wk <= 4 && !firstCol();
  function redshirtHTML() {
    const s = C.season;
    if (s.rs) return `<div class="cc-dc cc-rs"><p>🎽 You're redshirting this year. You practice and earn skill points, but you don't play, and this year doesn't count. You'll still have 4 years to play.</p>${canRS() ? `<button class="cr-link" data-act="unrs">Cancel the redshirt and play</button>` : ""}</div>`;
    if (!canRS()) return "";
    return `<button class="cr-link cc-rsb" data-act="rs">🎽 Redshirt this year <small>Sit out, keep developing and save a year to play. One per career, by week 4.</small></button>`;
  }
  function depthHTML() {
    const dc = C.season && C.season.dc, me = C.me;
    if (C.season && C.season.rs) return redshirtHTML();
    if (!dc) return redshirtHTML();
    if (dc.won) return `<p class="cc-dc on">📋 Depth chart: <b>1. You (${me.rating})</b> · 2. ${esc(dc.n)} (${dc.r})</p>` + redshirtHTML();
    return `<div class="cc-dc"><p>📋 Depth chart: <b>1. ${esc(dc.n)} (${dc.r})</b> · 2. You (${me.rating})</p>
      <i class="cc-bar"><u style="width:${dc.meter}%"></u></i><small>Position battle: ${Math.round(dc.meter)}%. Win it with big games off the bench, or pass his ${dc.r} overall with skill points.</small></div>` + redshirtHTML();
  }
  function gamedayHTML(g) {
    if (!isGameday(g)) return "";
    return `<div class="cc-gameday"><b>🎙 GAMEDAY IS IN TOWN</b><span>${esc(rk(C.me.school))}${esc(ABBR(C.me.school))} ${g.home ? "vs" : "@"} ${esc(rk(g.o))}${esc(ABBR(g.o))} · Line: ${esc(spread(g))}</span><small>The whole country is watching. Win for +4 skill points, +$10K NIL and a big Heisman boost.</small></div>`;
  }
  function ceremonyHTML() {
    const H = C.lg.heis || [], me = C.me;
    if (C.ceremony === "invite") return `<div class="cc-cer"><p class="cr-eye">🎟 NEW YORK CITY · THE HEISMAN CEREMONY</p><b>You're a Heisman finalist!</b>
        <ul>${shuffle(H.slice()).map((x) => `<li>${esc(x.me ? me.name : x.n)} <em>${esc(x.p)} · ${esc(NAME(x.t))}</em></li>`).join("")}</ul>
        <button class="fh-go" data-act="envelope">✉️ Open the envelope</button></div>`;
    if (C.ceremony === "reveal") { const w = H[0] || {}; return `<div class="cc-cer ${w.me ? "won" : ""}"><p class="cr-eye">AND THE ${C.season.year} HEISMAN TROPHY GOES TO…</p><b class="cc-cer-n">${esc(w.me ? me.name : w.n)}</b>
        <p class="in-note">${w.me ? "🏆 You won the Heisman! +12 skill points, a lot more NIL money, and your draft stock just jumped." : `${esc(w.p)} · ${esc(NAME(w.t))}. You finished #${H.findIndex((x) => x.me) + 1}. Next year.`}</p>
        <button class="cr-menub alt" data-act="cerdone">Back to the season</button></div>`; }
    return "";
  }
  function hsHome() {
    const me = C.me, H = C.hs;
    let h = STORY ? STORY.strip(C) : "";
    const histHTML = () => (H.hist || []).length > 1 ? `<h2 class="fr-h2">High school career</h2><ol class="cr-div">${H.hist.map((x) => `<li><b>${x.y} · ${HSY[x.yr][0].toUpperCase() + HSY[x.yr].slice(1)}${x.title ? " 🏆" : ""}</b><em>${x.w}-${x.l}${x.aw.length ? ` · ${esc(x.aw.join(", "))}` : ""}</em></li>`).join("")}</ol>
        <p class="in-note">Career: ${esc(seasonText(H.car))}</p>` : "";
    if (C.phase === "hsoff") {
      const nx = HSY[hsYr() + 1], rk = hsRank(H.score);
      h += `<div class="cr-card"><p class="cr-eye">${hsYear()} ${HSY[hsYr()].toUpperCase()} SEASON · ${esc(H.name.toUpperCase())}</p><b>${H.w}-${H.l}${H.title ? " · 🏆 State champions" : ""}</b>
        ${STORY && hsYr() === 1 ? (() => { const f = H.po.find((x) => x.kind === "State championship" && x.res); return `<p class="cr-line">🪑 Only got in when Pohama was up big, then played the second half of the state final${f ? ` vs ${esc(f.o)} (${f.res[0] > f.res[1] ? "W" : "L"} ${f.res[0]}-${f.res[1]})` : ""}</p><p class="cr-line">${esc(seasonText(H.sea))}${f && f.note ? ` · ${esc(f.note)}` : ""}</p>`; })()
          : `<p class="cr-line">${esc(seasonText(H.sea))} · ${H.sea.g || 0} game${H.sea.g === 1 ? "" : "s"}</p>`}
        ${H.aw.length ? `<ul class="cc-awards">${H.aw.map((a) => `<li>🏅 ${esc(a)}</li>`).join("")}</ul>` : ""}
        <p class="cr-up">You're a <b>${me.stars}★ recruit</b>: #${fmt(rk)} in the nation, #${posRank(rk, me.pos)} ${esc(me.pos)} · ${H.offers.length} offer${H.offers.length === 1 ? "" : "s"} · ⭐ +6 skill points from the offseason</p></div>
        ${upBanner()}<button class="cr-menub" data-act="hsnext">🏈 Start your ${nx} year →</button>` + histHTML();
      return h;
    }
    if (C.phase === "hsdone") {
      const gp = H.sea.g || 1;
      h += `<div class="cr-card"><p class="cr-eye">${hsYear()} SENIOR SEASON · ${esc(H.name.toUpperCase())}</p><b>${H.w}-${H.l}${H.title ? " · 🏆 State champions" : ""}</b>
        <p class="cr-line">${esc(seasonText(H.sea))} · ${gp} games</p>
        ${H.aw.length ? `<ul class="cc-awards">${H.aw.map((a) => `<li>🏅 ${esc(a)}</li>`).join("")}</ul>` : ""}
        <p class="cr-up">You started as a ${H.start}★ and finished as a <b>${me.stars}★ recruit</b>: #${fmt(hsRank(H.score))} in the nation, #${posRank(hsRank(H.score), me.pos)} ${esc(me.pos)}.</p></div>
        <button class="cr-menub" data-act="signing">✍️ Signing day${STORY ? "" : ": see your offers"} →</button>` + histHTML();
      return h;
    }
    const g = hsNext(), stNow = starsOf(H.score);
    h += resultCard(C.last) + upBanner();
    if (g) h += `<div class="fh-next"><span>${g.kind ? esc(g.kind.toUpperCase()) : `WEEK ${H.wk + 1} OF 10`} · ${H.w}-${H.l}</span><b>${g.home ? "vs" : "@"} ${esc(g.o)}</b>
        <p class="cr-nextsub">${HSY[hsYr()][0].toUpperCase() + HSY[hsYr()].slice(1)} year at ${esc(H.name)}${H.state ? ` (${esc(H.state)})` : ""}. ${STORY ? "Every big game moves your recruiting rank" : `Every big game moves your star rating and brings in offers${hsYr() < HSN ? ", and your senior year counts the most" : ""}`}. Spend skill points in the Player tab any time.</p>
        <button class="fh-go" data-act="hsplay">Play ${g.kind ? "the game" : `week ${H.wk + 1}`}</button>
        <button class="cr-sim" data-act="hssim">Sim the rest of the season</button></div>`;
    const rk = hsRank(H.score), mv = H.rkPrev ? H.rkPrev - rk : 0;
    h += `<div class="cr-card cc-recruit"><p class="cr-eye">RECRUITING</p><b>${stars(stNow)} ${stNow}★ recruit</b>
        <p class="cc-rkline"><b>#${fmt(rk)}</b> in the nation · <b>#${posRank(rk, me.pos)}</b> ${esc(me.pos)}${mv ? ` <span class="${mv > 0 ? "up" : "dn"}">${mv > 0 ? "▲" : "▼"}${fmt(Math.abs(mv))}</span>` : ""}</p>
        <i class="cc-bar"><u style="width:${clamp(Math.round(((H.score % 20) / 20) * 100), 3, 100)}%"></u></i><small>${stNow < 5 ? `Toward ${stNow + 1}★` : "Top of the class"}</small>
        <p class="in-note">${H.offers.length} offer${H.offers.length === 1 ? "" : "s"} so far</p>
        ${H.feed.length ? `<ul class="cc-feed">${H.feed.slice(0, 6).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
    return h;
  }
  function homeTab() {
    const me = C.me, s = C.season;
    let h = "";
    if (inHS()) return hsHome();
    if (C.ceremony) h += ceremonyHTML();
    if (C.phase === "season") {
      const g = s.games[s.wk];
      h += resultCard(C.last) + upBanner();
      h += `<div class="fh-next"><span>WEEK ${s.wk + 1} · ${s.w}-${s.l}${g.conf ? ` · ${esc(CONF(me.school))} GAME` : ""}</span>
        <b>${g.home ? "vs" : "@"} ${esc(rk(g.o))}${esc(NAME(g.o))} <small class="cc-prs">${C.lg.rec[g.o].w}-${C.lg.rec[g.o].l}</small></b>
        ${gamedayHTML(g)}${depthHTML()}
        <button class="fh-go" data-act="play">Play week ${s.wk + 1}</button>
        <button class="cr-sim" data-act="simall">Sim to the end of the season</button></div>`;
      h += `<div class="cr-snapwrap">${snapshot()}</div>`;
    } else if (C.phase === "post") {
      const g = myPostGame(), P = C.lg.post;
      h += resultCard(C.last) + upBanner();
      if (g) {
        const seed = P.seeds ? P.seeds.indexOf(me.school) : -1;
        h += `<div class="fh-next"><span>${seed >= 0 ? `PLAYOFF · #${seed + 1} SEED` : "POSTSEASON"} · ${s.w}-${s.l}</span><b>${esc(g.kind)}: ${esc(rk(g.o))}${esc(NAME(g.o))}</b>
          <button class="fh-go" data-act="play">Play the ${esc(g.kind)}</button><button class="cr-sim" data-act="simall">Sim to the end of the season</button></div>`;
      } else if (P.step === "playoff" && P.seeds && P.seeds.includes(me.school) && !P.rounds.some((r) => r.some((x) => (x[0] === me.school && x[2] < x[3]) || (x[1] === me.school && x[3] < x[2])))) {
        h += `<div class="fh-next"><span>PLAYOFF · #${P.seeds.indexOf(me.school) + 1} SEED · ${s.w}-${s.l}</span><b>🎉 First-round bye</b>
          <p class="cr-nextsub">You skip the first round. Watch who you'll play in the quarterfinal.</p>
          <button class="fh-go" data-act="advance">Watch the first round</button></div>`;
      } else {
        h += `${s.champ ? `<div class="pr-champ">🏆 <b>NATIONAL CHAMPIONS</b><span>${esc(NAME(me.school))} · ${s.year}</span></div>` : ""}
          <div class="fh-next"><span>${s.year} · ${s.w}-${s.l}</span><b>${P.step === "ccg" ? "Championship weekend: you're not in a title game" : "Your season's over"}</b>
          <p class="cr-nextsub">${P.step === "ccg" ? "Watch the title games. Then the Heisman is handed out and the playoff field comes out. You could still get in." : "Finish the season to see the champion and your awards."}</p>
          ${P.step === "ccg" ? `<button class="fh-go" data-act="advance">Watch championship weekend</button>` : `<button class="fh-go" data-act="close">See your awards →</button>`}</div>`;
      }
      h += `<div class="cr-snapwrap">${snapshot()}</div>`;
    } else if (C.phase === "off") h += offseason();
    else if (C.phase === "portal") h += offersView(true);
    else if (C.phase === "done") h += doneCard();
    return h;
  }
  // the League tab: leaders, standings, scores, the Top 25 and the Heisman race
  function leagueTab() {
    const v = ui.lv || "heisman", me = C.me, lg = C.lg;
    let h = `<div class="fr-seg fh-seg">${[["heisman", "Heisman"], ["leaders", "Leaders"], ["top", "Top 25"], ["standings", "Standings"], ["scores", "Scores"]].map(([k, l]) => `<button class="fr-segb${v === k ? " on" : ""}" data-lv="${k}">${l}</button>`).join("")}</div>`;
    if (!lg) return h + `<div class="fh-empty">The season hasn't started.</div>`;
    if (v === "heisman") {
      const H = lg.heis && C.phase !== "season" ? null : heismanRace();
      if (lg.heis && C.phase !== "season") {
        h += `<p class="fh-sub">${C.season.year} Heisman finalists</p><ol class="cc-heis">${lg.heis.map((x, j) => `<li class="${x.me ? "me" : ""}${j === 0 ? " won" : ""}"><span>${j === 0 ? "🏆" : j + 1}</span><b>${esc(x.me ? me.name : x.n)}${x.me ? " (you)" : ""}</b><em>${esc(x.p)} · ${esc(NAME(x.t))}</em></li>`).join("")}</ol>`;
      } else if (!H.length) h += `<div class="fh-empty">The race starts after week 1.</div>`;
      else {
        const lead = H[0].v || 1, i = H.findIndex((r) => r.me);
        const row = (r, n) => `<li class="${r.me ? "me" : ""}"><span>${n}</span><b>${esc(r.n)}${r.me ? " (you)" : ""}</b><em>${esc(r.p)} · ${esc(ABBR(r.t))} ${lg.rec[r.t].w}-${lg.rec[r.t].l} · ${esc(heisLine(r.st, r.p))}</em><i class="cc-bar"><u style="width:${Math.round(100 * Math.max(0, r.v) / lead)}%"></u></i></li>`;
        h += `<p class="fh-sub">Heisman race after week ${C.season.wk}. Big numbers count most, and so does winning. The trophy goes to #1 after championship weekend.</p>
          <ol class="cc-heis">${H.slice(0, 10).map((r, j) => row(r, j + 1)).join("")}${i >= 10 ? `<li class="gap">…</li>${row(H[i], i + 1)}` : ""}</ol>`;
      }
    } else if (v === "leaders") {
      const mine = KEY[me.pos], all = ["py", "ptd", "ry", "rtd", "rec", "rcy", "rctd", "tkl", "sck", "dint", "pbu"];
      const keys = [...mine, ...all.filter((x) => !mine.includes(x))], k = keys.includes(ui.lk) ? ui.lk : keys[0];
      const L = leaders(k), i = L.findIndex((r) => r.me);
      const row = (r, n) => `<li class="${r.me ? "me" : ""}${r.duo ? " duo" : ""}"><span>${n}</span><b>${esc(r.n)}${r.me ? " (you)" : r.duo ? " 👥" : ""}</b><em>${esc(ABBR(r.t))} · ${r.p}</em><strong>${fmt(r.v)}</strong></li>`;
      h += `<div class="fr-chips">${keys.map((x) => `<button class="fr-chip${x === k ? " on" : ""}" data-lk2="${x}">${esc(STAT[x])}</button>`).join("")}</div>
        <p class="fh-sub">${C.season.year} college football leaders</p>
        <ol class="cr-leaders">${L.slice(0, 15).map((r, j) => row(r, j + 1)).join("")}${(() => { const di = L.findIndex((r) => r.duo), ex = [i, di].filter((x) => x >= 15).sort((a, b) => a - b); return ex.length ? `<li class="gap">…</li>${ex.map((x) => row(L[x], x + 1)).join("")}` : ""; })()}</ol>`;
    } else if (v === "top") {
      h += `<ol class="pr-top">${topTeams(25).map((t, i) => `<li class="${t === me.school ? "me" : ""}"><span>${i + 1}</span>${badge(t)}<b>${esc(NAME(t))}</b><small>${lg.rec[t].w}-${lg.rec[t].l}</small></li>`).join("")}</ol>`;
    } else if (v === "standings") {
      h += `<div class="cr-stand">${CONFS.map((c) => `<div><p class="fh-sub">${esc(c)}</p><ol class="cr-div">${confTable(c).map((t) => `<li class="${t === me.school ? "me" : ""}"><b>${esc(ABBR(t))}</b><em>${lg.rec[t].cw}-${lg.rec[t].cl} · ${lg.rec[t].w}-${lg.rec[t].l}</em></li>`).join("")}</ol></div>`).join("")}</div>`;
    } else {
      const wk = clamp(ui.sw || Math.max(1, C.season.wk), 1, 12);
      h += `<div class="cr-wkpick"><button data-sw="${wk - 1}" ${wk <= 1 ? "disabled" : ""}>‹</button><b>Week ${wk}</b><button data-sw="${wk + 1}" ${wk >= 12 ? "disabled" : ""}>›</button></div>
        <ol class="cr-scores">${lg.sched[wk - 1].map((g) => {
          const done = g[2] != null, mine = g[0] === me.school || g[1] === me.school;
          return `<li class="${mine ? "me" : ""}"><span class="${done && g[2] > g[3] ? "w" : ""}">${esc(ABBR(g[0]))} <b>${done ? g[2] : ""}</b></span><i>@</i><span class="${done && g[3] > g[2] ? "w" : ""}">${esc(ABBR(g[1]))} <b>${done ? g[3] : ""}</b></span></li>`;
        }).join("")}</ol>`;
    }
    return h;
  }
  function offseason() {
    const me = C.me, last = me.seasons[me.seasons.length - 1], n = projPick();
    let canDeclare = me.seasons.length >= 3, mustDeclare = me.yr >= 4 && !last.rs;
    const nextYr = last.rs ? me.yr : me.yr + 1, o = pairOff();
    if (o) {                                           // Story Mode: the boys declare for the same draft
      const ol = o.me.seasons[o.me.seasons.length - 1];
      mustDeclare = mustDeclare || (o.me.yr >= 4 && !(ol && ol.rs));
      canDeclare = (canDeclare && o.me.seasons.length >= 3) || mustDeclare;
    }
    return `<div class="cr-card"><p class="cr-eye">${last.y} SEASON · ${last.rs ? "REDSHIRT YEAR" : `${YR[last.yr].toUpperCase()} YEAR`}</p><b>${last.w}-${last.l} · ${esc(last.result)}</b>
        <p class="cr-line">${esc(seasonText(last.line))}${last.rs ? " (redshirt: you didn't play)" : last.st ? "" : " (mostly a backup)"}</p>
        ${last.heis === "finalist" ? `<p class="in-note">🎟 Heisman finalist! You were in New York, but someone else took it home.</p>` : ""}
        ${last.aw.length ? `<ul class="cc-awards">${last.aw.map((a) => `<li>${a === "Heisman Trophy" ? "🏆" : a.includes("champion") ? "💍" : "🏅"} ${esc(a)}</li>`).join("")}</ul>` : `<p class="in-note">No awards this year.</p>`}
        <p class="cr-up">⭐ +${C.grow || 0} skill points from awards and spring practice · 💰 $${fmt(last.nil / 1000)}K NIL</p></div>
      ${upBanner()}
      <div class="cr-card"><p class="cr-eye">NFL DRAFT PROJECTION</p><b>${projText(n)}</b><p class="in-note">Raise it with a higher overall and more awards.</p></div>
      <button class="cr-upb" data-tab="player">💰 You have ${money(me.cash || 0)} in NIL money. Spend it in the Player tab →</button>
      <div class="cc-offbtns">
      ${canDeclare ? `<button class="cr-menub" data-act="declare">🎓 ${o ? "Declare together for" : "Declare for"} the ${last.y + 1} NFL Draft</button>${o ? `<p class="in-note">${esc(me.name.split(" ")[0])} and ${esc(o.me.name.split(" ")[0])} enter the same draft.${mustDeclare ? " One of them is out of college eligibility, so both go now." : ""}</p>` : ""}` : ""}
      ${mustDeclare ? "" : `<button class="${canDeclare ? "cr-menub alt" : "cr-menub"}" data-act="return">${canDeclare ? "Come back for another year" : `Start your ${(me.rsUsed ? "redshirt " : "") + YR[nextYr].toLowerCase()} season →`}</button>`}
      ${mustDeclare ? "" : `<button class="cr-menub alt" data-act="portal">🔁 Enter the transfer portal</button>`}</div>`;
  }
  function doneCard() {
    const me = C.me, rec = me.seasons.reduce((a, x) => [a[0] + x.w, a[1] + x.l], [0, 0]), schools = [...new Set(me.seasons.map((x) => x.school))];
    return `<div class="fr-result cr-sum">${jersey(100, "happy", true)}<span class="fr-eyebrow">COLLEGE CAREER COMPLETE</span><h2 class="fr-big">${esc(me.name)}</h2>
        <p class="in-note">${esc(me.pos)} · ${schools.map((t) => esc(NAME(t))).join(" → ")} · ${me.seasons.length} season${me.seasons.length === 1 ? "" : "s"} · ${rec[0]}-${rec[1]} · $${fmt((me.nil || 0) / 1000)}K NIL</p>
        <p class="cr-line">${esc(seasonText(me.car))}</p></div>
      <div class="cr-card"><p class="cr-eye">NFL DRAFT PROJECTION</p><b>${projText(projPick())}</b></div>
      ${chCard()}
      <button class="cr-menub" data-act="pro">🏈 ${STORY && duo() && duo().phase === "done" ? "Go pro: start both NFL careers" : "Go pro: start your NFL career"}</button>
      <p class="in-note">Your player goes to the combine and the draft in the pro Career with his look, name, ${me.pos2 ? `main position (${esc(me.pos)}), ` : "position, "}style, school and college resume.</p>
      <p class="in-note">When his NFL career ends, you can start his son's career (Legacy mode).</p>`;
  }
  function statsTab() {
    const me = C.me, v = ui.stv;
    let h = `<div class="fr-seg fh-seg">${[["log", "Game log"], ["seasons", "Seasons"]].map(([k, l]) => `<button class="fr-segb${v === k ? " on" : ""}" data-stv="${k}">${l}</button>`).join("")}</div>`;
    if (v === "log") {
      if (C.hs && inHS()) {
        const hg = C.hs.games.concat(C.hs.po).filter((x) => x.res);
        return h + (hg.length ? `<ol class="cr-log">${hg.slice().reverse().map((x) => { const won = x.res[0] > x.res[1]; return `<li class="${won ? "w" : "l"}"><span>${x.kind ? "🏆" : `W${C.hs.games.indexOf(x) + 1}`}</span><b>${x.home ? "vs" : "@"} ${esc(x.o)} <em>${won ? "W" : "L"} ${x.res[0]}-${x.res[1]}</em></b><i>${x.bench ? "Didn't play" : esc(lineText(x.line))}</i></li>`; }).join("")}</ol>` : `<div class="fh-empty">No games yet.</div>`);
      }
      const s = C.season, g = s ? s.games.concat(s.post).filter((x) => x.res) : [];
      h += g.length ? `<ol class="cr-log">${g.slice().reverse().map((x) => { const won = x.res[0] > x.res[1]; return `<li class="${won ? "w" : "l"}"><span>${x.kind ? "🏆" : `W${s.games.indexOf(x) + 1}`}</span><b>${x.kind ? esc(x.kind) + " vs" : x.home ? "vs" : "@"} ${esc(ABBR(x.o))} <em>${won ? "W" : "L"} ${x.res[0]}-${x.res[1]}</em></b><i>${esc(lineText(x.line))}</i></li>`; }).join("")}</ol>`
        : `<div class="fh-empty">No games yet this season.</div>`;
    } else {
      const rows = me.seasons.map((x) => `<tr><td>${x.y}${x.aw.length ? " 🏅" : ""}</td><td>${esc(ABBR(x.school))}</td><td>${x.rs ? "RS" : YR[x.yr].slice(0, 2).toUpperCase()}</td><td class="num">${x.w}-${x.l}</td><td>${esc(seasonText(x.line))}</td></tr>`).join("");
      h += me.seasons.length ? `<div class="fh-tablewrap"><table class="fh-table cr-table"><thead><tr><th>Year</th><th>School</th><th>Yr</th><th class="num">Team</th><th>Your stats</th></tr></thead><tbody>${rows}
        <tr class="tot"><td>Career</td><td></td><td></td><td></td><td>${esc(seasonText(me.car))}</td></tr></tbody></table></div>` : `<div class="fh-empty">Finish a season to see it here.</div>`;
    }
    return h;
  }
  // ---------- your team's roster: the league's starters, then real backups (year one), then made-up depth. Built once a season ----------
  const RDEPTH = { QB: 3, RB: 3, WR: 5, TE: 2, OT: 4, IOL: 5, EDGE: 3, IDL: 3, LB: 3, CB: 4, S: 3 };
  function teamRoster() {
    const s = C.season, t = C.me.school;
    if (s.roster) return s.roster;
    const out = [], seen = new Set(), realPool = {};
    if (C.year === 2026 && RAW.players) for (const [n, p, school, rank, , , cr] of RAW.players.concat((RAW.roster || []).map(([n, p, sc, r]) => [n, p, sc, 0, "", 0, r])))
      if (school === NAME(t) && RDEPTH[p]) (realPool[p] = realPool[p] || []).push({ n, r: cr || Math.round(91 - 19 * Math.min(rank - 1, 367) / 367) });
    for (const pos of Object.keys(RDEPTH)) {
      const list = C.lg.pl.filter((x) => x.t === t && x.p === pos).map((x) => ({ n: x.n, r: x.r }));
      list.forEach((x) => seen.add(x.n));
      for (const x of (realPool[pos] || []).sort((a, b) => b.r - a.r)) if (list.length < RDEPTH[pos] && !seen.has(x.n)) { list.push(x); seen.add(x.n); }
      while (list.length < RDEPTH[pos]) {
        const top = list.length ? Math.min(...list.map((x) => x.r)) : 80;
        const cap = pos === C.me.pos ? Math.min(top - 1, C.me.rating - 3) : top - 1;      // made-up backups at your spot sit behind you
        list.push({ n: `${pick(FIRST)} ${pick(LAST)}`, r: Math.round(clamp(norm(54 + PR(t) * 4, 4), 48, Math.max(50, cap))) });
      }
      list.sort((a, b) => b.r - a.r);
      for (const x of list) out.push({ p: pos, n: x.n, r: x.r });
    }
    s.roster = out;
    return out;
  }
  function teamTab() {
    if (inHS()) return STORY ? hsTeamTab() : "";
    const me = C.me, s = C.season, t = me.school, dc = s && s.dc;
    let h = `<div class="cr-card cc-school"><div class="cc-school-top">${badge(t, true)}<div><b>${esc(NAME(t))}</b><span>${esc(CONF(t))} · ${stars(PR(t))}</span></div></div>
        <p class="in-note">${s ? `${s.year}: ${s.w}-${s.l}` : ""} · You're ${starter() ? "the starter" : dc ? `the backup behind ${esc(dc.n)} (${dc.r})` : `a backup (starters here are ${Math.ceil(startLine(t))}+ overall)`}.</p></div>`;
    if (s && C.lg) {
      const R = teamRoster(), you = { p: me.pos, n: me.name, r: me.rating, me: true };
      const slot = (list) => starter() ? 0 : Math.min(list.length, 1 + list.slice(1).filter((x) => x.r > me.rating).length);
      const mine = R.filter((x) => x.p === me.pos).slice(0, 3);
      mine.splice(slot(mine), 0, you);
      h += `<h2 class="fr-h2">${me.pos} depth chart</h2>
        <ol class="cr-depth">${mine.map((p, i) => `<li class="${p.me ? "me" : ""}${i === 0 ? " st" : ""}"><span>${me.pos}${i + 1}</span><b>${esc(p.n)}${p.me ? " (you)" : ""}</b><em>${i === 0 ? "Starter" : "Backup"}</em><strong>${p.r}</strong></li>`).join("")}</ol>
        <p class="in-note">${starter() ? "The job is yours. Keep playing well to keep it." : "Win the job with big games off the bench (the battle meter on Home) or by passing his overall."}</p>
        <h2 class="fr-h2">Roster</h2>
        <div class="cc-roster">${Object.keys(RDEPTH).map((pos) => {
          const list = R.filter((x) => x.p === pos).map((x) => Object.assign({}, x));
          if (pos === me.pos) list.splice(slot(list), 0, you);
          return `<div><h3 class="cc-rh">${pos}</h3><ol class="cr-div">${list.map((x) => `<li class="${x.me ? "me" : ""}"><b>${esc(x.n)}${x.me ? " (you)" : ""}</b><em>${x.r}</em></li>`).join("")}</ol></div>`;
        }).join("")}</div>`;
    }
    return h + (s ? `<h2 class="fr-h2">Schedule</h2>${scheduleHTML()}` : "");
  }
  function playerTab() {
    const me = C.me;
    if (ui.edit) return `<h2 class="fr-h2">Your look</h2>${lookEditor(me.look)}<button class="fh-go cr-start" data-act="lookdone">Done</button>`;
    const two = !!me.pos2 && ui.side === 2, sm = two ? side2(me) : me, SK = two ? me.skills2 : me.skills, key = two ? "up2" : "up";
    const P = skillPlan(sm), style = (POS[sm.pos].arch.find((x) => x[0] === sm.arch) || [])[1] || "style";
    const sk = (SK_ORDER[sm.pos] || [0, 1, 2, 3, 4, 5, 6, 7]).map((i) => { const name = SKILLS[sm.pos][i];
      const v = SK[i], c = skillCost(v), cap = P.cap[i], can = (me.sp || 0) >= c && v < cap;
      return `<div class="cr-sk"><span>${P.order[0] === i ? "⭐ " : ""}${esc(name)}<small class="cr-skcap">max ${cap}</small></span><i><b style="width:${v}%"></b><u style="left:${cap}%"></u></i><strong>${v}</strong><button data-${key}="${i}" ${can ? "" : "disabled"} aria-label="Upgrade ${esc(name)}">+<small>${v >= cap ? "max" : `${c} pt${c > 1 ? "s" : ""}`}</small></button></div>`;
    }).join("");
    const sideSeg = me.pos2 ? `<div class="fr-seg fh-seg">${[[1, `${me.pos} · ${me.rating}`], [2, `${me.pos2} · ${me.rating2}`]].map(([k, l]) => `<button class="fr-segb${(ui.side || 1) === k ? " on" : ""}" data-side="${k}">${l}</button>`).join("")}</div>
        <p class="in-note">Two-way player: ${esc(me.pos2)} is about half your snaps. Both sides share the same skill points.</p>` : "";
    const ab = milestones().map(([t, opts]) => {
      const got = me.abil[t];
      if (got) { const a = abInfo(got); return `<div class="cr-ab on"><span>${t}</span><div><b>${esc(a[1])}</b><p>${esc(a[2])}</p></div></div>`; }
      if (me.rating >= t) return `<div class="cr-ab pick"><span>${t}</span><div><b>Pick one</b>${opts.map((o) => `<button data-ab="${t}:${o[0]}"><b>${esc(o[1])}</b><small>${esc(o[2])}</small></button>`).join("")}</div></div>`;
      return `<div class="cr-ab"><span>${t}</span><div><b>🔒 Reach ${t} overall</b><p>Choose: ${opts.map((o) => esc(o[1])).join(" or ")}</p></div></div>`;
    }).join("");
    const aw = me.awards.length ? `<h2 class="fr-h2">Trophy case</h2><ul class="cc-awards">${me.awards.slice().reverse().map((x) => `<li>${x.a === "Heisman Trophy" ? "🏆" : x.a.includes("champion") ? "💍" : "🏅"} ${x.y} ${esc(x.a)}</li>`).join("")}</ul>` : "";
    return chCard() + `<div class="cr-plr">${jersey(150, "happy", true)}<div><b>${me.rating}${me.pos2 ? `<small class="cc-r2"> / ${me.rating2} ${esc(me.pos2)}</small>` : ""}</b><span>overall</span><em>⭐ ${me.sp || 0} skill point${me.sp === 1 ? "" : "s"}</em>
        <p class="in-note">Earn points from every game, awards and spring practice. Your ${esc(style.toLowerCase())} style sets each skill's max.</p></div></div>
      <h2 class="fr-h2">Skills</h2>${sideSeg}${me.sp ? `<button class="cr-auto" data-act="auto">⚡ Auto upgrade${me.pos2 ? ` ${esc(sm.pos)}` : ""} <small>spend all ${me.sp} point${me.sp > 1 ? "s" : ""} for the most overall</small></button>` : ""}<div class="cr-skills">${sk}</div>
      <h2 class="fr-h2">Abilities</h2><div class="cr-abils">${ab}</div>
      ${inHS() ? "" : shopHTML()}
      ${STORY ? "" : `<button class="cr-link" data-act="look">✏️ Change your look</button>`}${aw}${familyHTML()}`;
  }
  function scheduleHTML() {
    const s = C.season;
    return `<ol class="pr-sched">${s.games.concat(s.post).map((g, i) => {
      const r = g.res ? `<em class="${g.res[0] > g.res[1] ? "w" : "l"}">${g.res[0] > g.res[1] ? "W" : "L"} ${g.res[0]}-${g.res[1]}</em>` : `<small>${stars(PR(g.o))}</small>`;
      return `<li><span>${g.kind ? "🏆" : "Wk " + (i + 1)}</span>${badge(g.o)}<b>${g.kind ? esc(g.kind) + ": " : g.home ? "" : "at "}${esc(NAME(g.o))}</b>${r}</li>`;
    }).join("")}</ol>`;
  }

  // notices float over the page instead of pushing it down, so a tap never lands on the wrong button
  let toastT = 0;
  function toast(html) {
    if (!html) return;
    let el = document.getElementById("cc-toast");
    if (!el) { el = document.createElement("div"); el.id = "cc-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.innerHTML = html; el.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 3800);
  }
  function draw(toTop) {
    if (STORY && STORY.soon) { app.innerHTML = STORY.teaser(); return; }   // Story Mode is "coming soon" (story.js; ?preview opens it)
    const wide = C && !ui.menu && !ui.load && !ui.create && C.phase !== "offers" && (C.me.school != null || C.hs);
    document.body.classList.toggle("cr-wide", !!wide);
    const y = window.scrollY;
    if (ui.menu || (!C && !ui.create && !ui.load)) app.innerHTML = `<div class="cr-body">${msg()}${menuView()}</div>`;
    else if (ui.load) app.innerHTML = `<div class="cr-body">${msg()}${careersView()}</div>`;
    else if (!C || ui.create) app.innerHTML = `<div class="cr-body">${msg()}${createView()}</div>`;
    else if (C.phase === "offers") app.innerHTML = `<div class="cr-body">${msg()}${offersView(false)}</div>`;
    else {
      const body = { home: homeTab, league: leagueTab, stats: statsTab, team: teamTab, player: playerTab }[ui.tab]();
      app.innerHTML = `<div class="cr-desk"><aside class="cr-side">${sidebar()}</aside><div class="cr-main">${header()}<div class="fh-body">${body}</div></div></div>`;
      toast(msg());
    }
    if (toTop) top(); else window.scrollTo(0, y);
    if (STORY && STORY.bgm) STORY.bgm(C && !ui.menu && !ui.load && !ui.create && C.phase !== "offers" && !inHS() ? "career_col" : "career_hs");   // Story Mode: music between chapters
  }

  // ---------- taps ----------
  const keep = () => { const n = document.getElementById("cc-name"), u = document.getElementById("cc-num"); if (n && ui.f) ui.f.name = n.value; if (u && ui.f) ui.f.num = u.value.replace(/\D/g, "").slice(0, 2) || "1"; };
  app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const act = b.dataset.act, d = b.dataset;
    const L = ui.create || !C ? ui.f && ui.f.look : C && C.me.look;
    if (d.skin != null && L) { keep(); L.skin = +d.skin; if (C && !ui.create) saveAll(); return draw(); }
    if (d.lk && L) { keep(); if (d.lk === "random") Object.assign(L, randLook()); else { const n = LOOK_OPTS.find((o) => o[0] === d.lk)[2]; L[d.lk] = (L[d.lk] + Number(d.d) + n) % n; } if (C && !ui.create) saveAll(); return draw(); }
    if (d.pos) { keep(); ui.f.pos = d.pos; ui.f.arch = POS[d.pos].arch[0][0]; if (!TWO[d.pos]) ui.f.two = false; return draw(); }
    if (d.arch) { keep(); ui.f.arch = d.arch; return draw(); }
    if (d.stars) { keep(); ui.f.stars = +d.stars; return draw(); }
    if (d.mode != null && ui.f) { keep(); ui.f.mode = d.mode; return draw(); }
    if (act === "two" && ui.f) { keep(); ui.f.two = !ui.f.two; return draw(); }
    if (act === "nolegacy" && ui.f) { keep(); try { localStorage.removeItem(NEXT); } catch (e) { /* ignore */ } delete ui.f.legacy; ui.f.name = ""; return draw(); }
    if (d.tab) { ui.tab = d.tab; ui.edit = false; if (d.lv) ui.lv = d.lv; return draw(true); }
    if (d.lv) { ui.lv = d.lv; return draw(); }
    if (d.lk2) { ui.lk = d.lk2; return draw(); }
    if (d.sw) { ui.sw = +d.sw; return draw(); }
    if (d.stv) { ui.stv = d.stv; return draw(); }
    if (d.up != null) { upgrade(+d.up); saveAll(); return draw(); }
    if (d.up2 != null) { upgrade2(+d.up2); saveAll(); return draw(); }
    if (d.side) { ui.side = +d.side; return draw(); }
    if (act === "auto") { autoUp(!!C.me.pos2 && ui.side === 2); saveAll(); return draw(); }
    if (d.ab) { const [t, id] = d.ab.split(":"); C.me.abil[t] = id; C.flash = `New ability: ${abInfo(id)[1]}!`; buzz("SUCCESS"); saveAll(); return draw(); }
    if (d.load) return loadCareer(d.load);
    if (d.del) { if (ui.del === d.del) deleteCareer(d.del); else { ui.del = d.del; draw(); } return; }
    if (d.offer != null) {
      const x = C.offers[+d.offer], me = C.me;
      if (C.phase === "portal") { C.flash = `🔁 You transferred to ${NAME(x.t)}.`; if (!lastRS()) me.yr++; C.year++; }
      else C.flash = `✍️ You signed with ${NAME(x.t)}!`;
      me.school = x.t; me.nil = (me.nil || 0) + x.nil; C.promise = x.start ? x.t : null; me.cash = (me.cash || 0) + x.nil;
      const o = STORY && duo(), share = inCol(o) && o.season.year === C.year && o.phase === "season" && o.season.wk === 0 ? { lg: o.lg, pr: o.pr } : null;
      delete C.offers; newSeason(share);
      if (o && o.me.school != null && o.phase === "off" && o.year === C.year - 1) { const sh = { lg: C.lg, pr: C.pr }; swapDuo(); startNext(sh); swapDuo(); }   // the other boy's next season starts in the same league
      ui = freshUi(); saveAll(); return draw(true);
    }
    if (act === "menu") { ui = freshUi({ menu: true }); return draw(true); }
    if (act === "storyload") { ui = freshUi({ load: true }); return draw(true); }
    if (act === "cont") { ui = freshUi(); return draw(true); }
    if (act === "newc") { if (STORY) { if (C && !shelve()) return draw(); C = null; ui = freshUi({ create: true }); ui.f = null; return STORY.play(1, () => draw(true)); } return newCareer(); }
    if (act === "loadopen") { ui = freshUi({ load: true }); return draw(true); }
    if (act === "look") { ui.edit = true; return draw(); }
    if (act === "lookdone") { ui.edit = false; saveAll(); return draw(); }
    if (d.buy) { buy(d.buy); saveAll(); return draw(); }
    if (act === "envelope") { C.ceremony = "reveal"; if ((C.lg.heis[0] || {}).me) buzz("SUCCESS"); saveAll(); return draw(true); }
    if (act === "cerdone") { C.ceremony = null; saveAll(); return draw(true); }
    if ((act === "hsplay" || act === "hssim") && needCh2()) return playCh2();
    if (act === "hsplay") { duoRun(hsPlay); saveAll(); return draw(true); }
    if (act === "hssim") { while (C.phase === "hs" && !needCh2()) duoRun(hsPlay); if (needCh2()) return playCh2(); saveAll(); return draw(true); }
    if (act === "swap" && duo()) { swapDuo(); ui = freshUi({ tab: ui.tab }); saveAll(); return draw(true); }
    if (act === "hsnext" && C.phase === "hsoff" && STORY && hsYr() === HSN - 1 && !(C.story && C.story.s3) && STORY.has(3)) {
      const mark = (X) => { X.story = Object.assign(X.story || {}, { s3: 1 }); X.hs.feed = X.hs.feed || []; X.hs.feed.unshift("🏈 Virginia Tech's Coach Janklin came to the house: a tryout invite and a workout this weekend."); };
      mark(C); if (duo()) mark(duo());
      C.flash = "📇 Coach Janklin left his card: Virginia Tech wants you both.";
      saveAll();
      return STORY.play(3, () => { const nb = document.createElement("button"); nb.dataset.act = "hsnext"; app.appendChild(nb); nb.click(); nb.remove(); }, storyInfo());
    }
    if (act === "hsnext" && C.phase === "hsoff") {
      nextHSYear(); C.phase = "hs"; ui.tab = "home";
      const m = duo();
      if (m && m.phase === "hsoff") {                // the other boy starts the same season: same schedule
        const H = C.hs, keep = { tr: H.tr, games: H.games.map((g) => ({ o: g.o, r: g.r, home: g.home, res: null })), roster: JSON.parse(JSON.stringify(H.roster || null)) };
        swapDuo(); nextHSYear(); C.phase = "hs"; C.hs.tr = keep.tr; C.hs.games = keep.games; if (keep.roster) C.hs.roster = keep.roster; swapDuo();
      }
      saveAll(); return draw(true);
    }
    if (act === "signing" && STORY) {
      const m = duo();
      if (m && m.phase !== "hsdone") { C.flash = `Finish ${m.me.name.split(" ")[0]}'s senior season first.`; return draw(); }
      C.phase = "offers"; C.offers = []; C.ssign = true; saveAll(); return draw(true);
    }
    if (d.ssign) {                                   // Tyrese picks: Virginia Tech with Thomas, or his own path at UVA
      const vt = SCHOOLS.findIndex((x) => x[0] === "Virginia Tech"), uva = SCHOOLS.findIndex((x) => x[0] === "Virginia");
      const sign = (X, t) => {
        const keepC = C; C = X;
        C.me.school = t; C.me.nil = 12000; C.me.cash = (C.me.cash || 0) + 12000; C.promise = null;
        delete C.offers; delete C.ssign; C.story = Object.assign(C.story || {}, { path: d.ssign });
        C.flash = `✍️ ${C.me.name.split(" ")[0]} signed with ${NAME(t)}${t === vt ? " (Coach Janklin)" : ""}!`;
        newSeason(shareLg); shareLg = shareLg || { lg: C.lg, pr: C.pr }; C = keepC;
      };
      let shareLg = null;
      const tyrese = C.me.who === "tyrese" ? C : duo(), thomas = C.me.who === "thomas" ? C : duo();
      if (thomas) sign(thomas, vt);
      if (tyrese) sign(tyrese, d.ssign === "uva" ? uva : vt);
      ui = freshUi(); saveAll(); count("story-sign-" + d.ssign, "Story Mode: signing day"); return draw(true);
    }
    if (act === "signing") {
      C.offers = hsOffers();
      const ch = C.ch && C.ch.id, bama = SCHOOLS.findIndex((x) => x[0] === "Alabama");
      if (ch === "walkon" && bama >= 0) C.offers = [{ t: bama, nil: 0, start: false }];
      if (ch === "small") { const low = Math.min(...SCHOOLS.map((x, i) => PR(i))), pool = SCHOOLS.map((x, i) => i).filter((i) => PR(i) === low); C.offers = [{ t: pick(pool), nil: 15000, start: true }]; }
      C.phase = "offers"; saveAll(); return draw(true);
    }
    if (act === "offers" && STORY) {
      const make = (P) => {
        C = { v: 1, year: 2030, story: { ch: [1] }, phase: "offers", me: { name: P.name, who: P.key, pos: P.pos, arch: P.arch, num: P.num, stars: 3, look: Object.assign({}, P.look), rating: START[3] - P.behind + ri(-1, 1), yr: 1, hype: 15, nil: 0, awards: [], seasons: [], car: blank(), xp: 0, school: null } };
        initSkills(C.me);
        C.me.cash = 0; C.me.sp = 8;
        return C;
      };
      const [P1, P2] = STORY.players;
      const B = make(P2), A = make(P1), run = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      A.story.run = B.story.run = run;                                 // their NFL careers will share one league
      try { localStorage.removeItem("bhg-story-picks"); } catch (e) { /* ignore */ }   // a new story: no draft picks taken yet
      A.hs = makeHS(); A.hs.tr = 64; A.hs.roster = hsRosterNew(A.hs); A.phase = "hs";
      B.hs = JSON.parse(JSON.stringify(A.hs)); B.phase = "hs";    // same school, same schedule
      A.flash = `🏈 Freshman year at ${STORY.school}. ${STORY.coach} gave you number ${P1.num}.`;
      B.flash = `🏈 Freshman year at ${STORY.school}. Number ${P2.num}, quarterback.`;
      C = A; C.duo = { other: B };
      ui = freshUi(); saveAll(); count("story-start", "Story Mode: new story"); return draw(true);
    }
    if (act === "chapter") { STORY.play(+d.ch || 1, () => draw(true), storyInfo()); return; }
    if (act === "offers") {
      keep();
      const f = ui.f;
      if (f.name.trim().length < 2) { const m = document.getElementById("cc-msg"); m.hidden = false; m.textContent = "Give your player a name."; return; }
      C = { v: 1, year: 2026, phase: "offers", me: { name: f.name.trim(), pos: f.pos, arch: f.arch, num: f.num, stars: f.stars, look: f.look, rating: START[f.stars] - 6 + ri(-1, 1), yr: 1, hype: f.stars * 5, nil: 0, awards: [], seasons: [], car: blank(), xp: 0, school: null } };
      const chs = f.mode && CH[f.mode];
      if (chs && chs.stars) { C.me.stars = chs.stars; C.me.hype = chs.stars * 5; C.me.rating = START[chs.stars] - 6 + ri(-1, 1); }
      if (chs) C.ch = { id: f.mode };
      if (f.legacy) {                                 // the family name: +1★ and a head start
        C.me.stars = Math.min(5, C.me.stars + 1); C.me.hype = C.me.stars * 5; C.me.rating += 3;
        C.legacy = { fam: f.legacy.fam };
        try { localStorage.removeItem(NEXT); } catch (e) { /* ignore */ }
      }
      if (f.two && TWO[f.pos]) C.me.pos2 = TWO[f.pos];
      initSkills(C.me);
      if (C.me.pos2) initTwoWay(C.me);
      C.me.cash = 0;
      C.me.sp = 8;
      C.hs = makeHS(); C.phase = "hs";
      ui = freshUi(); saveAll(); count("college-start", "College Career: new player"); return draw(true);
    }
    if (act === "play") { if (C.phase === "season") duoCol(playWeek); else if (myPostGame()) duoCol(advancePost); saveAll(); return draw(true); }
    if (act === "simall") {
      const both = colSync(), o = duo();
      while (C.phase === "season") duoCol(playWeek);
      while (C.phase === "post" && C.lg.post.step !== "done" && (aliveOf(C) || (both && aliveOf(o)))) duoCol(advancePost);
      saveAll(); return draw(true);
    }
    if (act === "rs" && canRS()) { C.season.rs = true; C.flash = "🎽 You're redshirting this year. You keep the year of eligibility."; saveAll(); return draw(); }
    if (act === "unrs" && canRS()) { C.season.rs = false; C.flash = "You're back in uniform."; saveAll(); return draw(); }
    if (act === "advance") { duoCol(advancePost); saveAll(); return draw(true); }
    if (act === "close") {
      const both = colSync();
      if (both) duoCol(finishPost);
      closeSeason(); chCheckSeason();
      if (both) { swapDuo(); closeSeason(); chCheckSeason(); C.pr = C.duo.other.pr.slice(); swapDuo(); }   // both boys' seasons end together
      saveAll(); return draw(true);
    }
    if ((act === "return" || act === "stay") && STORY && duo() && duo().me.school != null && duo().year === C.year && duo().phase !== "done") {
      const o = duo();                                  // the next season starts for both boys, in one league
      if (o.phase !== "off") { C.flash = `Finish ${o.me.name.split(" ")[0]}'s offseason first.`; return draw(); }
      if (act === "stay") delete C.offers;
      startNext();
      const share = { lg: C.lg, pr: C.pr };
      swapDuo(); delete C.offers; startNext(share); swapDuo();
      saveAll(); return draw(true);
    }
    if (act === "return") { if (!lastRS()) C.me.yr++; C.year++; newSeason(); C.last = null; saveAll(); return draw(true); }
    if (act === "portal") {
      const last = C.me.seasons[C.me.seasons.length - 1];
      C.offers = makeOffers(C.me.stars, clamp(ptsMe(last.line) / (last.line.g || 1) / baseOf(C.me), 0.3, 1.4));
      C.phase = "portal"; saveAll(); return draw(true);
    }
    if (act === "stay") { delete C.offers; if (!lastRS()) C.me.yr++; C.year++; newSeason(); C.last = null; saveAll(); return draw(true); }
    if (act === "declare") {
      const o = duo();
      if (STORY && o && o.me.school != null && o.phase !== "done" && o.phase !== "pro") {   // Story Mode: both boys declare together
        if (o.phase !== "off" || o.year !== C.year) { C.flash = `Finish ${o.me.name.split(" ")[0]}'s season first.`; return draw(); }
        chCheckDeclare(); C.phase = "done"; swapDuo(); chCheckDeclare(); C.phase = "done"; swapDuo();
      } else { chCheckDeclare(); C.phase = "done"; }
      saveAll(); return draw(true);
    }
    if (act === "legacy") return startLegacy();
    if (act === "pro") return goPro();
  });
  app.addEventListener("input", (e) => { if (e.target.id === "cc-name" || e.target.id === "cc-num") keep(); });

  // ---------- start ----------
  C = load();
  if (C) { fixSave(C); if (!C.id || !idx().some((x) => x.id === C.id)) saveAll(); }
  if (STORY && C && C.phase === "pro" && duo() && duo().phase !== "pro") { swapDuo(); saveAll(); }   // the other boy still has to go pro
  ui = freshUi({ menu: true });
  if (/[?&]cctest\b/.test(location.search)) window.__cc = { get C() { return C; }, draw };
  if (/[?&]legacy\b/.test(location.search) && famLoad(NEXT)) newCareer();      // a son from the pro Career
  else draw();
  loadArt();
})();
