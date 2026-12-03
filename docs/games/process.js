/*
  The Process: a college football dynasty. Take over a program, play 12-game seasons, conference title
  games and the 12-team playoff, send your stars to the NFL Draft, then recruit high schoolers and work the
  transfer portal. Year one starts with the real 2027 draft prospects on their real schools; everyone
  else (and every recruit after that) is made up.

  Data: <script id="pr-data"> built by mockdraft/build_pages.py
    players: [name, position, school, big-board rank, year, projected NFL pick]
    order:   the 2027 first-round order (NFL team names)
  Saved on this device: the league you are playing in localStorage "bhg-process-save", up to 9 more on a shelf (games/saves.js).
*/
(function () {
  "use strict";
  const app = document.getElementById("pr-app");
  const dataEl = document.getElementById("pr-data");
  if (!app || !dataEl || !window.CFB_SCHOOLS) return;
  const RAW = JSON.parse(dataEl.textContent);
  const SAVE_KEY = "bhg-process-save", BEST_KEY = "bhg-process-best";

  const SCHOOLS = window.CFB_SCHOOLS;            // games/schools.js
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

  function newPlayer(pos, o, y, pot, extra) { return Object.assign({ id: S.nid++, n: fakeName(), p: pos, o: Math.round(clamp(o, 40, 99)), y, pot: clamp(pot, 1, 5) }, extra || {}); }

  function buildWorld(me) {
    S = { v: 1, me, year: 2026, nid: 1, teams: [], hist: [], titles: 0, cw: 0, cl: 0, heat: 0, picks: 0, phase: "season" };
    for (let t = 0; t < N; t++) S.teams.push({ pr: SCHOOLS[t][3], roster: [] });
    // the real 2027 prospects, on their real schools
    const idx = new Map(SCHOOLS.map((s, i) => [s[0], i]));
    for (const [name, pos, school, rank, year, pick, cr] of RAW.players) {
      const t = idx.get(school);
      if (t == null || !SLOTS[pos]) continue;
      const o = cr || Math.round(91 - 19 * Math.min(rank - 1, 367) / 367 + rnd(-1.5, 1.5));
      S.teams[t].roster.push({ id: S.nid++, n: name, p: pos, o, y: /Junior|Sophomore/.test(year) && !/RS Junior/.test(year) ? 3 : 4, pot: 3, real: 1, pick: pick || rank });
    }
    // the rest of the real college players (not in the 2027 draft class yet), best first, up to each position's depth
    for (const [name, pos, school, o] of (RAW.roster || []).slice().sort((a, b) => b[3] - a[3])) {
      const t = idx.get(school);
      if (t == null || !SLOTS[pos] || S.teams[t].roster.filter((p) => p.p === pos).length >= DEPTH[pos]) continue;
      S.teams[t].roster.push({ id: S.nid++, n: name, p: pos, o, y: ri(1, 3), pot: o >= 86 ? 4 : 3, cfb: 1 });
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
    const recap = { year: S.year, school: me, w: R.w, l: R.l, rank, result, expect, heis: h ? [h.p.n, h.p.p, h.t] : null, champ: P.champ };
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
    // the coaching carousel
    if (S.phase === "fired") S.offers = jobOffers(false);
    else if (R.w >= 10 && S.teams[me].pr <= 4 && Math.random() < 0.8) S.calls = jobOffers(true);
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
    S.lastClass = { year: S.year + 1, list: out.filter((o) => o.ok).map(({ x }) => ({ n: x.n, p: x.p, st: x.st || 0 })) };
    dirty();
  }

  // ---------- the coaching carousel: other schools call (after a big year), or take you after you're fired ----------
  function jobOffers(up) {
    const pr = S.teams[S.me].pr;
    const pool = [...Array(N).keys()].filter((t) => t !== S.me && (up ? S.teams[t].pr > pr && S.teams[t].pr <= pr + 2 : S.teams[t].pr <= Math.max(1, pr - 1)));
    return shuffle(pool).slice(0, up ? 2 : 3).sort((a, b) => S.teams[b].pr - S.teams[a].pr);
  }
  function takeJob(t) {
    const from = S.me;
    S.jobs = (S.jobs || []).concat({ year: S.year, from, to: t });
    S.me = t; S.heat = 0; delete S.calls; delete S.offers;
    dirty();
    return from;
  }

  // ---------- saving: the league you're playing stays in localStorage; the others sit on a shelf (IndexedDB) ----------
  const IDX = "bhg-process-index", SLOT = (id) => "bhg-process-slot-" + id, MAX = 9;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const idx = () => { try { return JSON.parse(localStorage.getItem(IDX) || "[]") || []; } catch (e) { return []; } };
  const setIdx = (l) => { try { localStorage.setItem(IDX, JSON.stringify(l)); } catch (e) { /* */ } };
  const rowOf = (s) => ({ id: s.id, me: s.me, year: s.year, titles: s.titles || 0, w: s.cw || 0, l: s.cl || 0, seasons: (s.hist || []).length, phase: s.phase, t: Date.now() });
  function putIdx(s) { const l = idx().filter((x) => x.id !== s.id); l.unshift(rowOf(s)); setIdx(l); }
  function save() {
    if (!S) return;
    S.id = S.id || newId();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full: keep playing */ }
    putIdx(S);
  }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 1 && s.teams ? s : null; } catch (e) { return null; } }
  async function shelveActive() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    let s = null; try { s = JSON.parse(raw); } catch (e) { return; }
    if (!s || !s.id || !window.BHGSaves) return;
    await window.BHGSaves.set(SLOT(s.id), raw);
  }
  async function newLeague() {
    if (idx().length >= MAX) return showLoad(`You have ${MAX} leagues saved. Delete one to start another.`);
    try { await shelveActive(); } catch (e) { return showLoad("Your device is out of space. Delete an old league first."); }
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ }
    S = null; showPick();
  }
  async function loadLeague(id) {
    const act = load();
    if (act && act.id === id) { S = act; ui = freshUi(); return hub(true); }
    try { await shelveActive(); } catch (e) { return showLoad("Your device is out of space. Delete an old league first."); }
    const raw = window.BHGSaves ? await window.BHGSaves.get(SLOT(id)) : null;
    let s = null; try { s = raw ? JSON.parse(raw) : null; } catch (e) { s = null; }
    if (!s) { setIdx(idx().filter((x) => x.id !== id)); return showLoad("That league couldn't be found."); }
    S = s; ui = freshUi(); ui.msg = `Welcome back, Coach. ${S.year} at ${NAME(S.me)}.`; save(); hub(true);
  }
  async function deleteLeague(id) {
    const act = load();
    if (act && act.id === id) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ } S = null; }
    if (window.BHGSaves) await window.BHGSaves.del(SLOT(id));
    setIdx(idx().filter((x) => x.id !== id));
    showLoad("League deleted.");
  }
  // saves from before leagues had ids join the list
  (function migrate() { const s = load(); if (s && !s.id) { S = s; save(); S = null; } else if (s && !idx().some((x) => x.id === s.id)) putIdx(s); })();

  // ---------- screens ----------
  const freshUi = () => ({ tab: "home", team: "depth", lg: "top", wk: null, rtab: "hs", msg: "" });
  let ui = freshUi();
  const wide = (on) => document.body.classList.toggle("fr-wide", on);
  function render(html) { wide(false); app.innerHTML = html; const t = app.getBoundingClientRect().top + window.scrollY - 90; if (window.scrollY > t) window.scrollTo(0, Math.max(0, t)); }
  let toastT = 0;
  function toast(text) {
    let el = document.getElementById("cc-toast");
    if (!el) { el = document.createElement("div"); el.id = "cc-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.innerHTML = `<p class="fh-msg">${esc(text)}</p>`; el.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 3800);
  }
  const subOf = (x) => `${x.year} · ${x.w}-${x.l} career${x.titles ? ` · ${x.titles} title${x.titles > 1 ? "s" : ""} 🏆` : ""}${x.phase === "fired" ? " · fired" : ""}`;

  function showMenu() {
    const sv = load(), n = idx().length;
    let best = {};
    try { best = JSON.parse(localStorage.getItem(BEST_KEY) || "{}"); } catch (e) { /* ignore */ }
    render(`<div class="pr-hero">
        <img class="pr-cover" src="process-cover.webp?v=2" alt="The Process: a coach with his arms crossed in front of four players in red jerseys" width="1200" height="800">
        <p class="pr-kicker">COLLEGE FOOTBALL DYNASTY</p>
        <h2>Trust <span>the Process.</span></h2>
        <p>Take over a program. Win the conference, make the 12-team playoff and chase national titles. Send your stars to the NFL Draft, then reload through recruiting and the transfer portal. Lose too much and you're fired.</p>
        <p class="pr-note">Year one uses real college players on their real schools. Every recruit after that is made up.</p>
      </div>
      ${sv ? `<button class="pr-btn pr-menub" data-act="resume">▶ Continue: ${esc(NAME(sv.me))}<small>${esc(subOf(rowOf(sv)))}</small></button>` : ""}
      <button class="pr-btn ${sv ? "ghost" : ""}" data-act="new">➕ Start a new league</button>
      <button class="pr-btn ghost" data-act="loadl" ${n ? "" : "disabled"}>📂 Load a league${n ? ` (${n})` : ""}</button>
      <p class="pr-best">Up to ${MAX} leagues saved on this device.${best.titles || best.wins ? ` Your best: ${best.titles || 0} national title${best.titles === 1 ? "" : "s"} · ${best.wins || 0} career wins.` : ""}</p>`);
  }
  let delArmed = null;
  function showLoad(msg) {
    const l = idx(), act = load();
    render(`${msg ? `<p class="fh-msg">${esc(msg)}</p>` : ""}
      <h2 class="pr-h2">Your leagues <em class="cr-cnt">${l.length}/${MAX}</em></h2>
      ${l.length ? `<ol class="cr-savelist">${l.map((x) => { const on = act && act.id === x.id; return `<li class="${on ? "on" : ""}">
        ${badge(x.me, true)}<div style="flex:1;min-width:0"><b>${esc(NAME(x.me))}</b><span>${esc(subOf(x))}</span></div>
        <div class="cr-savebtns"><button class="fh-go" data-loadl="${esc(x.id)}">${on ? "Continue" : "Load"}</button>
        <button class="cr-link" data-dell="${esc(x.id)}">${delArmed === x.id ? "Tap again to delete" : "Delete"}</button></div></li>`; }).join("")}</ol>` : `<div class="fh-empty">No saved leagues yet.</div>`}
      <button class="pr-btn" data-act="new">➕ Start a new league</button>
      <button class="pr-btn ghost" data-act="menu">← The Process menu</button>`);
  }

  let pickConf = "SEC";
  function showPick() {
    const tabs = ["SEC", "Big Ten", "ACC", "Big 12"].map((c) => `<button class="filter${c === pickConf ? " active" : ""}" data-conf="${c}">${c}</button>`).join("");
    const list = SCHOOLS.map((s, t) => [s, t]).filter(([s]) => (pickConf === "ACC" ? s[2] === "ACC" || s[2] === "Independent" : s[2] === pickConf))
      .sort((a, b) => b[0][3] - a[0][3] || a[0][0].localeCompare(b[0][0]));
    const realCount = (name) => RAW.players.filter((p) => p[2] === name).length + (RAW.roster || []).filter((p) => p[2] === name).length;
    render(`<h2 class="pr-h2">Pick your program</h2>
      <p class="pr-note">★ is prestige: how easy it is to recruit, and how much the boosters expect. Building a 2★ school into a champion is the real Process.</p>
      <div class="in-chips pr-confs">${tabs}</div>
      <ul class="pr-schools">${list.map(([s, t]) => `<li><button class="pr-school" data-school="${t}">${badge(t)}<span><b>${esc(s[0])}</b><small>${s[2] === "Independent" ? "Independent" : s[2]} · ${realCount(s[0])} real players</small></span><em class="pr-stars">${stars(s[3])}</em></button></li>`).join("")}</ul>
      <button class="pr-btn ghost" data-act="menu">Back</button>`);
  }

  // ---------- the hub: one header, tabs, like Franchise (but college) ----------
  const TABS = [["home", "Home"], ["team", "Team"], ["recruit", "Recruiting"], ["league", "League"]];
  const OFF_STEPS = [["recap", "Season recap"], ["draft", "NFL Draft"], ["recruit", "Recruiting"], ["signed", "Signing day"]];
  function statusLine() {
    const R = S.season.rec[S.me], r = rankOf(S.me), rec = `${R.w}-${R.l}${r ? ` · #${r}` : ""}`;
    if (S.phase === "season") return `${S.year} · Week ${S.season.wk + 1} of 12 · ${rec}`;
    if (S.phase === "post") return `${S.year} postseason · ${rec}`;
    if (S.phase === "fired") return `${S.year} · out of a job`;
    const st = OFF_STEPS.find((x) => x[0] === S.phase);
    return `${S.year} offseason · ${st ? st[1] : ""}`;
  }
  function hubHeader() {
    const badges = { recruit: S.phase === "recruit" ? "!" : "" };
    return `<div class="fh pr-fh">
      <div class="fh-top">${coachAv(44)}${badge(S.me, true)}
        <div class="fh-name"><b>${esc(NAME(S.me))}</b><span>${esc(statusLine())}</span></div>
        <div class="fh-cap">${S.heat ? `<span class="pr-hot">🔥 Hot seat</span>` : "Prestige"}<b class="pr-stars">${stars(S.teams[S.me].pr)}</b></div>
      </div>
      <nav class="fh-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="fh-tab${ui.tab === k ? " on" : ""}" data-tab="${k}">${l}${badges[k] ? `<i>${badges[k]}</i>` : ""}</button>`).join("")}</nav>
    </div>`;
  }
  function hub(toTop) {
    wide(true);
    const y = window.scrollY;
    const body = { home: homeTab, team: teamTab, recruit: recruitTab, league: leagueTab }[ui.tab]();
    app.innerHTML = `${hubHeader()}<div class="fh-body">${body}</div>`;
    if (ui.msg) toast(ui.msg);
    ui.msg = "";
    if (toTop) { const t = app.getBoundingClientRect().top + window.scrollY - 70; window.scrollTo(0, Math.max(0, t)); }
    else window.scrollTo(0, y);
  }
  const seg = (list, cur, key) => `<div class="fr-seg fh-seg${list.length >= 4 ? " fh-seg4" : ""}">${list.map(([k, l]) => `<button class="fr-segb${cur === k ? " on" : ""}" data-${key}="${k}">${l}</button>`).join("")}</div>`;
  const ord = (n) => n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
  const nextCard = (kicker, title, sub, btns) => `<div class="fh-next"><span>${kicker}</span><b>${title}</b>${sub ? `<p class="fr-nextsub">${sub}</p>` : ""}${btns}</div>`;
  const myGame = (games) => games && games.find((g) => g[0] === S.me || g[1] === S.me);
  function gameRow(g, label) {
    const [a, h, sa, sh] = g, home = h === S.me, us = home ? sh : sa, them = home ? sa : sh, o = home ? a : h, won = us > them;
    return `<li class="${won ? "win" : "loss"}"><span class="fr-wk">${label}</span>${badge(o)}<span class="fr-opp">${home ? "vs" : "@"} ${rk(o)}${esc(NAME(o))}</span><b>${won ? "W" : "L"} ${us}-${them}</b></li>`;
  }
  function confMini() {
    const c = POOL(S.me);
    return `<h2 class="fr-h2">${esc(c)}${CONF(S.me) === "Independent" ? " (you're independent)" : ""}</h2><ol class="fr-divmini">${confTable(c).map((t, i) => { const r = S.season.rec[t]; return `<li class="${t === S.me ? "me" : ""}"><em class="pr-n">${i + 1}</em>${badge(t)}<span>${rk(t)}${esc(NAME(t))}</span><b>${r.cw}-${r.cl} <small>(${r.w}-${r.l})</small></b></li>`; }).join("")}</ol>`;
  }
  function hotSeat() {
    const pr = S.teams[S.me].pr, expect = Math.round(3.5 + pr * 1.5);
    return `<div class="pr-seat${S.heat ? " hot" : ""}"><b>${S.heat ? "🔥 Hot seat" : "Job security: solid"}</b><span>The boosters expect about ${expect} wins from a ${pr}★ program. ${S.heat ? "Miss again and you're fired." : "Two straight seasons well under that and you're fired."}</span></div>`;
  }
  const leagueBtns = () => `<div class="bz-buttons"><button class="secondary" data-act="new">➕ New league</button><button class="secondary" data-act="loadl">📂 Load a league</button></div>`;

  // ----- Home -----
  function homeTab() {
    if (S.phase === "season") return seasonHome();
    if (S.phase === "post") return postHome();
    if (S.phase === "fired") return firedHome();
    return offseasonHome();
  }
  function seasonHome() {
    const s = S.season, wk = s.wk, g = s.weeks[wk].find(([a, h]) => a === S.me || h === S.me);
    const opp = g[0] === S.me ? g[1] : g[0], home = g[1] === S.me, me = rate(S.me), them = rate(opp), R = s.rec[S.me];
    let h = "";
    if (s.last) {
      const [a, hh, sa, sh] = s.last, us = a === S.me ? sa : sh, th = a === S.me ? sh : sa, o = a === S.me ? hh : a, won = us > th;
      h += `<div class="fr-wkres ${won ? "w" : "l"}">${coachAv(56)}<div><span class="fr-eyebrow">WEEK ${wk} · ${a === S.me ? "@" : "VS"} ${esc(NAME(o).toUpperCase())}</span><b>${won ? "W" : "L"} ${us}-${th}</b><em>${won ? (us - th >= 21 ? "Statement win." : "Another one.") : (th - us >= 21 ? "The boosters are calling." : "Back to the film room.")}</em></div></div>`;
    }
    const conf = wk >= 3 && CONF(opp) === CONF(S.me);
    h += nextCard(`WEEK ${wk + 1} OF 12 · ${R.w}-${R.l}${conf ? ` · ${esc(CONF(S.me).toUpperCase())} GAME` : ""}`,
      `${home ? "vs" : "@"} ${rk(opp)}${esc(NAME(opp))}`,
      `${esc(ABBR(opp))}: ${recStr(opp)} · team ${them.ovr} OVR · you ${me.ovr} · ${stars(S.teams[opp].pr)}`,
      `<button class="fh-go" data-act="play">Play week ${wk + 1} →</button>
      <div class="fr-simrow">${wk < 3 ? `<button class="secondary" data-act="simconf">Sim to conference play</button>` : ""}<button class="secondary" data-act="simreg">Sim to championship weekend</button></div>`);
    h += hotSeat() + `<div class="pr-cols"><div>${confMini()}</div><div>`;
    h += `<h2 class="fr-h2">Your ${S.year} schedule</h2><ol class="fr-games">${s.weeks.map((wkG, i) => {
      const res = s.res[i] && myGame(s.res[i]);
      if (res) return gameRow(res, `W${i + 1}`);
      const [a, hh] = myGame(wkG), o = a === S.me ? hh : a;
      return `<li class="${i === wk ? "next" : ""}"><span class="fr-wk">W${i + 1}</span>${badge(o)}<span class="fr-opp">${a === S.me ? "@" : "vs"} ${rk(o)}${esc(NAME(o))}</span><b class="pr-up">${recStr(o)}</b></li>`;
    }).join("")}</ol></div></div>`;
    return h + leagueBtns();
  }
  function postHome() {
    const P = S.season.post, R = S.season.rec[S.me];
    let h = "";
    if (P.step === "ccg") {
      const mine = P.ccg.find(([a, b]) => a === S.me || b === S.me);
      h += nextCard(`CHAMPIONSHIP WEEKEND · ${R.w}-${R.l}`, mine ? `${esc(mine[2])} title game: ${mine[0] === S.me ? "vs" : "vs"} ${rk(mine[0] === S.me ? mine[1] : mine[0])}${esc(NAME(mine[0] === S.me ? mine[1] : mine[0]))}` : "You're not in a title game",
        mine ? "Win it and you're in the playoff." : "Watch the title games. Then the 12-team field comes out.",
        `<button class="fh-go" data-act="ccg">${mine ? "Play the title game →" : "Watch championship weekend →"}</button>`);
      h += `<h2 class="fr-h2">Title games</h2><ul class="pr-games">${P.ccg.map(([a, b, c]) => `<li class="${a === S.me || b === S.me ? "me" : ""}">${badge(a)}<b>${rk(a)}${esc(ABBR(a))}</b><i>${esc(c)}</i><b>${rk(b)}${esc(ABBR(b))}</b>${badge(b)}</li>`).join("")}</ul>`;
      return h;
    }
    const seeds = P.seeds, meIn = seeds.includes(S.me);
    if (P.step === "done") {
      h += P.champ === S.me ? `<div class="pr-champ">🏆 <b>NATIONAL CHAMPIONS</b><span>${esc(NAME(S.me))} · ${S.year}</span></div>` : "";
      h += nextCard(`${S.year} · ${R.w}-${R.l}`, P.champ === S.me ? "You won it all." : `${esc(NAME(P.champ))} won the national title`, "", `<button class="fh-go" data-act="close">Finish the season →</button>`);
    } else {
      const alive = stillAlive(S.me), rn = ROUND_NAMES[P.round];
      const bye = meIn && P.round === 0 && seeds.indexOf(S.me) < 4;
      let btns = `<button class="fh-go" data-act="round">${alive && !bye ? `Play the ${rn.toLowerCase()} →` : `Watch the ${rn.toLowerCase()} →`}</button>`;
      if (!meIn && !P.bowl && R.w >= 6) btns = `<button class="fh-go" data-act="bowl">Play your bowl game →</button><div class="fr-simrow"><button class="secondary" data-act="round">Watch the ${rn.toLowerCase()}</button></div>`;
      const title = meIn ? (bye ? `#${seeds.indexOf(S.me) + 1} seed: first-round bye` : alive ? `${rn}` : "Your playoff run is over") : P.bowl ? "Bowl season's done" : R.w >= 6 ? "You're going bowling" : "No bowl this year";
      h += nextCard(`${meIn ? `PLAYOFF · #${seeds.indexOf(S.me) + 1} SEED` : "POSTSEASON"} · ${R.w}-${R.l}`, title, meIn ? "" : "Watch the playoff play out.", btns);
    }
    if (P.bowl) h += `<h2 class="fr-h2">${esc(P.bowl[4])}</h2><ul class="pr-games">${gameLine(P.bowl)}</ul>`;
    h += P.rounds.map((r, i) => `<h2 class="fr-h2">${ROUND_NAMES[i]}</h2><ul class="pr-games">${r.map((g) => gameLine(g)).join("")}</ul>`).reverse().join("");
    h += `<h2 class="fr-h2">Playoff field</h2><ol class="pr-seeds">${seeds.map((t, i) => `<li class="${t === S.me ? "me" : ""}${P.champs.includes(t) ? " ch" : ""}"><span>${i + 1}</span>${badge(t)}<b>${esc(NAME(t))}</b><small>${recStr(t)}${P.champs.includes(t) ? " · champ" : ""}${i < 4 ? " · bye" : ""}</small></li>`).join("")}</ol>`;
    if (P.ccgRes) h += `<h2 class="fr-h2">Title games</h2><ul class="pr-games">${P.ccgRes.map((g) => gameLine(g, g[4])).join("")}</ul>`;
    return h;
  }
  function gameLine(g, extra) {
    const [a, h, sa, sh] = g, aw = sa > sh, mine = a === S.me || h === S.me;
    return `<li class="${mine ? "me" : ""}">${badge(a)}<b class="${aw ? "win" : ""}">${rk(a)}${esc(ABBR(a))} ${sa}</b><i>${extra || "–"}</i><b class="${aw ? "" : "win"}">${sh} ${rk(h)}${esc(ABBR(h))}</b>${badge(h)}</li>`;
  }
  function stepsHTML() {
    const i = OFF_STEPS.findIndex((x) => x[0] === S.phase);
    return `<ol class="fr-steps">${OFF_STEPS.map(([k, l], j) => `<li class="${j === i ? "on" : j < i ? "done" : ""}">${j + 1}. ${l}</li>`).join("")}</ol>`;
  }
  function offseasonHome() {
    let h = stepsHTML();
    const r = S.recap;
    if (S.phase === "recap") {
      const hz = r.heis;
      h += `<div class="fr-result fh-result">${badge(S.me, true)}
        <span class="fr-eyebrow">${r.year} SEASON${S.hist.length > 1 ? ` · YEAR ${S.hist.length}` : ""}</span>
        <h2 class="fr-big">${r.w}-${r.l}</h2>
        <p class="fr-headline">${esc(r.result)}</p>
        <p class="in-note">Final rank: ${r.rank ? "#" + r.rank : "unranked"} · the boosters expected about ${r.expect} wins</p>
        ${hz ? `<p class="in-note">🏆 Heisman: <b>${esc(hz[0])}</b>, ${esc(hz[1])}, ${esc(NAME(hz[2]))}${hz[2] === S.me ? " · YOUR GUY!" : ""}</p>` : ""}</div>`;
      if (S.calls && S.calls.length) h += `<div class="pr-calls"><b>📞 Bigger programs are calling</b><p class="pr-note">A ${r.w}-win season gets noticed. Take a new job now, or stay and keep building.</p>
        <ul class="pr-schools">${S.calls.map((t) => `<li><button class="pr-school" data-job="${t}">${badge(t)}<span><b>${esc(NAME(t))}</b><small>${esc(CONF(t))} · ${recStr(t)} this year</small></span><em class="pr-stars">${stars(S.teams[t].pr)}</em></button></li>`).join("")}</ul></div>`;
      h += nextCard("STEP 1 · SEASON RECAP", `Next: the ${S.year + 1} NFL Draft`, "Your draft-eligible players declare. Seniors graduate, everyone else gets a year better.", `<button class="fh-go" data-act="draft">Go to the NFL Draft →</button>`);
      h += hotSeat();
    } else if (S.phase === "draft") {
      const d = S.draft;
      h += nextCard("STEP 2 · NFL DRAFT", `${d.mine.length} of your players got drafted`, d.mine.some((x) => x.rd === 1) ? `${d.mine.filter((x) => x.rd === 1).length} in round 1. Recruits love that.` : "Every pick gives you more recruiting points.", `<button class="fh-go" data-act="recruit">Start recruiting →</button>`);
      if (d.mine.length) h += `<h2 class="fr-h2">Your draft picks</h2><ul class="pr-drafted">${d.mine.map((x) => `<li><span>Rd ${x.rd} · #${x.pick}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${esc(x.nfl)}</small></li>`).join("")}</ul>`;
      h += `<h2 class="fr-h2">Top 10 picks</h2><ul class="pr-drafted">${d.firsts.map((x) => `<li class="${x.t === S.me ? "me" : ""}"><span>#${x.pick}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${esc(ABBR(x.t))} → ${esc(x.nfl)}</small></li>`).join("")}</ul>`;
    } else if (S.phase === "recruit") {
      const R = S.recruit;
      h += nextCard("STEP 3 · RECRUITING", `${R.pick.length} target${R.pick.length === 1 ? "" : "s"} on your board`, `${R.pts - spentPts()} of ${R.pts} recruiting points left. Pick high schoolers and transfers, then sign them.`,
        `<button class="fh-go" data-tab="recruit">Go to your board →</button><div class="fr-simrow"><button class="secondary" data-act="sign">Skip to signing day</button></div>`);
    } else if (S.phase === "signed") {
      const g = S.signed, ok = g.out.filter((x) => x.ok);
      h += nextCard("STEP 4 · SIGNING DAY", `${ok.length} of ${g.out.length} signed with you`, g.walk ? `Your staff also signed ${g.walk} more to fill out the roster.` : "", `<button class="fh-go" data-act="next">Start the ${S.year + 1} season →</button>`);
      h += `<h2 class="fr-h2">Your class</h2><ul class="pr-drafted">${g.out.map(({ x, ok: y }) => `<li class="${y ? "me" : "no"}"><span>${y ? "✅" : "❌"}</span><b>${esc(x.n)}</b><small>${esc(x.p)} · ${x.st ? `${x.st}★ recruit` : `transfer from ${esc(NAME(x.from))}`}${y ? "" : " · went elsewhere"}</small></li>`).join("") || "<li>You didn't go after anyone.</li>"}</ul>`;
    }
    h += tiles();
    h += historyHTML();
    return h + leagueBtns();
  }
  function tiles() {
    const rank = [...Array(N).keys()].map((t) => [t, rate(t).ovr]).sort((a, b) => b[1] - a[1]).findIndex(([t]) => t === S.me) + 1;
    return `<div class="fh-tiles">
      <button class="fh-tile" data-tab="team"><span>Team rating</span><b>${rate(S.me).ovr}</b><em>${ord(rank)} of ${N}</em></button>
      <button class="fh-tile" data-tab="league"><span>Prestige</span><b class="pr-stars">${stars(S.teams[S.me].pr)}</b><em>${S.teams[S.me].pr}★ program</em></button>
      <button class="fh-tile" data-tab="league"><span>National titles</span><b>${S.titles}</b><em>${S.cw}-${S.cl} career</em></button>
      <button class="fh-tile" data-tab="league"><span>NFL draft picks</span><b>${S.picks}</b><em>sent to the league</em></button>
    </div>`;
  }
  function historyHTML() {
    if (!S.hist.length) return "";
    return `<details class="fh-more"><summary>Program history · ${S.titles} title${S.titles === 1 ? "" : "s"}${S.titles ? " 🏆" : ""}</summary><ol class="fr-hist">${S.hist.slice().reverse().map((x) => `<li class="${x.champ === (x.school != null ? x.school : S.me) ? "champ" : ""}"><span>${x.year}</span><b>${x.w}-${x.l}</b><span>${x.school != null && x.school !== S.me ? `${esc(ABBR(x.school))} · ` : ""}${esc(x.result)}</span></li>`).join("")}</ol></details>`;
  }
  function firedHome() {
    const r = S.recap;
    let h = `<div class="pr-fired"><b>🚪 You're fired.</b><span>Two straight seasons well under expectations at ${esc(NAME(S.me))}. Career: ${S.cw}-${S.cl}, ${S.titles} national title${S.titles === 1 ? "" : "s"} in ${S.hist.length} season${S.hist.length === 1 ? "" : "s"}.</span></div>
      <p class="pr-result">${r.year}: ${r.w}-${r.l} · ${esc(r.result)}</p>`;
    if (S.offers && S.offers.length) h += `<h2 class="fr-h2">These schools will hire you</h2><p class="pr-note">Take a smaller job, win there, and work your way back up. Your league keeps going.</p>
      <ul class="pr-schools">${S.offers.map((t) => `<li><button class="pr-school" data-job="${t}">${badge(t)}<span><b>${esc(NAME(t))}</b><small>${esc(CONF(t))} · ${recStr(t)} this year</small></span><em class="pr-stars">${stars(S.teams[t].pr)}</em></button></li>`).join("")}</ul>`;
    return h + historyHTML() + leagueBtns();
  }

  // ----- Team -----
  function teamTab() {
    const st = starters(S.me), on = new Set(POS.flatMap((p) => st[p].map((x) => x.id))), R = S.teams[S.me].roster, r = rate(S.me);
    let h = seg([["depth", "Depth chart"], ["list", "List"]], ui.team, "teamv") + `<p class="fh-sub fh-sum">${R.length}/${ROSTER_MAX} players · team rating <b>${r.ovr}</b> · offense ${Math.round(r.off)} · defense ${Math.round(r.def)}</p>`;
    const tags = (p) => `${p.real || p.cfb ? ' <em class="pr-real">REAL</em>' : ""}${p.tr ? ' <em class="pr-tr">PORTAL</em>' : ""}${p.st ? ` <em class="pr-st">${p.st}★</em>` : ""}`;
    if (ui.team === "depth") {
      h += `<div class="pr-depth">${POS.map((pos) => `<div><h3 class="pr-h3">${pos} <small>${SLOTS[pos]} starter${SLOTS[pos] > 1 ? "s" : ""}</small></h3><ul class="pr-roster">${R.filter((p) => p.p === pos).sort((a, b) => b.o - a.o)
        .map((p) => `<li class="${on.has(p.id) ? "st" : ""}"><b class="pr-ovr">${p.o}</b><span>${esc(p.n)}${tags(p)}</span><small>${YR[Math.min(4, p.y)]}</small></li>`).join("")}</ul></div>`).join("")}</div>`;
    } else {
      h += `<div class="fh-tablewrap"><table class="pr-table"><thead><tr><th>Pos</th><th>Player</th><th class="num">Ovr</th><th>Pot</th><th>Yr</th></tr></thead><tbody>${R.slice().sort((a, b) => b.o - a.o).map((p) => `<tr class="${on.has(p.id) ? "st" : ""}"><td>${p.p}</td><td>${esc(p.n)}${tags(p)}</td><td class="num"><b>${p.o}</b></td><td class="pr-stars">${stars(clamp(p.pot, 1, 5))}</td><td>${YR[Math.min(4, p.y)]}</td></tr>`).join("")}</tbody></table></div>`;
    }
    return h + `<p class="in-note">Highlighted players start. Seniors (SR) leave after the season, and the best juniors may go to the NFL Draft early.</p>`;
  }

  // ----- Recruiting -----
  const spentPts = () => { const R = S.recruit; return R ? R.pick.reduce((a, id) => a + ((R.board.find((x) => x.id === id) || R.portal.find((x) => x.id === id) || {}).cost || 0), 0) : 0; };
  function recruitTab() {
    if (S.phase !== "recruit") {
      const leaving = POS.map((p) => [p, S.teams[S.me].roster.filter((x) => x.p === p && x.y >= 4).length]).filter((x) => x[1]);
      const last = S.lastClass;
      return `<div class="fh-empty">📋 Recruiting opens after the NFL Draft.<br>High schoolers and the transfer portal both open up then.</div>
        <h2 class="fr-h2">Leaving after this season</h2>
        ${leaving.length ? `<ul class="fh-chips">${leaving.map(([p, n]) => `<li class="fh-chip down">${p} <b>${n} senior${n > 1 ? "s" : ""}</b></li>`).join("")}</ul>` : `<p class="in-note">No seniors this year.</p>`}
        <p class="in-note">Juniors rated 84+ might leave early for the NFL Draft too. Recruiting points come from prestige, wins, a national title and NFL draft picks.</p>
        ${last ? `<h2 class="fr-h2">Your ${last.year} class</h2><ul class="pr-drafted">${last.list.map((x) => `<li class="me"><span>${x.st ? `${x.st}★` : "TR"}</span><b>${esc(x.n)}</b><small>${esc(x.p)}</small></li>`).join("") || "<li>Nobody signed.</li>"}</ul>` : ""}`;
    }
    const R = S.recruit, left = R.pts - spentPts(), size = S.teams[S.me].roster.length;
    const needs = POS.filter((p) => needAt(p) > 0).map((p) => `${p} ${needAt(p)}`).join(" · ");
    const row = (x) => {
      const on = R.pick.includes(x.id), pct = Math.round(100 * targetChance(x)), cant = !on && x.cost > left;
      return `<li><button class="pr-rec${on ? " on" : ""}" data-rec="${x.id}" ${cant ? "disabled" : ""}>
        <span class="pr-rec-l">${x.st ? `<em class="pr-stars">${stars(x.st)}</em>` : `<b class="pr-ovr">${x.o}</b>`}</span>
        <span class="pr-rec-m"><b>${esc(x.n)}</b><small>${esc(x.p)}${x.st ? ` · ${x.o} OVR · ${esc(x.hs)}` : ` · ${YR[x.y]} · from ${esc(NAME(x.from))}`}${needAt(x.p) > 0 ? " · need" : ""}</small></span>
        <span class="pr-rec-r"><b>${pct}%</b><small>${x.cost} pts</small></span></button></li>`;
    };
    return `<div class="pr-pts"><b>${left}</b><span>recruiting points left of ${R.pts} · roster ${size}/${ROSTER_MAX}</span></div>
      <p class="pr-note">Pick the players you want. The % is your chance they sign.${needs ? ` Biggest needs: ${needs}.` : ""}</p>
      ${seg([["hs", "High school"], ["tp", "Transfer portal"]], ui.rtab, "rtab")}
      <ul class="pr-recs">${(ui.rtab === "hs" ? R.board : R.portal).map(row).join("")}</ul>
      <button class="pr-btn" data-act="sign">✍️ Signing day (${R.pick.length} target${R.pick.length === 1 ? "" : "s"})</button>`;
  }

  // ----- League -----
  function heisRace(n) {
    const out = [];
    for (let t = 0; t < N; t++) {
      const st = starters(t), r = S.season.rec[t];
      for (const pos of ["QB", "RB", "WR"]) for (const p of st[pos]) out.push({ p, t, v: p.o + r.w * 1.6 + (pos === "QB" ? 4 : 0) });
    }
    return out.sort((a, b) => b.v - a.v).slice(0, n);
  }
  function leagueTab() {
    const views = [["top", "Top 25"], ["stand", "Standings"], ["scores", "Scores"], ["heis", "Heisman"], ["hist", "History"]];
    let body = "";
    const s = S.season;
    if (ui.lg === "top") body = `<ol class="pr-top">${top(25).map((t, i) => `<li class="${t === S.me ? "me" : ""}"><span>${i + 1}</span>${badge(t)}<b>${esc(NAME(t))}</b><small>${recStr(t)} · ${stars(S.teams[t].pr)}</small></li>`).join("")}</ol>`;
    else if (ui.lg === "stand") body = `<div class="fh-divs pr-divs">${CONFS.map((c) => `<div class="fh-div"><h3>${c}</h3><ol>${confTable(c).map((t) => { const r = s.rec[t]; return `<li class="${t === S.me ? "me" : ""}"><span>${rk(t)}${esc(ABBR(t))}</span><b>${r.cw}-${r.cl} · ${r.w}-${r.l}</b></li>`; }).join("")}</ol></div>`).join("")}</div>
      <p class="in-note">Conference record first, then overall. Notre Dame is independent and plays an ACC-heavy schedule.</p>`;
    else if (ui.lg === "scores") {
      const n = s.res.length;
      if (!n) body = `<div class="fh-empty">No games yet. Play week 1.</div>`;
      else {
        const wk = clamp(ui.wk || n, 1, n);
        body = `<div class="cr-wkpick"><button data-wk="${wk - 1}" ${wk <= 1 ? "disabled" : ""}>‹</button><b>Week ${wk}</b><button data-wk="${wk + 1}" ${wk >= n ? "disabled" : ""}>›</button></div>
          <ul class="pr-games">${s.res[wk - 1].slice().sort((a, b) => (myGame([b]) ? 1 : 0) - (myGame([a]) ? 1 : 0)).map((g) => gameLine(g)).join("")}</ul>`;
      }
    } else if (ui.lg === "heis") {
      const L = heisRace(10);
      body = `<p class="in-note">${s.res.length ? `Through week ${s.res.length}.` : "Preseason watch list."} The best players on the winningest teams lead the race.</p>
        <ol class="pr-top">${L.map((x, i) => `<li class="${x.t === S.me ? "me" : ""}"><span>${i + 1}</span>${badge(x.t)}<b>${esc(x.p.n)}</b><small>${x.p.p} · ${x.p.o} OVR · ${recStr(x.t)}</small></li>`).join("")}</ol>`;
    } else {
      const H = S.hist;
      body = H.length ? `<ol class="fr-hist pr-hist">${H.slice().reverse().map((x) => `<li><span>${x.year}</span><div><b>🏆 ${x.champ != null ? esc(NAME(x.champ)) : "-"}</b><small>Heisman: ${x.heis ? `${esc(x.heis[0])} (${esc(ABBR(x.heis[2]))})` : "-"} · You: ${x.w}-${x.l}${x.school != null && x.school !== S.me ? ` at ${esc(ABBR(x.school))}` : ""}</small></div></li>`).join("")}</ol>` : `<div class="fh-empty">Champions and Heisman winners show up here after your first season.</div>`;
      if (S.jobs && S.jobs.length) body += `<h2 class="fr-h2">Your coaching stops</h2><ul class="fh-chips">${S.jobs.map((j) => `<li class="fh-chip">${j.year}: ${esc(ABBR(j.from))} → <b>${esc(ABBR(j.to))}</b></li>`).join("")}</ul>`;
    }
    return seg(views, ui.lg, "lg") + body;
  }

  function screen() {
    if (!S) return showMenu();
    return hub(true);
  }

  // ---------- taps ----------
  app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const act = b.dataset.act, d = b.dataset;
    if (d.conf) { pickConf = d.conf; return showPick(); }
    if (d.school) { buildWorld(+d.school); S.id = newId(); ui = freshUi(); save(); count("process-start", "The Process: new dynasty"); return hub(true); }
    if (d.loadl) return loadLeague(d.loadl);
    if (d.dell) { if (delArmed === d.dell) { delArmed = null; deleteLeague(d.dell); } else { delArmed = d.dell; showLoad(); } return; }
    if (d.tab) { ui.tab = d.tab; return hub(true); }
    if (d.teamv) { ui.team = d.teamv; return hub(); }
    if (d.lg) { ui.lg = d.lg; ui.wk = null; return hub(); }
    if (d.wk) { ui.wk = +d.wk; return hub(); }
    if (d.rtab) { ui.rtab = d.rtab; return hub(); }
    if (d.rec) {
      const R = S.recruit, id = d.rec;
      R.pick = R.pick.includes(id) ? R.pick.filter((x) => x !== id) : R.pick.concat(id);
      save(); return hub();
    }
    if (d.job != null) {
      const t = +d.job, from = takeJob(t), wasFired = S.phase === "fired";
      ui.msg = `🤝 You're the new head coach at ${NAME(t)}.`;
      if (wasFired) { nflDraft(); develop(); S.phase = "draft"; }
      save(); ui.tab = "home"; void from; return hub(true);
    }
    if (act === "menu") { delArmed = null; return showMenu(); }
    if (act === "new") return newLeague();
    if (act === "loadl") return showLoad();
    if (act === "resume") { S = load(); ui = freshUi(); return screen(); }
    if (act === "play") { const g = playWeek(); if (S.season.wk >= 12) startPost(); save(); buzz(g && ((g[0] === S.me) === (g[2] > g[3])) ? "SUCCESS" : null); return hub(); }
    if (act === "simconf") { while (S.season.wk < 3) playWeek(); save(); return hub(true); }
    if (act === "simreg") { while (S.season.wk < 12) playWeek(); startPost(); save(); return hub(true); }
    if (act === "ccg") { playCCG(); save(); return hub(true); }
    if (act === "round") {
      if (!S.season.post.bowl && !inPlayoff(S.me)) playBowl();
      playRound(); save();
      if (S.season.post.champ === S.me) buzz("SUCCESS");
      return hub(true);
    }
    if (act === "bowl") { playBowl(); save(); return hub(true); }
    if (act === "close") { if (!S.season.post.bowl && !inPlayoff(S.me)) playBowl(); closeSeason(); ui.tab = "home"; save(); return hub(true); }
    if (act === "draft") { delete S.calls; nflDraft(); develop(); S.phase = "draft"; save(); return hub(true); }
    if (act === "recruit") { makeBoard(); S.phase = "recruit"; ui.rtab = "hs"; ui.tab = "recruit"; save(); return hub(true); }
    if (act === "sign") { signingDay(); S.phase = "signed"; ui.tab = "home"; save(); return hub(true); }
    if (act === "next") { S.year++; delete S.recruit; delete S.signed; delete S.draft; delete S.recap; newSeason(); ui = freshUi(); save(); return hub(true); }
  });

  if (/[?&]prtest\b/.test(location.search)) window.__pr = { get S() { return S; }, set S(v) { S = v; }, screen, hub, playWeek, play, rate, top, dirty };
  showMenu();
})();
