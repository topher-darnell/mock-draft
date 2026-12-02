/*
  The Process: a college football dynasty. Take over a program, play 12-game seasons, conference title
  games and the 12-team playoff, send your stars to the NFL Draft, then recruit high schoolers and work the
  transfer portal. Year one starts with the real 2027 draft prospects on their real schools; everyone
  else (and every recruit after that) is made up.

  Data: <script id="pr-data"> built by mockdraft/build_pages.py
    players: [name, position, school, big-board rank, year, projected NFL pick]
    order:   the 2027 first-round order (NFL team names)
  Saved on this device (localStorage "bhg-process-save").
*/
(function () {
  "use strict";
  const app = document.getElementById("pr-app");
  const dataEl = document.getElementById("pr-data");
  if (!app || !dataEl) return;
  const RAW = JSON.parse(dataEl.textContent);
  const SAVE_KEY = "bhg-process-save", BEST_KEY = "bhg-process-best";

  // ---------- the 68 programs: [name, short, conference, prestige 1-5, color] ----------
  const SCHOOLS = [
    ["Alabama", "ALA", "SEC", 5, "#9E1B32"], ["Arkansas", "ARK", "SEC", 3, "#9D2235"], ["Auburn", "AUB", "SEC", 4, "#0C2340"], ["Florida", "UF", "SEC", 4, "#0021A5"],
    ["Georgia", "UGA", "SEC", 5, "#BA0C2F"], ["Kentucky", "UK", "SEC", 3, "#0033A0"], ["LSU", "LSU", "SEC", 5, "#461D7C"], ["Mississippi State", "MSST", "SEC", 3, "#660000"],
    ["Missouri", "MIZ", "SEC", 3, "#B8901E"], ["Oklahoma", "OU", "SEC", 4, "#841617"], ["Ole Miss", "MISS", "SEC", 4, "#CE1126"], ["South Carolina", "SC", "SEC", 3, "#73000A"],
    ["Tennessee", "TENN", "SEC", 4, "#E87500"], ["Texas", "TEX", "SEC", 5, "#BF5700"], ["Texas A&M", "TAMU", "SEC", 4, "#500000"], ["Vanderbilt", "VAN", "SEC", 3, "#866D4B"],
    ["Illinois", "ILL", "Big Ten", 3, "#E84A27"], ["Indiana", "IU", "Big Ten", 5, "#990000"], ["Iowa", "IOWA", "Big Ten", 3, "#B89A00"], ["Maryland", "MD", "Big Ten", 2, "#E03A3E"],
    ["Michigan", "MICH", "Big Ten", 4, "#00274C"], ["Michigan State", "MSU", "Big Ten", 3, "#18453B"], ["Minnesota", "MINN", "Big Ten", 3, "#7A0019"], ["Nebraska", "NEB", "Big Ten", 3, "#E41C38"],
    ["Northwestern", "NU", "Big Ten", 2, "#4E2A84"], ["Ohio State", "OSU", "Big Ten", 5, "#BB0000"], ["Oregon", "ORE", "Big Ten", 5, "#154733"], ["Penn State", "PSU", "Big Ten", 4, "#041E42"],
    ["Purdue", "PUR", "Big Ten", 2, "#9D7F3A"], ["Rutgers", "RUTG", "Big Ten", 2, "#CC0033"], ["UCLA", "UCLA", "Big Ten", 3, "#2D68C4"], ["USC", "USC", "Big Ten", 4, "#990000"],
    ["Washington", "UW", "Big Ten", 3, "#4B2E83"], ["Wisconsin", "WIS", "Big Ten", 3, "#C5050C"],
    ["Boston College", "BC", "ACC", 2, "#98002E"], ["California", "CAL", "ACC", 2, "#003262"], ["Clemson", "CLEM", "ACC", 4, "#F56600"], ["Duke", "DUKE", "ACC", 3, "#003087"],
    ["Florida State", "FSU", "ACC", 4, "#782F40"], ["Georgia Tech", "GT", "ACC", 3, "#A08C4A"], ["Louisville", "LOU", "ACC", 3, "#AD0000"], ["Miami (FL)", "MIA", "ACC", 4, "#F47321"],
    ["NC State", "NCST", "ACC", 2, "#CC0000"], ["North Carolina", "UNC", "ACC", 3, "#4B9CD3"], ["Pittsburgh", "PITT", "ACC", 3, "#003594"], ["SMU", "SMU", "ACC", 3, "#0033A0"],
    ["Stanford", "STAN", "ACC", 2, "#8C1515"], ["Syracuse", "CUSE", "ACC", 2, "#F76900"], ["Virginia", "UVA", "ACC", 2, "#232D4B"], ["Virginia Tech", "VT", "ACC", 3, "#861F41"],
    ["Wake Forest", "WAKE", "ACC", 2, "#9E7E38"], ["Notre Dame", "ND", "Independent", 5, "#0C2340"],
    ["Arizona", "ARIZ", "Big 12", 2, "#CC0033"], ["Arizona State", "ASU", "Big 12", 3, "#8C1D40"], ["Baylor", "BAY", "Big 12", 3, "#154734"], ["BYU", "BYU", "Big 12", 3, "#002E5D"],
    ["Cincinnati", "CIN", "Big 12", 3, "#E00122"], ["Colorado", "COLO", "Big 12", 3, "#A2884C"], ["Houston", "HOU", "Big 12", 3, "#C8102E"], ["Iowa State", "ISU", "Big 12", 3, "#C8102E"],
    ["Kansas", "KU", "Big 12", 2, "#0051BA"], ["Kansas State", "KSU", "Big 12", 3, "#512888"], ["Oklahoma State", "OKST", "Big 12", 3, "#FF7300"], ["TCU", "TCU", "Big 12", 3, "#4D1979"],
    ["Texas Tech", "TTU", "Big 12", 4, "#CC0000"], ["UCF", "UCF", "Big 12", 3, "#A68A2E"], ["Utah", "UTAH", "Big 12", 3, "#CC0000"], ["West Virginia", "WVU", "Big 12", 2, "#002855"],
  ];
  const N = SCHOOLS.length;
  const NAME = (t) => SCHOOLS[t][0], ABBR = (t) => SCHOOLS[t][1], CONF = (t) => SCHOOLS[t][2], COLOR = (t) => SCHOOLS[t][4];
  const POOL = (t) => (CONF(t) === "Independent" ? "ACC" : CONF(t));        // Notre Dame plays an ACC-heavy schedule
  const CONFS = ["SEC", "Big Ten", "ACC", "Big 12"];

  // ---------- positions ----------
  const SLOTS = { QB: 1, RB: 1, WR: 3, TE: 1, OT: 2, IOL: 3, EDGE: 2, IDL: 2, LB: 2, CB: 2, S: 2 };       // 22 starters
  const DEPTH = { QB: 3, RB: 3, WR: 6, TE: 3, OT: 4, IOL: 6, EDGE: 4, IDL: 4, LB: 4, CB: 4, S: 4 };       // a 45-man roster
  const POS = Object.keys(SLOTS);
  const OFF = ["QB", "RB", "WR", "TE", "OT", "IOL"];
  const W = { QB: 0.26, RB: 0.06, WR: 0.06, TE: 0.05, OT: 0.065, IOL: 0.05, EDGE: 0.1, IDL: 0.065, LB: 0.065, CB: 0.075, S: 0.06 };
  const ROSTER_MAX = 52;
  const YR = ["", "FR", "SO", "JR", "SR"];

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const norm = (m, sd) => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const stars = (n) => "★".repeat(n) + `<i>${"★".repeat(5 - n)}</i>`;
  const count = (k, l) => { try { window.BHG && BHG.countEvent(k, l); } catch (e) { /* ignore */ } };
  const buzz = (type) => { try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && (type ? C.Haptics.notification({ type }) : C.Haptics.impact({ style: "MEDIUM" })); } catch (e) { /* ignore */ } };
  const badge = (t, big) => `<span class="pr-badge${big ? " big" : ""}" style="background:${COLOR(t)}">${esc(ABBR(t))}</span>`;
  const coachAv = (size) => (window.BHGXP ? `<span class="pr-coach">${BHGXP.svg(BHGXP.load().look, size)}</span>` : "");

  const FIRST = ["Jalen", "Marcus", "Tyler", "Caleb", "Jordan", "Malik", "Trey", "DeShawn", "Brody", "Cole", "Isaiah", "Xavier", "Kendrick", "Cam", "Drew", "Elijah", "Jaylen", "Bryce", "Kyler", "Darius",
    "Tre", "Andre", "Devin", "Mason", "Carter", "Ty", "Jace", "Micah", "Quinton", "Zion", "Reggie", "Nico", "Luke", "Garrett", "Hunter", "Kobe", "Amari", "Javon", "Rashad", "Dante",
    "Colby", "Keon", "Roman", "Tate", "Bo", "Landon", "Josiah", "Shane", "Omar", "Vince", "Ahmad", "Brayden", "Chase", "Dillon", "Eli", "Grant", "Hank", "Kai", "Lamar", "Nate"];
  const LAST = ["Johnson", "Williams", "Carter", "Brooks", "Mitchell", "Hayes", "Coleman", "Washington", "Reed", "Bennett", "Holloway", "Pruitt", "McCoy", "Dawson", "Fields", "Grimes", "Hollis", "Jennings",
    "Kirkland", "Lockett", "Mosley", "Nash", "Ogden", "Pittman", "Quarles", "Rhodes", "Sutton", "Tatum", "Upshaw", "Vance", "Whitfield", "Yates", "Abbott", "Barrow", "Crowder", "Dupree", "Ellison",
    "Faulk", "Gaines", "Harper", "Ivory", "Jeffries", "Knox", "Langston", "Merritt", "Norwood", "Oliver", "Polk", "Ransom", "Stokes", "Truitt", "Underwood", "Varner", "Wilder", "Bridges", "Cobb",
    "Darby", "Easley", "Ferrell", "Gilliam", "Hardin", "Ingram", "Jolly", "Kemp", "Lyons"];
  const fakeName = () => `${FIRST[ri(0, FIRST.length - 1)]} ${LAST[ri(0, LAST.length - 1)]}`;

  // ---------- state ----------
  let S = null;            // the whole dynasty
  let view = "home";       // the season screen's tab

  function newPlayer(pos, o, y, pot, extra) { return Object.assign({ id: S.nid++, n: fakeName(), p: pos, o: Math.round(clamp(o, 40, 99)), y, pot: clamp(pot, 1, 5) }, extra || {}); }

  function buildWorld(me) {
    S = { v: 1, me, year: 2026, nid: 1, teams: [], hist: [], titles: 0, cw: 0, cl: 0, heat: 0, picks: 0, phase: "season" };
    for (let t = 0; t < N; t++) S.teams.push({ pr: SCHOOLS[t][3], roster: [] });
    // the real 2027 prospects, on their real schools
    const idx = new Map(SCHOOLS.map((s, i) => [s[0], i]));
    for (const [name, pos, school, rank, year, pick] of RAW.players) {
      const t = idx.get(school);
      if (t == null || !SLOTS[pos]) continue;
      const o = Math.round(91 - 19 * Math.min(rank - 1, 367) / 367 + rnd(-1.5, 1.5));
      S.teams[t].roster.push({ id: S.nid++, n: name, p: pos, o, y: /Junior|Sophomore/.test(year) && !/RS Junior/.test(year) ? 3 : 4, pot: 3, real: 1, pick: pick || rank });
    }
    // everyone else is made up, better at better programs
    for (let t = 0; t < N; t++) fillRoster(t, true);
    newSeason();
  }

  function fillRoster(t, start) {
    const T = S.teams[t], added = [];
    for (const pos of POS) {
      let have = T.roster.filter((p) => p.p === pos).length;
      while (have < DEPTH[pos]) {
        const y = start ? ri(1, 4) : 1;
        const st = clamp(Math.round(T.pr - 1.2 + rnd(-0.6, 0.6)), 1, 4);
        const base = start ? 52 + T.pr * 4 + (y - 1) * 3.5 : 47 + st * 4.2;
        const p = newPlayer(pos, norm(base, start ? 5 : 2.5), y, start ? ri(1, 3) + (T.pr >= 4 ? 1 : 0) : clamp(st + ri(-1, 0), 1, 5), start ? null : { st });
        T.roster.push(p); added.push(p); have++;
      }
    }
    return added;
  }

  // ---------- team strength ----------
  function starters(t) {
    const out = {};
    for (const pos of POS) out[pos] = S.teams[t].roster.filter((p) => p.p === pos).sort((a, b) => b.o - a.o).slice(0, SLOTS[pos]);
    return out;
  }
  const rateCache = new Map();
  function rate(t) {
    if (rateCache.has(t)) return rateCache.get(t);
    const st = starters(t);
    let o = 0, ow = 0, d = 0, dw = 0;
    for (const pos of POS) for (const p of st[pos]) { if (OFF.includes(pos)) { o += p.o * W[pos]; ow += W[pos]; } else { d += p.o * W[pos]; dw += W[pos]; } }
    const r = { off: o / ow, def: d / dw };
    r.ovr = Math.round((r.off + r.def) / 2);
    rateCache.set(t, r);
    return r;
  }
  const dirty = () => rateCache.clear();

  // ---------- schedule ----------
  function matching(list, ok, tries = 400) {
    for (let k = 0; k < tries; k++) {
      const l = shuffle(list.slice()), out = [];
      let fail = false;
      while (l.length) {
        const a = l.shift();
        const j = l.findIndex((b) => ok(a, b));
        if (j < 0) { fail = true; break; }
        out.push([a, l.splice(j, 1)[0]]);
      }
      if (!fail) return out;
    }
    return null;
  }
  function makeSchedule() {
    for (let attempt = 0; attempt < 50; attempt++) {
      const played = new Set(), key = (a, b) => (a < b ? a + "-" + b : b + "-" + a), weeks = [];
      let bad = false;
      const all = [...Array(N).keys()];
      for (let w = 0; w < 12 && !bad; w++) {
        let games = [];
        if (w < 3) {
          const m = matching(all, (a, b) => POOL(a) !== POOL(b) && !played.has(key(a, b)));
          if (!m) { bad = true; break; }
          games = m;
        } else {
          for (const c of CONFS) {
            const m = matching(all.filter((t) => POOL(t) === c), (a, b) => !played.has(key(a, b)));
            if (!m) { bad = true; break; }
            games.push(...m);
          }
        }
        for (const [a, b] of games) played.add(key(a, b));
        weeks.push(games.map(([a, b]) => (Math.random() < 0.5 ? [a, b] : [b, a])));
      }
      if (!bad) return weeks;
    }
    throw new Error("schedule");
  }

  function newSeason() {
    dirty();
    S.season = { wk: 0, weeks: makeSchedule(), res: [], rec: Array.from({ length: N }, () => ({ w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0 })), post: null, last: null };
    S.phase = "season";
    view = "home";
  }

  // ---------- games ----------
  function play(a, h, neutral) {
    const A = rate(a), H = rate(h), edge = neutral ? 0 : 2.6;
    let sa = Math.max(0, Math.round(norm(27 + (A.off - H.def) * 1.05 - edge / 2, 9.5)));
    let sh = Math.max(0, Math.round(norm(27 + (H.off - A.def) * 1.05 + edge / 2, 9.5)));
    const snap = (x) => (x === 1 ? 0 : x === 4 || x === 5 ? 3 : x);
    sa = snap(sa); sh = snap(sh);
    if (sa === sh) { if (Math.random() < 0.5 + (A.ovr - H.ovr) * 0.03 - edge * 0.01) sa += ri(1, 2) === 1 ? 3 : 7; else sh += ri(1, 2) === 1 ? 3 : 7; }
    return [sa, sh];
  }
  function record(a, h, sc, conf) {
    const R = S.season.rec, [sa, sh] = sc, aw = sa > sh;
    R[a].pf += sa; R[a].pa += sh; R[h].pf += sh; R[h].pa += sa;
    R[aw ? a : h].w++; R[aw ? h : a].l++;
    if (conf) { R[aw ? a : h].cw++; R[aw ? h : a].cl++; }
  }
  function playWeek() {
    const s = S.season, wk = s.wk, games = s.weeks[wk], out = [];
    for (const [a, h] of games) {
      const sc = play(a, h, false), conf = wk >= 3 && CONF(a) !== "Independent" && CONF(h) !== "Independent";
      record(a, h, sc, conf);
      out.push([a, h, sc[0], sc[1]]);
    }
    s.res.push(out);
    s.wk++;
    const mine = out.find((g) => g[0] === S.me || g[1] === S.me);
    s.last = mine;
    return mine;
  }

  // ---------- rankings ----------
  function power(t) {
    const r = S.season.rec[t], g = r.w + r.l, R = rate(t);
    let sos = 0, n = 0;
    for (const wk of S.season.res) for (const [a, h] of wk) { if (a === t) { sos += rate(h).ovr; n++; } else if (h === t) { sos += rate(a).ovr; n++; } }
    sos = n ? sos / n : 70;
    const margin = g ? (r.pf - r.pa) / g : 0;
    return r.w * 9 - r.l * 13 + (R.ovr - 70) * (g ? 0.9 : 2) + (sos - 72) * 0.5 * Math.min(1, g / 4) + clamp(margin, -25, 25) * 0.12 + (S.teams[t].pr - 3) * (g ? 0.4 : 1.5);
  }
  function top(n) { return [...Array(N).keys()].map((t) => [t, power(t)]).sort((a, b) => b[1] - a[1]).slice(0, n || N).map((x) => x[0]); }
  function rankOf(t) { const r = top(25).indexOf(t); return r < 0 ? 0 : r + 1; }
  const rk = (t) => { const r = rankOf(t); return r ? `<em class="pr-rk">#${r}</em> ` : ""; };
  const recStr = (t) => { const r = S.season.rec[t]; return `${r.w}-${r.l}`; };
  function confTable(c) {
    return [...Array(N).keys()].filter((t) => CONF(t) === c).sort((a, b) => {
      const A = S.season.rec[a], B = S.season.rec[b];
      return (B.cw - B.cl) - (A.cw - A.cl) || (B.w - B.l) - (A.w - A.l) || power(b) - power(a);
    });
  }

  // ---------- postseason: conference title games, then the 12-team playoff ----------
  function startPost() {
    const ccg = CONFS.map((c) => { const t = confTable(c); return [t[0], t[1], c]; });
    S.season.post = { step: "ccg", ccg, champs: [], seeds: null, rounds: [], bowl: null, champ: null };
    S.phase = "post";
  }
  function playCCG() {
    const P = S.season.post, out = [];
    for (const [a, b, c] of P.ccg) {
      const sc = play(a, b, true); record(a, b, sc, false);
      out.push([a, b, sc[0], sc[1], c]);
      P.champs.push(sc[0] > sc[1] ? a : b);
    }
    P.ccgRes = out;
    // the field: the 4 conference champs + the 8 best at-large teams, seeded by the final ranking
    const order = top(), field = new Set(P.champs);
    for (const t of order) { if (field.size >= 12) break; field.add(t); }
    P.seeds = order.filter((t) => field.has(t)).slice(0, 12);
    P.step = "playoff";
    P.round = 0;
    return out;
  }
  const ROUND_NAMES = ["First round", "Quarterfinals", "Semifinals", "National Championship"];
  function roundGames() {
    const P = S.season.post, s = P.seeds;
    if (P.round === 0) return [[s[4], s[11]], [s[5], s[10]], [s[6], s[9]], [s[7], s[8]]].map(([a, b]) => [b, a, false]);   // higher seed hosts
    const prev = P.rounds[P.round - 1].map((g) => (g[2] > g[3] ? g[0] : g[1]));
    if (P.round === 1) return [[s[0], prev[3]], [s[1], prev[2]], [s[2], prev[1]], [s[3], prev[0]]].map(([a, b]) => [b, a, true]);
    if (P.round === 2) return [[prev[0], prev[3]], [prev[1], prev[2]]].map(([a, b]) => [a, b, true]);
    return [[prev[0], prev[1], true]];
  }
  function playRound() {
    const P = S.season.post, games = roundGames(), out = [];
    for (const [a, h, neutral] of games) { const sc = play(a, h, neutral); record(a, h, sc, false); out.push([a, h, sc[0], sc[1]]); }
    P.rounds.push(out);
    P.round++;
    if (P.round === 4) { const g = out[0]; P.champ = g[2] > g[3] ? g[0] : g[1]; P.step = "done"; }
    return out;
  }
  function inPlayoff(t) { const P = S.season.post; return P && P.seeds && P.seeds.includes(t); }
  function stillAlive(t) {
    const P = S.season.post;
    if (!inPlayoff(t)) return false;
    for (const r of P.rounds) { const g = r.find((x) => x[0] === t || x[1] === t); if (g && (g[0] === t ? g[2] < g[3] : g[3] < g[2])) return false; }
    return !P.champ;
  }
  function playBowl() {
    const P = S.season.post, me = S.me, R = S.season.rec[me];
    if (inPlayoff(me) || R.w < 6 || P.bowl) return null;
    const pool = top().filter((t) => t !== me && !inPlayoff(t) && S.season.rec[t].w >= 6);
    const near = pool.sort((a, b) => Math.abs(power(a) - power(me)) - Math.abs(power(b) - power(me)))[0];
    if (near == null) return null;
    const sc = play(me, near, true); record(me, near, sc, false);
    const BOWLS = ["Citrus Bowl", "Gator Bowl", "Alamo Bowl", "Holiday Bowl", "Music City Bowl", "Las Vegas Bowl", "Pop-Tarts Bowl", "Liberty Bowl", "Texas Bowl", "Sun Bowl"];
    P.bowl = [me, near, sc[0], sc[1], BOWLS[ri(0, BOWLS.length - 1)]];
    return P.bowl;
  }

  // ---------- end of season: awards, the NFL Draft, players grow, recruiting ----------
  function heisman() {
    let best = null;
    for (let t = 0; t < N; t++) {
      const st = starters(t), r = S.season.rec[t];
      for (const pos of ["QB", "RB", "WR"]) for (const p of st[pos]) {
        const v = p.o + r.w * 1.6 + (pos === "QB" ? 4 : 0) + rnd(-2, 2);
        if (!best || v > best.v) best = { v, p, t };
      }
    }
    return best;
  }
  function closeSeason() {
    const P = S.season.post, me = S.me, R = S.season.rec[me];
    const final = top(25), rank = final.indexOf(me) + 1;
    const h = heisman();
    let result = P.champ === me ? "🏆 National champions" : inPlayoff(me) ? `Playoff: lost in the ${ROUND_NAMES[P.rounds.findIndex((r) => r.some((g) => (g[0] === me && g[2] < g[3]) || (g[1] === me && g[3] < g[2])))].toLowerCase()}` : P.bowl ? `${P.bowl[4]}: ${P.bowl[2] > P.bowl[3] ? "won" : "lost"}` : R.w >= 6 ? "No bowl" : "Missed a bowl";
    if (P.champs.includes(me)) result = `${CONF(me)} champs · ` + result;
    const expect = Math.round(3.5 + S.teams[me].pr * 1.5);
    S.heat = R.w < expect - 2 ? S.heat + 1 : R.w >= expect ? 0 : S.heat;
    S.cw += R.w; S.cl += R.l;
    if (P.champ === me) { S.titles++; count("process-title", "The Process: national title"); }
    count("process-season", "The Process: season finished");
    const recap = { year: S.year, w: R.w, l: R.l, rank, result, expect, heis: h ? [h.p.n, h.p.p, h.t] : null, champ: P.champ };
    S.hist.push(recap);
    // prestige moves with results, for everyone
    for (let t = 0; t < N; t++) {
      const T = S.teams[t], r = S.season.rec[t], pos = final.indexOf(t);
      if (t === P.champ || (pos >= 0 && pos < 4 && Math.random() < 0.6) || (pos >= 0 && pos < 12 && T.pr <= 2 && Math.random() < 0.5)) T.pr = Math.min(5, T.pr + 1);
      else if (r.w <= 4 && T.pr > 1 && Math.random() < 0.45) T.pr--;
    }
    try { const b = JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); b.titles = Math.max(b.titles || 0, S.titles); b.wins = Math.max(b.wins || 0, S.cw); localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* ignore */ }
    S.recap = recap;
    S.phase = S.heat >= 2 ? "fired" : "recap";
  }

  function nflDraft() {
    const pool = [];
    for (let t = 0; t < N; t++) for (const p of S.teams[t].roster) {
      if (p.y === 4 || p.real || (p.y === 3 && p.o >= 84 && Math.random() < 0.6)) pool.push([p, t]);
    }
    const posBonus = { QB: 3, EDGE: 2, OT: 2, CB: 1, WR: 1, IDL: 0, LB: -1, S: -1, IOL: -1, TE: -2, RB: -2 };
    // real prospects keep their projected order; everyone else slots in by rating
    const real = pool.filter((x) => x[0].real).sort((a, b) => a[0].pick - b[0].pick);
    const fake = pool.filter((x) => !x[0].real).map((x) => [x, x[0].o + posBonus[x[0].p] + rnd(-3, 3)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    const order = [];
    let i = 0, j = 0;
    while (i < real.length || j < fake.length) {
      const slot = order.length + 1;
      if (i < real.length && (j >= fake.length || real[i][0].pick <= slot + 2 || fake[j][0].o < 70 + (224 - slot) / 20)) order.push(real[i++]); else order.push(fake[j++]);
    }
    const teams = RAW.order;
    const mine = [], firsts = [];
    order.forEach(([p, t], k) => {
      const pick = k + 1;
      if (pick <= 224) {
        const rd = Math.ceil(pick / 32), nfl = teams[(pick - 1) % 32] || "";
        if (t === S.me) mine.push({ n: p.n, p: p.p, pick, rd, nfl });
        if (pick <= 10) firsts.push({ n: p.n, p: p.p, pick, t, nfl });
      }
    });
    // everyone in the pool leaves school (undrafted seniors too)
    const gone = new Set(pool.map(([p]) => p.id));
    for (const T of S.teams) T.roster = T.roster.filter((p) => !gone.has(p.id) && p.y < 4);
    S.picks += mine.length;
    S.draft = { mine, firsts, year: S.year + 1 };
    dirty();
  }

  function develop() {
    for (const T of S.teams) for (const p of T.roster) {
      p.y++;
      const g = p.pot * 1.1 + (p.y <= 2 ? 2.2 : 1.2) + rnd(-1.5, 2.5);
      p.o = Math.round(clamp(p.o + g, 40, 97));
    }
    dirty();
  }

  // recruiting: a board of high schoolers + the transfer portal; you spend points, then signing day decides
  function recruitPoints() {
    const R = S.season.rec[S.me], last = S.hist[S.hist.length - 1];
    return 120 + S.teams[S.me].pr * 25 + R.w * 4 + (last && last.champ === S.me ? 30 : 0) + (S.draft ? S.draft.mine.length * 3 : 0);
  }
  function needAt(pos) { return DEPTH[pos] - S.teams[S.me].roster.filter((p) => p.p === pos).length; }
  function chance(starsN, extra) {
    const pr = S.teams[S.me].pr;
    return clamp(0.5 + (pr - starsN) * 0.14 + (extra || 0), 0.06, 0.95);
  }
  function makeBoard() {
    const pr = S.teams[S.me].pr, list = [];
    const dist = [[5, 0.06 + pr * 0.03], [4, 0.2 + pr * 0.04], [3, 0.42], [2, 0.18]];
    for (let k = 0; k < 36; k++) {
      let r = Math.random() * dist.reduce((a, d) => a + d[1], 0), st = 3;
      for (const [s, w] of dist) { if ((r -= w) <= 0) { st = s; break; } }
      const pos = POS[ri(0, POS.length - 1)];
      list.push({ id: "r" + k, n: fakeName(), p: pos, st, o: Math.round(rnd(46, 52) + st * 4.2), pot: clamp(st + ri(-1, 0), 1, 5), cost: [0, 3, 6, 12, 24, 40][st], hs: HOME_STATES[ri(0, HOME_STATES.length - 1)] });
    }
    list.sort((a, b) => b.st - a.st || b.o - a.o);
    const portal = [];
    const others = shuffle([...Array(N).keys()].filter((t) => t !== S.me));
    for (const t of others) {
      if (portal.length >= 10) break;
      const cand = S.teams[t].roster.filter((p) => p.y <= 3 && p.o >= 70).sort(() => Math.random() - 0.5)[0];
      if (cand) portal.push({ id: "t" + cand.id, pid: cand.id, from: t, n: cand.n, p: cand.p, o: cand.o, y: cand.y, pot: cand.pot, cost: Math.max(8, Math.round((cand.o - 64) * 2.2)) });
    }
    portal.sort((a, b) => b.o - a.o);
    S.recruit = { pts: recruitPoints(), board: list, portal, pick: [] };
  }
  const HOME_STATES = ["TX", "FL", "GA", "CA", "OH", "AL", "LA", "PA", "NC", "MI", "TN", "SC", "MS", "VA", "AZ", "MD", "NJ", "IL", "OK", "WA"];
  function targetChance(x) {
    if (x.from != null) return clamp(0.42 + (S.teams[S.me].pr - S.teams[x.from].pr) * 0.12 + (needAt(x.p) > 0 ? 0.12 : 0), 0.08, 0.92);
    return chance(x.st, needAt(x.p) > 0 ? 0.1 : -0.05);
  }
  function signingDay() {
    const R = S.recruit, me = S.teams[S.me], out = [];
    for (const id of R.pick) {
      const x = R.board.find((r) => r.id === id) || R.portal.find((r) => r.id === id);
      if (!x) continue;
      const ok = Math.random() < targetChance(x) && me.roster.length < ROSTER_MAX;
      if (ok) {
        if (x.from != null) {
          const T = S.teams[x.from], p = T.roster.find((q) => q.id === x.pid);
          if (p) { T.roster = T.roster.filter((q) => q !== p); me.roster.push(Object.assign(p, { tr: 1 })); }
        } else me.roster.push(newPlayer(x.p, x.o, 1, x.pot, { st: x.st, n: x.n }));
      }
      out.push({ x, ok });
    }
    // computer schools sign classes by prestige; holes on your roster get walk-ons
    for (let t = 0; t < N; t++) {
      if (t === S.me) continue;
      const T = S.teams[t];
      for (const pos of POS) {
        let have = T.roster.filter((p) => p.p === pos).length;
        while (have < DEPTH[pos]) {
          const st = clamp(Math.round(norm(T.pr - 0.4, 0.9)), 2, 5);
          T.roster.push(newPlayer(pos, rnd(46, 52) + st * 4.2, 1, clamp(st + ri(-1, 0), 1, 5), { st }));
          have++;
        }
      }
    }
    const walk = fillRoster(S.me, false);
    S.signed = { out, walk: walk.length };
    dirty();
  }

  // ---------- saving ----------
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full: keep playing */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 1 && s.teams ? s : null; } catch (e) { return null; } }

  // ---------- screens ----------
  function render(html) { app.innerHTML = html; window.scrollTo({ top: app.getBoundingClientRect().top + window.scrollY - 90, behavior: "auto" }); }
  function head() {
    const R = S.season.rec[S.me];
    return `<div class="pr-head">${coachAv(46)}${badge(S.me, true)}<div><b>${esc(NAME(S.me))}</b>
      <span>${S.year} · ${R.w}-${R.l}${rankOf(S.me) ? ` · #${rankOf(S.me)}` : ""} · ${stars(S.teams[S.me].pr)}</span></div></div>`;
  }

  function showMenu() {
    const sv = load();
    let best = {};
    try { best = JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); } catch (e) { /* ignore */ }
    render(`<div class="pr-hero">
        <img class="pr-cover" src="process-cover.webp?v=1" alt="The Process: a coach with his arms crossed in front of four players in red jerseys" width="1200" height="800">
        <p class="pr-kicker">COLLEGE FOOTBALL DYNASTY</p>
        <h2>Trust <span>the Process.</span></h2>
        <p>Take over a program. Win the conference, make the 12-team playoff and chase national titles. Send your stars to the NFL Draft, then reload through recruiting and the transfer portal. Lose too much and you're fired.</p>
        <p class="pr-note">Year one uses the real 2027 draft prospects on their real schools. Every recruit after that is made up.</p>
      </div>
      ${sv ? `<button class="pr-btn" data-act="resume">▶ Continue: ${esc(NAME(sv.me))} · ${sv.year}</button>` : ""}
      <button class="pr-btn ${sv ? "ghost" : ""}" data-act="new">${sv ? "Start a new dynasty" : "Start your dynasty"}</button>
      ${best.titles || best.wins ? `<p class="pr-best">Your best: ${best.titles || 0} national title${best.titles === 1 ? "" : "s"} · ${best.wins || 0} career wins</p>` : ""}`);
  }

  let pickConf = "SEC";
  function showPick() {
    const tabs = ["SEC", "Big Ten", "ACC", "Big 12"].map((c) => `<button class="filter${c === pickConf ? " active" : ""}" data-conf="${c}">${c}</button>`).join("");
    const list = SCHOOLS.map((s, t) => [s, t]).filter(([s]) => (pickConf === "ACC" ? s[2] === "ACC" || s[2] === "Independent" : s[2] === pickConf))
      .sort((a, b) => b[0][3] - a[0][3] || a[0][0].localeCompare(b[0][0]));
    const realCount = (name) => RAW.players.filter((p) => p[2] === name).length;
    render(`<h2 class="pr-h2">Pick your program</h2>
      <p class="pr-note">★ is prestige: how easy it is to recruit, and how much the boosters expect. Building a 2★ school into a champion is the real Process.</p>
      <div class="in-chips pr-confs">${tabs}</div>
      <ul class="pr-schools">${list.map(([s, t]) => `<li><button class="pr-school" data-school="${t}">${badge(t)}<span><b>${esc(s[0])}</b><small>${s[2] === "Independent" ? "Independent" : s[2]} · ${realCount(s[0])} real 2027 prospects</small></span><em class="pr-stars">${stars(s[3])}</em></button></li>`).join("")}</ul>
      <button class="pr-btn ghost" data-act="menu">Back</button>`);
  }

  function showSeason() {
    const s = S.season, wk = s.wk;
    if (wk >= 12 && S.phase === "season") { startPost(); save(); return showPost(); }
    const g = s.weeks[wk].find(([a, h]) => a === S.me || h === S.me);
    const opp = g[0] === S.me ? g[1] : g[0], home = g[1] === S.me;
    const last = s.last;
    const lastHTML = last ? (() => {
      const [a, h, sa, sh] = last, mine = a === S.me ? sa : sh, theirs = a === S.me ? sh : sa, o = a === S.me ? h : a;
      return `<div class="pr-last ${mine > theirs ? "w" : "l"}"><b>${mine > theirs ? "W" : "L"} ${mine}-${theirs}</b> ${a === S.me ? "at" : "vs"} ${rk(o)}${esc(NAME(o))}</div>`;
    })() : "";
    const tabs = [["home", "This week"], ["sched", "Schedule"], ["roster", "Roster"], ["top", "Top 25"], ["conf", "Conference"]]
      .map(([k, l]) => `<button class="filter${view === k ? " active" : ""}" data-view="${k}">${l}</button>`).join("");
    const me = rate(S.me), them = rate(opp);
    let body = "";
    if (view === "home") {
      body = `${lastHTML}
        <div class="pr-game">
          <p class="pr-wk">Week ${wk + 1} of 12${wk >= 3 && CONF(opp) === CONF(S.me) ? ` · ${CONF(S.me)} game` : ""}</p>
          <div class="pr-vs">
            <div>${badge(S.me, true)}<b>${rk(S.me)}${esc(ABBR(S.me))}</b><span>${recStr(S.me)}</span><small>OFF ${Math.round(me.off)} · DEF ${Math.round(me.def)}</small></div>
            <i>${home ? "vs" : "at"}</i>
            <div>${badge(opp, true)}<b>${rk(opp)}${esc(ABBR(opp))}</b><span>${recStr(opp)}</span><small>OFF ${Math.round(them.off)} · DEF ${Math.round(them.def)}</small></div>
          </div>
          <button class="pr-btn" data-act="play">🏈 Play ${esc(NAME(opp))}</button>
          <button class="pr-btn ghost" data-act="simreg">Sim the rest of the regular season</button>
        </div>
        ${hotSeat()}`;
    } else body = tabBody();
    render(`${head()}<div class="in-chips pr-tabs">${tabs}</div>${body}`);
  }

  function hotSeat() {
    const pr = S.teams[S.me].pr, expect = Math.round(3.5 + pr * 1.5);
    return `<div class="pr-seat${S.heat ? " hot" : ""}"><b>${S.heat ? "🔥 Hot seat" : "Job security: solid"}</b><span>The boosters expect about ${expect} wins from a ${pr}★ program. ${S.heat ? "Miss again and you're fired." : "Two straight seasons well under that and you're fired."}</span></div>`;
  }

  function tabBody() {
    const s = S.season;
    if (view === "sched") {
      return `<ol class="pr-sched">${s.weeks.map((wk, i) => {
        const [a, h] = wk.find(([x, y]) => x === S.me || y === S.me), o = a === S.me ? h : a;
        const res = s.res[i] && s.res[i].find(([x, y]) => x === S.me || y === S.me);
        let r = "";
        if (res) { const mine = res[0] === S.me ? res[2] : res[3], th = res[0] === S.me ? res[3] : res[2]; r = `<em class="${mine > th ? "w" : "l"}">${mine > th ? "W" : "L"} ${mine}-${th}</em>`; }
        return `<li><span>Wk ${i + 1}</span>${badge(o)}<b>${a === S.me ? "at " : ""}${rk(o)}${esc(NAME(o))}</b>${r || `<small>${recStr(o)}</small>`}</li>`;
      }).join("")}</ol>`;
    }
    if (view === "roster") {
      const st = starters(S.me), on = new Set(POS.flatMap((p) => st[p].map((x) => x.id)));
      return POS.map((pos) => `<h3 class="pr-h3">${pos}</h3><ul class="pr-roster">${S.teams[S.me].roster.filter((p) => p.p === pos).sort((a, b) => b.o - a.o)
        .map((p) => `<li class="${on.has(p.id) ? "st" : ""}"><b class="pr-ovr">${p.o}</b><span>${esc(p.n)}${p.real ? ' <em class="pr-real">REAL</em>' : ""}${p.tr ? ' <em class="pr-tr">PORTAL</em>' : ""}${p.st ? ` <em class="pr-st">${p.st}★</em>` : ""}</span><small>${YR[Math.min(4, p.y)]}</small></li>`).join("")}</ul>`).join("");
    }
    if (view === "top") {
      return `<ol class="pr-top">${top(25).map((t, i) => `<li class="${t === S.me ? "me" : ""}"><span>${i + 1}</span>${badge(t)}<b>${esc(NAME(t))}</b><small>${recStr(t)}</small></li>`).join("")}</ol>`;
    }
    const c = CONF(S.me) === "Independent" ? "ACC" : CONF(S.me);
    return `<h3 class="pr-h3">${c}</h3><ol class="pr-top">${confTable(c).map((t, i) => { const r = s.rec[t]; return `<li class="${t === S.me ? "me" : ""}"><span>${i + 1}</span>${badge(t)}<b>${rk(t)}${esc(NAME(t))}</b><small>${r.cw}-${r.cl} · ${r.w}-${r.l}</small></li>`; }).join("")}</ol>
      ${CONF(S.me) === "Independent" ? `<p class="pr-note">Notre Dame has no conference: no title game, so the road to the playoff is an at-large bid.</p>` : ""}`;
  }

  function gameLine(g, extra) {
    const [a, h, sa, sh] = g, aw = sa > sh, mine = a === S.me || h === S.me;
    return `<li class="${mine ? "me" : ""}">${badge(a)}<b class="${aw ? "win" : ""}">${rk(a)}${esc(ABBR(a))} ${sa}</b><i>${extra || "–"}</i><b class="${aw ? "" : "win"}">${sh} ${rk(h)}${esc(ABBR(h))}</b>${badge(h)}</li>`;
  }

  function showPost() {
    const P = S.season.post;
    let body = "";
    if (P.step === "ccg") {
      const mine = P.ccg.find(([a, b]) => a === S.me || b === S.me);
      body = `<h2 class="pr-h2">Championship weekend</h2>
        <p class="pr-note">${mine ? `You're in the ${esc(mine[2])} title game! Win it and you're in the playoff.` : `You're not in a title game. Here's who is. Then the 12-team playoff field comes out.`}</p>
        <ul class="pr-games">${P.ccg.map(([a, b, c]) => `<li class="${a === S.me || b === S.me ? "me" : ""}">${badge(a)}<b>${rk(a)}${esc(ABBR(a))}</b><i>${esc(c)}</i><b>${rk(b)}${esc(ABBR(b))}</b>${badge(b)}</li>`).join("")}</ul>
        <button class="pr-btn" data-act="ccg">${mine ? "🏈 Play the title game" : "Play championship weekend"}</button>`;
    } else {
      const seeds = P.seeds;
      const bracket = `<ol class="pr-seeds">${seeds.map((t, i) => `<li class="${t === S.me ? "me" : ""}${P.champs.includes(t) ? " ch" : ""}"><span>${i + 1}</span>${badge(t)}<b>${esc(NAME(t))}</b><small>${recStr(t)}${P.champs.includes(t) ? " · champ" : ""}${i < 4 ? " · bye" : ""}</small></li>`).join("")}</ol>`;
      const ccg = P.ccgRes ? `<h3 class="pr-h3">Title games</h3><ul class="pr-games">${P.ccgRes.map((g) => gameLine(g, g[4])).join("")}</ul>` : "";
      const rounds = P.rounds.map((r, i) => `<h3 class="pr-h3">${ROUND_NAMES[i]}</h3><ul class="pr-games">${r.map((g) => gameLine(g)).join("")}</ul>`).reverse().join("");
      const bowl = P.bowl ? `<h3 class="pr-h3">${esc(P.bowl[4])}</h3><ul class="pr-games">${gameLine(P.bowl)}</ul>` : "";
      const meIn = seeds.includes(S.me);
      let btn = "";
      if (P.step === "done") {
        btn = `${P.champ === S.me ? `<div class="pr-champ">🏆 <b>NATIONAL CHAMPIONS</b><span>${esc(NAME(S.me))} · ${S.year}</span></div>` : `<p class="pr-note">🏆 ${esc(NAME(P.champ))} won the national title.</p>`}
          <button class="pr-btn" data-act="close">Finish the season →</button>`;
      } else {
        const alive = stillAlive(S.me);
        btn = `<button class="pr-btn" data-act="round">${alive ? `🏈 Play the ${ROUND_NAMES[P.round].toLowerCase()}` : `Watch the ${ROUND_NAMES[P.round].toLowerCase()}`}</button>`;
        if (!meIn && !P.bowl && S.season.rec[S.me].w >= 6) btn = `<button class="pr-btn" data-act="bowl">🏈 Play your bowl game</button>` + btn.replace("pr-btn", "pr-btn ghost");
      }
      body = `<h2 class="pr-h2">${P.step === "done" ? "Season's over" : "The College Football Playoff"}</h2>
        ${meIn ? (P.round === 0 && seeds.indexOf(S.me) < 4 ? `<p class="pr-note">You're the #${seeds.indexOf(S.me) + 1} seed with a first-round bye!</p>` : "") : `<p class="pr-note">${S.season.rec[S.me].w >= 6 ? "You missed the playoff, but you're going bowling." : "No playoff and no bowl this year."}</p>`}
        ${btn}${bowl}${rounds}
        <h3 class="pr-h3">Playoff field</h3>${bracket}${ccg}`;
    }
    render(`${head()}${body}`);
  }

  function showRecap() {
    const r = S.recap;
    const h = r.heis;
    render(`${head()}<h2 class="pr-h2">${r.year} season</h2>
      <div class="pr-recap"><div><b>${r.w}-${r.l}</b><span>record</span></div><div><b>${r.rank ? "#" + r.rank : "NR"}</b><span>final rank</span></div><div><b>${S.titles}</b><span>titles</span></div></div>
      <p class="pr-result">${esc(r.result)}</p>
      ${h ? `<p class="pr-note">🏆 Heisman: <b>${esc(h[0])}</b>, ${esc(h[1])}, ${esc(NAME(h[2]))}${h[2] === S.me ? " · YOUR GUY!" : ""}</p>` : ""}
      ${hotSeat()}
      <button class="pr-btn" data-act="draft">Next: the ${S.year + 1} NFL Draft →</button>`);
  }

  function showFired() {
    const r = S.recap;
    render(`${head()}<div class="pr-fired"><b>🚪 You're fired.</b><span>Two straight seasons well under expectations at ${esc(NAME(S.me))}. Final record: ${S.cw}-${S.cl}, ${S.titles} national title${S.titles === 1 ? "" : "s"} in ${S.hist.length} season${S.hist.length === 1 ? "" : "s"}.</span></div>
      <p class="pr-result">${r.year}: ${r.w}-${r.l} · ${esc(r.result)}</p>
      <button class="pr-btn" data-act="new">Take a new job</button>`);
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  function showDraft() {
    const d = S.draft;
    render(`${head()}<h2 class="pr-h2">${d.year} NFL Draft</h2>
      ${d.mine.length ? `<p class="pr-note">${d.mine.length} of your players got drafted${d.mine.some((x) => x.rd === 1) ? `, ${d.mine.filter((x) => x.rd === 1).length} in round 1` : ""}. Recruits love that.</p>
        <ul class="pr-drafted">${d.mine.map((x) => `<li><span>Rd ${x.rd} · #${x.pick}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${esc(x.nfl)}</small></li>`).join("")}</ul>`
        : `<p class="pr-note">None of your players got drafted this year.</p>`}
      <h3 class="pr-h3">Top 10 picks</h3>
      <ul class="pr-drafted">${d.firsts.map((x) => `<li class="${x.t === S.me ? "me" : ""}"><span>#${x.pick}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${esc(ABBR(x.t))} → ${esc(x.nfl)}</small></li>`).join("")}</ul>
      <p class="pr-note">Seniors graduated and your players got a year better.</p>
      <button class="pr-btn" data-act="recruit">Next: recruiting →</button>`);
  }

  let rTab = "hs";
  function showRecruit() {
    const R = S.recruit, spent = R.pick.reduce((a, id) => a + ((R.board.find((x) => x.id === id) || R.portal.find((x) => x.id === id) || {}).cost || 0), 0);
    const left = R.pts - spent, size = S.teams[S.me].roster.length;
    const needs = POS.filter((p) => needAt(p) > 0).map((p) => `${p} ${needAt(p)}`).join(" · ");
    const row = (x) => {
      const on = R.pick.includes(x.id), pct = Math.round(100 * targetChance(x)), cant = !on && x.cost > left;
      return `<li><button class="pr-rec${on ? " on" : ""}" data-rec="${x.id}" ${cant ? "disabled" : ""}>
        <span class="pr-rec-l">${x.st ? `<em class="pr-stars">${stars(x.st)}</em>` : `<b class="pr-ovr">${x.o}</b>`}</span>
        <span class="pr-rec-m"><b>${esc(x.n)}</b><small>${esc(x.p)}${x.st ? ` · ${x.o} OVR · ${esc(x.hs)}` : ` · ${YR[x.y]} · from ${esc(NAME(x.from))}`}${needAt(x.p) > 0 ? " · need" : ""}</small></span>
        <span class="pr-rec-r"><b>${pct}%</b><small>${x.cost} pts</small></span></button></li>`;
    };
    const tabs = `<button class="filter${rTab === "hs" ? " active" : ""}" data-rtab="hs">High school</button><button class="filter${rTab === "tp" ? " active" : ""}" data-rtab="tp">Transfer portal</button>`;
    render(`${head()}<h2 class="pr-h2">Recruiting</h2>
      <div class="pr-pts"><b>${left}</b><span>recruiting points left of ${R.pts} · roster ${size}/${ROSTER_MAX}</span></div>
      <p class="pr-note">Pick the players you want. The % is your chance they sign. Points come from prestige, wins, titles and NFL draft picks.${needs ? ` Biggest needs: ${needs}.` : ""}</p>
      <div class="in-chips pr-tabs">${tabs}</div>
      <ul class="pr-recs">${(rTab === "hs" ? R.board : R.portal).map(row).join("")}</ul>
      <button class="pr-btn" data-act="sign">✍️ Signing day (${R.pick.length} target${R.pick.length === 1 ? "" : "s"})</button>`);
  }

  function showSigned() {
    const g = S.signed, ok = g.out.filter((x) => x.ok);
    render(`${head()}<h2 class="pr-h2">Signing day</h2>
      <p class="pr-note">${ok.length} of ${g.out.length} signed with you.${g.walk ? ` Your staff also signed ${g.walk} more recruit${g.walk === 1 ? "" : "s"} to fill out the roster.` : ""}</p>
      <ul class="pr-drafted">${g.out.map(({ x, ok: y }) => `<li class="${y ? "me" : "no"}"><span>${y ? "✅" : "❌"}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${x.st ? `${x.st}★ recruit` : `transfer from ${esc(NAME(x.from))}`}${y ? "" : " · went elsewhere"}</small></li>`).join("") || "<li>You didn't go after anyone.</li>"}</ul>
      <button class="pr-btn" data-act="next">Start the ${S.year + 1} season →</button>`);
  }

  function screen() {
    if (!S) return showMenu();
    if (S.phase === "season") return showSeason();
    if (S.phase === "post") return showPost();
    if (S.phase === "recap") return showRecap();
    if (S.phase === "fired") return showFired();
    if (S.phase === "draft") return showDraft();
    if (S.phase === "recruit") return showRecruit();
    if (S.phase === "signed") return showSigned();
    return showMenu();
  }

  // ---------- taps ----------
  app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (b.dataset.conf) { pickConf = b.dataset.conf; return showPick(); }
    if (b.dataset.school) { buildWorld(+b.dataset.school); save(); count("process-start", "The Process: new dynasty"); return showSeason(); }
    if (b.dataset.view) { view = b.dataset.view; return showSeason(); }
    if (b.dataset.rtab) { rTab = b.dataset.rtab; return showRecruit(); }
    if (b.dataset.rec) {
      const R = S.recruit, id = b.dataset.rec;
      R.pick = R.pick.includes(id) ? R.pick.filter((x) => x !== id) : R.pick.concat(id);
      save(); const y = window.scrollY; showRecruit(); window.scrollTo(0, y); return;
    }
    if (act === "menu") return showMenu();
    if (act === "new") { S = null; return showPick(); }
    if (act === "resume") { S = load(); return screen(); }
    if (act === "play") { const g = playWeek(); save(); buzz(g && ((g[0] === S.me) === (g[2] > g[3])) ? "SUCCESS" : null); view = "home"; return showSeason(); }
    if (act === "simreg") { while (S.season.wk < 12) playWeek(); save(); return showSeason(); }
    if (act === "ccg") { playCCG(); save(); return showPost(); }
    if (act === "round") {
      if (!S.season.post.bowl && !inPlayoff(S.me)) playBowl();
      playRound(); save();
      if (S.season.post.champ === S.me) buzz("SUCCESS");
      return showPost();
    }
    if (act === "bowl") { playBowl(); save(); return showPost(); }
    if (act === "close") { if (!S.season.post.bowl && !inPlayoff(S.me)) playBowl(); closeSeason(); save(); return screen(); }
    if (act === "draft") { nflDraft(); develop(); S.phase = "draft"; save(); return showDraft(); }
    if (act === "recruit") { makeBoard(); S.phase = "recruit"; rTab = "hs"; save(); return showRecruit(); }
    if (act === "sign") { signingDay(); S.phase = "signed"; save(); return showSigned(); }
    if (act === "next") { S.year++; delete S.recruit; delete S.signed; delete S.draft; delete S.recap; newSeason(); save(); return showSeason(); }
  });

  if (/[?&]prtest\b/.test(location.search)) window.__pr = { get S() { return S; }, set S(v) { S = v; }, screen, playWeek, play, rate, top };
  showMenu();
})();
