/*
  Career: create one player and live his whole NFL career.
  Combine -> draft night -> a week at a time (pick your training, play the game, see your box score,
  make choices off the field) -> awards, contracts, free agency -> retire and find out if you're a Hall of Famer.

  Every other player in the league comes from franchise-data.json (real active players and ratings);
  they age, improve and retire each year, and new rookies come in.
*/
(function () {
  "use strict";
  const app = document.getElementById("cr-app");
  if (!app) return;
  const SAVE = "bhg-career-save";

  // ---------- small helpers ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pois = (m) => { m = Math.max(0, m); let k = 0, p = Math.exp(-m), s = p; const u = Math.random(); while (u > s && k < 15) { k++; p *= m / k; s += p; } return k; };
  const binom = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (Math.random() < p) k++; return k; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const fmt = (n) => Math.round(n).toLocaleString();
  const money = (m) => m >= 1 ? `$${m.toFixed(1)}M` : `$${Math.round(m * 1000)}K`;
  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

  // ---------- teams ----------
  const DIVS = {
    "AFC East": ["BUF", "MIA", "NE", "NYJ"], "AFC North": ["BAL", "CIN", "CLE", "PIT"],
    "AFC South": ["HOU", "IND", "JAX", "TEN"], "AFC West": ["DEN", "KC", "LV", "LAC"],
    "NFC East": ["DAL", "NYG", "PHI", "WAS"], "NFC North": ["CHI", "DET", "GB", "MIN"],
    "NFC South": ["ATL", "CAR", "NO", "TB"], "NFC West": ["ARI", "LAR", "SF", "SEA"]
  };
  const DIV_OF = {};
  for (const d in DIVS) for (const t of DIVS[d]) DIV_OF[t] = d;
  const TEAMS = Object.values(DIVS).flat();
  const HAS_GM = typeof GM !== "undefined";
  const NAME = {};
  if (HAS_GM) for (const full in GM.ABBR) NAME[GM.ABBR[full].toUpperCase()] = full;
  const short = (t) => (HAS_GM && NAME[t] ? GM.short(NAME[t]) : t);
  const full = (t) => NAME[t] || t;
  const tint = (t) => (HAS_GM && NAME[t] ? GM.tint(NAME[t]) : "#2a3340");
  const gmImg = (t, mood, size) => (HAS_GM && NAME[t] ? GM.img(NAME[t], mood, size) : "");

  // ---------- positions ----------
  const POS = {
    QB: { name: "Quarterback", off: true, arch: [["pocket", "Pocket passer", "Accurate, few picks"], ["dual", "Dual threat", "Runs for yards and TDs"], ["gun", "Gunslinger", "Big arm, big plays, more picks"]] },
    RB: { name: "Running back", off: true, arch: [["power", "Power back", "Goal-line TDs"], ["speed", "Speed back", "Big runs"], ["receiving", "Receiving back", "Catches out of the backfield"]] },
    WR: { name: "Wide receiver", off: true, arch: [["deep", "Deep threat", "Big yards per catch"], ["route", "Route runner", "Lots of catches"], ["red", "Red zone target", "Touchdowns"]] },
    TE: { name: "Tight end", off: true, arch: [["receiving", "Receiving TE", "A big target"], ["block", "Blocking TE", "Coaches love him"], ["hybrid", "Hybrid", "Bit of both"]] },
    EDGE: { name: "Edge rusher", off: false, arch: [["speed", "Speed rusher", "Sacks"], ["power", "Power rusher", "Sacks and stops"], ["stand", "Stand-up rusher", "Sacks and coverage"]] },
    IDL: { name: "Defensive tackle", off: false, arch: [["pass", "Pass rusher", "Sacks from the middle"], ["nose", "Run stuffer", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] },
    LB: { name: "Linebacker", off: false, arch: [["tackle", "Tackling machine", "Tackles"], ["rush", "Blitzer", "Sacks"], ["cover", "Coverage LB", "Picks and pass breakups"]] },
    CB: { name: "Cornerback", off: false, arch: [["ballhawk", "Ballhawk", "Interceptions"], ["lockdown", "Lockdown", "Pass breakups"], ["physical", "Physical", "Tackles"]] },
    S: { name: "Safety", off: false, arch: [["ballhawk", "Ballhawk", "Interceptions"], ["box", "Box safety", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] }
  };
  const COLLEGES = ["Alabama", "Georgia", "Ohio State", "Michigan", "LSU", "Texas", "Oregon", "USC", "Clemson", "Notre Dame", "Penn State", "Florida State", "Miami", "Tennessee", "Oklahoma", "Utah", "Virginia", "Virginia Tech", "Washington", "Iowa", "Ole Miss", "Colorado", "Boise State", "Toledo", "North Dakota State", "Jackson State"];
  const FIRST = ["Jalen", "Marcus", "Tre", "Darius", "Caleb", "Isaiah", "Malik", "Jordan", "Xavier", "Bryce", "Cam", "Devin", "Elijah", "Jaylen", "Kobe", "Trey", "Zion", "Ty", "Jace", "Nico", "Amari", "Luke", "Drew", "Cole", "Dante", "Quentin", "Reggie", "Shawn", "Andre", "Miles"];
  const LAST = ["Johnson", "Williams", "Brooks", "Carter", "Harris", "Jackson", "Mitchell", "Turner", "Coleman", "Price", "Bell", "Ward", "Hayes", "Sanders", "Fields", "Reed", "Bryant", "Simmons", "Graham", "Foster", "Wallace", "Holmes", "Porter", "Lane", "Moss", "Dawson", "Hill", "Owens", "Webb", "Pierce"];

  // the real NFL record book, regular season, through the 2025 season (same as Franchise)
  const STATS = [["py", "Passing yards"], ["ptd", "Passing TDs"], ["ry", "Rushing yards"], ["rtd", "Rushing TDs"], ["rec", "Receptions"],
    ["rcy", "Receiving yards"], ["rctd", "Receiving TDs"], ["sk", "Sacks"], ["dint", "Interceptions"], ["tk", "Tackles"]];
  const STAT_NAME = Object.fromEntries(STATS);
  const NFL_REC = {
    game: { py: [554, "Norm Van Brocklin", 1951], ptd: [7, "8 QBs tied", 2015], ry: [296, "Adrian Peterson", 2007], rtd: [6, "Ernie Nevers & Alvin Kamara", 2020],
      rec: [21, "Brandon Marshall", 2009], rcy: [336, "Flipper Anderson", 1989], rctd: [5, "Jerry Rice and 2 others", 1990], sk: [7, "Derrick Thomas", 1990], dint: [4, "19 players", 2010] },
    season: { py: [5477, "Peyton Manning", 2013], ptd: [55, "Peyton Manning", 2013], ry: [2105, "Eric Dickerson", 1984], rtd: [28, "LaDainian Tomlinson", 2006],
      rec: [149, "Michael Thomas", 2019], rcy: [1964, "Calvin Johnson", 2012], rctd: [23, "Randy Moss", 2007], sk: [23, "Myles Garrett", 2025], dint: [14, "Night Train Lane", 1952] },
    career: { py: [89214, "Tom Brady", 2022], ptd: [649, "Tom Brady", 2022], ry: [18355, "Emmitt Smith", 2004], rtd: [164, "Emmitt Smith", 2004],
      rec: [1549, "Jerry Rice", 2004], rcy: [22895, "Jerry Rice", 2004], rctd: [197, "Jerry Rice", 2004], sk: [200, "Bruce Smith", 2003], dint: [81, "Paul Krause", 1979] }
  };
  // the stats that matter for each position (first one is the headline)
  const KEY = { QB: ["py", "ptd", "ry", "rtd"], RB: ["ry", "rtd", "rec", "rcy"], WR: ["rcy", "rec", "rctd"], TE: ["rcy", "rec", "rctd"],
    EDGE: ["sk", "tk"], IDL: ["sk", "tk"], LB: ["tk", "sk", "dint"], CB: ["dint", "pd", "tk"], S: ["tk", "dint", "pd"] };

  const blank = () => ({ g: 0, gs: 0, cmp: 0, att: 0, py: 0, ptd: 0, int: 0, car: 0, ry: 0, rtd: 0, rec: 0, rcy: 0, rctd: 0, tk: 0, sk: 0, dint: 0, pd: 0, ff: 0 });

  let D = null;      // franchise-data.json
  let S = null;      // the save
  let ui = { tab: "home", stv: "log" };

  // ---------- save ----------
  function save() { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE) || "null"); return s && s.v === 1 ? s : null; } catch (e) { return null; } }

  // ---------- the league ----------
  function freshLeague() {
    const R = {};
    for (const t of TEAMS) R[t] = [];
    for (const p of D.players) if (R[p[1]]) R[p[1]].push({ n: p[0], s: p[2], r: p[3], a: p[4], p: p[6] || p[3] });
    for (const t of TEAMS) fillTeam(R, t);
    return R;
  }
  function genName() { return `${pick(FIRST)} ${pick(LAST)}`; }
  function fillTeam(R, t) {
    for (const s in D.slots) {
      const have = R[t].filter((p) => p.s === s).length;
      for (let i = have; i < D.slots[s] + 1; i++) { const r = ri(58, 73); R[t].push({ n: genName(), s, r, a: ri(21, 23), p: clamp(r + ri(2, 18), r, 92) }); }
    }
  }
  // the guys at my spot on a team, best first (not counting me)
  const atSlot = (t) => S.R[t].filter((p) => p.s === S.me.pos).sort((a, b) => b.r - a.r);

  function teamStrength(t) {
    const OFF_W = { QB: 0.30, RB: 0.07, WR: 0.07, TE: 0.06, OT: 0.08, IOL: 0.0667 };
    const DEF_W = { EDGE: 0.12, IDL: 0.08, LB: 0.07, CB: 0.09, S: 0.095 };
    const roster = S.R[t].slice();
    if (t === S.me.team && S.me.inj === 0 && role().start) roster.push({ s: S.me.pos, r: S.me.rating, me: true });
    let off = 0, def = 0;
    for (const s in D.slots) {
      const top = roster.filter((p) => p.s === s).sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.r - a.r).slice(0, D.slots[s]);
      for (const p of top) { if (OFF_W[s]) off += OFF_W[s] * p.r; if (DEF_W[s]) def += DEF_W[s] * p.r; }
    }
    return { off, def, ovr: Math.round((off + def) / 2) };
  }
  function score(off, oppDef, edge) {
    const mean = Math.max(6, 22 + 0.85 * (off - oppDef) + edge);
    return 7 * pois(mean * 0.72 / 7) + 3 * pois(mean * 0.28 / 3);
  }
  function playGame(a, h, neutral) {
    const A = teamStrength(a), H = teamStrength(h);
    let as = score(A.off, H.def, neutral ? 0 : -1.3), hs = score(H.off, A.def, neutral ? 0 : 1.3);
    if (as === hs) { if (Math.random() < 0.5 + (A.ovr - H.ovr) * 0.03) as += 3; else hs += 3; }
    return [as, hs];
  }

  // ---------- my place on the depth chart ----------
  function role() {
    const m = S.me, n = D.slots[m.pos], others = atSlot(m.team);
    const bonus = clamp(m.trust / 10, -2, 4) + (m.yearsPro === 0 ? [0, 4, 2, 1][Math.min(3, m.draft.round)] || 0 : 0);
    let rank = others.filter((p) => p.r > m.rating + bonus).length;     // guys ahead of me
    if (S.fillIn > 0) rank = Math.min(rank, n - 1);
    const label = m.pos + (n > 1 || rank > 0 ? rank + 1 : "");
    return { start: rank < n, rank, label, ahead: others.slice(0, n) };
  }

  // ---------- my box score ----------
  function myLine(pts, oppPts, focus, startNow) {
    const m = S.me, st = blank();
    let r = m.rating + (focus === "film" ? 2.5 : 0) + (m.morale - 50) / 25 + gauss() * 2;
    const ar = m.arch, rl = role();
    const play = startNow || Math.random() < (m.pos === "QB" ? 0.02 : 0.9);
    if (!play) return { st, played: false };
    const u = (startNow ? 1 : (m.pos === "QB" ? 0.15 : 0.32)) * (focus === "reps" ? 1.12 : 1);
    st.g = 1; st.gs = startNow ? 1 : 0;
    const qbR = startNow && m.pos === "QB" ? r : (S.R[m.team].filter((p) => p.s === "QB").sort((a, b) => b.r - a.r)[0] || { r: 75 }).r;
    const fg = pois(1.3);
    const tds = clamp(Math.round((pts - 3 * fg) / 7), 0, Math.floor(pts / 6));
    const passShare = clamp(0.58 + (qbR - 82) / 150, 0.35, 0.8);
    const passTd = binom(tds, passShare), rushTd = tds - passTd;
    const passYds = clamp(178 + (qbR - 80) * 3.2 + pts * 1.5 + gauss() * 52, 60, 540);
    const rushYds = clamp(88 + pts * 1.0 + gauss() * 36, 15, 330);
    if (m.pos === "QB") {
      if (!startNow) { st.py = Math.round(rnd(0, 40)); st.att = Math.round(st.py / 7); st.cmp = Math.round(st.att * 0.6); return { st, played: true }; }
      const py = Math.round(passYds * (ar === "gun" ? 1.08 : ar === "dual" ? 0.92 : 1));
      st.py = py; st.att = Math.round(py / rnd(6.6, 7.8)); st.cmp = Math.round(st.att * clamp(0.6 + (r - 75) * 0.004 + (ar === "pocket" ? 0.03 : 0), 0.5, 0.78));
      st.ptd = passTd + (ar === "gun" && Math.random() < 0.25 ? 1 : 0);
      st.int = pois(clamp(0.95 - (r - 80) * 0.025 + (ar === "gun" ? 0.3 : ar === "pocket" ? -0.15 : 0), 0.2, 1.8));
      st.car = ar === "dual" ? ri(5, 11) : ri(1, 4);
      st.ry = Math.round(ar === "dual" ? clamp(38 + (r - 80) * 1.2 + gauss() * 22, -5, 160) : clamp(8 + gauss() * 8, -5, 40));
      st.rtd = binom(rushTd, ar === "dual" ? 0.35 : 0.1);
    } else if (m.pos === "RB") {
      const share = (startNow ? 0.6 : 0.24) * (focus === "reps" ? 1.1 : 1);
      st.ry = Math.round(clamp(rushYds * share * (1 + (r - 80) * 0.018) * (ar === "speed" ? 1.08 : 1) + gauss() * 12, -4, 320));
      st.car = Math.max(1, Math.round(st.ry / clamp(4.3 + (r - 80) * 0.04 + gauss() * 0.9 + (ar === "speed" ? 0.4 : 0), 2, 9)));
      st.rtd = binom(rushTd, share * (ar === "power" ? 1.25 : 1));
      st.rec = pois((startNow ? 2.8 : 1.2) * (ar === "receiving" ? 1.8 : 1));
      st.rcy = Math.round(st.rec * rnd(5, 10));
      st.rctd = binom(passTd, ar === "receiving" ? 0.12 : 0.06);
    } else if (m.pos === "WR" || m.pos === "TE") {
      const base = clamp((m.pos === "WR" ? 0.12 : 0.09) + (r - 70) * (m.pos === "WR" ? 0.011 : 0.009), 0.08, 0.4) - (m.pos === "WR" ? Math.min(2, rl.rank) * 0.025 : 0);
      const share = (startNow ? base : 0.05) * rnd(0.55, 1.45) * (focus === "reps" ? 1.1 : 1) * (m.pos === "TE" && ar === "block" ? 0.7 : 1);
      st.rcy = Math.round(passYds * share);
      st.rec = st.rcy > 0 ? Math.max(1, Math.round(st.rcy / clamp(12.8 + gauss() * 2.5 + (ar === "deep" ? 3 : ar === "route" ? -1.5 : 0) - (m.pos === "TE" ? 1.5 : 0), 5, 24))) : 0;
      st.rctd = binom(passTd, Math.min(0.6, share * (ar === "red" ? 1.6 : 1.15)));
    } else {
      const d = { EDGE: [0.5, 0.025, 3.2], IDL: [0.3, 0.02, 3], LB: [0.18, 0.01, 6.8], CB: [0, 0, 4.2], S: [0.06, 0, 5.6] }[m.pos];
      const sm = (ar === "speed" || ar === "pass" || ar === "rush" ? 1.25 : ar === "nose" || ar === "tackle" || ar === "box" ? 0.7 : 1);
      st.sk = pois(clamp((d[0] + (r - 80) * d[1]) * sm * u - oppPts * 0.002, 0, 1.6));
      st.tk = pois(clamp((d[2] + (r - 80) * 0.05) * u * (ar === "tackle" || ar === "box" || ar === "physical" || ar === "nose" ? 1.3 : 1), 0.3, 14));
      const pi = { EDGE: 0.004, IDL: 0.003, LB: 0.045, CB: 0.085, S: 0.08 }[m.pos];
      st.dint = pois(clamp((pi + (r - 80) * pi * 0.06) * u * (ar === "ballhawk" || ar === "cover" ? 1.45 : 1), 0, 0.5));
      st.pd = st.dint + pois({ EDGE: 0.1, IDL: 0.1, LB: 0.3, CB: 0.75, S: 0.45 }[m.pos] * u * (ar === "lockdown" ? 1.5 : 1));
      st.ff = Math.random() < 0.04 * u ? 1 : 0;
      if (st.sk + st.dint + st.pd + st.ff > st.tk) st.tk += st.sk;
    }
    return { st, played: true };
  }
  const fantasy = (s) => s.py * 0.04 + s.ptd * 4 - s.int * 2 + s.ry * 0.1 + s.rtd * 6 + s.rec + s.rcy * 0.1 + s.rctd * 6;
  const defPts = (s) => s.tk + s.sk * 4 + s.dint * 5 + s.pd * 1.5 + s.ff * 3;
  const AVG = { QB: 18, RB: 12, WR: 11, TE: 8.5, EDGE: 6.5, IDL: 5, LB: 9.5, CB: 5.5, S: 7.5 };
  function gradeOf(st) {
    const v = POS[S.me.pos].off ? fantasy(st) : defPts(st);
    const x = v / AVG[S.me.pos];
    const g = x >= 2.1 ? "A+" : x >= 1.6 ? "A" : x >= 1.3 ? "B+" : x >= 1.05 ? "B" : x >= 0.8 ? "C+" : x >= 0.55 ? "C" : x >= 0.3 ? "D" : "F";
    return { g, x, v };
  }
  function lineText(s, pos) {
    pos = pos || S.me.pos;
    if (!s.g) return "Did not play";
    const b = [];
    if (pos === "QB") { if (s.att) b.push(`${s.cmp}/${s.att}, ${fmt(s.py)} yds, ${s.ptd} TD${s.int ? `, ${s.int} INT` : ""}`); if (s.ry || s.rtd) b.push(`${fmt(s.ry)} rush yds${s.rtd ? `, ${s.rtd} TD` : ""}`); }
    else if (POS[pos].off) {
      if (s.car) b.push(`${s.car} car, ${fmt(s.ry)} yds${s.rtd ? `, ${s.rtd} TD` : ""}`);
      if (s.rec || s.rcy) b.push(`${s.rec} catch${s.rec === 1 ? "" : "es"}, ${fmt(s.rcy)} yds${s.rctd ? `, ${s.rctd} TD` : ""}`);
    } else {
      b.push(`${s.tk} tackles`); if (s.sk) b.push(`${s.sk} sack${s.sk > 1 ? "s" : ""}`); if (s.dint) b.push(`${s.dint} INT`);
      if (s.pd) b.push(`${s.pd} PD`); if (s.ff) b.push(`${s.ff} FF`);
    }
    return b.join(" · ") || "Quiet day";
  }

  // ---------- money ----------
  const TOP = { QB: 55, EDGE: 40, WR: 38, IDL: 30, CB: 28, LB: 20, S: 20, TE: 18, RB: 16 };
  function marketPay(r, pos, age) {
    let x = Math.max(1.1, TOP[pos] * Math.pow(clamp((r - 62) / 37, 0, 1), 1.6));
    if (age >= 31) x *= 0.75;
    return Math.round(x * (0.95 + S.me.hype / 400) * 10) / 10;
  }
  const rookiePay = (n) => Math.round((0.9 + 9.1 * Math.exp(-n / 22)) * 10) / 10;

  // ---------- events off the field ----------
  const EVENTS = [
    () => ({ t: "Postgame presser", q: `A reporter asks about ${S.last && S.last.won ? "the win" : "the loss"}. What do you say?`, o: [
      ["Give the credit to the O-line and defense", () => { S.me.trust += 3; S.me.morale += 2; return "The locker room loved it. Coach trust up."; }],
      ["\"I'm the best player on this field\"", () => { S.me.hype += 8; S.me.trust -= 3; return "That clip went viral. Hype up, coaches not thrilled."; }],
      ["Keep it short", () => "Nothing to see here."]] }),
    () => ({ t: "Film session", q: "A veteran asks if you want to stay late and watch film with him.", o: [
      ["Stay late", () => { S.me.xp += 20; S.me.trust += 2; return "+20 XP and some respect from the vets."; }],
      ["Head home and rest", () => { S.me.morale += 3; return "Fresh legs. Morale up."; }]] }),
    () => ({ t: "Brand deal", q: `A shoe company offers you ${money(S.me.rating >= 85 ? 2.5 : 0.4)} to star in an ad.`, o: [
      ["Take the deal", () => { S.me.earned += S.me.rating >= 85 ? 2.5 : 0.4; S.me.hype += 6; S.me.xp -= 8; return "Cha-ching. Hype up, a little less practice time."; }],
      ["Stay focused on football", () => { S.me.xp += 12; return "+12 XP."; }]] }),
    () => ({ t: "Trash talk", q: `Next week's opponent says you're "overrated" on a podcast.`, o: [
      ["Fire back on social", () => { S.me.hype += 7; S.me.morale += 4; S.revenge = true; return "Game on. You'll play with an edge next week."; }],
      ["Ignore it", () => { S.me.trust += 2; return "Coach likes the maturity."; }]] }),
    () => ({ t: "Coach's office", q: "Coach wants you to play special teams too.", o: [
      ["\"Whatever helps the team\"", () => { S.me.trust += 6; S.me.morale -= 2; return "Coach trust way up."; }],
      ["Politely say no", () => { S.me.trust -= 3; return "Coach didn't love that."; }]] }),
    () => ({ t: "Charity event", q: "The team is running a youth football camp on your day off.", o: [
      ["Run a drill station", () => { S.me.hype += 5; S.me.morale += 4; return "The kids loved you. Hype and morale up."; }],
      ["Skip it", () => "Maybe next time."]] }),
    () => ({ t: "Sore hamstring", q: "Your hamstring is tight after the game.", o: [
      ["Play through it", () => { if (Math.random() < 0.3) { S.me.inj = ri(2, 4); return `It popped. Out ${S.me.inj} weeks.`; } S.me.trust += 2; return "You toughed it out."; }],
      ["Sit out a week", () => { S.me.inj = 1; return "Out 1 week, but you'll be fresh."; }]] }),
    () => ({ t: "Extra work", q: "The strength coach offers a 6 AM lifting group.", o: [
      ["Sign me up", () => { S.me.xp += 25; S.me.morale -= 2; return "+25 XP."; }],
      ["Sleep in", () => { S.me.morale += 2; return "Well rested."; }]] }),
  ];
  function maybeEvent() {
    if (S.ev || Math.random() > 0.33) return;
    const m = S.me;
    if (m.yrs === 1 && m.rating >= 78 && !S.extOffered && S.week >= 6) {
      S.extOffered = true;
      const pay = marketPay(m.rating, m.pos, m.age) * 0.93, yrs = m.age < 28 ? 4 : m.age < 31 ? 3 : 2;
      S.ev = { t: "Contract extension", q: `The ${short(m.team)} offer a ${yrs}-year extension at ${money(pay)} a year. Sign now or bet on yourself and hit the open market?`, ext: [pay, yrs] };
      return;
    }
    const i = ri(0, EVENTS.length - 1), e = EVENTS[i]();
    S.ev = { t: e.t, q: e.q, i, o: e.o.map((x) => x[0]) };
  }
  function answerEvent(k) {
    const ev = S.ev; S.ev = null;
    let msg;
    if (ev.ext) {
      if (k === 0) { S.me.sal = Math.round(ev.ext[0] * 10) / 10; S.me.yrs = ev.ext[1] + 1; msg = `Signed! ${ev.ext[1]} more years at ${money(S.me.sal)} a year.`; }
      else { S.me.morale += 3; msg = "Betting on yourself. Free agency after the season."; }
    } else msg = EVENTS[ev.i]().o[k][1]();
    S.me.trust = clamp(S.me.trust, -20, 40); S.me.hype = clamp(S.me.hype, 0, 100); S.me.morale = clamp(S.me.morale, 0, 100);
    ui.msg = msg; levelUp(); save(); render();
  }

  // ---------- progression ----------
  const xpNeed = (r) => 40 + 3 * (r - 60);
  function levelUp() {
    const m = S.me; let ups = 0;
    if (m.xp < 0) m.xp = 0;
    while (m.rating < m.pot && m.xp >= xpNeed(m.rating)) { m.xp -= xpNeed(m.rating); m.rating++; ups++; }
    if (m.rating >= m.pot) m.xp = Math.min(m.xp, xpNeed(m.rating));
    if (ups) ui.up = (ui.up || 0) + ups;
    return ups;
  }

  // ---------- records ----------
  function checkRecords(line) {
    const m = S.me, out = [];
    const test = (type, k, v) => {
      const r = NFL_REC[type][k];
      if (!r || v < r[0]) return;
      const key = `${type}-${k}`, had = S.broke.find((b) => b.key === key);
      if (had && had.v >= v) return;
      if (had) had.v = v; else S.broke.push({ key, type, k, v, y: S.year });
      if (!had || type === "game") out.push(`${v > r[0] ? "🏆 NEW NFL RECORD" : "🏆 Tied the NFL record"}: ${fmt(v)} ${STAT_NAME[k].toLowerCase()} in a ${type}${v > r[0] ? `, passing ${r[1]}` : ""}!`);
    };
    for (const [k] of STATS) {
      if (line[k]) test("game", k, line[k]);
      if (m.sea[k]) test("season", k, m.sea[k]);
      if (m.car[k]) test("career", k, m.car[k]);
      const pb = S.best[k];
      if (line[k] && (!pb || line[k] > pb.v)) S.best[k] = { v: line[k], y: S.year, w: S.week, o: S.last ? S.last.opp : "" };
    }
    return out;
  }

  // ---------- season ----------
  function startSeason() {
    S.sched = D.schedule.map((g) => [g[0], g[1], g[2], null, null]);
    S.rec = {}; for (const t of TEAMS) S.rec[t] = [0, 0, 0, 0];
    S.week = 1; S.log = []; S.me.sea = blank(); S.po = null; S.fillIn = 0; S.extOffered = false; S.last = null; S.ev = null;
    S.phase = "season";
  }
  const myGame = (wk) => S.sched.find((g) => g[0] === wk && (g[1] === S.me.team || g[2] === S.me.team));

  function playWeek(focus) {
    const m = S.me, wk = S.week, g = myGame(wk);
    ui.up = 0;
    // training
    m.xp += { film: 8, weights: 14, rest: 3, reps: 8 }[focus];
    if (m.inj > 0 && focus === "rest") m.inj = Math.max(0, m.inj - 1);
    // a starter ahead of you gets hurt
    const rl0 = role();
    if (!rl0.start && S.fillIn === 0 && Math.random() < 0.035) {
      S.fillIn = ri(1, 4);
      const who = rl0.ahead[rl0.ahead.length - 1];
      ui.msg = `${who ? who.n : "The starter"} is hurt. You're starting for ${S.fillIn} week${S.fillIn > 1 ? "s" : ""}!`;
    }
    // every game this week
    for (const x of S.sched) if (x[0] === wk && x !== g) finishGame(x, playGame(x[1], x[2]));
    if (!g) { S.last = { bye: true, wk }; S.week++; if (S.fillIn > 0) S.fillIn--; afterWeek(); return; }
    const res = playGame(g[1], g[2]);
    finishGame(g, res);
    const home = g[2] === m.team, us = home ? res[1] : res[0], them = home ? res[0] : res[1], opp = home ? g[1] : g[2];
    let line = blank(), played = false, out = false;
    if (m.inj > 0) { out = true; m.inj--; }
    else {
      const rl = role();
      const r = myLine(us, them, focus, rl.start);
      line = r.st; played = r.played;
      if (S.revenge) { S.revenge = false; m.morale = clamp(m.morale + 2, 0, 100); }
      // injury
      if (played && Math.random() < 0.022 + (focus === "weights" ? 0.01 : 0) - (focus === "rest" ? 0.012 : 0) + Math.max(0, m.age - 30) * 0.004) {
        m.inj = pick([1, 1, 1, 2, 2, 3, 4, 6, 8]); ui.msg = `Injury: you'll miss ${m.inj} week${m.inj > 1 ? "s" : ""}.`;
      }
    }
    const gr = played ? gradeOf(line) : null;
    if (played) {
      for (const k in line) { m.sea[k] += line[k]; m.car[k] += line[k]; }
      m.xp += Math.round(10 * Math.min(2.5, gr.x)) + (us > them ? 3 : 0);
      m.trust += gr.x >= 1.3 ? 2 : gr.x < 0.55 ? -1 : 0;
      m.hype += gr.x >= 1.6 ? 3 : gr.x >= 1.05 ? 1 : 0;
    }
    m.trust = clamp(m.trust, -20, 40); m.hype = clamp(m.hype, 0, 100);
    m.morale = clamp(m.morale + (us > them ? 2 : -2), 0, 100);
    S.last = { wk, opp, home, us, them, won: us > them, line, played, out, gr: gr && gr.g, fp: played ? Math.round((POS[m.pos].off ? fantasy(line) : defPts(line)) * 10) / 10 : 0 };
    S.last.recs = played ? checkRecords(line) : [];
    S.log.push(S.last);
    levelUp();
    if (S.fillIn > 0) S.fillIn--;
    S.week++;
    afterWeek();
  }
  function finishGame(g, res) {
    g[3] = res[0]; g[4] = res[1];
    const A = S.rec[g[1]], H = S.rec[g[2]];
    A[2] += res[0]; A[3] += res[1]; H[2] += res[1]; H[3] += res[0];
    if (res[0] > res[1]) { A[0]++; H[1]++; } else { H[0]++; A[1]++; }
  }
  function afterWeek() {
    if (S.week > 18) { startPlayoffs(); return; }
    maybeEvent();
  }

  // ---------- playoffs ----------
  function seeds(conf) {
    const divs = Object.keys(DIVS).filter((d) => d.startsWith(conf));
    const key = (t) => S.rec[t][0] * 1000 + (S.rec[t][2] - S.rec[t][3]) + Math.random() * 0.1;
    const winners = divs.map((d) => DIVS[d].slice().sort((a, b) => key(b) - key(a))[0]).sort((a, b) => key(b) - key(a));
    const rest = divs.flatMap((d) => DIVS[d]).filter((t) => !winners.includes(t)).sort((a, b) => key(b) - key(a)).slice(0, 3);
    return [...winners, ...rest];
  }
  function startPlayoffs() {
    const afc = seeds("AFC"), nfc = seeds("NFC");
    S.po = { afc, nfc, alive: { AFC: afc.slice(), NFC: nfc.slice() }, round: 0, games: [], champ: null, out: null };
    const conf = DIV_OF[S.me.team].slice(0, 3), list = conf === "AFC" ? afc : nfc;
    S.po.seed = list.indexOf(S.me.team) + 1;
    if (!S.po.seed) { S.po.out = "Missed the playoffs"; endSeason(); return; }
    S.phase = "playoffs";
  }
  const ROUNDS = ["Wild Card", "Divisional", "Conference Championship", "Super Bowl"];
  function playPlayoffRound(focus) {
    const po = S.po, m = S.me, myConf = DIV_OF[m.team].slice(0, 3);
    ui.up = 0;
    m.xp += { film: 8, weights: 14, rest: 3, reps: 8 }[focus];
    let mine = null;
    if (po.round < 3) {
      for (const c of ["AFC", "NFC"]) {
        const seedsC = c === "AFC" ? po.afc : po.nfc;
        const alive = po.alive[c].slice().sort((a, b) => seedsC.indexOf(a) - seedsC.indexOf(b));
        const field = po.round === 0 ? alive.slice(1) : alive;          // the 1 seed has a bye in round 1
        const next = po.round === 0 ? [alive[0]] : [];
        for (let i = 0; i < field.length / 2; i++) {
          const h = field[i], a = field[field.length - 1 - i];
          const r = playGame(a, h);
          const w = r[1] > r[0] ? h : a; next.push(w);
          if (a === m.team || h === m.team) mine = { a, h, r };
        }
        po.alive[c] = next;
      }
      if (po.round === 0 && po.alive[myConf].includes(m.team) && !mine) { po.round++; ui.msg = "First-round bye as the 1 seed!"; S.last = { bye: true }; save(); render(); return; }
    } else {
      const a = po.alive.AFC[0], h = po.alive.NFC[0];
      const r = playGame(a, h, true); mine = { a, h, r };
      po.champ = r[1] > r[0] ? h : a;
    }
    if (mine) {
      const home = mine.h === m.team, us = home ? mine.r[1] : mine.r[0], them = home ? mine.r[0] : mine.r[1], opp = home ? mine.a : mine.h;
      let line = blank(), played = false, hurt = false;
      if (m.inj > 0) { m.inj--; hurt = true; }
      else { const res = myLine(us, them, focus, role().start); line = res.st; played = res.played; }
      for (const k in line) m.poCar[k] += line[k];
      const gr = played ? gradeOf(line) : null;
      if (played) m.xp += Math.round(12 * Math.min(2.5, gr.x));
      S.last = { po: ROUNDS[po.round], opp, home, us, them, won: us > them, line, played, out: hurt, gr: gr && gr.g, fp: 0, recs: [] };
      S.log.push(S.last);
      levelUp();
      if (us < them) { po.out = `Lost in the ${ROUNDS[po.round]}`; endSeason(); return; }
      if (po.round === 3) { po.out = "Won the Super Bowl"; m.rings++; endSeason(); return; }
    }
    po.round++;
    save(); render();
  }

  // ---------- end of season ----------
  function awards() {
    const m = S.me, s = m.sea, out = [], rookie = m.yearsPro === 0;
    const scrim = s.ry + s.rcy, wins = S.rec[m.team][0];
    let pb = false, ap = false;
    const T = {
      QB: [s.py >= 4000 && s.ptd >= 28, s.py >= 4600 && s.ptd >= 38], RB: [scrim >= 1350, scrim >= 1750], WR: [s.rcy >= 1150, s.rcy >= 1500],
      TE: [s.rcy >= 850, s.rcy >= 1100], EDGE: [s.sk >= 10, s.sk >= 15], IDL: [s.sk >= 7.5, s.sk >= 11], LB: [s.tk >= 115 || s.sk >= 8, s.tk >= 145 || (s.tk >= 110 && s.sk >= 8)],
      CB: [s.dint >= 4 || s.pd >= 16, s.dint >= 6 || s.pd >= 22], S: [s.dint >= 4 || s.tk >= 100, s.dint >= 6]
    }[m.pos];
    pb = T[0] || (m.hype >= 70 && m.rating >= 85 && s.gs >= 12); ap = T[1];
    if (ap) out.push("First-team All-Pro"); if (pb) out.push("Pro Bowl");
    if (m.pos === "QB" && ap && wins >= 12) out.push("MVP");
    else if (m.pos !== "QB" && POS[m.pos].off && ((m.pos === "RB" && scrim >= 2200) || (m.pos === "WR" && s.rcy >= 1800)) && wins >= 11) out.push("MVP");
    if (POS[m.pos].off && ap && !out.includes("MVP") && (scrim >= 2000 || s.rcy >= 1650 || (m.pos === "TE" && s.rcy >= 1300))) out.push("Offensive Player of the Year");
    if (!POS[m.pos].off && ap && (s.sk >= 17 || s.dint >= 8 || (s.tk >= 160))) out.push("Defensive Player of the Year");
    if (rookie && (pb || (POS[m.pos].off ? fantasy(s) >= 190 : defPts(s) >= 95))) out.push(POS[m.pos].off ? "Offensive Rookie of the Year" : "Defensive Rookie of the Year");
    return out;
  }
  function endSeason() {
    const m = S.me;
    const aw = awards();
    for (const a of aw) m.awards.push({ y: S.year, a });
    const r = S.rec[m.team];
    m.seasons.push({ y: S.year, t: m.team, age: m.age, r: m.rating, st: Object.assign({}, m.sea), rec: `${r[0]}-${r[1]}`, res: S.po.out || (S.po.champ === m.team ? "Won the Super Bowl" : ""), aw });
    S.phase = "offseason";
    S.off = { aw, step: "review", before: m.rating };
    save(); render(true);
  }
  function ageLeague() {
    for (const t of TEAMS) {
      S.R[t] = S.R[t].filter((p) => {
        p.a++;
        const d = p.a <= 24 ? ri(0, 4) : p.a <= 28 ? ri(-1, 2) : p.a <= 31 ? ri(-3, 1) : ri(-5, 0);
        p.r = clamp(p.r + d, 50, Math.max(p.r, p.p));
        return !((p.a >= 34 && Math.random() < 0.4) || p.a >= 38 || p.r < 56);
      });
      fillTeam(S.R, t);
    }
  }
  function nextSeason() {
    const m = S.me;
    m.age++; m.yearsPro++;
    // the body: young players grow, older ones slow down
    const d = m.age <= 25 ? ri(0, 2) : m.age <= 29 ? ri(0, 1) : m.age <= 31 ? ri(-2, 0) : m.age <= 33 ? ri(-4, -1) : ri(-6, -2);
    m.rating = clamp(m.rating + d, 40, 99);
    if (m.age >= 30) m.pot = Math.min(m.pot, m.rating + 1);
    m.yrs--;
    ageLeague();
    S.year++;
    m.morale = clamp(m.morale * 0.5 + 25, 30, 80);
    startSeason();
    save(); render(true);
  }
  function offers() {
    const m = S.me, mk = marketPay(m.rating, m.pos, m.age), yrs = m.age < 27 ? 4 : m.age < 30 ? 3 : m.age < 33 ? 2 : 1;
    const need = TEAMS.filter((t) => t !== m.team).map((t) => [t, (atSlot(t)[D.slots[m.pos] - 1] || { r: 60 }).r, teamStrength(t).ovr])
      .sort((a, b) => a[1] - b[1]).slice(0, 10).sort(() => Math.random() - 0.5).slice(0, 3);
    return [
      { t: m.team, sal: Math.round(mk * rnd(0.9, 1.02) * 10) / 10, yrs, ovr: teamStrength(m.team).ovr, home: true },
      ...need.map(([t, , ovr]) => ({ t, sal: Math.round(mk * rnd(0.92, 1.2) * 10) / 10, yrs: Math.max(1, yrs - (Math.random() < 0.3 ? 1 : 0)), ovr }))
    ];
  }
  function sign(o) {
    const m = S.me;
    if (o.t !== m.team) { S.moves.push({ y: S.year + 1, from: m.team, to: o.t, how: "Free agency" }); m.team = o.t; m.trust = 5; }
    m.sal = o.sal; m.yrs = o.yrs + 1; S.off.step = "done"; S.off.offers = null;
    ui.msg = `Signed with the ${short(o.t)}: ${o.yrs} year${o.yrs > 1 ? "s" : ""}, ${money(o.sal)} a year.`;
    save(); render();
  }

  // ---------- Hall of Fame ----------
  function hofScore() {
    const m = S.me, c = m.car;
    const cnt = (a) => m.awards.filter((x) => x.a === a).length;
    const stat = {
      QB: c.py / 1500 + c.ptd / 12, RB: (c.ry + c.rcy) / 400 + (c.rtd + c.rctd) / 4, WR: c.rcy / 350 + c.rctd / 4, TE: c.rcy / 250 + c.rctd / 3,
      EDGE: c.sk * 0.45, IDL: c.sk * 0.55, LB: c.tk / 40 + c.sk / 3 + c.dint, CB: c.dint * 0.9 + c.pd / 12, S: c.dint * 0.8 + c.tk / 60
    }[m.pos];
    return Math.round(stat + cnt("First-team All-Pro") * 9 + cnt("Pro Bowl") * 3 + cnt("MVP") * 15 + cnt("Offensive Player of the Year") * 8 +
      cnt("Defensive Player of the Year") * 8 + m.rings * 5 + S.broke.filter((b) => b.type !== "game").length * 6);
  }
  function retire() {
    S.phase = "retired";
    const h = hofScore();
    S.hof = h >= 110 ? "First-ballot Hall of Famer" : h >= 75 ? "Hall of Famer" : h >= 50 ? "Hall of Very Good" : "Solid career";
    S.hofScore = h;
    save(); render(true);
  }

  // ---------- new career ----------
  function create(f) {
    const r = ri(64, 71), pot = clamp(r + ri(10, 26), 78, 97);
    S = { v: 1, year: D.season, R: freshLeague(), phase: "combine", broke: [], best: {}, moves: [], log: [],
      me: { name: f.name, pos: f.pos, arch: f.arch, num: f.num, college: f.college, age: 22, rating: r, pot, xp: 0, team: null, sal: 0, yrs: 0,
        earned: 0, morale: 60, hype: 15, trust: 0, inj: 0, rings: 0, yearsPro: 0, awards: [], seasons: [], sea: blank(), car: blank(), poCar: blank(), draft: null } };
    save(); render(true);
  }
  function combine(choice) {
    const m = S.me;
    const forty = { QB: 4.75, RB: 4.48, WR: 4.45, TE: 4.65, EDGE: 4.62, IDL: 4.95, LB: 4.6, CB: 4.42, S: 4.5 }[m.pos];
    let bump = 0, note = "";
    if (choice === "speed") { const t = Math.round((forty + rnd(-0.12, 0.1)) * 100) / 100; bump = (forty - t) * 45; note = `You ran a ${t.toFixed(2)} forty.`; m.pot = clamp(m.pot + 1, 0, 99); }
    else if (choice === "interviews") { bump = 2; m.trust += 6; note = "Teams loved your interviews and football IQ."; }
    else { bump = rnd(-4, 6); note = bump > 2 ? "Your pro day was electric." : bump < 0 ? "Your pro day was just OK." : "Solid pro day."; }
    const stock = m.rating + (m.pot - 80) * 0.6 + bump + rnd(-2, 2);
    let n = Math.round((79 - stock) / 13 * 224) + 1;
    n = clamp(n, 1, 262);
    const undrafted = n > 257;
    const need = TEAMS.map((t) => [t, (atSlot(t)[D.slots[m.pos] - 1] || { r: 60 }).r + rnd(0, 6)]).sort((a, b) => a[1] - b[1]);
    const team = need[ri(0, 5)][0];
    m.team = team;
    m.draft = undrafted ? { year: S.year, round: 0, pick: 0, team } : { year: S.year, round: Math.ceil(n / 32), pick: n, team };
    m.sal = undrafted ? 0.9 : rookiePay(n); m.yrs = undrafted ? 3 : 4;
    S.combineNote = note;
    S.phase = "draft";
    save(); render(true);
  }

  // =================== rendering ===================
  function jersey(size) {
    const m = S.me;
    return `<span class="cr-jersey" style="--jt:${tint(m.team || "BUF")};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">${esc(m.num)}</span>`;
  }
  function header() {
    const m = S.me, rl = m.team && S.phase !== "retired" ? role() : null;
    const status = S.phase === "season" ? `${S.year} · Week ${S.week}` : S.phase === "playoffs" ? `${S.year} playoffs` : S.phase === "offseason" ? `${S.year} offseason` : "Retired";
    const tabs = [["home", "Home"], ["stats", "Stats"], ["team", "Team"], ["trophies", "Trophies"]];
    return `<div class="fh cr-h">
      <div class="fh-top">${jersey(46)}
        <div class="fh-name"><b>${esc(m.name)}</b><span>${m.pos}${rl ? ` · ${short(m.team)} · ${rl.start ? "Starter" : "Backup"}` : S.phase === "retired" ? " · Retired" : ""} · Age ${m.age}</span></div>
        <div class="cr-ovr"><b>${m.rating}</b><span>pot ${m.pot}</span></div>
      </div>
      <p class="cr-status">${status}${m.inj > 0 && S.phase !== "retired" ? ` · <em>Injured (${m.inj} wk)</em>` : ""}</p>
      <nav class="fh-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="fh-tab${ui.tab === k ? " on" : ""}" data-tab="${k}">${l}</button>`).join("")}</nav>
    </div>`;
  }
  function meter(label, v, max, cls) {
    return `<div class="cr-meter ${cls || ""}"><span>${label}</span><i><b style="width:${clamp(v / max * 100, 0, 100)}%"></b></i><em>${Math.round(v)}</em></div>`;
  }
  function focusButtons(act) {
    const F = [["film", "🎬 Film study", "Play smarter this week"], ["weights", "🏋️ Weight room", "Most XP, small injury risk"], ["reps", "🎯 Extra reps", "More touches this week"], ["rest", "🧊 Recovery", "Heal up, lower injury risk"]];
    return `<div class="cr-focus">${F.map(([k, l, d]) => `<button class="cr-fb" data-${act}="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>`;
  }
  function resultCard(L) {
    if (!L) return "";
    if (L.bye) return `<div class="cr-card"><p class="cr-eye">LAST WEEK</p><b>Bye week</b><p class="in-note">You got some rest.</p></div>`;
    const m = S.me;
    return `<div class="cr-card cr-res ${L.won ? "w" : "l"}">
      <p class="cr-eye">${L.po ? L.po.toUpperCase() : `WEEK ${L.wk}`} · ${L.home ? "vs" : "@"} ${esc(short(L.opp)).toUpperCase()}</p>
      <div class="cr-score"><b>${L.won ? "W" : "L"} ${L.us}-${L.them}</b>${L.gr ? `<span class="cr-grade g${L.gr[0]}">${L.gr}</span>` : ""}</div>
      <p class="cr-line">${L.out ? "Out injured" : esc(lineText(L.line))}</p>
      ${L.played && POS[m.pos].off && L.fp ? `<p class="in-note">${L.fp} fantasy points</p>` : ""}
      ${(L.recs || []).map((r) => `<p class="cr-rec">${esc(r)}</p>`).join("")}
      ${ui.up ? `<p class="cr-up">⬆ Rating up ${ui.up} to ${m.rating}</p>` : ""}
    </div>`;
  }
  function eventCard() {
    const e = S.ev;
    const opts = e.ext ? ["Sign the extension", "Bet on yourself"] : e.o;
    return `<div class="cr-card cr-ev"><p class="cr-eye">${esc(e.t.toUpperCase())}</p><p class="cr-q">${esc(e.q)}</p>
      <div class="cr-opts">${opts.map((o, i) => `<button class="cr-opt" data-ev="${i}">${esc(o)}</button>`).join("")}</div></div>`;
  }
  function homeTab() {
    const m = S.me;
    let h = "";
    if (S.phase === "season") {
      const g = myGame(S.week), rl = role(), r = S.rec[m.team];
      h += resultCard(S.last);
      if (S.ev) return h + eventCard();
      const opp = g ? (g[1] === m.team ? g[2] : g[1]) : null;
      h += `<div class="fh-next"><span>WEEK ${S.week} · ${r[0]}-${r[1]}</span>
        <b>${g ? `${g[2] === m.team ? "vs" : "@"} ${esc(full(opp))}` : "Bye week"}</b>
        <p class="cr-nextsub">${m.inj > 0 ? `You're out (${m.inj} wk). Pick a recovery plan.` : rl.start ? `You're starting at ${rl.label}.` : `You're ${rl.label} on the depth chart. Earn your shot.`}</p>
        ${focusButtons("play")}
        <button class="cr-sim" id="cr-simall">Sim to the end of the season</button></div>`;
      h += snapshot();
    } else if (S.phase === "playoffs") {
      const po = S.po;
      h += resultCard(S.last);
      h += `<div class="fh-next"><span>PLAYOFFS · ${DIV_OF[m.team].slice(0, 3)} #${po.seed} SEED</span><b>${ROUNDS[po.round]}</b>${focusButtons("po")}</div>`;
      h += snapshot();
    } else if (S.phase === "offseason") h += offseason();
    else if (S.phase === "retired") h += retiredView();
    return h;
  }
  function snapshot() {
    const m = S.me, s = m.sea, k = KEY[m.pos];
    return `<h2 class="fr-h2">${S.year} season</h2>
      <div class="cr-tiles">${k.slice(0, 4).map((x) => `<div><b>${fmt(s[x])}</b><span>${x === "pd" ? "Passes defended" : STAT_NAME[x]}</span></div>`).join("")}</div>
      <div class="cr-meters">${meter("XP to next rating", m.xp, xpNeed(m.rating))}${meter("Coach trust", m.trust + 20, 60)}${meter("Hype", m.hype, 100)}${meter("Morale", m.morale, 100)}</div>
      <p class="in-note">${m.yrs} year${m.yrs === 1 ? "" : "s"} left on your deal · ${money(m.sal)} a year</p>`;
  }
  function offseason() {
    const m = S.me, o = S.off, last = m.seasons[m.seasons.length - 1];
    let h = `<div class="fr-result cr-sum">${gmImg(m.team, last.res === "Won the Super Bowl" ? "happy" : "neutral", 110)}
      <span class="fr-eyebrow">${S.year} SEASON · YEAR ${m.yearsPro + 1}</span>
      <h2 class="fr-big">${last.rec}</h2><p class="fr-headline">${esc(last.res)}${last.res === "Won the Super Bowl" ? " 🏆" : ""}</p>
      <p class="cr-line">${esc(lineText(Object.assign(blank(), last.st, { g: last.st.g })))}</p>
      <p class="in-note">${last.st.g} games · ${last.st.gs} starts</p></div>`;
    if (o.aw.length) h += `<h2 class="fr-h2">Awards</h2><div class="cr-awards">${o.aw.map((a) => `<span class="cr-aw">🏅 ${esc(a)}</span>`).join("")}</div>`;
    if (o.step === "review") {
      if (m.yrs <= 1) {
        o.offers = o.offers || offers();
        h += `<h2 class="fr-h2">Your contract is up</h2><p class="in-note">Pick where you'll play next. Team rating shows how good each team is.</p>
          <div class="cr-offers">${o.offers.map((x, i) => `<button class="cr-offer" data-offer="${i}">${gmImg(x.t, "happy", 40)}<span><b>${esc(short(x.t))}${x.home ? " (stay)" : ""}</b><em>${x.yrs} yr · ${money(x.sal)}/yr · team ${x.ovr} OVR</em></span></button>`).join("")}</div>`;
      } else {
        h += `<div class="fh-next"><span>OFFSEASON</span><b>Ready for ${S.year + 1}?</b><p class="cr-nextsub">You'll be ${m.age + 1}. ${m.yrs - 1} year${m.yrs - 1 === 1 ? "" : "s"} left on your deal.</p>
          <button class="fh-go" id="cr-next">Start the ${S.year + 1} season</button></div>
          <button class="cr-link" id="cr-trade">Ask for a trade</button>`;
      }
    } else if (o.step === "trade") {
      h += `<h2 class="fr-h2">Teams that called</h2><div class="cr-offers">${o.trade.map((t, i) => `<button class="cr-offer" data-tr="${i}">${gmImg(t, "happy", 40)}<span><b>${esc(short(t))}</b><em>team ${teamStrength(t).ovr} OVR · ${atSlot(t).slice(0, D.slots[m.pos]).map((p) => p.r).join("/")} at ${m.pos}</em></span></button>`).join("")}</div>
        <button class="cr-link" id="cr-stay">Never mind, I'll stay</button>`;
    } else {
      h += `<div class="fh-next"><span>OFFSEASON</span><b>Ready for ${S.year + 1}?</b><button class="fh-go" id="cr-next">Start the ${S.year + 1} season</button></div>`;
    }
    if (m.yearsPro >= 2 || m.age >= 33) h += `<button class="cr-link cr-retire" id="cr-retire">Retire</button>`;
    return h;
  }
  function retiredView() {
    const m = S.me;
    const cnt = (a) => m.awards.filter((x) => x.a === a).length;
    return `<div class="fr-result cr-sum">${jersey(90)}<span class="fr-eyebrow">${m.yearsPro + 1} SEASONS · ${S.year - m.yearsPro}-${S.year}</span>
      <h2 class="fr-big cr-hof">${esc(S.hof)}</h2>
      <p class="in-note">Legacy score ${S.hofScore} · ${cnt("Pro Bowl")} Pro Bowls · ${cnt("First-team All-Pro")} All-Pro · ${m.rings} ring${m.rings === 1 ? "" : "s"} · ${money(m.earned)} earned</p></div>
      <h2 class="fr-h2">Career</h2><p class="cr-line">${esc(lineText(Object.assign({}, m.car)))}</p>
      <button class="fh-go cr-again" id="cr-new">Start a new career</button>`;
  }

  function statsTab() {
    const m = S.me;
    const v = ui.stv;
    let h = `<div class="fr-seg fh-seg">${[["log", "Game log"], ["seasons", "Seasons"], ["records", "Records"]].map(([k, l]) => `<button class="fr-segb${v === k ? " on" : ""}" data-stv="${k}">${l}</button>`).join("")}</div>`;
    if (v === "log") {
      const g = S.log;
      h += g.length ? `<ol class="cr-log">${g.slice().reverse().map((L) => `<li class="${L.won ? "w" : "l"}"><span>${L.po ? { "Wild Card": "WC", Divisional: "DIV", "Conference Championship": "CONF", "Super Bowl": "SB" }[L.po] : `W${L.wk}`}</span><b>${L.home ? "vs" : "@"} ${esc(short(L.opp))} <em>${L.won ? "W" : "L"} ${L.us}-${L.them}</em></b><i>${L.out ? "Out injured" : esc(lineText(L.line))}</i>${L.gr ? `<strong class="cr-grade g${L.gr[0]}">${L.gr}</strong>` : ""}</li>`).join("")}</ol>`
        : `<div class="fh-empty">No games yet this season.</div>`;
    } else if (v === "seasons") {
      const cols = KEY[m.pos];
      const rows = m.seasons.map((x) => ({ y: x.y, t: x.t, st: x.st, r: x.r, aw: x.aw }));
      if (S.phase === "season" || S.phase === "playoffs") rows.push({ y: S.year, t: m.team, st: m.sea, r: m.rating, aw: [], now: true });
      h += `<div class="fh-tablewrap"><table class="fh-table cr-table"><thead><tr><th>Year</th><th>Team</th><th class="num">OVR</th><th class="num">G</th>${cols.map((c) => `<th class="num">${c === "pd" ? "PD" : c.toUpperCase()}</th>`).join("")}</tr></thead><tbody>
        ${rows.map((x) => `<tr><td>${x.y}${x.now ? "*" : ""}${x.aw.length ? " 🏅" : ""}</td><td>${esc(short(x.t))}</td><td class="num">${x.r}</td><td class="num">${x.st.g}</td>${cols.map((c) => `<td class="num">${fmt(x.st[c])}</td>`).join("")}</tr>`).join("")}
        <tr class="tot"><td>Career</td><td></td><td></td><td class="num">${m.car.g}</td>${cols.map((c) => `<td class="num">${fmt(m.car[c])}</td>`).join("")}</tr></tbody></table></div>
        <p class="in-note">Regular season. Playoffs: ${esc(lineText(Object.assign({}, m.poCar)))}</p>`;
    } else {
      h += `<p class="in-note">Your numbers against the real NFL record book (regular season, through 2025).</p>`;
      for (const type of ["game", "season", "career"]) {
        h += `<h2 class="fr-h2">Most in a ${type}</h2><div class="cr-chase">`;
        for (const k of KEY[m.pos]) {
          const r = NFL_REC[type][k]; if (!r) continue;
          const mine = type === "game" ? (S.best[k] ? S.best[k].v : 0) : type === "season" ? Math.max(m.sea[k], ...m.seasons.map((x) => x.st[k])) : m.car[k];
          const pct = clamp(mine / r[0] * 100, 0, 100);
          h += `<div class="cr-ch${mine >= r[0] ? " beat" : ""}"><span>${STAT_NAME[k]}</span><i><b style="width:${pct}%"></b></i><em>${fmt(mine)} / ${fmt(r[0])}</em><small>${esc(r[1])}${mine > r[0] ? " · you broke it 🏆" : ""}</small></div>`;
        }
        h += `</div>`;
      }
    }
    return h;
  }
  function teamTab() {
    const m = S.me, t = m.team, r = S.rec ? S.rec[t] : [0, 0, 0, 0], str = teamStrength(t);
    const rank = TEAMS.map((x) => [x, teamStrength(x).ovr]).sort((a, b) => b[1] - a[1]).findIndex(([x]) => x === t) + 1;
    const others = atSlot(t).slice(0, D.slots[m.pos] + 2);
    const rl = role();
    const list = others.slice(); list.splice(Math.min(rl.rank, list.length), 0, { n: m.name, r: m.rating, a: m.age, me: true });
    const div = DIVS[DIV_OF[t]].slice().sort((a, b) => S.rec[b][0] - S.rec[a][0] || (S.rec[b][2] - S.rec[b][3]) - (S.rec[a][2] - S.rec[a][3]));
    return `<div class="cr-team">${gmImg(t, "neutral", 70)}<div><b>${esc(full(t))}</b><span>${r[0]}-${r[1]} · team ${str.ovr} OVR (#${rank} in the NFL)</span></div></div>
      <h2 class="fr-h2">${m.pos} depth chart</h2>
      <ol class="cr-depth">${list.map((p, i) => `<li class="${p.me ? "me" : ""}${i < D.slots[m.pos] ? " st" : ""}"><span>${m.pos}${i + 1}</span><b>${esc(p.n)}${p.me ? " (you)" : ""}</b><em>Age ${p.a}</em><strong>${p.r}</strong></li>`).join("")}</ol>
      <p class="in-note">Starters are the top ${D.slots[m.pos]}. Big games and coach trust can win you the job before your rating catches up.</p>
      <h2 class="fr-h2">${esc(DIV_OF[t])}</h2>
      <ol class="cr-div">${div.map((x) => `<li class="${x === t ? "me" : ""}"><b>${esc(short(x))}</b><em>${S.rec[x][0]}-${S.rec[x][1]}</em></li>`).join("")}</ol>
      ${S.moves.length ? `<h2 class="fr-h2">Moves</h2><ol class="cr-div">${S.moves.map((x) => `<li><b>${x.y}: ${esc(short(x.from))} → ${esc(short(x.to))}</b><em>${esc(x.how)}</em></li>`).join("")}</ol>` : ""}`;
  }
  function trophiesTab() {
    const m = S.me;
    const d = m.draft;
    const cnt = {}; m.awards.forEach((x) => { cnt[x.a] = (cnt[x.a] || 0) + 1; });
    const h = hofScore();
    return `<div class="cr-card"><p class="cr-eye">DRAFTED</p><b>${d.round ? `${d.year} · Round ${d.round}, pick ${d.pick} (${ord(d.pick)} overall)` : `${d.year} · Undrafted free agent`}</b><p class="in-note">${esc(full(d.team))} · ${esc(m.college)}</p></div>
      <h2 class="fr-h2">Hall of Fame meter</h2>${meter("Legacy", h, 110, "hof")}
      <p class="in-note">${h >= 110 ? "First-ballot lock." : h >= 75 ? "You're in. Keep stacking." : h >= 50 ? "On the bubble. Need more All-Pros or rings." : "Long way to go."}</p>
      <h2 class="fr-h2">Trophy case</h2>
      ${m.rings || Object.keys(cnt).length ? `<div class="cr-awards">${m.rings ? `<span class="cr-aw ring">💍 ${m.rings}x Super Bowl champ</span>` : ""}${Object.entries(cnt).map(([a, n]) => `<span class="cr-aw">🏅 ${n > 1 ? `${n}x ` : ""}${esc(a)}</span>`).join("")}</div>` : `<div class="fh-empty">No trophies yet.</div>`}
      <h2 class="fr-h2">NFL records</h2>
      ${S.broke.length ? `<ol class="cr-div">${S.broke.map((b) => `<li><b>🏆 ${esc(STAT_NAME[b.k])} in a ${b.type}</b><em>${fmt(b.v)} · ${b.y}</em></li>`).join("")}</ol>` : `<div class="fh-empty">None yet. Check Stats → Records to see how close you are.</div>`}
      <h2 class="fr-h2">Career earnings</h2><p class="cr-line">${money(m.earned)}</p>`;
  }

  // ----- setup screens -----
  function createView() {
    const f = ui.f || (ui.f = { name: "", pos: "WR", arch: "deep", num: "1", college: COLLEGES[0] });
    return `<div class="cr-new">
      <p class="in-note">Create your player, get drafted and play out a whole NFL career, one week at a time.</p>
      <label class="cr-lab">Name<input id="cr-name" maxlength="24" placeholder="Your player's name" value="${esc(f.name)}"></label>
      <p class="cr-lab">Position</p>
      <div class="fr-chips cr-wrap">${Object.keys(POS).map((p) => `<button class="fr-chip${f.pos === p ? " on" : ""}" data-pos="${p}">${p}</button>`).join("")}</div>
      <p class="cr-lab">Style</p>
      <div class="cr-arch">${POS[f.pos].arch.map(([k, l, d]) => `<button class="cr-fb${f.arch === k ? " on" : ""}" data-arch="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>
      <div class="cr-row2"><label class="cr-lab">Number<input id="cr-num" inputmode="numeric" maxlength="2" value="${esc(f.num)}"></label>
      <label class="cr-lab">College<select id="cr-col">${COLLEGES.map((c) => `<option${c === f.college ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label></div>
      <button class="fh-go cr-start" id="cr-create">Go to the combine</button>
    </div>`;
  }
  function combineView() {
    const m = S.me;
    return `<div class="fr-result cr-sum">${jersey(80)}<span class="fr-eyebrow">${esc(m.college.toUpperCase())} · ${m.pos}</span><h2 class="fr-big">${esc(m.name)}</h2>
      <p class="in-note">Rating ${m.rating} · Potential ${m.pot}. Scouts aren't sure yet where you'll go.</p></div>
      <h2 class="fr-h2">The combine. How do you prepare?</h2>
      <div class="cr-focus">${[["speed", "⏱ Train for the forty", "Big risk, big reward"], ["interviews", "🧠 Ace the interviews", "Safe bump, coaches trust you"], ["proday", "🏟 Skip it, do a pro day", "Anything can happen"]].map(([k, l, d]) => `<button class="cr-fb" data-comb="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>`;
  }
  function draftView() {
    const m = S.me, d = m.draft;
    return `<div class="fr-result cr-sum cr-draft">${gmImg(d.team, "happy", 120)}
      <span class="fr-eyebrow">${d.year} NFL DRAFT${d.round ? ` · ROUND ${d.round}` : ""}</span>
      <h2 class="fr-big">${d.round ? `Pick ${d.pick}` : "Undrafted"}</h2>
      <p class="fr-headline">${d.round ? `The ${esc(full(d.team))} select ${esc(m.name)}, ${m.pos}, ${esc(m.college)}.` : `You go undrafted, but the ${esc(full(d.team))} sign you right after.`}</p>
      <p class="in-note">${esc(S.combineNote || "")} Rookie deal: ${m.yrs} years, ${money(m.sal)} a year.</p></div>
      <button class="fh-go cr-start" id="cr-rookie">Start your rookie season</button>`;
  }

  function render(toTop) {
    if (!S) { app.innerHTML = `<div class="cr-body">${createView()}</div>`; bind(); return; }
    if (S.phase === "combine") { app.innerHTML = `<div class="cr-body">${combineView()}</div>`; bind(); top(toTop); return; }
    if (S.phase === "draft") { app.innerHTML = `<div class="cr-body">${draftView()}</div>`; bind(); top(toTop); return; }
    const y = window.scrollY;
    const body = { home: homeTab, stats: statsTab, team: teamTab, trophies: trophiesTab }[ui.tab]();
    app.innerHTML = `${header()}<div class="fh-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${body}</div>`;
    ui.msg = "";
    bind();
    if (toTop) top(true); else window.scrollTo(0, y);
  }
  function top(go) { if (go) { const t = app.getBoundingClientRect().top + window.scrollY - 70; window.scrollTo(0, Math.max(0, t)); } }

  function bind() {
    const on = (sel, fn) => app.querySelectorAll(sel).forEach((el) => el.addEventListener("click", () => fn(el)));
    const by = (id) => document.getElementById(id);
    // create
    const keep = () => { if (by("cr-name")) { ui.f.name = by("cr-name").value; ui.f.num = by("cr-num").value; ui.f.college = by("cr-col").value; } };
    on("[data-pos]", (el) => { keep(); ui.f.pos = el.dataset.pos; ui.f.arch = POS[ui.f.pos].arch[0][0]; render(); });
    on("[data-arch]", (el) => { keep(); ui.f.arch = el.dataset.arch; render(); });
    if (by("cr-create")) by("cr-create").addEventListener("click", () => {
      keep();
      const f = ui.f;
      if (!f.name.trim()) { by("cr-name").focus(); by("cr-name").classList.add("bad"); return; }
      f.num = String(clamp(parseInt(f.num, 10) || 1, 0, 99));
      create({ name: f.name.trim(), pos: f.pos, arch: f.arch, num: f.num, college: f.college });
    });
    on("[data-comb]", (el) => combine(el.dataset.comb));
    if (by("cr-rookie")) by("cr-rookie").addEventListener("click", () => { S.me.earned += 0; startSeason(); ui.tab = "home"; save(); render(true); });
    // hub
    on("[data-tab]", (el) => { ui.tab = el.dataset.tab; render(true); });
    on("[data-stv]", (el) => { ui.stv = el.dataset.stv; render(); });
    on("[data-play]", (el) => { payWeek(); playWeek(el.dataset.play); save(); render(); });
    on("[data-po]", (el) => playPlayoffRound(el.dataset.po));
    on("[data-ev]", (el) => answerEvent(Number(el.dataset.ev)));
    if (by("cr-simall")) by("cr-simall").addEventListener("click", () => {
      while (S.phase === "season") {
        if (S.ev) { S.ev = null; }
        payWeek(); playWeek(S.me.inj > 0 ? "rest" : "film"); S.ev = null;
      }
      while (S.phase === "playoffs") playPlayoffRound("film");
      ui.msg = ""; save(); render(true);
    });
    on("[data-offer]", (el) => sign(S.off.offers[Number(el.dataset.offer)]));
    if (by("cr-next")) by("cr-next").addEventListener("click", nextSeason);
    if (by("cr-trade")) by("cr-trade").addEventListener("click", () => {
      S.off.trade = TEAMS.filter((t) => t !== S.me.team).sort(() => Math.random() - 0.5).slice(0, 3); S.off.step = "trade"; save(); render();
    });
    on("[data-tr]", (el) => {
      const t = S.off.trade[Number(el.dataset.tr)];
      S.moves.push({ y: S.year + 1, from: S.me.team, to: t, how: "Trade" }); S.me.team = t; S.me.trust = 5; S.off.step = "done";
      ui.msg = `Traded to the ${full(t)}!`; save(); render();
    });
    if (by("cr-stay")) by("cr-stay").addEventListener("click", () => { S.off.step = "review"; render(); });
    if (by("cr-retire")) by("cr-retire").addEventListener("click", () => { if (S.off && S.off.confirm) retire(); else { S.off.confirm = true; ui.msg = "Tap Retire again to hang up your cleats for good."; render(); } });
    if (by("cr-new")) by("cr-new").addEventListener("click", () => { try { localStorage.removeItem(SAVE); } catch (e) { /* */ } S = null; ui = { tab: "home", stv: "log" }; render(true); });
  }
  // paychecks: 1/18 of the salary each week
  function payWeek() { S.me.earned = Math.round((S.me.earned + S.me.sal / 18) * 100) / 100; }

  // ---------- start ----------
  fetch(`franchise-data.json?v=${app.dataset.v || 1}`).then((r) => r.json()).then((d) => {
    D = d;
    S = load();
    if (S && S.phase !== "retired" && S.phase !== "combine" && S.phase !== "draft" && !S.R) S = null;
    if (location.search.includes("crdebug")) window.__cr = { get S() { return S; }, role, teamStrength, hofScore };
    render();
  }).catch(() => { app.innerHTML = `<p class="in-note">Couldn't load the league. Check your connection and refresh.</p>`; });
})();
