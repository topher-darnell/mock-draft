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
  // ---------- Legends: the all-time list you climb toward GOAT ----------
  // [name, pos, years, titles, AP MVPs, first-team All-Pros, Pro Bowls, titles are pre-Super Bowl NFL titles]
  // Sources: Wikipedia, Pro Football Reference, Pro Football Hall of Fame. Reorder freely: the score to pass follows the order.
  let LEGENDS = [
    ["Tom Brady", "QB", "2000–22", 7, 3, 3, 15], ["Jerry Rice", "WR", "1985–2004", 3, 0, 10, 13], ["Lawrence Taylor", "EDGE", "1981–93", 2, 1, 8, 10],
    ["Jim Brown", "RB", "1957–65", 1, 3, 8, 9, true], ["Walter Payton", "RB", "1975–87", 1, 1, 5, 9], ["Joe Montana", "QB", "1979–94", 4, 2, 3, 8],
    ["Peyton Manning", "QB", "1998–2015", 2, 5, 7, 14], ["Barry Sanders", "RB", "1989–98", 0, 1, 6, 10], ["Dan Marino", "QB", "1983–99", 0, 1, 3, 9],
    ["Reggie White", "EDGE", "1985–2000", 1, 0, 8, 13], ["Johnny Unitas", "QB", "1956–73", 3, 3, 5, 10], ["Otto Graham", "QB", "1946–55", 7, 0, 7, 5, true],
    ["Dick Butkus", "LB", "1965–73", 0, 0, 5, 8], ["Bruce Smith", "EDGE", "1985–2003", 0, 0, 8, 11], ["Ray Lewis", "LB", "1996–2012", 2, 0, 7, 13],
    ["Emmitt Smith", "RB", "1990–2004", 3, 1, 4, 8], ["Aaron Rodgers", "QB", "2005–now", 1, 4, 4, 10], ["Mean Joe Greene", "IDL", "1969–81", 4, 0, 5, 10],
    ["Randy Moss", "WR", "1998–2012", 0, 0, 4, 6], ["Anthony Munoz", "OT", "1980–92", 0, 0, 9, 11], ["Patrick Mahomes", "QB", "2017–now", 3, 2, 2, 6],
    ["Aaron Donald", "IDL", "2014–23", 1, 0, 8, 10], ["John Elway", "QB", "1983–98", 2, 1, 0, 9], ["Eric Dickerson", "RB", "1983–93", 0, 0, 5, 6],
    ["Larry Allen", "IOL", "1994–2007", 1, 0, 6, 11], ["Don Hutson", "WR", "1935–45", 3, 0, 8, 4, true], ["Alan Page", "IDL", "1967–81", 0, 1, 5, 9],
    ["Brett Favre", "QB", "1991–2010", 1, 3, 3, 11], ["Junior Seau", "LB", "1990–2009", 0, 0, 6, 12], ["Bruce Matthews", "IOL", "1983–2001", 0, 0, 7, 14],
    ["O.J. Simpson", "RB", "1969–79", 0, 1, 5, 6], ["Emlen Tunnell", "S", "1948–61", 2, 0, 6, 9, true], ["Tony Gonzalez", "TE", "1997–2013", 0, 0, 6, 14],
    ["Deacon Jones", "EDGE", "1961–74", 0, 0, 5, 8], ["Sammy Baugh", "QB", "1937–52", 2, 0, 4, 6, true], ["Drew Brees", "QB", "2001–20", 1, 0, 1, 13],
    ["Rod Woodson", "CB", "1987–2003", 1, 0, 6, 11], ["Bob Lilly", "IDL", "1961–74", 1, 0, 7, 11], ["Mike Singletary", "LB", "1981–92", 1, 0, 7, 10],
    ["J.J. Watt", "EDGE", "2011–22", 0, 0, 5, 5], ["Ronnie Lott", "S", "1981–94", 4, 0, 8, 10], ["Night Train Lane", "CB", "1952–65", 0, 0, 7, 7],
    ["Ed Reed", "S", "2002–13", 1, 0, 5, 9], ["Larry Fitzgerald", "WR", "2004–20", 0, 0, 1, 11], ["Roger Staubach", "QB", "1969–79", 2, 0, 0, 6],
    ["Steve Young", "QB", "1985–99", 3, 2, 3, 7], ["Deion Sanders", "CB", "1989–2005", 2, 0, 6, 8], ["Rob Gronkowski", "TE", "2010–21", 4, 0, 4, 5],
    ["LaDainian Tomlinson", "RB", "2001–11", 0, 1, 3, 5], ["Terrell Owens", "WR", "1996–2010", 0, 0, 5, 6], ["Joe Thomas", "OT", "2007–17", 0, 0, 6, 10],
    ["Adrian Peterson", "RB", "2007–21", 0, 1, 4, 7], ["Mel Blount", "CB", "1970–83", 4, 0, 2, 5], ["Earl Campbell", "RB", "1978–85", 0, 1, 3, 5],
    ["Darrell Green", "CB", "1983–2002", 2, 0, 1, 7], ["Steve Largent", "WR", "1976–89", 0, 0, 1, 7], ["Jack Lambert", "LB", "1974–84", 4, 0, 6, 9],
    ["Mike Webster", "IOL", "1974–90", 4, 0, 5, 9], ["Gale Sayers", "RB", "1965–71", 0, 0, 5, 4], ["Marshall Faulk", "RB", "1994–2005", 1, 1, 3, 7],
    ["Travis Kelce", "TE", "2013–now", 3, 0, 4, 11], ["Jim Otto", "IOL", "1960–74", 0, 0, 10, 12], ["Jim Parker", "OT", "1957–67", 2, 0, 8, 8, true],
    ["Derrick Brooks", "LB", "1995–2008", 1, 0, 5, 11], ["Gino Marchetti", "EDGE", "1952–66", 2, 0, 7, 11, true], ["Mike Haynes", "CB", "1976–89", 1, 0, 2, 9],
    ["Calvin Johnson", "WR", "2007–15", 0, 0, 3, 6], ["Merlin Olsen", "IDL", "1962–76", 0, 0, 5, 14], ["Ken Houston", "S", "1967–80", 0, 0, 2, 12],
    ["Marvin Harrison", "WR", "1996–2008", 1, 0, 3, 8], ["Jonathan Ogden", "OT", "1996–2007", 1, 0, 4, 11], ["Lance Alworth", "WR", "1962–72", 2, 0, 6, 7],
    ["Randy White", "IDL", "1975–88", 1, 0, 7, 9], ["Lenny Moore", "RB", "1956–67", 2, 0, 5, 7, true], ["Brian Dawkins", "S", "1996–2011", 0, 0, 4, 9],
    ["Jack Ham", "LB", "1971–82", 4, 0, 6, 8], ["Randall McDaniel", "IOL", "1988–2001", 0, 0, 7, 12], ["Larry Wilson", "S", "1960–72", 0, 0, 5, 8],
    ["Kellen Winslow", "TE", "1979–87", 0, 0, 3, 5], ["Joe Schmidt", "LB", "1953–65", 2, 0, 8, 10, true], ["John Hannah", "IOL", "1973–85", 0, 0, 7, 9],
    ["Shannon Sharpe", "TE", "1990–2003", 3, 0, 4, 8], ["Franco Harris", "RB", "1972–84", 4, 0, 1, 9], ["Derrick Henry", "RB", "2016–now", 0, 0, 1, 5],
    ["Michael Irvin", "WR", "1988–99", 3, 0, 1, 5], ["Paul Warfield", "WR", "1964–77", 3, 0, 3, 8], ["Terry Bradshaw", "QB", "1970–83", 4, 1, 1, 3],
    ["Warren Sapp", "IDL", "1995–2007", 1, 0, 4, 7], ["Fran Tarkenton", "QB", "1961–78", 0, 1, 1, 9], ["Mike Ditka", "TE", "1961–72", 2, 0, 2, 5],
    ["Forrest Gregg", "OT", "1956–71", 6, 0, 7, 9], ["Rosey Brown", "OT", "1953–65", 1, 0, 6, 9, true], ["Chuck Bednarik", "LB", "1949–62", 2, 0, 6, 8, true],
    ["Buck Buchanan", "IDL", "1963–75", 1, 0, 4, 8], ["Dwight Stephenson", "IOL", "1980–87", 0, 0, 4, 5], ["Bart Starr", "QB", "1956–71", 5, 1, 1, 4],
    ["Adam Vinatieri", "K", "1996–2019", 4, 0, 3, 3], ["Derrick Thomas", "EDGE", "1989–99", 0, 0, 2, 9], ["Dermontti Dawson", "IOL", "1988–2000", 0, 0, 6, 7],
    ["Charles Woodson", "CB", "1998–2015", 1, 0, 4, 9], ["Tony Dorsett", "RB", "1977–88", 1, 0, 1, 4], ["Troy Polamalu", "S", "2003–14", 2, 0, 4, 8],
    ["Michael Strahan", "EDGE", "1993–2007", 1, 0, 4, 7], ["Larry Little", "IOL", "1967–80", 2, 0, 5, 5], ["Sean Taylor", "S", "2004–07", 0, 0, 0, 2],
    ["Troy Aikman", "QB", "1989–2000", 3, 0, 0, 6], ["Steve Van Buren", "RB", "1944–51", 2, 0, 5, 0, true], ["Marion Motley", "RB", "1946–55", 5, 0, 2, 1, true],
    ["Marcus Allen", "RB", "1982–97", 1, 1, 2, 6], ["Devin Hester", "KR", "2006–16", 0, 0, 3, 4], ["Mel Hein", "IOL", "1931–45", 2, 0, 8, 4, true],
    ["Danny Fortmann", "IOL", "1936–43", 3, 0, 6, 3, true], ["Lee Roy Selmon", "EDGE", "1976–84", 0, 0, 1, 6], ["Ray Guy", "P", "1973–86", 3, 0, 6, 7],
    ["Raymond Berry", "WR", "1955–67", 2, 0, 3, 6, true], ["Cris Carter", "WR", "1987–2002", 0, 0, 2, 8], ["John Mackey", "TE", "1963–72", 1, 0, 1, 5],
    ["Thurman Thomas", "RB", "1988–2000", 0, 1, 2, 5], ["Kurt Warner", "QB", "1998–2009", 1, 2, 2, 4], ["Dan Fouts", "QB", "1973–87", 0, 0, 1, 6],
    ["Justin Tucker", "K", "2012–24", 1, 0, 5, 7], ["Art Shell", "OT", "1968–82", 2, 0, 2, 8], ["Gene Upshaw", "IOL", "1967–81", 2, 0, 3, 7],
    ["Ray Nitschke", "LB", "1958–72", 5, 0, 2, 1], ["John Randle", "IDL", "1990–2003", 0, 0, 6, 7], ["Ted Hendricks", "LB", "1969–83", 4, 0, 4, 8],
    ["Champ Bailey", "CB", "1999–2013", 0, 0, 3, 12], ["Paul Krause", "S", "1964–79", 0, 0, 3, 8], ["Morten Andersen", "K", "1982–2007", 0, 0, 4, 7]
  ];
  const BASE_LEG = LEGENDS, BASE_N = LEGENDS.length;
  let LEG_N = BASE_N, NEEDS = null;
  // legacy score needed to pass the legend at index i (0 = #1). The last one is about a first-ballot Hall of Famer, #1 takes a monster career.
  function legNeed0(i) {
    if (i === 0) return 425;
    return Math.round(95 + 265 * Math.pow((BASE_N - 1 - i) / (BASE_N - 2), 1.5));
  }
  const legNeed = (i) => (NEEDS ? NEEDS[i] : legNeed0(i));
  // Story Mode: Tyrese and Thomas see ONE all-time list. The other boy sits on it where his career has him,
  // so if Tyrese is #121 and Thomas #120, Tyrese's next man to beat is Thomas. (Saved progress stays in the real list's terms.)
  let LEGCTX = null;
  function legCtx() {
    const o = duo(); if (!o || !o.me || !o.me.car) return null;
    const oP = Math.min(BASE_N, o.legP || 0), oS = withOther(() => hofScore()), mP = S.legP || 0, mS = hofScore();
    const cnt = (a) => o.me.awards.filter((x) => x.a === a).length;
    const at = BASE_N - oP, needs = BASE_LEG.map((_, i) => legNeed0(i));
    const lo = at < BASE_N ? needs[at] : 0, hi = at > 0 ? needs[at - 1] : 9999;
    const e = [o.me.name, o.me.pos, `${(o.me.seasons[0] && o.me.seasons[0].y) || o.year}–now`, o.me.rings || 0, cnt("MVP"), cnt("First-team All-Pro"), cnt("Pro Bowl")];
    e.duo = true;
    const L = BASE_LEG.slice(); L.splice(at, 0, e); needs.splice(at, 0, Math.max(lo, Math.min(hi, oS + 1)));
    const above = mP > oP || (mP === oP && mS > oS);
    return { L, needs, p: mP + (above ? 1 : 0), shift: (c) => c + (c > oP ? 1 : 0), realP: S.legP, realLeg: S.off ? S.off.leg : undefined, me: S };
  }
  function withLeg(fn) {
    if (LEGCTX) return fn();
    const c = legCtx(); if (!c) return fn();
    LEGCTX = c; LEGENDS = c.L; LEG_N = c.L.length; NEEDS = c.needs; S.legP = c.p;
    if (S.off && S.off.leg) S.off.leg = { from: c.shift(S.off.leg.from), to: S.off.leg.to === c.realP ? c.p : c.shift(S.off.leg.to) };
    try { return fn(); } finally {
      c.me.legP = c.realP; if (c.me.off && c.realLeg !== undefined) c.me.off.leg = c.realLeg;
      LEGENDS = BASE_LEG; LEG_N = BASE_N; NEEDS = null; LEGCTX = null;
    }
  }
  function legPassed(score) { let p = 0; for (let i = LEG_N - 1; i >= 0 && score >= legNeed(i); i--) p++; return p; }
  const legRank = (p) => (p ? LEG_N + 1 - p : null);
  // the list grew (27 → 129): place older careers on the new list from their legacy score
  function fixLeg() { if (S && S.me && S.me.car && (S.legP == null || S.legN !== LEG_N)) { S.legP = legPassed(hofScore()); S.legN = LEG_N; } }

  const NFL_REC = {
    game: { py: [554, "Norm Van Brocklin", 1951], ptd: [7, "8 QBs tied", 2015], ry: [296, "Adrian Peterson", 2007], rtd: [6, "Ernie Nevers & Alvin Kamara", 2020],
      rec: [21, "Brandon Marshall", 2009], rcy: [336, "Flipper Anderson", 1989], rctd: [5, "Jerry Rice and 2 others", 1990], sk: [7, "Derrick Thomas", 1990], dint: [4, "19 players", 2010], tk: [24, "Kuechly & D. Harris", 2013] },
    season: { py: [5477, "Peyton Manning", 2013], ptd: [55, "Peyton Manning", 2013], ry: [2105, "Eric Dickerson", 1984], rtd: [28, "LaDainian Tomlinson", 2006],
      rec: [149, "Michael Thomas", 2019], rcy: [1964, "Calvin Johnson", 2012], rctd: [23, "Randy Moss", 2007], sk: [23, "Myles Garrett", 2025], dint: [14, "Night Train Lane", 1952], tk: [214, "Hardy Nickerson", 1993] },
    career: { py: [89214, "Tom Brady", 2022], ptd: [649, "Tom Brady", 2022], ry: [18355, "Emmitt Smith", 2004], rtd: [164, "Emmitt Smith", 2004],
      rec: [1549, "Jerry Rice", 2004], rcy: [22895, "Jerry Rice", 2004], rctd: [197, "Jerry Rice", 2004], sk: [200, "Bruce Smith", 2003], dint: [81, "Paul Krause", 1979], tk: [2059, "Ray Lewis", 2012] }
  };   // tackles: unofficial, combined (solo + assisted), tracked since 1987
  // the stats that matter for each position (first one is the headline)
  const KEY = { QB: ["py", "ptd", "ry", "rtd"], RB: ["ry", "rtd", "rec", "rcy"], WR: ["rcy", "rec", "rctd"], TE: ["rcy", "rec", "rctd"],
    EDGE: ["sk", "tk"], IDL: ["sk", "tk"], LB: ["tk", "sk", "dint"], CB: ["dint", "pd", "tk"], S: ["tk", "dint", "pd"] };

  const blank = () => ({ g: 0, gs: 0, cmp: 0, att: 0, py: 0, ptd: 0, int: 0, car: 0, ry: 0, rtd: 0, rec: 0, rcy: 0, rctd: 0, tk: 0, sk: 0, dint: 0, pd: 0, ff: 0 });

  let D = null;      // franchise-data.json
  let S = null;      // the save
  // Story Mode: Tyrese and Thomas share ONE save, like in college. S is the boy on screen; S.duo.other is the other one.
  let QUIET = false;                                  // while the other boy's week is played in the background: no saving or drawing
  const duo = () => (S && S.duo && S.duo.other) || null;
  function swapDuo() { const o = S.duo.other; delete S.duo; o.id = S.id; o.duo = { other: S }; S = o; }
  function withOther(fn) {
    if (!duo()) return undefined;
    const u = ui, q = QUIET; ui = Object.assign({}, u); QUIET = true; swapDuo();
    try { return fn(); } finally { swapDuo(); QUIET = q; ui = u; }
  }
  const first = (X) => X.me.name.split(" ")[0];
  // open on "College or Pro?" (career.html?pro skips it; college.html sends players here with ?from=college)
  let ui = { tab: "home", stv: "log", menu: true, choose: !/[?&](pro|from=college)\b/.test(location.search) };

  // ---------- save ----------
  // ---------- saves: the career you're playing lives in SAVE, the others sit on the shelf (one key each) ----------
  const IDX = "bhg-career-index", SLOT = (id) => `bhg-career-slot-${id}`, MAX_CAREERS = 9;
  function idx() { try { return JSON.parse(localStorage.getItem(IDX) || "[]") || []; } catch (e) { return []; } }
  function setIdx(l) { try { localStorage.setItem(IDX, JSON.stringify(l)); } catch (e) { /* */ } }
  function summary() {
    const m = S.me || {};
    return { id: S.id, name: duo() ? `${first(S)} & ${first(duo())}` : (m.name || "Your player"), pos: m.pos || "", team: m.team || "", age: m.age || 0, year: S.year || 0, rating: m.rating || 0,
      phase: S.phase, legP: S.legP || 0, legN: LEG_N, hof: S.hof || "", seasons: (m.seasons || []).length, t: Date.now(), run: S.storyRun || "" };
  }
  // the two boys side by side, like college: tap the other one to see his career
  function duoSwitch() {
    const o = duo(); if (!o || !o.me) return "";
    const a = storyPic(true), b = withOther(() => storyPic(true));
    return `<div class="st-switch cr-switch" role="group" aria-label="Who you're looking at">
      <span class="on">${a ? `<img src="${a}" alt="" width="28" height="28">` : ""}${esc(first(S))} <b>${S.me.rating}</b></span>
      <button data-swap>${b ? `<img src="${b}" alt="" width="28" height="28">` : ""}${esc(first(o))} <b>${o.me.rating}</b></button></div>`;
  }
  // what the other boy needs before the two can play on together ("" when they're in step)
  const STAGE = { combine: 0, draft: 1, season: 2, playoffs: 3, offseason: 4 };
  function pairNeed() {
    const o = duo(); if (!o || !o.me || o.phase === "retired" || S.phase === "retired") return "";
    const F = first(o);
    if (o.phase === "combine" || o.phase === "draft") return `${F} still has to be drafted`;
    if (o.year < S.year) return `${F} has to finish his ${o.year} season`;
    if (o.year > S.year) return "";
    if (STAGE[o.phase] < STAGE[S.phase]) return o.phase === "playoffs" ? `${F} is still in the playoffs` : `${F} has to finish his season`;
    if (o.phase === S.phase && o.phase === "season" && o.week < S.week) return `${F} is behind: catch him up to week ${S.week}`;
    if (o.phase === S.phase && o.phase === "playoffs" && o.po && S.po && o.po.round < S.po.round) return `${F} is behind in the playoffs`;
    if ((o.phase === "season" || o.phase === "playoffs") && o.phase === S.phase && withOther(() => !!(curStory() || S.ev))) return `${F} needs your call`;
    return "";
  }
  function pairCard() {
    const n = pairNeed(); if (!n) return "";
    return `<button class="cr-pair" data-swap><span>👥 ${esc(n)}</span><small>Go to ${esc(first(duo()))} →</small></button>`;
  }
  // play the other boy's same week (same league, same scores) right after yours
  function duoWeek(wk) {
    const o = duo();
    if (!o || o.phase !== "season" || o.year !== S.year || o.week !== wk || withOther(() => !!(curStory() || S.ev))) return;
    withOther(() => { payWeek(); playWeek("none"); });
    ui.duoLast = o.last ? Object.assign({ who: first(o), pos: o.me.pos, team: o.me.team }, o.last) : null;
  }
  function duoRound(round) {
    const o = duo();
    if (!o || o.phase !== "playoffs" || o.year !== S.year || !o.po || o.po.round !== round || withOther(() => !!curStory())) return;
    withOther(() => playPlayoffRound("none"));
    ui.duoLast = o.last && o.last.po ? Object.assign({ who: first(o), pos: o.me.pos, team: o.me.team }, o.last) : null;
  }
  // older saves (separate careers for the two boys, or one boy who went pro later): put them in one save
  const MATE = { tyrese: "Thomas Robinson", thomas: "Tyrese Omah" };
  async function mergePair() {
    if (!S || !S.storyKey || duo()) return false;
    const mate = idx().find((x) => x.id !== S.id && ((S.storyRun && x.run === S.storyRun) || (!x.run && x.name === MATE[S.storyKey])));
    if (!mate) return false;
    let o = null;
    try { o = JSON.parse((await window.BHGSaves.get(SLOT(mate.id))) || "null"); } catch (e) { o = null; }
    if (!o || o.duo || !o.storyKey || o.storyKey === S.storyKey) return false;
    await window.BHGSaves.del(SLOT(mate.id)); setIdx(idx().filter((x) => x.id !== mate.id));
    S.storyRun = o.storyRun = S.storyRun || o.storyRun || Date.now().toString(36);
    const pre = (X) => X.phase === "combine" || X.phase === "draft";
    if (pre(S) && pre(o)) {                               // neither has played a game: a fresh joint draft in the right year
      let yr = S.year;
      try { const c = JSON.parse(localStorage.getItem("bhg-story-save") || "null"), X = c && c.me && c.me.seasons.length ? c : null; if (X) yr = X.me.seasons[X.me.seasons.length - 1].y + 1; } catch (e) { /* ignore */ }
      for (const X of [S, o]) { X.phase = "combine"; X.dn = null; X.me.team = null; X.me.draft = null; X.combineNote = ""; }
      if (yr > S.year) { const keep = S; S.year = yr; for (let i = 0; i < Math.min(12, yr - D.season); i++) ageLeague(); S = keep; }
      o.year = S.year; o.R = JSON.parse(JSON.stringify(S.R));
      const L = led(); if (L) { L.picks = {}; LEDDIRTY = true; }
      try { localStorage.removeItem("bhg-story-picks"); } catch (e) { /* ignore */ }
    } else if (pre(S) && !pre(o)) { S.year = o.year; S.R = JSON.parse(JSON.stringify(o.R)); }
    else if (pre(o) && !pre(S)) { o.year = S.year; o.R = JSON.parse(JSON.stringify(S.R)); }
    delete o.id; S.duo = { other: o };
    save(); return true;
  }
  function save() {
    if (!S || QUIET) return;
    if (LEGCTX && LEGCTX.me === S) {                 // drawn with the shared list: save the real numbers
      const c = LEGCTX, p = S.legP, lg = S.off && S.off.leg;
      S.legP = c.realP; if (S.off && c.realLeg !== undefined) S.off.leg = c.realLeg;
      LEGCTX = null;
      try { save(); } finally { LEGCTX = c; S.legP = p; if (S.off && c.realLeg !== undefined) S.off.leg = lg; }
      return;
    }
    if (!S.id) S.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch (e) { /* private mode or full */ }
    const l = idx().filter((x) => x.id !== S.id); l.unshift(summary()); setIdx(l);
    ledSave();
  }
  // put the career you're playing on the shelf (it stays in your list). Resolves true when it's safely stored.
  function shelve() {
    if (!S) return Promise.resolve(true);
    save();
    return window.BHGSaves.set(SLOT(S.id), JSON.stringify(S))
      .then(() => { try { localStorage.removeItem(SAVE); } catch (e) { /* */ } return true; })
      .catch(() => { ui.msg = "Your device is out of space for careers. Delete an old one first."; return false; });
  }
  function freshUi(extra) { ui = Object.assign({ tab: "home", stv: "log" }, extra || {}); }
  async function newCareer() {
    if (S && !(await shelve())) { render(); return; }
    if (idx().length >= MAX_CAREERS) { S = null; freshUi({ load: true }); ui.msg = `You have ${MAX_CAREERS} careers saved. Delete one to start another.`; render(true); return; }
    S = null; freshUi(); render(true);
  }
  async function loadCareer(id) {
    if (S && S.id === id) { freshUi(); render(true); return; }
    let next = null;
    try { next = JSON.parse((await window.BHGSaves.get(SLOT(id))) || "null"); } catch (e) { next = null; }
    if (!next) { setIdx(idx().filter((x) => x.id !== id)); ui.msg = "That career couldn't be found."; render(); return; }
    if (S && !(await shelve())) { render(); return; }
    await window.BHGSaves.del(SLOT(id));
    S = next; freshUi(); if (S.me) { fixStyle(S.me); grow8(S.me); fixOvr(S.me); fixSpd(S.me); } fixLeg(); save();
    ui.msg = `Welcome back, ${S.me ? S.me.name : "rookie"}.`; render(true);
  }
  function deleteCareer(id) {
    window.BHGSaves.del(SLOT(id));
    if (S && S.id === id) { try { localStorage.removeItem(SAVE); } catch (e) { /* */ } S = null; }
    setIdx(idx().filter((x) => x.id !== id)); ui.del = null; ui.msg = "Career deleted."; render();
  }
  function careersView() {
    const l = idx();
    const sub = (c) => c.phase === "retired" ? `Retired · ${c.seasons} seasons${c.hof ? ` · ${c.hof}` : ""}`
      : c.team ? `${short(c.team)} · Age ${c.age} · ${c.year} · ${c.rating} OVR` : c.phase === "college" ? "Senior year of college" : "Getting ready for the draft";
    const leg = (c) => c.legN !== LEG_N ? "" : c.legP >= LEG_N ? "🐐 GOAT" : c.legP ? `🏛️ #${legRank(c.legP)} all-time` : "";
    return `<div class="cr-saves"><h2 class="fr-h2">Your careers <em class="cr-cnt">${l.length}/${MAX_CAREERS}</em></h2>
      ${l.length ? `<ol class="cr-savelist">${l.map((c) => `<li class="${S && S.id === c.id ? "on" : ""}">
        <div><b>${esc(c.name)} <em>${esc(c.pos)}</em></b><span>${esc(sub(c))}</span>${leg(c) ? `<small>${leg(c)}</small>` : ""}</div>
        <div class="cr-savebtns"><button class="fh-go" data-load="${esc(c.id)}">${S && S.id === c.id ? "Playing" : "Load"}</button>
        <button class="cr-link" data-del="${esc(c.id)}">${ui.del === c.id ? "Tap again to delete" : "Delete"}</button></div></li>`).join("")}</ol>`
        : `<div class="fh-empty">No saved careers yet.</div>`}
      <button class="fh-go cr-start" id="cr-newc">➕ Start a new career</button>
      <button class="cr-link" id="cr-loadback">← Career menu</button>
      <p class="in-note">Careers are saved on this device. Starting a new one keeps your others here.</p></div>`;
  }
  // the first screen of Career mode
  function chooseView() {
    let col = null;
    try { col = JSON.parse(localStorage.getItem("bhg-college-save") || "null"); } catch (e) { col = null; }
    const live = col && col.me && col.phase !== "pro";
    let st = null;
    try { st = JSON.parse(localStorage.getItem("bhg-story-save") || "null"); } catch (e) { st = null; }
    return `<div class="cr-menu cr-choose"><span class="fr-eyebrow">CAREER MODE</span><h2 class="fr-big">College or Pro?</h2>
      <a class="cr-choice cr-choice-st" href="story.html"><img class="cr-choice-img" src="story/cover-sm.webp?v=1" alt="" width="640" height="360"><span class="cr-choice-ico">📖</span><b>Story Mode <em class="st-new">NEW</em></b><span>Play as Tyrese Omah (#25) and Thomas Robinson (#6), freshmen at Pohama High. The story is still being written.</span></a>
      <a class="cr-choice cr-choice-col" href="college.html"><img class="cr-choice-img" src="college-cover.webp?v=2" srcset="college-cover-sm.webp?v=1 480w, college-cover.webp?v=2 1200w" sizes="(min-width: 900px) 490px, 100vw" alt="" width="1200" height="800"><span class="cr-choice-ico">🎓</span><b>College</b><span>Start as a high school recruit. Pick your school, chase the Heisman and the national title, then declare for the draft and take him pro.${live ? `<em>▶ Continue: ${esc(col.me.name)}</em>` : ""}</span></a>
      <button class="cr-choice cr-choice-pro" id="cr-pro"><img class="cr-choice-img" src="pro-cover.webp?v=2" srcset="pro-cover-sm.webp?v=1 640w, pro-cover.webp?v=2 1200w" sizes="(min-width: 900px) 490px, 100vw" alt="" width="1200" height="673"><span class="cr-choice-ico">🏈</span><b>Pro</b><span>Create a player, get drafted and play a whole NFL career. Chase real records and the Hall of Fame.${S && S.me ? `<em>▶ Continue: ${esc(S.me.name)}</em>` : ""}</span></button></div>`;
  }
  function menuView() {
    const l = idx();
    return `<div class="cr-menu"><img src="pro-cover.webp?v=2" alt="A receiver in a blue helmet making a one-handed catch over a defender" width="1200" height="673" class="cr-procover">
      <span class="fr-eyebrow">CAREER MODE</span><h2 class="fr-big">Chase the GOAT</h2><p class="in-note">Create a player, get drafted and play out a whole NFL career.</p>
      ${S && S.me ? `<button class="fh-go cr-menub" id="cr-cont">▶ Continue: ${esc(S.me.name)}<small>${esc(S.me.pos)}${S.me.team ? ` · ${esc(short(S.me.team))}` : ""}${S.year ? ` · ${S.year}` : ""}</small></button>` : ""}
      <button class="${S && S.me ? "cr-menub alt" : "fh-go cr-menub"}" id="cr-newc">➕ Start a new career</button>
      <button class="cr-menub alt" id="cr-loadopen" ${l.length ? "" : "disabled"}>📂 Load a career${l.length ? ` (${l.length})` : ""}</button>
      <p class="in-note">Up to ${MAX_CAREERS} careers saved on this device, one for every position.</p>
      <button class="cr-link" id="cr-choose">← College or Pro?</button></div>`;
  }
  function careerButtons() {
    return `<div class="cr-savebar"><button class="cr-link" id="cr-newc">➕ Start a new career</button><button class="cr-link" id="cr-loadopen">📂 Load a career</button></div>`;
  }
  function load() { try { const s = JSON.parse(localStorage.getItem(SAVE) || "null"); return s && s.v === 1 ? s : null; } catch (e) { return null; } }

  // ---------- Story Mode: Tyrese and Thomas play in ONE league ----------
  // Their NFL careers are separate saves, but every game score, playoff seeding and season roster is written to a ledger
  // shared by the two boys (one per story). Whichever boy plays a week first writes it; the other replays it exactly.
  // Each boy's own team, draft pick, stats, contracts and awards stay his own.
  let LED = null, LEDK = null, LEDDIRTY = false;
  function led() {
    const k = S && S.storyRun ? "bhg-story-nfl-" + S.storyRun : null;
    if (!k) return null;
    if (LEDK !== k) {
      try { LED = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { LED = null; }
      LED = LED || { g: {}, R: {}, seeds: {}, picks: {}, yr: {} }; LEDK = k; LEDDIRTY = false;
    }
    return LED;
  }
  const ledFresh = () => { if (!LEDDIRTY) LEDK = null; };          // re-read it before an action (the other boy may have played since)
  function ledSave() {
    const L = led(); if (!L) return;
    if (S.storyKey && L.yr[S.storyKey] !== S.year) { L.yr[S.storyKey] = S.year; LEDDIRTY = true; }
    if (!LEDDIRTY) return;
    const ys = Object.values(L.yr);
    if (ys.length >= 2) {                                           // both boys are in the league: drop seasons they've both finished
      const lo = Math.min(...ys);
      for (const y of Object.keys(L.R)) if (+y < lo) delete L.R[y];
      for (const k of Object.keys(L.g)) if (parseInt(k, 10) < lo) delete L.g[k];
    }
    const ry = Object.keys(L.R).sort();                             // rosters are ~100 KB a season: keep the newest 8
    while (ry.length > 8) delete L.R[ry.shift()];
    try { localStorage.setItem(LEDK, JSON.stringify(L)); LEDDIRTY = false; } catch (e) { /* storage full: play on */ }
  }
  function gameKey(a, h) {
    if (S.phase === "playoffs" && S.po) return `${S.year}p${S.po.round}|${a}|${h}`;
    return `${S.year}w${S.week}|${a}|${h}`;
  }
  function seeded(seed, fn) {                                       // the same random numbers in both boys' careers
    let x = 0; for (const ch of seed) x = (Math.imul(x ^ ch.charCodeAt(0), 2654435761) + 0x9e3779b9) >>> 0;
    const real = Math.random;
    Math.random = () => { x = (x + 0x6D2B79F5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { return fn(); } finally { Math.random = real; }
  }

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
      for (let i = have; i < D.slots[s] + 1; i++) {                 // a new player: mostly backups, now and then a first-rounder who can start right away
        const r = Math.random() < 0.15 ? ri(74, 82) : ri(60, 74);
        R[t].push({ n: genName(), s, r, a: ri(21, 23), p: clamp(r + ri(4, 20), r, 97) });
      }
    }
  }
  // the guys at my spot on a team, best first (not counting me)
  const atSlot = (t) => S.R[t].filter((p) => p.s === S.me.pos).sort((a, b) => b.r - a.r);

  const STAR = { QB: 0.05, RB: 0.09, WR: 0.09, TE: 0.08, EDGE: 0.11, IDL: 0.1, LB: 0.1, CB: 0.1, S: 0.1 };
  function teamStrength(t) {
    const OFF_W = { QB: 0.30, RB: 0.07, WR: 0.07, TE: 0.06, OT: 0.08, IOL: 0.0667 };
    const DEF_W = { EDGE: 0.12, IDL: 0.08, LB: 0.07, CB: 0.09, S: 0.095 };
    const roster = S.R[t].slice();
    if (t === S.me.team && S.me.inj === 0 && role().start) roster.push({ s: S.me.pos, r: S.me.rating, me: true });
    const cap = t === S.me.team && S.me.abil && hasAb("leader") ? 1.5 : 0;
    let off = 0, def = 0;
    for (const s in D.slots) {
      const top = roster.filter((p) => p.s === s).sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.r - a.r).slice(0, D.slots[s]);
      for (const p of top) { if (OFF_W[s]) off += OFF_W[s] * p.r; if (DEF_W[s]) def += DEF_W[s] * p.r; }
    }
    off += cap; def += cap;
    if (t === S.me.team && S.me.inj === 0 && role().start) {                 // a star lifts his whole side of the ball, and the locker room a little
      const b = Math.max(0, S.me.rating - 75) * (STAR[S.me.pos] || 0.1);
      if (POS[S.me.pos].off) { off += b; def += b * 0.25; } else { def += b; off += b * 0.25; }
    }
    if (t === S.me.team) {                                                   // difficulty, team chemistry and hero/villain abilities
      const x = dif().team + (S.chem || 0) + (heroT(2) ? 1.5 : 0) - (villT(2) ? 1.5 : 0);
      off += x; def += x;
    }
    return { off, def, ovr: Math.round((off + def) / 2) };
  }
  function score(off, oppDef, edge) {
    const mean = Math.max(6, 22 + 0.85 * (off - oppDef) + edge);
    return 7 * pois(mean * 0.72 / 7) + 3 * pois(mean * 0.28 / 3);
  }
  function playGame(a, h, neutral) {
    const L = led(), k = L && gameKey(a, h);
    if (k && L.g[k]) return L.g[k].slice();
    const r = playGame0(a, h, neutral);
    if (k) { L.g[k] = r.slice(); LEDDIRTY = true; }
    return r;
  }
  function playGame0(a, h, neutral) {
    const A = teamStrength(a), H = teamStrength(h);
    if (S.me && villT(4) && S.me.inj === 0) { if (a === S.me.team) H.off -= 2; else if (h === S.me.team) A.off -= 2; }   // Most Feared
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
    const hero = !!m.awards;                         // you (not the rival or the rest of the league): the offense looks your way
    let r = m.rating + (hero ? 4 + dif().r + sideRating(pts, oppPts) : 0) + (m.morale - 50) / 25 + gauss() * 2;
    if (hero) {
      if (hasAb("unstoppable")) r += 3;
      if (hasAb("clutch") && Math.abs(pts - oppPts) <= 7) r += 4;
      if (hasAb("stage") && (S.phase === "playoffs" || (S.rival && S.curOpp === S.rival.team))) r += 5;
      if (m.legend && S.phase === "playoffs") r += 3;
    }
    const ar = m.arch, rl = role();
    const play = startNow || Math.random() < (m.pos === "QB" ? 0.02 : 0.9);
    if (!play) return { st, played: false };
    const u = (startNow ? 1 : (m.pos === "QB" ? 0.15 : 0.32)) * (focus === "reps" ? 1.12 : 1);
    st.g = 1; st.gs = startNow ? 1 : 0;
    const qbR = startNow && m.pos === "QB" ? r : (S.R[m.team].filter((p) => p.s === "QB").sort((a, b) => b.r - a.r)[0] || { r: 75 }).r;
    const fg = pois(1.5);
    const tds = clamp(Math.round((pts - 3 * fg) / 7), 0, Math.floor(pts / 6));
    const passShare = clamp(0.53 + (qbR - 82) / 220, 0.38, 0.68);   // 2025: TD leader 46, #10 ~26, average starter ~22
    const passTd = binom(tds, passShare), rushTd = tds - passTd;
    const passYds = clamp(180 + (qbR - 80) * 2.5 + pts * 1.3 + gauss() * 50, 70, 480);   // 2025: leader 4,707, #10 ~3,700
    const rushYds = clamp(88 + pts * 1.0 + gauss() * 36, 15, 330);
    if (m.pos === "QB") {
      if (!startNow) { st.py = Math.round(rnd(0, 40)); st.att = Math.round(st.py / 7); st.cmp = Math.round(st.att * 0.6); return { st, played: true }; }
      const py = Math.round(passYds * (ar === "gun" ? 1.08 : ar === "dual" ? 0.92 : 1));
      st.py = py; st.att = Math.round(py / rnd(6.6, 7.8)); st.cmp = Math.round(st.att * clamp(0.6 + (r - 75) * 0.004 + (ar === "pocket" ? 0.03 : 0), 0.5, 0.78));
      st.ptd = passTd + (ar === "gun" && Math.random() < 0.12 ? 1 : 0);
      st.int = pois(clamp(0.6 - (r - 80) * 0.013 + (ar === "gun" ? 0.2 : ar === "pocket" ? -0.1 : 0), 0.35, 1.5));   // starters throw ~8-12
      const mob = m.skills ? (m.skills[3] - 85) * 0.04 : 0;            // your Mobility skill
      const carMean = { dual: 6.0, gun: 4.0, pocket: 2.8 }[ar] + (r - 88) * 0.03 + mob;
      st.car = clamp(Math.round(carMean + gauss() * 2), 0, 15);
      const ypc = clamp({ dual: 5.0, gun: 4.7, pocket: 4.0 }[ar] + gauss() * 2.2, -1.5, 13);
      st.ry = Math.round(st.car * ypc + (ar === "dual" && Math.random() < 0.05 ? rnd(15, 40) : 0));
      st.rtd = binom(rushTd, { dual: 0.32, gun: 0.14, pocket: 0.07 }[ar]);
    } else if (m.pos === "RB") {
      // carries first (a starter gets ~12-22, rarely 25+), then yards per carry
      const share = startNow ? 0.55 : 0.22;
      // 2025: leader ~1,800 yds, about 15-20 backs over 1,000. A league-average starter (86) gets ~16 carries a game.
      const carMean = startNow ? 15 + (r - 86) * 0.45 + (pts - 22) * 0.15 : 5;
      st.car = clamp(Math.round(carMean + gauss() * 3.5), startNow ? 7 : 1, startNow ? 30 : 12);
      const ypc = clamp(4.35 + (r - 86) * 0.04 + (ar === "speed" ? 0.3 : 0) + gauss() * 1.1, 1.5, 8.5);
      st.ry = Math.round(st.car * ypc + (Math.random() < 0.04 + Math.max(0, r - 86) * 0.003 ? rnd(15, 45) : 0));
      st.rtd = binom(rushTd, share * 0.88 * (ar === "power" ? 1.2 : 1));
      st.rec = pois((startNow ? 2.8 : 1.2) * (ar === "receiving" ? 1.8 : 1));
      st.rcy = Math.round(st.rec * rnd(5, 10));
      st.rctd = binom(passTd, ar === "receiving" ? 0.12 : 0.06);
    } else if (m.pos === "WR" || m.pos === "TE") {
      const base = clamp((m.pos === "WR" ? 0.12 : 0.09) + (r - 70) * (m.pos === "WR" ? 0.0105 : 0.008), 0.08, hero ? 0.4 : 0.37)   // 2025: leader ~1,800 yds, #10 ~1,100, ~20 guys over 1,000 - (m.pos === "WR" && !hero ? Math.min(2, rl.rank) * 0.025 : 0);
      const share = (startNow ? base : 0.05) * rnd(0.55, 1.45) * (focus === "reps" ? 1.1 : 1) * (m.pos === "TE" && ar === "block" ? 0.7 : 1);
      st.rcy = Math.round(passYds * share * (m.pos === "WR" ? 1.09 : 1));
      st.rec = st.rcy > 0 ? Math.max(1, Math.round(st.rcy / clamp(13.6 + gauss() * 2.5 + (ar === "deep" ? 2.5 : ar === "route" ? -1.2 : 0) - (m.pos === "TE" ? 1.8 : 0), 6, 24))) : 0;
      st.rctd = binom(passTd, Math.min(0.5, share * (ar === "red" ? 1.2 : 0.8)));
    } else {
      const d = { EDGE: [0.39, 0.03, 2.6], IDL: [0.24, 0.02, 2.3], LB: [0.18, 0.01, 8.4], CB: [0, 0, 4.0], S: [0.06, 0, 5.4] }[m.pos];
      const sm = (ar === "speed" || ar === "pass" || ar === "rush" ? 1.15 : ar === "nose" || ar === "tackle" || ar === "box" ? 0.7 : 1);
      st.sk = pois(clamp((d[0] + (r - 80) * d[1]) * sm * u - oppPts * 0.002, 0, 1.6));
      st.tk = pois(clamp((d[2] + (r - 80) * 0.04) * u * (ar === "tackle" || ar === "box" || ar === "physical" || ar === "nose" ? 1.12 : 1), 0.3, 11));
      const pi = { EDGE: 0.004, IDL: 0.003, LB: 0.045, CB: 0.095, S: 0.085 }[m.pos];
      st.dint = pois(clamp((pi + (r - 80) * pi * 0.06) * u * (ar === "ballhawk" || ar === "cover" ? 1.45 : 1), 0, 0.5));
      st.pd = st.dint + pois({ EDGE: 0.1, IDL: 0.1, LB: 0.28, CB: 0.5, S: 0.34 }[m.pos] * u * (ar === "lockdown" ? 1.5 : 1));
      st.ff = Math.random() < 0.04 * u ? 1 : 0;
      if (st.sk > st.tk) st.tk = st.sk;
    }
    if (hero) { skillShape(st); sideStats(st); abilityBoost(st); }
    if ((m.pos === "WR" || m.pos === "TE") && st.rec > 0) {
      const floor = m.pos === "WR" ? 9.5 : 8.5;
      if (st.rcy / st.rec < floor) st.rec = Math.max(1, Math.round(st.rcy / floor));
      st.rec = Math.min(st.rec, 17);
    }
    return { st, played: true };
  }
  function abilityBoost(st) {
    const off = POS[S.me.pos].off, q = S.me.pos === "QB";
    if (hasAb("bigplay")) { if (off) { st.py = Math.round(st.py * 1.12); st.ry = Math.round(st.ry * 1.12); st.rcy = Math.round(st.rcy * 1.12); } else if (Math.random() < 0.13) { st.dint++; st.pd++; } }
    if (hasAb("volume")) { if (off) { st.rec = Math.round(st.rec * 1.08); st.car = Math.min(30, st.car + ri(1, 3)); st.rcy = Math.round(st.rcy * 1.06); st.ry = Math.round(st.ry * 1.06); st.att = Math.round(st.att * 1.06); st.py = Math.round(st.py * 1.05); } else { st.tk += Math.random() < 0.55 ? 1 : 0; if (Math.random() < 0.12) st.sk++; } }
    if (hasAb("td") && Math.random() < 0.09) { if (q) st.ptd++; else if (S.me.pos === "RB") st.rtd++; else if (off) st.rctd++; else { st.ff++; if (Math.random() < 0.4) st.sk++; } }
    // position abilities
    if (hasAb("passyds")) { st.py = Math.round(st.py * 1.1); st.att = Math.round(st.att * 1.03); }
    if (hasAb("scramble")) { const add = ri(1, 2); st.car += add; st.ry = Math.round(st.ry * 1.4 + add * 4); if (Math.random() < 0.05) st.rtd++; }
    if (hasAb("passtd") && Math.random() < 0.14) st.ptd++;
    if (hasAb("secure")) st.int = [...Array(st.int)].filter(() => Math.random() > 0.35).length;
    if (hasAb("rushyds")) st.ry = Math.round(st.ry * 1.12 + (Math.random() < 0.06 ? rnd(15, 40) : 0));
    if (hasAb("carries")) { const add = ri(2, 3); st.car = Math.min(30, st.car + add); st.ry += Math.round(add * rnd(3.5, 4.8)); }
    if (hasAb("rushtd") && Math.random() < 0.13) st.rtd++;
    if (hasAb("catchback")) { st.rec = Math.round(st.rec * 1.5 + (Math.random() < 0.5 ? 1 : 0)); st.rcy = Math.round(st.rcy * 1.5 + 4); }
    if (hasAb("recyds")) st.rcy = Math.round(st.rcy * 1.12);
    if (hasAb("catches")) { st.rec = Math.round(st.rec * 1.08); st.rcy = Math.round(st.rcy * 1.07); }
    if (hasAb("alpha")) { st.rec = Math.round(st.rec * 1.05); st.rcy = Math.round(st.rcy * 1.06); }
    if (hasAb("rectd") && Math.random() < 0.12) st.rctd++;
    if (hasAb("sack") && Math.random() < 0.15) { st.sk++; st.tk++; }
    if (hasAb("tackle")) st.tk += Math.random() < 0.6 ? 1 : 0;
    if (hasAb("ff") && Math.random() < 0.1) { st.ff++; if (Math.random() < 0.35) { st.sk++; st.tk++; } }
    if (hasAb("int") && Math.random() < 0.1) { st.dint++; st.pd++; }
    if (hasAb("pd")) st.pd += Math.random() < 0.45 ? 1 : 0;
    if (hasAb("press")) { st.pd += Math.random() < 0.3 ? 1 : 0; st.tk += Math.random() < 0.4 ? 1 : 0; }
    // 90 player abilities
    if (hasAb("p_qb")) { st.py = Math.round(st.py * 1.08); st.int = [...Array(st.int)].filter(() => Math.random() > 0.25).length; }
    if (hasAb("p_rb")) { st.ry = Math.round(st.ry * 1.1); if (Math.random() < 0.5) { st.rec++; st.rcy += ri(4, 12); } }
    if (hasAb("p_front")) { st.tk += 1; if (Math.random() < 0.12) { st.sk++; st.tk++; } }
    if (hasAb("p_lb")) { st.tk += 1; st.pd += Math.random() < 0.3 ? 1 : 0; }
    if (hasAb("p_db")) { st.pd += Math.random() < 0.5 ? 1 : 0; if (Math.random() < 0.07) { st.dint++; st.pd++; } }
    if (hasAb("p_s")) { if (Math.random() < 0.08) { st.dint++; st.pd++; } st.tk += Math.random() < 0.5 ? 1 : 0; }
    // 95 superstar abilities: straight stat boosts (they work even when you're already at the top)
    if (hasAb("x_passyds")) { st.py = Math.round(st.py * 1.15); st.att = Math.round(st.att * 1.05); st.cmp = Math.round(st.cmp * 1.06); }
    if (hasAb("x_passtd") && Math.random() < 0.3) st.ptd++;
    if (hasAb("x_bell")) { st.car = Math.min(32, st.car + 3); st.ry = Math.round(st.ry * 1.1 + 12); }
    if (hasAb("x_homerun") && Math.random() < 0.12) { st.ry += ri(45, 80); st.rtd++; st.car++; }
    if (hasAb("x_rec")) { st.rec = Math.round(st.rec * 1.08); st.rcy = Math.round(st.rcy * 1.1); }
    if (hasAb("x_rectd") && Math.random() < 0.25) { st.rctd++; st.rec++; st.rcy += ri(5, 25); }
    if (hasAb("x_sack") && Math.random() < 0.28) { st.sk++; st.tk++; }
    if (hasAb("x_wreck")) { st.tk += 1; if (Math.random() < 0.15) { st.sk++; st.tk++; } if (Math.random() < 0.08) st.ff++; if (S.me.pos === "LB" && Math.random() < 0.06) { st.dint++; st.pd++; } }
    if (hasAb("x_tackle")) st.tk += 2;
    if (hasAb("x_cover")) { st.pd += 1; if (Math.random() < 0.08) { st.dint++; st.pd++; } }
    if (hasAb("x_int") && Math.random() < 0.2) { st.dint++; st.pd++; }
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
      const pay = marketPay(m.rating, m.pos, m.age) * 0.93 * payMul(), yrs = m.age < 28 ? 4 : m.age < 31 ? 3 : 2;
      S.ev = { t: "Contract extension", q: `The ${short(m.team)} offer a ${yrs}-year extension at ${money(pay)} a year. Sign now or bet on yourself and hit the open market?`, ext: [pay, yrs] };
      return;
    }
    // (random off-field pop-ups removed: the story chapters carry the drama now)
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
  // You earn skill points (big games, wins, awards, records, story choices) and spend them on your skills.
  // Your rating is the average of your 4 skills. Abilities unlock at 80, 85, 90 and 95.
  const xpNeed = () => 15;
  // difficulty: how many skill points you earn, and how tough the games are for you and your team
  const DIFF = {
    rookie: { n: "Rookie", e: "🟢", sp: 1.5, r: 3, team: 1, d: "More skill points. You and your team play better." },
    pro: { n: "Pro", e: "🟡", sp: 1, r: 0, team: 0, d: "The normal game." },
    allpro: { n: "All-Pro", e: "🟠", sp: 0.75, r: -2, team: -1, d: "Fewer skill points. Tougher games." },
    legend: { n: "Legend", e: "🔴", sp: 0.6, r: -4, team: -2, d: "Few skill points. Every game is a fight." }
  };
  const dif = () => DIFF[(S && S.diff) || "pro"] || DIFF.pro;
  // skill points go through here so difficulty can scale them (leftover fractions carry over)
  function addSP(n) {
    const m = S.me;
    m.spF = (m.spF || 0) + n * 2 * dif().sp * (heroT(3) ? 0.8 : 1);      // x2: there are 8 skills to spend on. Hometown Legend costs skill points
    const w = Math.floor(m.spF + 1e-9);
    m.spF -= w; m.sp = (m.sp || 0) + w;
    return w;
  }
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

  // Speed and Acceleration show first, then the rest by how much they matter at your position
  const SK_ORDER = { QB: [3, 7, 1, 0, 2, 5, 4, 6], RB: [0, 5, 2, 4, 1, 6, 3, 7], WR: [0, 4, 2, 1, 3, 5, 7, 6], TE: [4, 7, 0, 1, 2, 5, 3, 6],
    EDGE: [0, 4, 2, 1, 5, 3, 6, 7], IDL: [7, 3, 0, 1, 2, 5, 4, 6], LB: [3, 4, 0, 5, 1, 7, 2, 6], CB: [0, 4, 1, 5, 2, 3, 6, 7], S: [0, 7, 4, 6, 2, 3, 1, 5] };
  // [speed slot, acceleration slot, speed max, acceleration max, speed and acceleration vs your overall at the start]
  // corners and receivers are the fastest; backs and pass rushers are quicker than they are fast; big men top out lower
  const SPD = { QB: [3, 7, 88, 90, -5, -3], RB: [0, 5, 97, 99, 2, 5], WR: [0, 4, 99, 97, 5, 2], TE: [4, 7, 90, 88, -2, -3], EDGE: [0, 4, 92, 95, 0, 3],
    IDL: [7, 3, 80, 90, -8, 1], LB: [3, 4, 91, 93, 0, 1], CB: [0, 4, 99, 98, 5, 3], S: [0, 7, 96, 94, 2, 0] };
  function spdCaps(pos, cap) { const z = SPD[pos]; if (z) { cap[z[0]] = z[2]; cap[z[1]] = z[3]; } return cap; }
  const ABIL = {
    bigplay: [["Home Run Hitter", "+12% yards on every play"], ["Ballhawk", "More interceptions"]],
    volume: [["Go-To Guy", "More touches every game"], ["Relentless", "More tackles and sacks"]],
    td: [["Red Zone Threat", "More touchdowns"], ["Strip Specialist", "More forced fumbles and sacks"]],
    iron: [["Iron Man", "60% fewer injuries"]], clutch: [["Clutch", "Play better in close games"]],
    leader: [["Team Captain", "Your whole team plays better"]], stage: [["Big Stage", "Play your best in the playoffs and vs your rival"]],
    unstoppable: [["Unstoppable", "+3 to your rating in every game"]]
  };
  // every position has its own abilities: two choices at 80, 85, 90 and 95. [id, name, what it does, effect]
  const SHARED = { iron: ["Iron Man", "60% fewer injuries", "iron"], clutch: ["Clutch", "Play better in close games (+4 when it's within a score)", "clutch"],
    captain: ["Team Captain", "Your whole team plays better", "leader"], stage: ["Big Stage", "Play your best in the playoffs and vs your rival (+5)", "stage"],
    unstoppable: ["Unstoppable", "+3 to your rating in every game", "unstoppable"] };
  const POS_ABIL = {
    QB: [[80, [["qb_deep", "Deep Ball", "+10% passing yards", "passyds"], ["qb_scramble", "Scrambler", "More runs and +40% rushing yards", "scramble"]]],
      [85, [["qb_redzone", "Red Zone Maestro", "More touchdown passes", "passtd"], ["qb_secure", "Ball Security", "35% fewer interceptions", "secure"]]],
      [90, [["qb_pocket", "Pocket Presence", "+8% passing yards and 25% fewer interceptions", "p_qb"], ["qb_general", "Field General", "Your whole offense plays better", "leader"]]], [95, [["qb_air", "Air Raid", "+15% passing yards every game", "x_passyds"], ["qb_tdm", "Touchdown Machine", "A good chance at an extra TD pass every game", "x_passtd"]]]],
    RB: [[80, [["rb_break", "Breakaway Speed", "+12% rushing yards and more long runs", "rushyds"], ["rb_work", "Workhorse", "2-3 more carries a game", "carries"]]],
      [85, [["rb_goal", "Goal Line Back", "More rushing touchdowns", "rushtd"], ["rb_hands", "Pass Catcher", "+50% catches and receiving yards", "catchback"]]],
      [90, [["rb_elusive", "Elusive", "+10% rushing yards and a catch more every other game", "p_rb"], ["rb_captain", "Team Captain", "Your whole offense plays better", "leader"]]], [95, [["rb_bell", "Bell Cow", "3 more carries and +10% rushing yards every game", "x_bell"], ["rb_hr", "Home Run Hitter", "A shot at a long touchdown run every game", "x_homerun"]]]],
    WR: [[80, [["wr_deep", "Deep Threat", "+12% receiving yards", "recyds"], ["wr_route", "Route Technician", "+15% catches", "catches"]]],
      [85, [["wr_contest", "Contested Catch", "More touchdown catches", "rectd"], "iron"]],
      [90, [["wr_alpha", "Alpha Receiver", "More targets: +8% catches and yards", "alpha"], ["wr_captain", "Team Captain", "Your whole offense plays better", "leader"]]], [95, [["wr_hog", "Target Hog", "+15% catches and receiving yards every game", "x_rec"], ["wr_jump", "Jump Ball King", "A good chance at an extra TD catch every game", "x_rectd"]]]],
    TE: [[80, [["te_seam", "Seam Stretcher", "+12% receiving yards", "recyds"], ["te_valve", "Safety Valve", "+15% catches", "catches"]]],
      [85, [["te_redzone", "Red Zone Target", "More touchdown catches", "rectd"], "iron"]],
      [90, [["te_mismatch", "Mismatch Nightmare", "More targets: +8% catches and yards", "alpha"], ["te_captain", "Team Captain", "Your whole offense plays better", "leader"]]], [95, [["te_hog", "Target Hog", "+15% catches and receiving yards every game", "x_rec"], ["te_jump", "End Zone Magnet", "A good chance at an extra TD catch every game", "x_rectd"]]]],
    EDGE: [[80, [["ed_speed", "Speed Rush", "More sacks", "sack"], ["ed_edge", "Edge Setter", "More tackles", "tackle"]]],
      [85, [["ed_strip", "Strip Sack", "More forced fumbles", "ff"], "iron"]],
      [90, [["ed_motor", "Relentless Motor", "+1 tackle a game and more sacks", "p_front"], ["ed_captain", "Team Captain", "Your whole defense plays better", "leader"]]], [95, [["ed_master", "Sack Master", "A good chance at an extra sack every game", "x_sack"], ["ed_wreck", "Game Wrecker", "More tackles, sacks and forced fumbles every game", "x_wreck"]]]],
    IDL: [[80, [["dl_push", "Interior Pressure", "More sacks", "sack"], ["dl_stuff", "Run Stuffer", "More tackles", "tackle"]]],
      [85, [["dl_strip", "Strip Specialist", "More forced fumbles", "ff"], "iron"]],
      [90, [["dl_motor", "Relentless Motor", "+1 tackle a game and more sacks", "p_front"], ["dl_captain", "Team Captain", "Your whole defense plays better", "leader"]]], [95, [["dl_master", "Sack Master", "A good chance at an extra sack every game", "x_sack"], ["dl_wreck", "Game Wrecker", "More tackles, sacks and forced fumbles every game", "x_wreck"]]]],
    LB: [[80, [["lb_tackle", "Tackling Machine", "More tackles", "tackle"], ["lb_blitz", "Blitz Master", "More sacks", "sack"]]],
      [85, [["lb_cover", "Coverage Linebacker", "More interceptions and pass breakups", "int"], "iron"]],
      [90, [["lb_instinct", "Instincts", "+1 tackle a game and more pass breakups", "p_lb"], ["lb_mike", "Green Dot", "Your whole defense plays better", "leader"]]], [95, [["lb_s2s", "Sideline to Sideline", "2 more tackles every game", "x_tackle"], ["lb_play", "Playmaker", "More sacks, interceptions and forced fumbles", "x_wreck"]]]],
    CB: [[80, [["cb_shut", "Shutdown Corner", "More pass breakups", "pd"], ["cb_hawk", "Ballhawk", "More interceptions", "int"]]],
      [85, [["cb_press", "Press Man", "More tackles and pass breakups", "press"], "iron"]],
      [90, [["cb_mirror", "Mirror Technique", "More pass breakups and interceptions", "p_db"], ["cb_captain", "Team Captain", "Your whole defense plays better", "leader"]]], [95, [["cb_lock", "Lockdown", "More pass breakups and interceptions every game", "x_cover"], ["cb_magnet", "Ball Magnet", "A good chance at an extra interception every game", "x_int"]]]],
    S: [[80, [["s_center", "Center Fielder", "More interceptions", "int"], ["s_enforce", "Enforcer", "More tackles", "tackle"]]],
      [85, [["s_robber", "Robber", "More pass breakups", "pd"], "iron"]],
      [90, [["s_range", "Range", "More interceptions and +1 tackle every other game", "p_s"], ["s_general", "Quarterback of the Defense", "Your whole defense plays better", "leader"]]], [95, [["s_magnet", "Ball Magnet", "A good chance at an extra interception every game", "x_int"], ["s_hammer", "Hammer", "2 more tackles every game", "x_tackle"]]]]
  };
  const ABILS = {};
  for (const id in SHARED) ABILS[id] = { n: SHARED[id][0], d: SHARED[id][1], fx: SHARED[id][2] };
  for (const p in POS_ABIL) for (const [, opts] of POS_ABIL[p]) for (const o of opts) if (Array.isArray(o)) ABILS[o[0]] = { n: o[1], d: o[2], fx: o[3] };
  const milestones = () => (POS_ABIL[S.me.pos] || POS_ABIL.WR).map(([t, opts]) => [t, opts.map((o) => (Array.isArray(o) ? o[0] : o))]);
  // older careers picked from the first, shared list; those still show and still work
  const abilName = (id) => (ABILS[id] ? [ABILS[id].n, ABILS[id].d] : ABIL[id] ? (ABIL[id].length > 1 && !POS[S.me.pos].off ? ABIL[id][1] : ABIL[id][0]) : [id, ""]);
  const hasAb = (fx) => !!(S.me.abil && Object.values(S.me.abil).some((id) => id === fx || (ABILS[id] && ABILS[id].fx === fx)));
  const skillCost = (v) => (v < 80 ? 1 : v < 88 ? 2 : v < 94 ? 3 : 4);
  // your style decides your best skills (best first), and your forty time moves your speed skill
  const STYLE_SKILLS = {
    QB: { pocket: [1, 5, 2, 4, 0, 7, 6, 3], dual: [3, 6, 1, 2, 0, 4, 7, 5], gun: [0, 4, 2, 1, 7, 6, 5, 3] },
    RB: { power: [1, 6, 4, 2, 0, 7, 5, 3], speed: [0, 5, 2, 4, 1, 3, 6, 7], receiving: [3, 2, 5, 0, 4, 6, 7, 1] },
    WR: { deep: [0, 4, 1, 6, 3, 2, 7, 5], route: [2, 1, 3, 4, 7, 5, 0, 6], red: [1, 5, 6, 3, 2, 0, 7, 4] },
    TE: { receiving: [0, 1, 5, 4, 6, 7, 3, 2], block: [2, 3, 0, 5, 1, 7, 6, 4], hybrid: [0, 2, 1, 3, 5, 4, 6, 7] },
    EDGE: { speed: [0, 4, 2, 6, 3, 1, 5, 7], power: [1, 7, 2, 5, 3, 0, 6, 4], stand: [0, 2, 6, 3, 4, 5, 1, 7] },
    IDL: { pass: [1, 3, 0, 5, 4, 7, 6, 2], nose: [2, 4, 0, 5, 6, 1, 3, 7], hybrid: [0, 1, 2, 5, 3, 4, 6, 7] },
    LB: { tackle: [0, 4, 5, 3, 6, 7, 1, 2], rush: [2, 3, 7, 0, 6, 4, 5, 1], cover: [1, 3, 5, 0, 4, 6, 2, 7] },
    CB: { ballhawk: [2, 1, 5, 0, 7, 4, 6, 3], lockdown: [1, 3, 0, 4, 5, 2, 7, 6], physical: [3, 1, 6, 0, 2, 4, 5, 7] },
    S: { ballhawk: [2, 1, 4, 0, 6, 7, 3, 5], box: [3, 5, 0, 7, 1, 6, 2, 4], hybrid: [1, 3, 2, 0, 4, 6, 7, 5] }
  };
  // your style also sets each skill's ceiling and how much it counts toward your overall.
  // Best skill first: it can reach 99 and counts most. The last one tops out lower and counts least.
  // A skill at its ceiling counts as a 99, so a pocket passer can be a 99 overall without being a runner.
  // 8 skills per build. Skill points count double what they used to, so you climb at the same pace.
  const ARCH_CAP = [99, 99, 97, 94, 92, 88, 85, 80], ARCH_W = [0.2, 0.17, 0.15, 0.13, 0.11, 0.09, 0.08, 0.07];
  const ARCH_CAP_X = { QB: { dual: [99, 99, 97, 94, 92, 88, 86, 84] }, TE: { block: [99, 99, 96, 92, 90, 86, 82, 78] } };
  const OFF8 = [7, 4, 2, 0, -2, -4, -7, -10];
  function skillPlan(m) {
    const order = (STYLE_SKILLS[m.pos] || {})[m.arch] || [0, 1, 2, 3, 4, 5, 6, 7], caps = ((ARCH_CAP_X[m.pos] || {})[m.arch]) || ARCH_CAP;
    const cap = Array(8).fill(99), w = Array(8).fill(0.125);
    order.forEach((sk, i) => { cap[sk] = caps[i]; w[sk] = ARCH_W[i]; });
    spdCaps(m.pos, cap);
    return { cap, w, order };
  }
  const skillCap = (m, i) => skillPlan(m).cap[i];
  function ovrOf(sk, m) {
    const P = m && m.arch ? skillPlan(m) : { cap: Array(8).fill(99), w: Array(8).fill(0.125) };
    return clamp(Math.round(sk.reduce((a, v, i) => a + P.w[i] * Math.min(99, v * 99 / P.cap[i]), 0)), 40, 99);
  }
  // how much each skill moves your stats (per point above or below your overall): [stat, change per point]
  const SKILL_FX = {
    QB: [[["py", 0.006], ["ptd", 0.006]], [["cmp", 0.005], ["int", -0.025]], [["int", -0.018], ["ptd", 0.012]], [["ry", 0.012]], [["py", 0.006]], [["int", -0.015], ["cmp", 0.003]], [["ry", 0.006], ["py", 0.002]], [["ry", 0.006]]],
    RB: [[["ry", 0.008]], [["rtd", 0.025]], [["ry", 0.006]], [["rec", 0.035], ["rcy", 0.035]], [["ry", 0.006]], [["ry", 0.005]], [], []],
    WR: [[["rcy", 0.009]], [["rec", 0.012]], [["rec", 0.009], ["rcy", 0.006]], [["rcy", 0.005], ["rctd", 0.018]], [["rcy", 0.006]], [["rctd", 0.012], ["rec", 0.003]], [["rctd", 0.012]], [["rcy", 0.007]]],
    TE: [[["rec", 0.012]], [["rcy", 0.009]], [], [["rctd", 0.022]], [["rcy", 0.006]], [["rec", 0.005], ["rctd", 0.01]], [["rcy", 0.006]], [["rctd", 0.012]]],
    EDGE: [[["sk", 0.022]], [["sk", 0.01], ["tk", 0.008]], [["sk", 0.022]], [["tk", 0.016]], [["sk", 0.015]], [["tk", 0.012]], [["tk", 0.01]], [["sk", 0.008], ["tk", 0.006]]],
    IDL: [[["tk", 0.01], ["sk", 0.01]], [["sk", 0.022]], [["tk", 0.02]], [["sk", 0.016]], [["tk", 0.01]], [["tk", 0.01], ["sk", 0.008]], [["tk", 0.012]], [["tk", 0.008]]],
    LB: [[["tk", 0.016]], [["dint", 0.03], ["pd", 0.02]], [["sk", 0.03]], [["tk", 0.008]], [["tk", 0.012]], [["dint", 0.02], ["pd", 0.012]], [["tk", 0.006]], [["tk", 0.008]]],
    CB: [[["pd", 0.01]], [["pd", 0.022]], [["dint", 0.035]], [["tk", 0.02], ["pd", 0.008]], [["pd", 0.008]], [["dint", 0.02], ["pd", 0.01]], [["tk", 0.015]], [["dint", 0.015]]],
    S: [[["tk", 0.006], ["dint", 0.01]], [["pd", 0.022]], [["dint", 0.035]], [["tk", 0.016]], [["dint", 0.02], ["pd", 0.01]], [["tk", 0.008]], [["pd", 0.012]], [["tk", 0.01]]]
  };
  function skillShape(st) {
    const m = S.me, fx = SKILL_FX[m.pos];
    if (!fx || !m.skills) return;
    const mult = {};
    fx.forEach((list, i) => list.forEach(([k, per]) => { mult[k] = (mult[k] || 1) + per * (m.skills[i] - m.rating); }));
    for (const k in mult) {
      const x = (st[k] || 0) * clamp(mult[k], 0.6, 1.6);
      st[k] = k === "sk" ? Math.round(x * 2) / 2 : Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);
    }
    if (st.cmp > st.att) st.cmp = st.att;
  }
  const SPEED_SKILL = { QB: 3, RB: 0, WR: 0, TE: 4, EDGE: 0, IDL: 7, LB: 3, CB: 0, S: 0 };
  const FORTY = { QB: 4.75, RB: 4.48, WR: 4.45, TE: 4.65, EDGE: 4.62, IDL: 4.95, LB: 4.6, CB: 4.42, S: 4.5 };
  function initSkills(m) {
    const { order, cap } = skillPlan(m), off = OFF8.slice(), target = m.rating;
    if (Math.random() < 0.4) [off[1], off[2]] = [off[2], off[1]];             // a little variety, your best skill stays your best
    if (Math.random() < 0.4) [off[4], off[5]] = [off[5], off[4]];
    m.skills = Array(8).fill(0);
    order.forEach((sk, i) => { m.skills[sk] = clamp(m.rating + off[i], 40, cap[sk]); });
    const z = SPD[m.pos]; if (z) { m.skills[z[0]] = clamp(m.skills[z[0]] + z[4], 40, cap[z[0]]); m.skills[z[1]] = clamp(m.skills[z[1]] + z[5], 40, cap[z[1]]); }
    const sp = SPEED_SKILL[m.pos];
    if (m.forty && sp != null) {                       // fast forty: more speed, a bit less elsewhere (your overall stays where the draft put you)
      const adj = Math.round((FORTY[m.pos] - m.forty) * 40), give = adj / 3;
      m.skills = m.skills.map((v, i) => clamp(i === sp ? v + adj : Math.round(v - give), 40, cap[i]));
    }
    // keep your overall where the draft put you
    for (let k = 0; k < 6; k++) {
      const d = target - ovrOf(m.skills, m);
      if (!d) break;
      m.skills = m.skills.map((v, i) => clamp(v + d, 40, cap[i]));
    }
    m.sp = m.sp || 0; m.abil = m.abil || {}; m.styleFix = true; m.ovr2 = true;
    m.rating = ovrOf(m.skills, m);
  }
  // careers from before 8 skills: add the four new ones around your overall, and keep your overall the same
  function grow8(m) {
    if (!m || !m.skills || m.skills.length >= 8) return;
    const { order, cap } = skillPlan(m), target = m.rating;
    for (let i = 4; i < 8; i++) m.skills[i] = clamp(target + OFF8[order.indexOf(i)], 40, cap[i]);
    for (let k = 0; k < 8; k++) {
      const d = target - ovrOf(m.skills, m);
      if (!d) break;
      m.skills = m.skills.map((v, i) => (i < 4 ? v : clamp(v + Math.sign(d) * Math.max(1, Math.abs(d)), 40, cap[i])));
    }
    m.rating = ovrOf(m.skills, m);
  }
  // older careers: rate them with the style-based overall
  function fixOvr(m) { if (m && m.skills && m.arch && !m.ovr2) { m.ovr2 = true; m.rating = ovrOf(m.skills, m); } }
  // speed and acceleration now top out by position
  function fixSpd(m) { if (!m || !m.skills || m.spd1 || !m.arch) return; m.spd1 = true; const P = skillPlan(m); m.skills = m.skills.map((v, i) => Math.min(v, P.cap[i])); m.rating = ovrOf(m.skills, m); }
  // old saves: make sure the skill your style is built on is your best one (same overall)
  function fixStyle(m) {
    if (!m.skills || m.styleFix) return;
    m.styleFix = true;
    const top = ((STYLE_SKILLS[m.pos] || {})[m.arch] || [])[0];
    if (top == null) return;
    const hi = m.skills.indexOf(Math.max(...m.skills));
    if (hi !== top) [m.skills[hi], m.skills[top]] = [m.skills[top], m.skills[hi]];
  }

  // how good your body lets you be at your age. The ceiling starts dropping at 32 (36 for QBs), and careers end at 40 (44 for QBs)
  const AGE_DROP = [2, 4, 6, 9, 12, 15, 19, 23, 27, 31, 35];
  const peakAge = (m) => (m.pos === "QB" ? 35 : 31);
  const maxAge = (m) => (m.pos === "QB" ? 44 : 40);
  function ageCap(m) { const a = m.age - peakAge(m); return a <= 0 ? 99 : 99 - AGE_DROP[Math.min(a - 1, AGE_DROP.length - 1)]; }
  function capAge(m) {
    const c = ageCap(m);
    for (let k = 0; k < 400 && ovrOf(m.skills, m) > c; k++) { const hi = m.skills.indexOf(Math.max(...m.skills)); m.skills[hi]--; }
    m.rating = ovrOf(m.skills, m);
  }
  const pendingAbility = () => milestones().find(([t]) => S.me.rating >= t && !S.me.abil[t]);
  function upgrade(i) {
    const m = S.me, c = skillCost(m.skills[i]);
    if (m.sp < c || m.skills[i] >= skillCap(m, i)) return;
    m.skills[i]++;
    if (ovrOf(m.skills, m) > ageCap(m)) { m.skills[i]--; ui.msg = `At ${m.age}, your body tops out at ${ageCap(m)} overall.`; save(); render(); return; }
    m.sp -= c; const before = m.rating; m.rating = ovrOf(m.skills, m);
    if (m.rating > before) ui.msg = `Rating up to ${m.rating}!${pendingAbility() ? " New ability unlocked below." : ""}`;
    save(); render();
  }
  // auto upgrade: spend every point where it raises your overall the most (cheap skills first, style skills count more)
  function autoUp() {
    const m = S.me, P = skillPlan(m), before = m.rating; let spent = 0;
    for (let k = 0; k < 500; k++) {
      let best = -1, val = 0;
      m.skills.forEach((v, i) => { const c = skillCost(v); if (v < P.cap[i] && c <= m.sp) { const g = (P.w[i] * 99 / P.cap[i]) / c; if (g > val) { val = g; best = i; } } });
      if (best < 0) break;
      const c = skillCost(m.skills[best]); m.skills[best]++;
      if (ovrOf(m.skills, m) > ageCap(m)) { m.skills[best]--; break; }
      m.sp -= c; spent += c;
    }
    m.rating = ovrOf(m.skills, m);
    ui.msg = spent ? `Auto upgrade: ${spent} point${spent > 1 ? "s" : ""} spent${m.rating > before ? `, rating up to ${m.rating}!` : "."}${pendingAbility() ? " New ability unlocked below." : ""}` : "No skill points to spend.";
    save(); render();
  }
  function levelUp() {
    const m = S.me; let ups = 0;
    if (m.xp < 0) m.xp = 0;
    while (m.xp >= 24) { m.xp -= 24; ups += addSP(1); }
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
      if (!had) addSP(3);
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
    S.phase = "season"; S.lg = {};
    ledFresh();
    const L = led();
    if (L) { if (L.R[S.year]) S.R = JSON.parse(JSON.stringify(L.R[S.year])); else { L.R[S.year] = JSON.parse(JSON.stringify(S.R)); LEDDIRTY = true; } }
    if (S.rival && !S.rival.retired) S.rival.sea = blank();
    makeGoals();
    storySeasonStart();
  }
  const myGame = (wk) => S.sched.find((g) => g[0] === wk && (g[1] === S.me.team || g[2] === S.me.team));

  function playWeek(focus) {
    ledFresh();
    const m = S.me, wk = S.week, g = myGame(wk);
    ui.up = 0;
    // training
    focus = "none";
    m.xp += 2 + (mentorHere() ? 4 : 0);
    // a starter ahead of you gets hurt
    const rl0 = role();
    if (!rl0.start && S.fillIn === 0 && Math.random() < 0.035) {
      S.fillIn = ri(1, 4);
      const who = rl0.ahead[rl0.ahead.length - 1];
      ui.msg = `${who ? who.n : "The starter"} is hurt. You're starting for ${S.fillIn} week${S.fillIn > 1 ? "s" : ""}!`;
    }
    // every game this week
    for (const x of S.sched) if (x[0] === wk && x !== g) finishGame(x, playGame(x[1], x[2]));
    if (!g) { rivalWeek(wk); leagueWeek(wk); const healed = S.me.inj > 0; if (healed) S.me.inj--; S.last = { bye: true, wk, healed }; S.week++; if (S.fillIn > 0) S.fillIn--; afterWeek(); return; }
    const res = playGame(g[1], g[2]);
    finishGame(g, res);
    const rivLine = rivalWeek(wk);
    leagueWeek(wk);
    const home = g[2] === m.team, us = home ? res[1] : res[0], them = home ? res[0] : res[1], opp = home ? g[1] : g[2];
    let line = blank(), played = false, out = false;
    S.curOpp = opp;
    if (m.inj > 0) { out = true; m.inj--; }
    else {
      const rl = role();
      S.curHome = home;
      m.rating += S.rivBoost || 0;
      const r = myLine(us, them, focus, rl.start);
      m.rating -= S.rivBoost || 0; S.rivBoost = 0;
      line = r.st; played = r.played;
      if (S.revenge) { S.revenge = false; m.morale = clamp(m.morale + 2, 0, 100); }
      // injury
      if (played && Math.random() < (0.02 + (S.flags && S.flags.rushed > 0 ? 0.02 : 0) + Math.max(0, m.age - 33) * 0.004) * (hasAb("iron") ? 0.4 : 1)) {
        m.inj = pick([1, 1, 1, 2, 2, 3, 4, 6, 8]); m.injWhy = "Injured"; ui.msg = `Injury: you'll miss ${m.inj} week${m.inj > 1 ? "s" : ""}.`;
      } else if (played && villT(3) && Math.random() < 0.03) {
        m.inj = ri(1, 2); m.injWhy = "Suspended"; ui.msg = `😈 Suspended ${m.inj} game${m.inj > 1 ? "s" : ""} for a dirty play. That's the price of being Ruthless.`;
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
    if (S.rival && rivLine && (opp === S.rival.team)) S.last.riv = rivLine;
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
    checkGoals(false);
    if (S.flags && S.flags.rushed > 0 && S.last && !S.last.bye) S.flags.rushed--;
    if (S.week > 18) { startPlayoffs(); return; }
    storyAfterWeek();
    if (!curStory()) maybeEvent();
  }

  // ---------- playoffs ----------
  function seeds(conf) {
    const L = led(), k = L && `${S.year}${conf}`;
    if (k && L.seeds[k]) return L.seeds[k].slice();
    const out = seeds0(conf);
    if (k) { L.seeds[k] = out.slice(); LEDDIRTY = true; }
    return out;
  }
  function seeds0(conf) {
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
    if (S.po.seed) checkGoals(false);
    if (!S.po.seed) { S.po.out = "Missed the playoffs"; endSeason(); return; }
    S.phase = "playoffs";
    queueStory("playoffs");
  }
  const ROUNDS = ["Wild Card", "Divisional", "Conference Championship", "Super Bowl"];
  function playPlayoffRound(focus) {
    ledFresh();
    const po = S.po, m = S.me, myConf = DIV_OF[m.team].slice(0, 3);
    ui.up = 0;
    focus = "none"; m.xp += 2;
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
      if (po.round === 0 && po.alive[myConf].includes(m.team) && !mine) { if (m.inj > 0) m.inj--; po.round++; ui.msg = "First-round bye as the 1 seed!"; S.last = { bye: true }; save(); render(); return; }
    } else {
      const a = po.alive.AFC[0], h = po.alive.NFC[0];
      const r = playGame(a, h, true); mine = { a, h, r };
      po.champ = r[1] > r[0] ? h : a;
    }
    if (mine) {
      const home = mine.h === m.team, us = home ? mine.r[1] : mine.r[0], them = home ? mine.r[0] : mine.r[1], opp = home ? mine.a : mine.h;
      let line = blank(), played = false, hurt = false;
      if (m.inj > 0) { m.inj--; hurt = true; }
      else { S.curHome = home; m.rating += S.rivBoost || 0; const res = myLine(us, them, focus, role().start); m.rating -= S.rivBoost || 0; S.rivBoost = 0; line = res.st; played = res.played; }
      for (const k in line) m.poCar[k] += line[k];
      const gr = played ? gradeOf(line) : null;
      if (played) m.xp += Math.round(12 * Math.min(2.5, gr.x));
      S.last = { po: ROUNDS[po.round], opp, home, us, them, won: us > them, line, played, out: hurt, gr: gr && gr.g, fp: 0, recs: [] };
      S.log.push(S.last);
      levelUp();
      if (us < them) { po.out = `Lost in the ${ROUNDS[po.round]}`; endSeason(); return; }
      addSP(1);
      if (po.round === 3) { po.out = "Won the Super Bowl"; m.rings++; queueStory(`ring:${S.year}`); endSeason(); return; }
    }
    po.round++;
    save(); render();
  }

  // ---------- end of season ----------
  function awards() {
    const m = S.me, s = m.sea, out = [], rookie = m.yearsPro === 0;
    const scrim = s.ry + s.rcy, wins = S.rec[m.team][0];
    // QBs: rushing counts too (a rushing yard is worth 1.5 passing yards), so a Lamar Jackson season wins MVP
    const qbY = s.py + s.ry * 1.5, qbTD = s.ptd + s.rtd;
    let pb = false, ap = false;
    const T = {
      QB: [qbY >= 4000 && qbTD >= 28, (qbY >= 4600 && qbTD >= 34) || qbY >= 5200 || qbTD >= 42], RB: [scrim >= 1350, scrim >= 1750], WR: [s.rcy >= 1150, s.rcy >= 1500],
      TE: [s.rcy >= 850, s.rcy >= 1100], EDGE: [s.sk >= 10, s.sk >= 15], IDL: [s.sk >= 7.5, s.sk >= 11], LB: [s.tk >= 115 || s.sk >= 8, s.tk >= 145 || (s.tk >= 110 && s.sk >= 8)],
      CB: [s.dint >= 4 || s.pd >= 16, s.dint >= 6 || s.pd >= 22], S: [s.dint >= 4 || s.tk >= 100, s.dint >= 6]
    }[m.pos];
    pb = T[0] || (m.hype >= 70 && m.rating >= 85 && s.gs >= 12); ap = T[1];
    // MVP: a points race. Big numbers count most, winning counts too, and a record-breaking season on a decent team wins it.
    const R = NFL_REC.season, tds = s.rtd + s.rctd;
    let mvp = false;
    if (m.pos === "QB") {
      const score = (qbY - 4200) / 120 + (qbTD - 30) * 0.9 + (wins - 10) * 2 - Math.max(0, s.int - 10) * 0.5;
      mvp = (wins >= 9 && score >= 12) || (wins >= 8 && (s.py > R.py[0] || s.ptd > R.ptd[0] || qbTD >= 50 || qbY >= 6000));
    } else if (m.pos === "RB" || m.pos === "WR" || m.pos === "TE") {
      const big = (m.pos === "RB" && (scrim >= 2300 || (scrim >= 2000 && tds >= 20))) || (m.pos !== "RB" && s.rcy >= 1850 && s.rctd >= 14);
      const record = s.ry > R.ry[0] || s.rtd > R.rtd[0] || s.rcy > R.rcy[0] || s.rctd > R.rctd[0] || s.rec > R.rec[0];
      mvp = (big && wins >= 10) || (record && wins >= 8);
    } else {
      mvp = wins >= 10 && (s.sk > R.sk[0] || s.dint > R.dint[0]);          // Lawrence Taylor 1986 territory
    }
    if (mvp) { ap = pb = true; }
    if (ap) out.push("First-team All-Pro"); if (pb) out.push("Pro Bowl");
    if (mvp) out.push("MVP");
    if (POS[m.pos].off && ap && !mvp && (scrim >= 2000 || s.rcy >= 1650 || (m.pos === "TE" && s.rcy >= 1300) || (m.pos === "QB" && (qbY >= 5200 || qbTD >= 44)))) out.push("Offensive Player of the Year");
    if (!POS[m.pos].off && ap && (s.sk >= 17 || s.dint >= 8 || (s.tk >= 160))) out.push("Defensive Player of the Year");
    if (rookie && (pb || (POS[m.pos].off ? fantasy(s) >= 190 : defPts(s) >= 95))) out.push(POS[m.pos].off ? "Offensive Rookie of the Year" : "Defensive Rookie of the Year");
    return out;
  }
  function endSeason() {
    const m = S.me;
    const aw = awards();
    for (const a of aw) m.awards.push({ y: S.year, a });
    const AW_SP = { "First-team All-Pro": 5, "Pro Bowl": 3, MVP: 8, "Offensive Player of the Year": 5, "Defensive Player of the Year": 5, "Offensive Rookie of the Year": 4, "Defensive Rookie of the Year": 4 };
    const earned = aw.reduce((n, a) => n + (AW_SP[a] || 0), 0) + (S.po.out === "Won the Super Bowl" ? 5 : 0);
    try { window.BHG && BHG.countEvent(S.po.out === "Won the Super Bowl" ? "career-season-sb" : "career-season", "Career season finished"); } catch (e) { /* ignore */ }
    S.awSP = addSP(earned);
    const r = S.rec[m.team];
    m.seasons.push({ y: S.year, t: m.team, age: m.age, r: m.rating, st: Object.assign({}, m.sea), rec: `${r[0]}-${r[1]}`, res: S.po.out || (S.po.champ === m.team ? "Won the Super Bowl" : ""), aw });
    S.phase = "offseason";
    S.off = { aw, step: "review", before: m.rating };
    checkGoals(true); if (S.goals) S.off.goals = S.goals.list.filter((g) => g.done).length;
    const lp = Math.max(S.legP || 0, legPassed(hofScore()));
    S.off.leg = { from: S.legP || 0, to: lp }; S.legP = lp; S.legN = LEG_N;
    rivalSeasonEnd();
    if (S.flags.farewell && S.flags.farewellYear !== S.year) S.flags.farewellYear = S.year;
    storyOffseason();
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
    // keep the league as good as it is today: if a position's starters got worse overall (stars retired), the young guys develop to fill the gap
    for (const s in D.slots) {
      const k = 32 * D.slots[s];
      const avg = (list) => { const a = list.map((p) => p.r).sort((x, y) => y - x).slice(0, k); return a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); };
      const base = avg(D.players.filter((p) => p[2] === s).map((p) => ({ r: p[3] })));
      const all = TEAMS.flatMap((t) => S.R[t].filter((p) => p.s === s && !p.fict));
      for (let i = 0; i < 15 && avg(all) < base - 0.3; i++) for (const p of all) if (p.a <= 28 && p.r < 99) p.r++;
    }
  }
  // a star on a team that isn't a contender: the front office goes all in and upgrades the two weakest starters
  function winNow(m) {
    if (!m.team || m.rating < 88) return;
    const rank = TEAMS.map((t) => [t, teamStrength(t).ovr]).sort((a, b) => b[1] - a[1]).findIndex((x) => x[0] === m.team);
    if (rank < 6) return;
    const st = [];
    for (const s in D.slots) st.push(...S.R[m.team].filter((p) => p.s === s).sort((a, b) => b.r - a.r).slice(0, D.slots[s]));
    const weak = st.sort((a, b) => a.r - b.r).slice(0, rank >= 16 ? 3 : 2);
    for (const p of weak) p.r = Math.min(92, p.r + ri(5, 10));
    if (weak.length) ui.msg = `Your front office went all in around you: upgrades at ${[...new Set(weak.map((p) => p.s))].join(", ")}.`;
  }
  function nextSeason() {
    const m = S.me, o = duo();
    if (o && o.phase !== "retired" && o.year === S.year && (o.phase === "season" || o.phase === "playoffs")) { ui.msg = `Finish ${first(o)}'s season first. Tap him at the top.`; render(); return; }
    if (m.age >= maxAge(m)) { retire(); ui.msg = `At ${m.age}, your body says it's time. That's a career.`; render(true); return; }
    m.age++; m.yearsPro++;
    m.inj = 0; m.injWhy = "";                         // a new season: you're healthy again
    S.chem = Math.round((S.chem || 0) * 0.5 * 10) / 10;  // team chemistry fades over an offseason
    if (villT(1)) bump("trust", -2, -20, 40);
    // the body: young players grow, older ones slow down
    addSP(m.age <= 25 ? 3 : m.age <= 29 ? 1 : 0);
    // aging: speed and acceleration go first (around 30), everything else follows from 32. QBs last about four years longer.
    const a = m.age - (m.pos === "QB" ? 4 : 0), z = SPD[m.pos] || [];
    if (a >= 30) m.skills = m.skills.map((v, i) => {
      const fast = i === z[0] || i === z[1];
      const d = a <= 31 ? (fast ? ri(0, 1) : 0) : a <= 33 ? (fast ? ri(1, 2) : ri(0, 1)) : a <= 35 ? (fast ? ri(2, 3) : ri(1, 2)) : a <= 37 ? (fast ? ri(3, 4) : ri(2, 3)) : (fast ? ri(3, 5) : ri(2, 4));
      return clamp(v - d, 40, 99);
    });
    capAge(m);
    m.rating = ovrOf(m.skills, m);
    m.yrs--;
    ageLeague();
    winNow(m);
    rivalOffseason();
    S.year++;
    m.morale = clamp(m.morale * 0.5 + 25, 30, 80);
    startSeason();
    save(); render(true);
  }
  function offers() {
    const m = S.me, mk = marketPay(m.rating, m.pos, m.age) * payMul(), yrs = m.age < 27 ? 4 : m.age < 30 ? 3 : m.age < 33 ? 2 : 1;
    const need = TEAMS.filter((t) => t !== m.team).map((t) => [t, (atSlot(t)[D.slots[m.pos] - 1] || { r: 60 }).r, teamStrength(t).ovr])
      .sort((a, b) => a[1] - b[1]).slice(0, 10).sort(() => Math.random() - 0.5).slice(0, 3);
    // a contender always calls too: less money, better shot at a ring
    const top = TEAMS.filter((t) => t !== m.team && !need.some((x) => x[0] === t)).map((t) => [t, teamStrength(t).ovr]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const ct = pick(top);
    return [
      { t: m.team, sal: Math.round(mk * rnd(0.9, 1.02) * 10) / 10, yrs, ovr: teamStrength(m.team).ovr, home: true },
      ...need.map(([t, , ovr]) => ({ t, sal: Math.round(mk * rnd(0.92, 1.2) * 10) / 10, yrs: Math.max(1, yrs - (Math.random() < 0.3 ? 1 : 0)), ovr })),
      ...(ct ? [{ t: ct[0], sal: Math.round(mk * rnd(0.75, 0.88) * 10) / 10, yrs: Math.max(1, yrs - 1), ovr: ct[1], contender: true }] : [])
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
    return Math.round(legacyMul() * (stat + cnt("First-team All-Pro") * 9 + cnt("Pro Bowl") * 3 + cnt("MVP") * 15 + cnt("Offensive Player of the Year") * 8 +
      cnt("Defensive Player of the Year") * 8 + m.rings * 5 + S.broke.filter((b) => b.type !== "game").length * 6));
  }
  function retire() {
    S.phase = "retired";
    try { window.BHG && BHG.countEvent("career-retire", "Career retired"); } catch (e) { /* ignore */ }
    const h = hofScore();
    S.hof = h >= 110 ? "First-ballot Hall of Famer" : h >= 75 ? "Hall of Famer" : h >= 50 ? "Hall of Very Good" : "Solid career";
    S.hofScore = h;
    S.legP = Math.max(S.legP || 0, legPassed(h)); S.legN = LEG_N;
    S.storyQ = []; if (S.saga && !S.sagaEnd) sagaEnding(); queueStory("speech");
    ui.tab = "home"; save(); render(true);
  }

  // ---------- new career ----------
  function create(f) {
    const r = ri(64, 71), pot = 99;
    S = { v: 1, year: D.season, R: freshLeague(), phase: "college", broke: [], best: {}, moves: [], log: [], stock: 0, flags: {}, journal: [], storyQ: [], done: {}, rep: 0,
      me: { name: f.name, pos: f.pos, arch: f.arch, num: f.num, college: f.college, age: 22, rating: r, pot, xp: 0, team: null, sal: 0, yrs: 0,
        earned: 0, morale: 60, hype: 15, trust: 0, inj: 0, rings: 0, yearsPro: 0, awards: [], seasons: [], sea: blank(), car: blank(), poCar: blank(), draft: null } };
    S.me.look = Object.assign({}, f.look || DEFAULT_LOOK);
    S.rival = makeRival(); S.rival.look = randLook();
    S.diff = DIFF[f.diff] ? f.diff : "pro";
    if (f.rating) S.me.rating = f.rating;                       // came up through College Career
    if (f.stock) S.stock = f.stock;
    if (f.storyKey) { S.storyKey = f.storyKey; S.avoid = f.avoid || []; S.storyRun = f.storyRun || null; }   // Story Mode: the other boy's draft pick is off limits
    if (f.year && f.year > S.year) { S.year = f.year; for (let i = 0; i < Math.min(12, f.year - D.season); i++) ageLeague(); }   // Story Mode: the draft is the year after his last college season
    if (f.colAwards) S.me.colAwards = f.colAwards;
    if (f.fam && f.fam.length) S.me.fam = f.fam;
    if (f.colLine) S.me.colLine = f.colLine;
    if (f.legend) S.me.legend = f.legend;                     // College Legend: +3 in the playoffs
    if (f.story === false) { S.noStory = true; S.phase = "combine"; S.storyQ = []; }    // no story: straight to the combine
    else S.storyQ = ["senior", "bowl", "rival"];
    save(); render(true);
  }
  function combine(choice) {
    const m = S.me;
    const forty = FORTY[m.pos];
    let bump = 0, note = "";
    if (choice === "speed") { const t = Math.round((forty + rnd(-0.12, 0.1)) * 100) / 100; bump = (forty - t) * 45; m.forty = t; note = `You ran a ${t.toFixed(2)} forty.`; }
    else if (choice === "interviews") { bump = 2; m.trust += 6; note = "Teams loved your interviews and football IQ."; }
    else { bump = rnd(-4, 6); note = bump > 2 ? "Your pro day was electric." : bump < 0 ? "Your pro day was just OK." : "Solid pro day."; }
    const stock = m.rating + 6 + (S.stock || 0) + bump + rnd(-3, 3);
    let n = Math.round((79 - stock) / 13 * 224) + 1;
    n = clamp(n, 1, 262);
    if (S.storyRun) { ledFresh(); const L = led(); S.avoid = [...new Set([...(S.avoid || []), ...Object.entries(L.picks).filter(([k]) => k !== S.storyKey).map(([, v]) => v)])]; }
    while (S.avoid && S.avoid.includes(n)) n++;      // Story Mode: never the same pick as the other boy
    const undrafted = n > 257;
    const need = TEAMS.map((t) => [t, (atSlot(t)[D.slots[m.pos] - 1] || { r: 60 }).r + rnd(0, 6)]).sort((a, b) => a[1] - b[1]);
    const needy = need.slice(0, 8).map((x) => x[0]);   // the 8 teams weakest at his position
    let team = need[ri(0, 5)][0];
    const order = draftOrder();
    let trade = null;
    if (!undrafted) {                         // the team that holds the pick takes you only if it needs your position; if not, a team that does trades up
      const holder = order[n - 1];
      if (holder && needy.includes(holder)) team = holder;
      else if (holder && holder !== team) trade = { to: team, from: holder };
      order[n - 1] = team;
    }
    m.team = team;
    m.draft = undrafted ? { year: S.year, round: 0, pick: 0, team } : { year: S.year, round: Math.ceil(n / 32), pick: n, team };
    m.sal = undrafted ? 0.9 : rookiePay(n); m.yrs = undrafted ? 3 : 4;
    if (S.storyRun && !undrafted) { led().picks[S.storyKey] = n; LEDDIRTY = true; }
    if (S.storyKey && !undrafted) { try { const t = JSON.parse(localStorage.getItem("bhg-story-picks") || "{}"); t[S.storyKey] = n; localStorage.setItem("bhg-story-picks", JSON.stringify(t)); } catch (e) { /* ignore */ } }
    m.rating = undrafted ? 72 : clamp(Math.round(80 - (n - 1) / 257 * 8 + rnd(-0.6, 0.6)), 72, 80);
    initSkills(m);
    m.xp = 0;
    S.combineNote = note;
    const R = S.rival;
    if (R) {
      const rn = clamp(Math.round((79 - (R.rating + 7 + rnd(-3, 5))) / 13 * 224) + 1, 1, 250);
      R.team = pick(TEAMS.filter((t) => t !== team)); R.draft = { year: S.year, round: Math.ceil(rn / 32), pick: rn };
      R.rating = clamp(Math.round(80 - (rn - 1) / 257 * 8), 72, 80);
    }
    S.dn = makeDraftNight(n, undrafted, order, trade, needy); S.dn.needy = needy; S.dn.trade = trade;
    S.phase = "draft";
    save(); render(true);
  }

  // Story Mode: after one boy's combine, the other's; when both are done, one draft night for the two of them
  function afterCombine() {
    const o = duo(); if (!o) return;
    if (o.phase === "combine") { swapDuo(); ui.msg = `Now ${first(S)}'s combine.`; save(); render(true); return; }
    if (o.phase === "draft" && S.phase === "draft" && o.dn && S.dn && !S.dn.joint) { jointDraft(); save(); render(true); }
  }
  function jointDraft() {
    if (duo().dn.n && (!S.dn.n || duo().dn.n < S.dn.n)) swapDuo();      // the boy picked first: draft night is on his screen
    const A = S, B = duo(), order = draftOrder();
    if (A.dn.n) order[A.dn.n - 1] = A.me.team;
    if (B.dn.n) order[B.dn.n - 1] = B.me.team;
    const keep = A.dn;
    A.dn = makeDraftNight(A.dn.n || 0, !A.dn.n, order, keep.trade, keep.needy || [], { n: B.dn.n, name: B.me.name, pos: B.me.pos, college: B.me.college });
    A.dn.needy = keep.needy; A.dn.joint = 1; A.dn.proj = keep.proj; A.dn.udfa = keep.udfa || A.dn.udfa;
    B.dn = Object.assign({}, B.dn, { picks: A.dn.picks, stage: "wait", i: 0, joint: 1, seen: {}, ev: null });
  }

  // ---------- draft night: the real big board and draft order (../data), your pick, the phone call, the podium ----------
  let BOARD = null, ORDER = null, dnT = 0;
  function loadDraftData() {
    if (BOARD) return Promise.resolve();
    return Promise.all([fetch("../data/players.json").then((r) => r.json()), fetch("../data/draft_order.json").then((r) => r.json())])
      .then(([p, o]) => { BOARD = p || []; ORDER = o || []; })
      .catch(() => { BOARD = []; ORDER = []; });
  }
  const codeOf = (fullName) => (HAS_GM && GM.ABBR[fullName] ? GM.ABBR[fullName].toUpperCase() : null);
  function draftOrder() {
    const out = [];
    for (let k = 0; k < 257; k++) {
      const o = ORDER && ORDER[k], c = o && codeOf(o.team);
      out.push(c && TEAMS.includes(c) ? c : TEAMS[k % 32]);
    }
    return out;
  }
  const roundOf = (k) => (k <= 32 ? 1 : k <= 64 ? 2 : k <= 100 ? 3 : k <= 138 ? 4 : k <= 176 ? 5 : k <= 220 ? 6 : 7);
  function makeDraftNight(n, undrafted, order, trade, needy, also) {
    const m = S.me, R = S.rival, last = undrafted || (also && !also.n) ? 257 : Math.max(n, (also && also.n) || 0);
    // Story Mode is years from now: the other prospects are made up, not this year's real board
    const pool = S.storyKey ? [] : (BOARD || []).filter((x) => x.name !== m.name && (!R || x.name !== R.name)).map((x) => [x.name, x.position, x.college]);
    const picks = [];
    for (let k = 1; k <= last; k++) {
      if (k === n && !undrafted) { picks.push([order[k - 1], m.name, m.pos, m.college, "me"]); continue; }
      if (also && k === also.n) { picks.push([order[k - 1], also.name, also.pos, also.college, "me"]); continue; }
      if (R && R.draft && R.draft.pick === k) { picks.push([R.team = order[k - 1], R.name, R.pos, R.college, "rival"]); continue; }
      let x;
      if (pool.length) {                       // mostly in board order, with some surprises
        const r = Math.random(), j = Math.min(pool.length - 1, r < 0.45 ? 0 : r < 0.7 ? 1 : r < 0.87 ? 2 : 3 + ri(0, 3));
        x = pool.splice(j, 1)[0];
      } else x = [genName(), pick(Object.keys(POS)), pick(COLLEGES)];
      picks.push([order[k - 1], x[0], x[1], x[2], ""]);
    }
    // where the experts had you: close to where you go, but not exactly (that's the drama)
    const c = undrafted ? ri(200, 240) : clamp(n + Math.round(rnd(-0.35, 0.2) * Math.max(8, n)), 1, 250);
    const w = Math.max(3, Math.round(c * 0.18));
    const proj = { lo: clamp(c - w, 1, 257), hi: clamp(c + w, 1, 257) };
    const udfa = undrafted ? [...new Set(needy)].slice(0, 3).map((t, i) => ({ t, bonus: [25, 15, 10][i] + ri(0, 10) })) : null;
    return { stage: "pre", i: 0, n: undrafted ? 0 : n, picks, proj, trade, udfa, seen: {}, room: proj.lo <= 24 ? "green" : "home" };
  }
  function projText(p) {
    const a = roundOf(p.lo), b = roundOf(p.hi);
    return a === b ? `Round ${a} · picks ${p.lo}-${p.hi}` : `Rounds ${a}-${b} · picks ${p.lo}-${p.hi}`;
  }
  // one pick at a time; returns a banner when something happens
  function dnStep() {
    const dn = S.dn, n = dn.n || 258, k = dn.i + 1;
    if (dn.n && k === dn.n) { dn.stage = "call"; return; }
    if (k > dn.picks.length) { dn.stage = "udfa"; return; }
    dn.i = k;
    const p = dn.picks[k - 1];
    dn.ev = null;
    if (p[4] === "rival") dn.ev = { t: "rival", h: `Your rival is off the board`, b: `${p[1]} goes #${k} to the ${full(p[0])}.${dn.n ? "" : " You're still waiting."}` };
    else if (!dn.seen.slide && k >= dn.proj.hi && k < n - 1) { dn.seen.slide = 1; dn.ev = { t: "slide", h: "You're sliding", b: `You're past where the experts had you. ${dn.room === "green" ? "The cameras find you in the green room." : "Your family gets quiet."} Stay ready.` }; }
    else if (dn.trade && !dn.seen.trade && k === n - 3) { dn.seen.trade = 1; dn.ev = { t: "trade", h: "🚨 Trade!", b: `The ${full(dn.trade.to)} trade up to pick #${n}, sending picks to the ${full(dn.trade.from)}.` }; }
    else if (!dn.seen.phone && k === n - 2) { dn.seen.phone = 1; dn.ev = { t: "phone", h: "📱 Your agent", b: dn.trade ? `"The ${short(dn.trade.to)} just moved up. Keep your phone in your hand."` : `"Couple teams are calling. Keep your phone in your hand."` }; }
    if ((k === 32 && n > 33) || (k === 100 && n > 101)) dn.stage = "break";
  }
  function dnSpeed() {
    const dn = S.dn, gap = (dn.n || 258) - dn.i;
    if (dn.ev) return 1700;
    return gap > 14 ? 260 : gap > 6 ? 620 : 1100;
  }
  function dnSchedule() {
    clearTimeout(dnT);
    if (!S || S.phase !== "draft" || !S.dn || S.dn.stage !== "live") return;
    dnT = setTimeout(() => { if (S && S.dn && S.dn.stage === "live") { dnStep(); save(); render(); } }, dnSpeed());
  }
  function pickRow(p, k, cls) {
    return `<li class="dn-pk${p[4] ? " " + p[4] : ""}${cls || ""}"><span class="dn-no">${k}</span>${gmImg(p[0], p[4] === "me" ? "happy" : "neutral", 34)}
      <span class="dn-who"><b>${esc(p[1])}</b><i>${esc(p[2])} · ${esc(p[3])}</i></span><span class="dn-tm">${esc(short(p[0]))}</span></li>`;
  }


  // =================== your character (art: career-art.webp, every part on the same 200x290 frame) ===================
  const ART = { w: 200, h: 290, k: 2, cols: 8, img: null, cache: {},
    base: { outfit: 0, hair: 8, hat: 17, beard: 23, glasses: 28 },
    n: { outfit: 8, hair: 9, hat: 6, beard: 5, glasses: 4 },
    skin: ["#fdce95", "#eab986", "#ca874c", "#9b5e34", "#583216", "#362419"] };
  const TOPS = [...Array.from({ length: 9 }, (_, i) => ["hair", i]), ...Array.from({ length: 6 }, (_, i) => ["hat", i])];
  const LOOK_OPTS = [["top", "Hair/hat", TOPS.length], ["eyes", "Eyes", 6], ["brows", "Brows", 5], ["mouth", "Mouth", 6], ["beard", "Beard", 6], ["glasses", "Glasses", 5], ["outfit", "Outfit", 8]];
  const randLook = (older) => ({ skin: ri(0, 5), top: ri(0, TOPS.length - 1), eyes: pick([0, 0, 1, 3, 4]), brows: ri(0, 4), mouth: pick([0, 1, 3, 3]),
    beard: older ? ri(1, 5) : pick([0, 0, 0, 1, 2, 3]), glasses: pick([0, 0, 0, 0, 1, 2, 3]), outfit: ri(0, 7) });
  const DEFAULT_LOOK = { skin: 0, top: 0, eyes: 0, brows: 0, mouth: 3, beard: 0, glasses: 0, outfit: 0 };
  function moodLook(L, mood) {
    const x = Object.assign({}, DEFAULT_LOOK, L);
    if (mood === "happy") x.mouth = 1;
    else if (mood === "sad") { x.mouth = 5; x.brows = 4; }
    else if (mood === "mad") { x.mouth = 4; x.brows = 1; }
    else if (mood === "shocked") { x.mouth = 2; x.eyes = 3; }
    return x;
  }
  function loadArt() {
    const im = new Image();
    im.onload = () => { ART.img = im; if (S || ui.f) render(); };
    im.src = `career-art.webp?v=${app.dataset.art || 3}`;
  }
  // ---- the face, drawn in code so it stays sharp (head 100,112 r66 on a 200x290 frame) ----
  const INK = "#161616";
  const shade = (hex, f) => "#" + hex.slice(1).match(/\w\w/g).map((h) => Math.round(parseInt(h, 16) * f).toString(16).padStart(2, "0")).join("");
  function drawFace(x, L) {
    const skin = ART.skin[L.skin] || ART.skin[0], lid = shade(skin, 0.9);
    const line = (w) => { x.lineWidth = w; x.strokeStyle = INK; x.lineCap = "round"; x.lineJoin = "round"; };
    const ell = (cx, cy, rx, ry) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); };
    // head
    ell(100, 112, 66, 66); x.fillStyle = skin; x.fill(); line(2.4); x.stroke();
    // eyes
    const EY = 121, ER = [20.5, 23];
    const eye = (cx, sgn) => {
      const big = L.eyes === 3, rx = big ? 22 : ER[0], ry = big ? 25 : ER[1];
      if (L.eyes === 5) { line(3); x.beginPath(); x.moveTo(cx - 9 * sgn, EY - 8); x.lineTo(cx + 8 * sgn, EY); x.lineTo(cx - 9 * sgn, EY + 8); x.stroke(); return; }
      ell(cx, EY, rx, ry); x.fillStyle = "#fff"; x.fill();
      if (L.eyes === 1 || L.eyes === 2) {                     // sleepy lids
        x.save(); ell(cx, EY, rx, ry); x.clip(); x.fillStyle = lid; x.fillRect(cx - rx - 2, EY - ry - 2, rx * 2 + 4, ry + (L.eyes === 2 ? 6 : -2)); x.restore();
        line(2.2); x.beginPath(); x.moveTo(cx - rx + 1, EY + (L.eyes === 2 ? 4 : -4)); x.lineTo(cx + rx - 1, EY + (L.eyes === 2 ? 4 : -4)); x.stroke();
      }
      ell(cx, EY, rx, ry); line(2); x.stroke();
      const px = L.eyes === 4 ? cx + 7 : cx + 4 * sgn, py = L.eyes === 2 ? EY + 9 : L.eyes === 1 ? EY + 5 : EY + 1;
      ell(px, py, L.eyes === 3 ? 2.8 : 3.4, L.eyes === 3 ? 2.8 : 3.4); x.fillStyle = INK; x.fill();
    };
    eye(79.5, 1); eye(120.5, -1);
    // brows
    const by = 90;
    x.fillStyle = INK;
    const brow = (sgn) => {
      const c = 100 - 21 * sgn, o = (v) => 100 - (100 - v) * sgn;    // mirror for the right brow
      x.beginPath();
      if (L.brows === 0) { line(3.4); x.moveTo(o(66), by + 2); x.quadraticCurveTo(o(79), by - 6, o(93), by + 1); x.stroke(); }
      else if (L.brows === 1) { line(5.5); x.moveTo(o(67), by - 6); x.lineTo(o(94), by + 4); x.stroke(); }
      else if (L.brows === 2) { line(3.2); x.moveTo(o(67), by - 4); x.quadraticCurveTo(o(80), by - 15, o(93), by - 5); x.stroke(); }
      else if (L.brows === 3) { line(7.5); x.moveTo(o(68), by + 1); x.quadraticCurveTo(o(80), by - 5, o(92), by); x.stroke(); }
      else { line(4.4); x.moveTo(o(68), by + 2); x.lineTo(o(93), by - 4); x.stroke(); }
      return c;
    };
    brow(1); brow(-1);
    // mouth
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
  function drawHands(x, L) {
    const skin = ART.skin[L.skin] || ART.skin[0];
    for (const [cx, cy, r] of [[40, 208, 13.5], [163, 208, 13.5]]) {
      x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = skin; x.fill(); x.lineWidth = 2; x.strokeStyle = INK; x.stroke();
    }
  }
  function avatarURL(look, mood, head) {
    if (!ART.img) return null;
    const L = moodLook(look, mood), key = JSON.stringify(L) + (head ? "h" : "f");
    if (ART.cache[key]) return ART.cache[key];
    const K = ART.k, c = document.createElement("canvas"); c.width = ART.w * K; c.height = ART.h * K;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    const part = (k, i) => {
      const j = ART.base[k] + clamp(i, 0, ART.n[k] - 1);
      x.drawImage(ART.img, (j % ART.cols) * ART.w * K, Math.floor(j / ART.cols) * ART.h * K, ART.w * K, ART.h * K, 0, 0, ART.w * K, ART.h * K);
    };
    part("outfit", L.outfit);
    x.save(); x.scale(K, K); drawHands(x, L); drawFace(x, L); x.restore();
    if (L.beard > 0) part("beard", L.beard - 1);
    const top = TOPS[L.top] || TOPS[0]; part(top[0], top[1]);
    if (L.glasses > 0) part("glasses", L.glasses - 1);
    if (head) {                                   // tight crop around the head
      const h = document.createElement("canvas"); h.width = h.height = 168 * K;
      h.getContext("2d").drawImage(c, 16 * K, 22 * K, 168 * K, 168 * K, 0, 0, 168 * K, 168 * K);
      return (ART.cache[key] = h.toDataURL("image/png"));
    }
    return (ART.cache[key] = c.toDataURL("image/png"));
  }
  // head: a square head-and-shoulders crop; otherwise the whole body
  // Story Mode: Tyrese and Thomas wear their own drawings: his NFL team's jersey, else his college look
  const STORY_NFL = ["BUF", "MIA", "NE", "NYJ", "BAL", "CIN", "CLE", "PIT", "HOU", "IND", "JAX", "TEN", "DEN", "KC", "LV", "LAC", "DAL", "NYG", "PHI", "WAS", "CHI", "DET", "GB", "MIN", "ARI", "LAR", "SF", "SEA", "ATL", "CAR", "NO", "TB"];   // teams drawn so far
  function storyPic(head) {
    const m = S && S.me, who = S && S.storyKey;
    if (!who || !m) return null;
    let f;
    if (m.team && STORY_NFL.includes(m.team)) f = `story/nfl/${who}-${m.team}`;
    else if (m.college === "Virginia Tech") f = `story/${who}-vt`;
    else if (m.college === "Virginia" && who === "tyrese") f = "story/tyrese-uva";
    else f = `story/${who}3`;
    return `${f}${head ? "-head" : ""}.webp?v=1`;
  }
  function avatar(look, mood, size, head, fallback) {
    const sp = S && S.storyKey && look === S.me.look ? storyPic(head) : null;
    if (sp) return `<img class="cr-av story${head ? " head" : ""}" src="${sp}" alt="" width="${head ? size : Math.round(size * 420 / 474)}" height="${size}">`;
    const u = look && avatarURL(look, mood, head);
    if (!u) return fallback || "";
    return `<img class="cr-av${head ? " head" : ""}" src="${u}" alt="" width="${head ? size : Math.round(size * ART.w / ART.h)}" height="${size}">`;
  }
  function lookEditor(L) {
    const val = (k) => (k === "top" ? L.top : L[k]);
    return `<div class="cr-look">
      <div class="cr-look-prev">${avatar(L, "neutral", 190, false, '<div class="cr-look-wait">Loading…</div>')}</div>
      <div class="cr-look-ctl">
        <p class="cr-lab">Skin tone</p>
        <div class="cr-skins">${ART.skin.map((c, i) => `<button class="cr-skin${L.skin === i ? " on" : ""}" style="background:${c}" data-skin="${i}" aria-label="Skin tone ${i + 1}"></button>`).join("")}</div>
        ${LOOK_OPTS.map(([k, l, n]) => `<div class="cr-pick"><span>${l}</span><button data-lk="${k}" data-d="-1" aria-label="Previous">‹</button><b>${(k === "beard" || k === "glasses") && val(k) === 0 ? "None" : `${val(k) + ((k === "beard" || k === "glasses") ? 0 : 1)}/${(k === "beard" || k === "glasses") ? n - 1 : n}`}</b><button data-lk="${k}" data-d="1" aria-label="Next">›</button></div>`).join("")}
        <button class="cr-link" data-lk="random">🎲 Random look</button>
      </div></div>`;
  }
  function bindLook(L) {
    app.querySelectorAll("[data-skin]").forEach((el) => el.addEventListener("click", () => { L.skin = Number(el.dataset.skin); if (S) save(); render(); }));
    app.querySelectorAll("[data-lk]").forEach((el) => el.addEventListener("click", () => {
      const k = el.dataset.lk;
      if (k === "random") Object.assign(L, randLook());
      else { const n = LOOK_OPTS.find((o) => o[0] === k)[2]; L[k] = (L[k] + Number(el.dataset.d) + n) % n; }
      if (S) save(); render();
    }));
  }

  // =================== the story ===================
  // Chapters fire when something happens (first start, first big game, a rivalry week, an injury,
  // the contract year...). Each one is a choice, the choice sets flags, and later chapters read them.
  const OFF = () => POS[S.me.pos].off;
  const headline = () => KEY[S.me.pos][0];
  const statWord = (k) => (k === "pd" ? "passes defended" : STAT_NAME[k].toLowerCase());
  function makeRival() {
    const m = S.me;
    let name = genName(); while (name === m.name) name = genName();
    const arch = pick(POS[m.pos].arch)[0];
    return { name, pos: m.pos, arch, num: String(ri(1, 99)), college: pick(COLLEGES.filter((c) => c !== m.college)), age: 22,
      rating: clamp(m.rating + ri(0, 3), 60, 80), pot: 99, morale: 55, trust: 10, yearsPro: 0, draft: { round: 1 }, team: null,
      sea: blank(), car: blank(), heat: 0, retired: false, seasons: [] };
  }
  // run the box-score maker for the rival instead of me
  function asRival(fn, who) {
    const me = S.me, fi = S.fillIn; S.me = who || S.rival; S.fillIn = 0;
    try { return fn(); } finally { S.me = me; S.fillIn = fi; }
  }
  // everybody who starts at your position, on every team, gets a box score too (League -> Leaders)
  function leagueWeek(wk) {
    if (S.storyRun) return seeded(`${S.storyRun}|${S.year}|${wk}`, () => leagueWeek0(wk));
    return leagueWeek0(wk);
  }
  function leagueWeek0(wk) {
    const m = S.me; S.lg = S.lg || {};
    for (const g of S.sched) {
      if (g[0] !== wk || g[3] == null) continue;
      for (const [t, us, them] of [[g[1], g[3], g[4]], [g[2], g[4], g[3]]]) {
        for (const pos of Object.keys(POS)) {
          // starters at every position (if you start at yours, the guy you beat out sits)
          const n = D.slots[pos] - (t === m.team && pos === m.pos && m.inj === 0 && role().start ? 1 : 0);
          const list = S.R[t].filter((p) => p.s === pos).sort((a, b) => b.r - a.r).slice(0, Math.max(0, n));
          for (const p of list) {
            if (Math.random() < 0.12) continue;              // hurt, resting or a short day: real starters miss games
            const who = { name: p.n, pos, arch: POS[pos].arch[p.n.length % 3][0], rating: p.r, morale: 50, trust: 0, yearsPro: 3, draft: { round: 2 }, team: t };
            const res = asRival(() => myLine(us, them, "none", true), who);
            const key = `${p.n}|${t}`, row = S.lg[key] || (S.lg[key] = { n: p.n, t, p: pos, st: blank() });
            for (const k in res.st) if (res.st[k]) row.st[k] += res.st[k];
          }
        }
      }
    }
  }
  function rivalWeek(wk) {
    const R = S.rival; if (!R || R.retired || !R.team) return null;
    const g = S.sched.find((x) => x[0] === wk && (x[1] === R.team || x[2] === R.team));
    if (!g || g[3] == null) return null;
    const home = g[2] === R.team, us = home ? g[4] : g[3], them = home ? g[3] : g[4];
    const res = asRival(() => myLine(us, them, "film", role().start));
    for (const k in res.st) { R.sea[k] += res.st[k]; R.car[k] += res.st[k]; }
    return res.st;
  }
  // the mentor is a made-up veteran who joins your team at your position (never a real player)
  function pickMentor() {
    const m = S.me;
    let n = genName(); while (n === m.name || (S.rival && n === S.rival.name)) n = genName();
    const p = { n, s: m.pos, r: ri(80, 87), a: ri(30, 32), p: 88, fict: true };
    S.R[m.team].push(p);
    return { n: p.n, s: p.s, a: p.a, t: m.team, look: randLook(true) };
  }
  const mentorHere = () => S.mentor && S.flags.mentor && S.R[S.me.team].some((p) => p.n === S.mentor.n);
  const chance = (p) => Math.random() < p;
  const bump = (k, v, lo, hi) => { S.me[k] = clamp(S.me[k] + v, lo, hi); };
  const rep = (v) => {
    S.rep = clamp((S.rep || 0) + v, -155, 155);
    if (!S.sideLock && S.rep >= 145) S.sideLock = "hero";
    if (!S.sideLock && S.rep <= -145) S.sideLock = "villain";
    if (S.sideLock === "hero") S.rep = Math.max(S.rep, 145);           // level 4: no going back
    if (S.sideLock === "villain") S.rep = Math.min(S.rep, -145);
  };

  const SCENES = {
    senior: () => ({ ch: "Senior Day", who: "coach", t: OFF()
      ? `Senior Day at ${S.me.college}. Down 4, 1:12 left, ball on their 30. The whole stadium is on its feet. Coach looks at you: "Your call."`
      : `Senior Day at ${S.me.college}. Up 3, 1:12 left, and they're driving. Coach grabs your face mask: "Go make a play."`,
      o: [[OFF() ? "\"Give me the ball\"" : "Gamble for the big play", () => {
        if (chance(0.55 + (S.me.rating - 64) * 0.03)) { S.stock += 3; bump("hype", 8, 0, 100); rep(4); return OFF() ? "Touchdown! You win it, and your highlight leads SportsCenter." : "You jump the route and pick it off! Game over. Scouts are buzzing."; }
        S.stock -= 1; return OFF() ? "Stuffed at the 2. Ouch. Scouts did notice you wanted the moment." : "You bite and they score. Brutal. Scouts saw the speed, though.";
      }], ["Trust the play call", () => { S.stock += 1; bump("trust", 4, -20, 40); return "Solid, smart football. Coaches love a guy who trusts the system."; }]] }),
    bowl: () => ({ ch: "The Bowl Game", who: "agent", t: "Your agent calls: \"A lot of top prospects are skipping the bowl game to stay healthy for the draft. Your call.\"",
      o: [["Play with my teammates", () => { rep(5); if (chance(0.85)) { S.stock += 2; return "You ball out, and your teammates will never forget you showed up."; } S.stock -= 3; return "You tweak your knee in the 3rd quarter. Scouts will have questions."; }],
        ["Sit out and start training", () => { rep(-3); S.me.xp += 25; return "Smart business. You get a head start on draft training. You'll earn skill points."; }]] }),
    rival: () => ({ ch: "Meet Your Rival", who: "rival", t: `${S.rival.name}, ${S.rival.pos} out of ${S.rival.college}. Every draft show says he's better than you. A reporter asks what you think of him.`,
      o: [["\"He's good. I'm better.\"", () => { S.rival.heat += 2; bump("hype", 6, 0, 100); return `The quote goes viral. ${S.rival.name} replies with a 🥱 emoji. It's on.`; }],
        ["\"Great player. Can't wait to compete.\"", () => { rep(4); return "Classy. Fans already like you."; }]] }),
    mentor: () => ({ ch: "Welcome to the League", who: "mentor", t: `${S.mentor.n}, a ${S.mentor.a}-year-old ${S.mentor.s} and team captain, pulls you aside after practice: "I see a lot of me in you, rook. Want to train with me?"`,
      o: [["Train with him", () => { S.flags.mentor = true; return `${S.mentor.n} is your mentor now. You'll earn extra skill points while you're teammates.`; }],
        ["\"I've got my own routine\"", () => { S.flags.mentor = false; bump("trust", -2, -20, 40); return "He shrugs. \"Suit yourself, rook.\""; }]] }),
    start: () => ({ ch: "Your Shot", who: "coach", t: `Coach calls you into his office. "You're my starter. Don't make me regret it."`,
      o: [["\"I won't let you down\"", () => { bump("trust", 4, -20, 40); return "Coach nods. Trust up."; }],
        ["\"About time\"", () => { bump("hype", 5, 0, 100); bump("trust", -2, -20, 40); rep(-2); return "He raises an eyebrow. The fans love the swagger, though."; }]] }),
    breakout: () => ({ ch: "The Breakout", who: "media", t: `${lineText(S.last.line)}. Your highlights are everywhere.${mentorHere() ? ` ${S.mentor.n} texts you: "Told you. Stay hungry."` : ""} The biggest sports podcast wants you on the show.`,
      o: [["Go on the show", () => { bump("hype", 10, 0, 100); S.me.xp -= 5; rep(3); return "You're funny on the mic. Hype way up."; }],
        ["Stay in the film room", () => { S.me.xp += 15; bump("trust", 2, -20, 40); return "Head down, back to work. You'll earn skill points."; }]] }),
    rivalry: () => ({ ch: "Rivalry Week", who: "rival", t: `This week it's you vs ${S.rival.name} and the ${short(S.rival.team)}. He posts: "${S.rival.heat >= 3 ? "Gonna embarrass him on national TV." : S.rival.heat >= 1 ? "He talks a lot for a guy with my stats." : "Respect. Let's put on a show."}"`,
      o: [["Clap back", () => { S.rival.heat++; bump("hype", 4, 0, 100); S.rivBoost = 2; return "Game on. You'll play with an edge (+2 this week)."; }],
        ["Let my play do the talking", () => { S.rivBoost = 3; rep(2); return "Locked in (+3 this week)."; }]] }),
    injury: () => ({ ch: "The Comeback", who: "doctor", t: `The MRI is back. You're looking at ${S.me.inj} weeks.`,
      o: [["Rush back", () => { S.me.inj = Math.ceil(S.me.inj / 2); S.flags.rushed = 3; return `You'll be back in ${S.me.inj}. Your body might not thank you.`; }],
        ["Full rehab, come back stronger", () => { S.me.xp += 35; return "You attack rehab every day. You'll earn skill points."; }]] }),
    playoffs: () => ({ ch: "January Football", who: mentorHere() ? "mentor" : "coach", t: mentorHere() ? `${S.mentor.n}: "This is what we trained for. Don't play scared."` : `Coach in the team meeting: "Now we find out who we are."`,
      o: [["Lock in", () => { S.rivBoost = 2; return "Film all week (+2 in the first round)."; }],
        ["Soak it in", () => { bump("morale", 12, 0, 100); return "You remember why you love this game. Morale up."; }]] }),
    ring: () => ({ ch: "Champions", who: "media", t: "CONFETTI. You're a Super Bowl champion. A reporter shoves a mic in your face: \"Who do you thank first?\"",
      o: [...(S.flags.mentor ? [[`${S.mentor.n}, my mentor`, () => { S.flags.thank = "mentor"; rep(4); return `${S.mentor.n} tears up on live TV.`; }]] : []),
        ["My family", () => { S.flags.thank = "family"; rep(4); return "Your mom is crying in the stands."; }],
        ["Everybody who doubted me", () => { S.flags.thank = "haters"; bump("hype", 10, 0, 100); rep(-3); return "Instant meme. Love it or hate it, everybody's talking."; }]] }),
    rivalSeason: () => {
      const k = headline(), mine = S.me.sea[k], his = S.rival.seasons.length ? S.rival.seasons[S.rival.seasons.length - 1].st[k] : 0, won = mine >= his;
      return { ch: `${S.year}: You vs ${S.rival.name}`, who: "rival", t: `Final ${statWord(k)}: you ${fmt(mine)}, ${S.rival.name} ${fmt(his)}. ${won ? "You won the year." : "He got you this year."}`,
        o: won ? [["Send him a DM", () => { S.rival.heat++; bump("hype", 4, 0, 100); return "\"Good season. Mine was better.\" He leaves you on read."; }], ["Let it go", () => { rep(2); return "Winners don't need to say anything."; }]]
          : [["Use it as fuel", () => { S.me.xp += 25; return "You tape his stat line to your locker. You'll earn skill points."; }], ["Congratulate him", () => { S.rival.heat = Math.max(0, S.rival.heat - 1); rep(3); return "Respect. Even the fans noticed."; }]] };
    },
    holdout: () => ({ ch: "Contract Year", who: "agent", t: `Your agent: "You're one of the best ${POS[S.me.pos].name.toLowerCase()}s in football and you're not paid like it. We can hold out of camp."`,
      o: [["Hold out", () => {
        bump("trust", -6, -20, 40); rep(-4);
        if (chance(0.55)) { S.me.sal = Math.round(marketPay(S.me.rating, S.me.pos, S.me.age) * 1.2 * 10) / 10; S.me.yrs = 5; S.off.step = "done"; return `They caved. 4 years, ${money(S.me.sal)} a year. You're rich.`; }
        const t = pick(TEAMS.filter((x) => x !== S.me.team)); S.moves.push({ y: S.year + 1, from: S.me.team, to: t, how: "Traded after holdout" });
        S.me.team = t; S.me.trust = 0; S.me.sal = marketPay(S.me.rating, S.me.pos, S.me.age); S.me.yrs = 5; S.off.step = "done";
        return `They got sick of it and traded you to the ${full(t)}. New deal there: ${money(S.me.sal)} a year.`;
      }], ["Report to camp", () => { bump("trust", 6, -20, 40); rep(6); return "Team first. The fans love it, and you'll still get paid."; }]] }),
    ringChase: () => ({ ch: "Chasing a Ring", who: "agent", t: `You're ${S.me.age}, and you still don't have a ring. Your agent says a few contenders would trade for you.`,
      o: [["Get me to a contender", () => {
        const t = TEAMS.filter((x) => x !== S.me.team).map((x) => [x, teamStrength(x).ovr]).sort((a, b) => b[1] - a[1])[ri(0, 2)][0];
        S.moves.push({ y: S.year + 1, from: S.me.team, to: t, how: "Trade (ring chase)" }); S.me.team = t; S.me.trust = 5; rep(-3);
        return `Done. You're a ${short(t)} now. Their team is rated ${teamStrength(t).ovr}.`;
      }], ["Stay loyal", () => { rep(10); bump("trust", 4, -20, 40); return "This city is home. The fans will never forget it."; }]] }),
    primetime: () => ({ ch: "Prime Time", who: "media", t: "Sunday Night Football. The whole country is watching, and the broadcast keeps showing your face.",
      o: [["Lock in, no distractions", () => { S.rivBoost = 3; return "Tunnel vision (+3 this week)."; }],
        ["Bring out a new celebration", () => { bump("hype", 10, 0, 100); S.rivBoost = 1; rep(2); return "If you score, the whole internet will copy it."; }]] }),
    captain: () => ({ ch: "Captain", who: "coach", t: "The locker room voted. They want you to wear the C this year.",
      o: [["Accept and lead", () => { S.flags.captain = true; bump("trust", 6, -20, 40); rep(4); return "Captain. The team looks to you now."; }],
        ["\"Just let me focus on my game\"", () => { S.me.xp += 20; return "You stay in your lane. You'll earn skill points."; }]] }),
    mentorBye: () => ({ ch: S.mentor.gone === "retired" ? "Mentor Retires" : "Mentor Moves On", who: "mentor", t: S.mentor.gone === "retired" ? `${S.mentor.n} is hanging it up. He hugs you at his press conference: "It's your team now."` : `${S.mentor.n} signed somewhere else. Before he leaves: "You don't need me anymore. Go be great."`,
      o: [["\"Thank you for everything\"", () => { bump("morale", 10, 0, 100); rep(3); return "Some things are bigger than football."; }],
        ["\"I'll carry it from here\"", () => { bump("trust", 5, -20, 40); S.me.xp += 15; return "You're the vet now. You'll earn skill points."; }]] }),
    rookie: () => ({ ch: "Full Circle", who: "coach", t: `The team drafted a young ${S.me.pos}. Coach says the kid idolized you growing up, and he's asking if you'll train with him.`,
      o: [["Take him under my wing", () => { rep(6); bump("trust", 4, -20, 40); S.flags.mentoring = true; return `Full circle. Just like ${S.flags.mentor && S.mentor ? S.mentor.n : "your vets"} did for you.`; }],
        ["\"He's here to take my job\"", () => { S.me.xp += 30; rep(-3); return "You train harder than ever. You'll earn skill points."; }]] }),
    rivalRetires: () => ({ ch: "End of an Era", who: "rival", t: `${S.rival.name} is retiring. At his press conference they ask about you. "${S.rival.heat >= 3 ? "Never liked the guy. But he made me better." : "Best competitor I ever faced."}"`,
      o: [["Post a tribute", () => { rep(5); return "Classy. The post gets a million likes."; }], ["Say nothing", () => "You let your career speak."]] }),
    lastRide: () => ({ ch: "One Last Ride?", who: "media", t: `You're ${S.me.age}. Mornings hurt. Everyone wants to know if this is it.`,
      o: [["Announce my final season", () => { S.flags.farewell = true; bump("hype", 15, 0, 100); rep(6); return "Farewell tour. Every stadium will give you a standing ovation."; }],
        ["I've got more in the tank", () => "Not done yet."]] }),
    saga: (k) => SAGA[k](),
    speech: () => ({ ch: S.hof.includes("Hall of Fam") ? "Canton" : "The Last Press Conference", who: "media", t: S.hof.includes("Hall of Fam") ? `Gold jacket. Bronze bust. You're a ${S.hof}. Time for the speech. Who do you thank first?` : "Your career is over. One last press conference. What do you say?",
      o: [...(S.flags.mentor ? [[`${S.mentor.n}`, () => { S.epilogue = `${S.me.name} thanked ${S.mentor.n} first: "He taught me how to be a pro."`; return "There isn't a dry eye in the room."; }]] : []),
        ...(S.rival ? [[`${S.rival.name}, my rival`, () => { S.epilogue = `${S.me.name} thanked his rival ${S.rival.name}: "You made me better every single year."`; return S.rival.heat >= 3 ? `${S.rival.name}, in the crowd, finally smiles.` : `${S.rival.name} stands and claps.`; }]] : []),
        ["My family", () => { S.epilogue = `${S.me.name} thanked his family first. "I did it for you."`; return "Your family gives you a standing ovation."; }]] }),
  };
  // =================== THE SAGA: a 10-season story where you become a hero or a villain ===================
  // Two chapters a season (one in camp, one around week 10). Every choice moves you toward Hero or Villain.
  // Go far enough down either road and you unlock that side's abilities, but each one costs you something.
  const sg = () => (S.saga = S.saga || { bud: genName(), kid: genName(), f: {} });
  const sagaOn = () => storyOn() && S.me && S.me.team;
  // hero/villain ladder: [rep needed, name, what you get, what it costs]
  const HERO_AB = [[30, "Fan Favorite", "+2 to your rating in home games", "Hometown discount: your contracts pay 15% less"],
    [70, "Locker Room Leader", "Your whole team plays better", "Team first: your own stats drop 6%"],
    [110, "Hometown Legend", "+4 in close games and 10% more legacy", "Stretched thin: all the charity work means 20% fewer skill points"]];
  const VILL_AB = [[30, "Trash Talker", "+3 on the road and against your rival", "Boo birds: -2 in home games, and coaches trust you less every year"],
    [70, "Stat Chaser", "+10% to all your stats", "Bad chemistry: your team plays worse"],
    [110, "Ruthless", "+5 in the playoffs and contracts pay 25% more", "Hall of Fame voters hate you (-15% legacy) and you can get suspended"]];
  // level 4: secret until you reach it. No cost, but once you hit it you're locked on that side for good.
  const HERO4 = [145, "Living Legend", "+3 to your rating in every game and 15% more legacy", ""];
  const VILL4 = [145, "Most Feared", "+3 to your rating in every game, and the teams you play score less", ""];
  const heroList = () => (S.sideLock === "hero" ? [...HERO_AB, HERO4] : HERO_AB);
  const villList = () => (S.sideLock === "villain" ? [...VILL_AB, VILL4] : VILL_AB);
  function sideTier() {
    const r = storyOn() ? S.rep || 0 : 0;
    return { h: HERO_AB.filter(([n]) => r >= n).length + (storyOn() && S.sideLock === "hero" ? 1 : 0),
      v: VILL_AB.filter(([n]) => -r >= n).length + (storyOn() && S.sideLock === "villain" ? 1 : 0) };
  }
  const heroT = (n) => sideTier().h >= n, villT = (n) => sideTier().v >= n;
  const payMul = () => (heroT(1) ? 0.85 : 1) * (villT(3) ? 1.25 : 1);
  const legacyMul = () => (heroT(3) ? 1.1 : 1) * (heroT(4) ? 1.15 : 1) * (villT(3) ? 0.85 : 1);
  function sideRating(pts, oppPts) {
    let r = 0;
    const home = S.curHome, vsRival = S.rival && S.curOpp === S.rival.team;
    if (heroT(1) && home === true) r += 2;
    if (villT(1)) { if (home === false || vsRival) r += 3; if (home === true) r -= 2; }
    if (heroT(3) && Math.abs(pts - oppPts) <= 7) r += 4;
    if (villT(3) && S.phase === "playoffs") r += 5;
    if (heroT(4) || villT(4)) r += 3;
    return r;
  }
  function scaleLine(st, f) {
    for (const k of ["py", "ptd", "ry", "rtd", "rec", "rcy", "rctd", "sk", "tk", "dint", "pd", "cmp", "att"]) {
      if (!st[k]) continue;
      const x = st[k] * f;
      st[k] = k === "sk" ? Math.round(x * 2) / 2 : Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);
    }
  }
  function sideStats(st) { if (heroT(2)) scaleLine(st, 0.94); if (villT(2)) scaleLine(st, 1.1); }
  const chem = (v) => { S.chem = clamp((S.chem || 0) + v, -3, 3); };
  // a choice's alignment: moves the meter and says so
  function side(v) {
    if ((S.sideLock === "hero" && v < 0) || (S.sideLock === "villain" && v > 0)) return ` (You're ${S.sideLock === "hero" ? "a Living Legend" : "Most Feared"}. There's no going back.)`;
    rep(v); return v > 0 ? ` (Hero +${v})` : ` (Villain +${-v})`;
  }
  function tradeMe(how, best) {
    const pool = TEAMS.filter((x) => x !== S.me.team).map((x) => [x, teamStrength(x).ovr]).sort((a, b) => b[1] - a[1]);
    const t = best ? pool[ri(0, 2)][0] : pick(pool)[0];
    S.moves.push({ y: S.year, from: S.me.team, to: t, how }); S.me.team = t; S.me.trust = 2;
    return t;
  }
  const yr = () => S.me.yearsPro + 1;
  const rivName = () => (S.rival ? S.rival.name : "your rival");
  const SAGA = {
    "1a": () => ({ ch: "Rookie Tax", who: "bud", t: `${sg().bud}, a 9-year vet and the loudest voice in the locker room, slides you the check for the whole team's dinner. $40,000. "Rookie tax. Welcome to the league."`,
      o: [["Pay it and order dessert for everybody", () => { S.me.earned -= 0.04; chem(0.5); sg().f.budFriend = true; return `The vets bang on the table for you. ${sg().bud} says, "This kid gets it."` + side(8); }],
        ["Post the receipt online: \"Hazing??\"", () => { bump("hype", 8, 0, 100); chem(-0.5); sg().f.budMad = true; return `A million views by morning. ${sg().bud} stops talking to you.` + side(-8); }]] }),
    "1b": () => ({ ch: "The Gloves", who: "fan", t: `After the game, a kid in the front row is holding a sign: "I SKIPPED SCHOOL TO SEE YOU." A memorabilia dealer is waving $50,000 for your game-worn gloves at the same time.`,
      o: [["Give the gloves to the kid", () => { sg().f.gloves = true; bump("hype", 4, 0, 100); return "The video of his face goes viral. You just became a lot of people's favorite player." + side(10); }],
        ["Sell them to the dealer", () => { S.me.earned += 0.05; sg().f.sold = true; return "Cash in hand. Somebody filmed the kid's face as you walked by. That goes viral too." + side(-10); }]] }),
    "2a": () => ({ ch: "Lights, Camera", who: "agent", t: `Your agent, Marcus Vale: "A streaming service wants a docuseries following you all season. Huge money. Coach hates the idea."`,
      o: [["\"No cameras. This is about the team.\"", () => { bump("trust", 5, -20, 40); return "Coach shakes your hand. Marcus sighs." + side(8); }],
        ["\"Roll the cameras\"", () => { sg().f.doc = true; S.me.earned += 1; bump("hype", 12, 0, 100); bump("trust", -4, -20, 40); return "$1M and a trailer that breaks the internet. The locker room is not thrilled." + side(-8); }]] }),
    "2b": () => ({ ch: "The Fumble", who: "media", t: `${sg().bud} fumbles with 40 seconds left and you lose. Reporter Dana Price${sg().f.doc ? ", with the docuseries crew filming behind her," : ""}: "Did ${sg().bud} cost you the game?"`,
      o: [["\"We win together and we lose together\"", () => { chem(1); sg().f.budFriend = true; sg().f.budMad = false; return `${sg().bud} finds you after the press conference. "I owe you one."` + side(8); }],
        ["\"Ask him. I did my job.\"", () => { chem(-1); bump("hype", 5, 0, 100); sg().f.budMad = true; return "The clip is everywhere. Half the internet loves your honesty. Your locker room doesn't." + side(-10); }]] }),
    "3a": () => ({ ch: "Down Goes the Rival", who: "rival", t: `${rivName()} tore up his knee in the preseason. He'll be back, but he won't be the same this year. Reporters want your reaction.`,
      o: [["\"Praying for him. Come back stronger.\"", () => { if (S.rival) { S.rival.heat = Math.max(0, S.rival.heat - 1); S.rival.rating = clamp(S.rival.rating - 3, 55, 99); } return `${rivName()} likes your post. Bad blood cools a little.` + side(8); }],
        ["\"Guess he couldn't keep up\"", () => { if (S.rival) { S.rival.heat += 2; S.rival.rating = clamp(S.rival.rating - 3, 55, 99); } bump("hype", 6, 0, 100); return `Cold. ${rivName()} screenshots it and pins it to his wall.` + side(-10); }]] }),
    "3b": () => { const r = S.rec[S.me.team]; return { ch: "The Team Meeting", who: "bud", t: `You're ${r[0]}-${r[1]} and guys are pointing fingers. ${sg().bud}${sg().f.budMad ? ", still not really talking to you," : ""} wants a players-only meeting.`,
      o: [["Run the meeting yourself", () => { chem(1.5); bump("trust", 3, -20, 40); return "You stand up and own your mistakes first. The room follows you." + side(8); }],
        ["Skip it and post \"some of us are trying to win\"", () => { chem(-1.5); S.me.xp += 20; bump("hype", 6, 0, 100); return "You spend the night in the film room alone. You'll earn skill points. The team notices you weren't there." + side(-10); }]] }; },
    "4a": () => ({ ch: "Giving Back", who: "agent", t: `Marcus has two pitches: start a youth foundation in your city (it costs you $3M to launch), or launch your own clothing line (it pays you $4M).`,
      o: [["Start the foundation", () => { S.me.earned -= 3; sg().f.found = true; bump("morale", 10, 0, 100); return "Opening day, 400 kids show up. You stay until every one gets an autograph." + side(12); }],
        ["Launch the clothing line", () => { S.me.earned += 4; bump("hype", 6, 0, 100); return "It sells out in an hour. Your face is on every billboard in town." + side(-6); }]] }),
    "4b": () => ({ ch: "The Leak", who: "media", t: `A video leaks from a party at your place the night before a loss. Dana Price: "Anything to say?"`,
      o: [["Own it and apologize to the team", () => { bump("trust", 3, -20, 40); chem(0.5); return "It stings, but owning it ends the story in a day." + side(8); }],
        ["\"It's fake. Next question.\"", () => { sg().f.lied = true; bump("hype", 4, 0, 100); return "Nobody believes you, but nobody can prove it either. Dana writes your name down." + side(-10); }]] }),
    "5a": () => ({ ch: "The Secret", who: "bud", t: `${sg().bud} pulls you into the trainer's room and shuts the door. "Positive test. If you don't say anything, nobody will ever know. You need me for this run."`,
      o: [["\"I can't cover for you\"", () => { sg().f.truth = true; chem(-1); return `${sg().bud} gets suspended 6 games. The team is worse without him, but you can sleep at night.` + side(12); }],
        ["\"Your secret's safe with me\"", () => { sg().f.cover = true; chem(1); return `${sg().bud} stays on the field and the team keeps rolling. For now.` + side(-12); }]] }),
    "5b": () => ({ ch: "Halftime", who: "media", t: `Five seasons in. Dana Price asks the question everyone's asking: "How do you want to be remembered?"`,
      o: [["\"As a good teammate and a better person\"", () => { bump("morale", 8, 0, 100); return "The quote ends up on a mural downtown." + side(8); }],
        ["\"As the best. Nobody has to like me.\"", () => { S.me.xp += 20; bump("hype", 8, 0, 100); return "You'll earn skill points. You also just made a lot of enemies." + side(-8); }]] }),
    "6a": () => ({ ch: "Two Phone Calls", who: "owner", t: `The owner calls: "Sign long-term at a hometown discount and we'll build this team around you." Ten minutes later, Marcus: "Three contenders want you. Demand a trade and we pick the best one."`,
      o: [["Take the hometown deal", () => { S.me.sal = Math.round(S.me.sal * 0.85 * 10) / 10; S.me.yrs = Math.max(S.me.yrs, 4); chem(1); return `Signed through ${S.year + S.me.yrs - 1}. The city throws you a parade, and you haven't even won anything yet.` + side(10); }],
        ["Demand the trade", () => { const t = tradeMe("Demanded a trade", true); bump("hype", 6, 0, 100); return `Done. You're a ${short(t)} now, one of the best teams in football. Your old fans burn your jersey.` + side(-10); }]] }),
    "6b": () => ({ ch: "Tunnel Vision", who: "rival", t: `Before your game against ${rivName()}'s team, he's waiting in the tunnel. "${S.rival && S.rival.heat >= 3 ? "Been waiting years for this." : "Let's put on a show."}" Cameras are everywhere.`,
      o: [["Shake his hand and walk past", () => { S.rivBoost = 2; return "Locked in (+2 this week)." + side(6); }],
        ["Get in his face", () => { S.me.inj = Math.max(S.me.inj, 1); S.me.injWhy = "Suspended"; if (S.rival) S.rival.heat += 2; bump("hype", 10, 0, 100); return "It turns into a shoving match. The league suspends you 1 game. Worth it?" + side(-12); }]] }),
    "7a": () => sg().f.cover
      ? ({ ch: "The Investigation", who: "media", t: `The league reopened ${sg().bud}'s old test. Investigators want to know what you knew, and Dana Price already has a source.`,
        o: [["Tell the truth, finally", () => { S.me.inj = Math.max(S.me.inj, 2); S.me.injWhy = "Suspended"; sg().f.cover = false; sg().f.redeemed = true; return "You're suspended 2 games for covering it up. People respect that you came clean." + side(15); }],
          ["Blame the training staff", () => { chem(-1); sg().f.blamed = true; return "The head trainer gets fired. You're in the clear. Everybody in the building knows what happened." + side(-15); }]] })
      : ({ ch: "Second Chance", who: "bud", t: `${sg().bud} is back and clean${sg().f.truth ? ", two years after you turned him in" : ""}. He stands up in the locker room: "${sg().f.truth ? "He saved my career. I hated him for a year. He was right." : "This guy has had my back since day one."}"`,
        o: [["Hug it out", () => { chem(1.5); bump("morale", 10, 0, 100); return "The whole room is cheering." + side(8); }],
          ["\"Just play your game, man\"", () => { S.me.xp += 15; return "Keep it business. You'll earn skill points." + side(-4); }]] }),
    "7b": () => ({ ch: "The Sponsor", who: "agent", t: `Marcus: "A sports betting app wants you as its face. $10M. Your foundation people are going to hate it."`,
      o: [["Pass on it", () => { return "Marcus hangs up on you. Then calls back to say he's proud of you." + side(8); }],
        ["Sign it", () => { S.me.earned += 10; bump("hype", 8, 0, 100); return "$10M. Your face is on every phone in America." + side(-10); }]] }),
    "8a": () => ({ ch: "The Kid", who: "coach", t: `The team drafted ${sg().kid} in the first round. Same position as you. Coach: "He grew up with your poster on his wall. He's going to want your job."`,
      o: [["Take him under my wing", () => { sg().f.mentor8 = true; chem(1); return `${sg().kid} is at your house at 6 AM every day. You're slower than you were. He's getting faster.` + side(10); }],
        ["Freeze him out", () => { sg().f.freeze = true; S.me.xp += 30; chem(-1); return `You don't say a word to ${sg().kid} all camp. You train harder than ever. You'll earn skill points.` + side(-10); }]] }),
    "8b": () => sg().f.freeze
      ? ({ ch: "Cold War", who: "media", t: `${sg().kid} tells reporters you haven't spoken to him once. Dana Price: "Is that true?"`,
        o: [["Apologize to him, on camera", () => { sg().f.freeze = false; chem(1.5); return "Two hours later you're running routes together. People didn't think you had it in you." + side(14); }],
          ["\"Good. He should be scared.\"", () => { bump("hype", 6, 0, 100); return "That quote follows you for the rest of your career." + side(-10); }]] })
      : ({ ch: "Passing the Torch", who: "kid", t: `${sg().kid} makes the biggest play of his life and runs straight to you on the sideline.`,
        o: [["Celebrate with him", () => { bump("morale", 12, 0, 100); return "That photo ends up on the front page." + side(6); }],
          ["Remind him whose team this is", () => { S.rivBoost = 2; return "You want it back. +2 next week." + side(-6); }]] }),
    "9a": () => ({ ch: "One More Run", who: "owner", t: `The owner: "There's a star free agent who wants to play with you. We can only afford him if you take less."`,
      o: [["Take the pay cut", () => { S.me.sal = Math.round(S.me.sal * 0.7 * 10) / 10; chem(2); return "He signs the next morning. On paper, you're the best team in football." + side(12); }],
        ["\"Pay me what I'm worth\"", () => { S.me.sal = Math.round(S.me.sal * 1.2 * 10) / 10; chem(-1); return "You get your money. The star signs somewhere else." + side(-10); }]] }),
    "9b": () => ({ ch: "The Last Showdown", who: "rival", t: S.rival && !S.rival.retired ? `${rivName()} says next week is the last time you two will play each other. "One more time. Winner gets the last word."` : `${rivName()} is retired now, but he's in the booth calling your game this week. He says on the air you were "${S.rival && S.rival.heat >= 3 ? "the guy I hated most" : "the guy who made me better"}."`,
      o: [["Thank him on the field", () => { S.rivBoost = 3; if (S.rival) S.rival.heat = 0; return "Respect, finally. +3 this week." + side(8); }],
        ["Win and walk off without a word", () => { S.rivBoost = 4; return "Ice cold. +4 this week." + side(-8); }]] }),
    "10a": () => ({ ch: "The Final Chapter", who: "media", t: `Ten seasons. Dana Price: "Everybody already has their opinion of you. ${(S.rep || 0) >= 30 ? "To most of them, you're a hero." : (S.rep || 0) <= -30 ? "To most of them, you're the villain." : "Most of them still can't decide."} What do you want this year to be?"`,
      o: [["A thank-you tour: every city, every fan", () => { bump("hype", 10, 0, 100); bump("morale", 10, 0, 100); return "Standing ovations, even in enemy stadiums." + side(10); }],
        ["Say what I really think about everybody", () => { bump("hype", 15, 0, 100); return "You light up every podcast in America. Some bridges burn for good." + side(-10); }]] }),
    "10b": () => ({ ch: "How It Ends", who: "owner", t: `The last game of the season is coming. The owner, Marcus, Dana, ${sg().bud}, even ${sg().kid}: everyone is waiting to see how your story ends. One last choice.`,
      o: [["Give the game ball to the fans", () => { const x = side(10); sagaEnding(); return "You toss it into the front row and point at the kid who caught it." + x; }],
        ["Keep the ball. You earned it.", () => { const x = side(-10); sagaEnding(); return "You walk off with it under your arm and don't look back." + x; }]] })
  };
  // the ending you earned
  function sagaEnding() {
    const r = S.rep || 0, f = sg().f;
    if (r >= 30) {
      S.sagaEnd = "hero";
      S.sagaText = `${S.sideLock === "hero" ? "THE LIVING LEGEND" : "THE HERO"}. ${f.found ? "Your foundation has helped thousands of kids. " : ""}${f.gloves ? "The kid with the gloves grew up and plays college ball now. " : ""}${f.redeemed ? "You made mistakes, and then you made them right. " : ""}${f.mentor8 ? `${sg().kid} wears your number. ` : ""}They're building a statue of you outside the stadium.`;
    } else if (r <= -30) {
      S.sagaEnd = "villain";
      S.sagaText = `${S.sideLock === "villain" ? "MOST FEARED" : "THE VILLAIN"}. ${f.blamed ? "A trainer lost his job so you could keep yours. " : ""}${f.sold ? "Somebody still has that video of the kid with the sign. " : ""}${f.freeze ? `${sg().kid} still won't say your name. ` : ""}Every stadium in America booed you. Every one of them sold out to do it. Nobody will ever forget you.`;
    } else {
      S.sagaEnd = "both";
      S.sagaText = "THE ANTIHERO. Half the fans want your statue, the other half want your head. Maybe that's what being great looks like.";
    }
  }
  const WHO = { coach: ["Coach", "neutral"], agent: ["Your agent", "trade"], media: ["Reporter", "focused"], doctor: ["Team doctor", "sad"], rival: ["Rival", ""], mentor: ["Mentor", ""],
    owner: ["The owner", ""], bud: ["Teammate", ""], fan: ["A young fan", ""], kid: ["The rookie", ""] };
  const storyOn = () => !S.noStory;
  const rivalShown = () => storyOn() && S.rival && S.rival.team && !S.rival.retired;
  function queueStory(id) { if (S.noStory) return; S.storyQ = S.storyQ || []; S.done = S.done || {}; if (S.done[id] || S.storyQ.includes(id)) return; S.storyQ.push(id); }
  const curStory = () => (S.storyQ && S.storyQ[0]) || null;
  const sceneOf = (id) => { const [k, a] = id.split(":"); return SCENES[k](a); };
  function answerStory(i) {
    const id = curStory(), sc = sceneOf(id);
    const [label, fx] = sc.o[i];
    const t0 = sideTier();
    let res = fx();
    const t1 = sideTier();
    if (t1.h > t0.h) res += t1.h === 4 ? ` 🌟 SECRET LEVEL 4: LIVING LEGEND. ${HERO4[2]}. You're a hero forever now. There's no going back.` : ` 🦸 Hero ability unlocked: ${HERO_AB[t1.h - 1][1]}!`;
    if (t1.v > t0.v) res += t1.v === 4 ? ` 💀 SECRET LEVEL 4: MOST FEARED. ${VILL4[2]}. You're the villain forever now. There's no going back.` : ` 😈 Villain ability unlocked: ${VILL_AB[t1.v - 1][1]}!`;
    if (t1.h < t0.h) res += ` You lost ${heroList()[t0.h - 1][1]}.`;
    if (t1.v < t0.v) res += ` You lost ${villList()[t0.v - 1][1]}.`;
    S.storyQ.shift(); S.done[id] = true;
    S.journal.unshift({ y: S.year, ch: sc.ch, t: sc.t, pick: label.replace(/"/g, ""), res });
    ui.msg = res;
    if (S.phase === "college" && !curStory()) S.phase = "combine";
    levelUp(); save(); render(true);
  }
  // what just happened -> which chapter is next
  function storyAfterWeek() {
    const m = S.me, rl = role();
    if (S.last && S.last.played && rl.start && !S.done.start && m.yearsPro >= 0 && S.last.line.gs) queueStory("start");
    if (S.last && S.last.gr && S.last.gr[0] === "A" && S.last.line.gs) queueStory("breakout");
    if (m.inj >= 3) queueStory(`injury:${S.year}`);
    const g = myGame(S.week), R = S.rival;
    if (g && R && !R.retired && R.team !== m.team && (g[1] === R.team || g[2] === R.team) && !S.done[`rivalry:${S.year}`]) queueStory(`rivalry:${S.year}`);
    if (g && m.hype >= 55 && rl.start && !S.done.primetime && S.week >= 3) queueStory("primetime");
    if (sagaOn() && S.phase === "season" && S.week === 10 && yr() <= 10) queueStory(`saga:${yr()}b`);
  }
  function storySeasonStart() {
    if (sagaOn() && yr() <= 10) queueStory(`saga:${yr()}a`);
    if (!S.mentor && S.me.yearsPro === 0 && storyOn()) { S.mentor = pickMentor(); if (S.mentor) queueStory("mentor"); }
    if (S.mentor && S.flags.mentor && !S.done.mentorBye && !mentorHere()) {
      S.mentor.gone = TEAMS.some((t) => S.R[t].some((p) => p.n === S.mentor.n)) ? "left" : "retired";
      queueStory("mentorBye");
    }
    storyAfterWeek();
  }
  function storyOffseason() {
    const m = S.me, R = S.rival;
    const rv = S.rivalry || { me: 0, him: 0 };
    if (R && !R.retired && R.team && (R.seasons.length === 1 || S.year % 3 === 0 || Math.abs(rv.me - rv.him) <= 1)) queueStory(`rivalSeason:${S.year}`);
    if (m.yearsPro >= 2 && m.trust >= 12 && !S.done.captain) queueStory("captain");
    if (m.yearsPro >= 6 && m.rating >= 85 && !S.done.rookie) queueStory("rookie");
    if (R && R.retired && !S.done.rivalRetires) queueStory("rivalRetires");
    if (m.yrs <= 1 && m.rating >= 84 && !S.done.holdout) queueStory("holdout");
    if (m.age >= 30 && m.rings === 0 && !S.flags.farewell) queueStory("ringChase");
    if (m.age >= 35 && !S.flags.farewell) queueStory("lastRide");
  }
  function rivalSeasonEnd() {
    const R = S.rival; if (!R || R.retired || !R.team) return;
    R.seasons.push({ y: S.year, t: R.team, r: R.rating, st: Object.assign({}, R.sea) });
    const k = headline(); S.rivalry = S.rivalry || { me: 0, him: 0 };
    if (S.me.sea[k] >= R.sea[k]) S.rivalry.me++; else S.rivalry.him++;
  }
  function rivalOffseason() {
    const R = S.rival; if (!R || R.retired) return;
    R.age++; R.yearsPro++;
    R.rating = clamp(R.rating + (R.age <= 25 ? ri(2, 5) : R.age <= 28 ? ri(0, 3) : R.age <= 31 ? ri(-1, 1) : R.age <= 35 ? ri(-2, 0) : ri(-3, -1)), 55, 99);
    if (R.age <= 32 && R.rating < S.me.rating - 3) R.rating = clamp(S.me.rating - ri(0, 3), 55, 99);    // he keeps up with you
    R.sea = blank();
    if (R.age >= 37 || (R.age >= 34 && R.rating < 78 && chance(0.5))) R.retired = true;
    else if (chance(0.12)) R.team = pick(TEAMS.filter((t) => t !== R.team && t !== S.me.team));
  }

  function speaker(who) {
    if (who === "rival" && S.rival && S.rival.look && ART.img) return `<span class="cr-head" style="width:56px;height:56px">${avatar(S.rival.look, S.rival.heat >= 2 ? "mad" : "neutral", 56, true)}</span>`;
    if (who === "mentor" && S.mentor && S.mentor.look && ART.img) return `<span class="cr-head" style="width:56px;height:56px">${avatar(S.mentor.look, "happy", 56, true)}</span>`;
    if (who === "rival" && S.rival) return `<span class="cr-jersey" style="--jt:${tint(S.rival.team || "LV")};width:54px;height:54px;font-size:22px">${esc(S.rival.num)}</span>`;
    if (who === "mentor" && S.mentor) return `<span class="cr-jersey" style="--jt:${tint(S.mentor.t)};width:54px;height:54px;font-size:15px">${esc(S.mentor.s)}</span>`;
    if (S.me.team && WHO[who] && WHO[who][1]) return `<span class="cr-spk">${gmImg(S.me.team, WHO[who][1], 56)}</span>`;
    return `<span class="cr-spk cr-spk-e">${{ coach: "🏈", agent: "💼", media: "🎙️", doctor: "🩺", owner: "🏢", bud: "🤝", fan: "🧢", kid: "🌟" }[who] || "🏈"}</span>`;
  }
  function storyCard() {
    const id = curStory(), sc = sceneOf(id);
    const n = (S.journal || []).length + 1;
    const name = who => (who === "rival" ? S.rival.name : who === "mentor" ? S.mentor.n : WHO[who][0]);
    const saga = id.startsWith("saga:");
    const nm = (who) => (who === "bud" ? sg().bud : who === "kid" ? sg().kid : who === "media" && saga ? "Dana Price" : who === "agent" && saga ? "Marcus Vale" : name(who));
    return `<div class="cr-card cr-story${saga ? " cr-saga" : ""}"><p class="cr-eye">${saga ? `SEASON ${yr()} OF 10 · ` : ""}CHAPTER ${n} · ${esc(sc.ch.toUpperCase())}</p>
      <div class="cr-say">${speaker(sc.who)}<div><b>${esc(nm(sc.who))}</b><p>${esc(sc.t)}</p></div></div>
      <div class="cr-opts">${sc.o.map(([l], i) => `<button class="cr-opt${saga ? (i === 0 ? " hero" : " vill") : ""}" data-st="${i}">${saga ? (i === 0 ? "🦸 " : "😈 ") : ""}${esc(l)}</button>`).join("")}</div></div>`;
  }
  function collegeView() {
    const m = S.me;
    return `<div class="fr-result cr-sum">${jersey(100, "neutral", true)}<span class="fr-eyebrow">${esc(m.college.toUpperCase())} · SENIOR YEAR</span><h2 class="fr-big">${esc(m.name)}</h2>
      <p class="in-note">${m.pos} · Rating ${m.rating} · Potential ${m.pot}</p></div>${curStory() ? storyCard() : ""}`;
  }
  // level 4 before you reach it: you can see there's something there, but not what
  function secret4(cls) {
    const G = "ΔΞΨΩλψ§¥¤‡†ƒΣ#%&@▓▒░█";
    const junk = (n) => Array.from({ length: n }, () => (Math.random() < 0.15 ? " " : G[Math.floor(Math.random() * G.length)])).join("").trim();
    return `<ol class="cr-lad"><li class="${cls} l4hid"><span>❓</span><div><b>${junk(11)}</b><em>LEVEL 4 · ???</em><p>${junk(28)}</p><p class="cost">${junk(18)}</p></div></li></ol>`;
  }
  // the hero/villain meter and both ability ladders
  function sideView() {
    const r = S.rep || 0, T = sideTier(), done = Object.keys(S.done || {}).filter((k) => k.startsWith("saga:")).length;
    const title = T.h === 4 ? "🌟 " + HERO4[1] : T.v === 4 ? "💀 " + VILL4[1] : T.h ? "🦸 " + HERO_AB[T.h - 1][1] : T.v ? "😈 " + VILL_AB[T.v - 1][1] : r > 0 ? "Leaning hero" : r < 0 ? "Leaning villain" : "Undecided";
    const ticks = [-110, -70, -30, 30, 70, 110].map((x) => `<u style="left:${(x + 155) / 3.1}%"></u>`).join("");
    const lad = (L, got, cls, ic) => L.map(([n, nm, gain, cost], i) => i === 3
      ? `<li class="${cls} on l4"><span>${cls === "hero" ? "🌟" : "💀"}</span><div><b>${nm}</b><em>SECRET LEVEL 4 · LOCKED IN FOR GOOD</em><p>✅ ${esc(gain)}</p><p class="nocost">No cost. No going back.</p></div></li>`
      : `<li class="${cls}${i < got ? " on" : ""}"><span>${i < got ? ic : "🔒"}</span><div><b>${nm}</b><em>${n} ${cls === "hero" ? "hero" : "villain"}</em><p>✅ ${esc(gain)}</p><p class="cost">⚠️ ${esc(cost)}</p></div></li>`).join("");
    return `<h2 class="fr-h2">Hero or villain</h2>
      <div class="cr-card cr-side"><p class="cr-eye">${S.sagaEnd ? "STORY COMPLETE" : `THE SAGA · ${done} OF 20 CHAPTERS`}</p><b class="cr-sidet">${title}</b>
        <div class="cr-rep2"><span>😈</span><i>${ticks}<b style="left:${(r + 155) / 3.1}%"></b></i><span>🦸</span></div>
        <p class="in-note">${r > 0 ? `Hero ${r}` : r < 0 ? `Villain ${-r}` : "Right in the middle"}. Every big choice pushes you one way. Go further down a road to unlock more of its abilities, but every ability costs you something.</p></div>
      ${S.sagaText ? `<div class="cr-card cr-epi cr-end ${S.sagaEnd}"><p class="cr-eye">HOW YOUR STORY ENDED</p><p class="cr-q">${esc(S.sagaText)}</p></div>` : ""}
      <div class="cr-ladders"><div><h3>🦸 Hero road</h3><ol class="cr-lad">${lad(heroList(), T.h, "hero", "🦸")}${T.h < 4 ? secret4("hero") : ""}</ol></div>
        <div><h3>😈 Villain road</h3><ol class="cr-lad">${lad(villList(), T.v, "vill", "😈")}${T.v < 4 ? secret4("vill") : ""}</ol></div></div>`;
  }
  function storyTab() {
    const R = S.rival, k = headline();

    let h = `<button class="cr-link" id="cr-look">✏️ Change your look</button>`;
    if (R) {
      const rv = S.rivalry || { me: 0, him: 0 };
      h += `<h2 class="fr-h2">Your rival</h2><div class="cr-card cr-rivcard"><div class="cr-say">${speaker("rival")}<div><b>${esc(R.name)}</b><p>${R.pos} · ${R.team ? esc(short(R.team)) : esc(R.college)} · ${R.retired ? "Retired" : `${R.rating} OVR · age ${R.age}`}</p></div></div>
        <div class="cr-vs"><div><span>You</span><b>${fmt(S.me.sea[k])}</b><em>${fmt(S.me.car[k])} career</em></div><div class="mid">${esc(statWord(k))}<br><small>seasons won</small><strong>${rv.me}-${rv.him}</strong></div><div><span>${esc(R.name.split(" ").slice(-1)[0])}</span><b>${fmt(R.sea[k])}</b><em>${fmt(R.car[k])} career</em></div></div>
        <p class="in-note">Bad blood: ${"🔥".repeat(clamp(R.heat, 0, 5)) || "none"}</p></div>`;
    }
    if (S.mentor) h += `<h2 class="fr-h2">Mentor</h2><div class="cr-card"><div class="cr-say">${speaker("mentor")}<div><b>${esc(S.mentor.n)}</b><p>${S.flags.mentor ? (mentorHere() ? "Training with you. You improve faster." : "Not your teammate anymore, but still in your corner.") : "You turned him down."}</p></div></div></div>`;
    h += sideView();
    if (S.epilogue) h += `<div class="cr-card cr-epi"><p class="cr-eye">EPILOGUE</p><p class="cr-q">${esc(S.epilogue)}</p></div>`;
    h += `<h2 class="fr-h2">Your story</h2>`;
    h += (S.journal || []).length ? `<ol class="cr-journal">${S.journal.map((j, i) => `<li><span>Ch. ${S.journal.length - i} · ${j.y}</span><b>${esc(j.ch)}</b><p>${esc(j.t)}</p><p class="pk">You: ${esc(j.pick)}</p><p class="rs">${esc(j.res)}</p></li>`).join("")}</ol>` : `<div class="fh-empty">Your story starts soon.</div>`;
    return h;
  }

  // =================== rendering ===================
  function jersey(size, mood, full) {
    const m = S.me;
    const img = m.look && avatar(m.look, mood || "neutral", full ? size * 1.45 : size, !full);
    if (img) return full ? img : `<span class="cr-head" style="width:${size}px;height:${size}px">${img}</span>`;
    return `<span class="cr-jersey" style="--jt:${tint(m.team || "BUF")};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">${esc(m.num)}</span>`;
  }
  function header() {
    const m = S.me, rl = m.team && S.phase !== "retired" ? role() : null;
    const status = S.phase === "season" ? `${S.year} · Week ${S.week}` : S.phase === "playoffs" ? `${S.year} playoffs` : S.phase === "offseason" ? `${S.year} offseason` : "Retired";
    const tabs = [["home", "Home"], ...(storyOn() ? [["story", "Story"]] : []), ["league", "League"], ["stats", "Stats"], ["team", "Team"], ["player", "Player"]];
    return `<div class="fh cr-h">
      <div class="fh-top">${jersey(46)}
        <div class="fh-name"><b>${esc(m.name)}</b><span>${m.pos}${rl ? ` · ${short(m.team)} · ${rl.start ? "Starter" : "Backup"}` : S.phase === "retired" ? " · Retired" : ""} · Age ${m.age}</span></div>
        <div class="cr-ovr"><b>${m.rating}</b><span>${m.sp ? `⭐ ${m.sp} pts` : "OVR"}</span></div>
      </div>
      <p class="cr-status">${status}${m.inj > 0 && S.phase !== "retired" ? ` · <em>${m.injWhy || "Injured"} (${m.inj} wk)</em>` : ""}</p>
      <nav class="fh-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="fh-tab${ui.tab === k ? " on" : ""}" data-tab="${k}">${l}${k === "player" && m.skills && (m.sp >= 1 || pendingAbility()) ? "<i>!</i>" : ""}</button>`).join("")}</nav>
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
    if (L.bye) return `<div class="cr-card"><p class="cr-eye">LAST WEEK</p><b>Bye week</b><p class="in-note">${L.healed ? (S.me.inj > 0 ? `The bye counted toward your injury. ${S.me.inj} more week${S.me.inj > 1 ? "s" : ""} out.` : "You healed up over the bye. You're back!") : "You got some rest."}</p></div>`;
    const m = S.me;
    return `<div class="cr-card cr-res ${L.won ? "w" : "l"}">
      <p class="cr-eye">${L.po ? L.po.toUpperCase() : `WEEK ${L.wk}`} · ${L.home ? "vs" : "@"} ${esc(short(L.opp)).toUpperCase()}</p>
      <div class="cr-score">${jersey(48, L.won ? "happy" : L.out ? "sad" : "mad")}<b>${L.won ? "W" : "L"} ${L.us}-${L.them}</b>${L.gr ? `<span class="cr-grade g${L.gr[0]}">${L.gr}</span>` : ""}</div>
      <p class="cr-line">${L.out ? "Out injured" : esc(lineText(L.line))}</p>
      ${L.played && POS[m.pos].off && L.fp ? `<p class="in-note">${L.fp} fantasy points</p>` : ""}
      ${L.riv && storyOn() ? `<p class="cr-rivline">🔥 ${esc(S.rival.name)}: ${esc(lineText(L.riv, S.rival.pos))}</p>` : ""}
      ${(L.recs || []).map((r) => `<p class="cr-rec">${esc(r)}</p>`).join("")}
      ${ui.up ? `<p class="cr-up">⭐ +${ui.up} skill point${ui.up > 1 ? "s" : ""}</p>` : ""}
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
      if (curStory()) return h + storyCard();
      if (S.ev) return h + eventCard();
      h += upBanner();
      const opp = g ? (g[1] === m.team ? g[2] : g[1]) : null;
      h += `<div class="fh-next"><span>WEEK ${S.week} · ${r[0]}-${r[1]}</span>
        <b>${g ? `${g[2] === m.team ? "vs" : "@"} ${esc(full(opp))}` : "Bye week"}</b>
        <p class="cr-nextsub">${m.inj > 0 ? `You're out (${m.inj} more wk).` : rl.start ? `You're starting at ${rl.label}.` : `You're ${rl.label} on the depth chart. Play well to win the job.`}</p>
        </div>`;
      h += goalsCard();
      h += `<div class="cr-snapwrap">${snapshot()}</div>`;
    } else if (S.phase === "playoffs") {
      const po = S.po;
      h += resultCard(S.last);
      if (curStory()) return h + storyCard();
      h += `<div class="fh-next"><span>PLAYOFFS · ${DIV_OF[m.team].slice(0, 3)} #${po.seed} SEED</span><b>${ROUNDS[po.round]}</b></div>`;
      h += goalsCard();
      h += `<div class="cr-snapwrap">${snapshot()}</div>`;
    } else if (S.phase === "offseason") h += curStory() ? storyCard() : offseason();
    else if (S.phase === "retired") h += curStory() ? storyCard() : retiredView();
    return h;
  }

  // ---------- season goals: 3 things to chase every season, each worth skill points ----------
  const GOAL_BASE = { QB: ["py", 4000], RB: ["ry", 1100], WR: ["rcy", 1100], TE: ["rcy", 800], EDGE: ["sk", 10], IDL: ["sk", 7], LB: ["tk", 110], CB: ["pd", 15], S: ["tk", 90] };
  const GOAL_SP = 2, GOAL_ALL = 3;                                     // addSP doubles: 4 points a goal, +6 for all three
  function makeGoals() {
    const m = S.me, rl = role(), [k, base] = GOAL_BASE[m.pos];
    const f = rl.start ? clamp((m.rating - 60) / 25, 0.45, 1.15) : 0.35;
    const raw = base * f, big = base >= 500;
    const target = big ? Math.max(100, Math.round(raw / 50) * 50) : Math.max(1, Math.round(raw));
    const rank = TEAMS.map((x) => [x, teamStrength(x).ovr]).sort((a, b) => b[1] - a[1]).findIndex((x) => x[0] === m.team);
    const team = rank < 12 ? { id: "po", t: "Make the playoffs" } : rank < 22 ? { id: "w", t: "Win 9 games", n: 9 } : { id: "w", t: "Win 7 games", n: 7 };
    const me = !rl.start ? { id: "start", t: "Win the starting job" } : m.rating >= 82 ? { id: "pb", t: "Make the Pro Bowl" } : { id: "a", t: "Get an A grade in 3 games", n: 3 };
    S.goals = { y: S.year, list: [{ id: "stat", k, n: target, t: `${fmt(target)} ${statWord(k)}` }, team, me].map((g) => Object.assign(g, { done: false })), all: false };
  }
  function goalProg(g) {
    const m = S.me;
    if (g.id === "stat") return [m.sea[g.k] || 0, g.n];
    if (g.id === "w") return [S.rec[m.team][0], g.n];
    if (g.id === "a") return [(S.log || []).filter((L) => L.gr && L.gr[0] === "A").length, g.n];
    return null;
  }
  // checks goals and pays out; final = the season is over (the Pro Bowl is decided then)
  function checkGoals(final) {
    if (!S.goals || S.goals.y !== S.year) return [];
    const hit = [];
    for (const g of S.goals.list) {
      if (g.done) continue;
      const p = goalProg(g);
      let ok = p ? p[0] >= p[1] : false;
      if (g.id === "po") ok = !!(S.po && S.po.seed);
      if (g.id === "start") ok = role().start;
      if (g.id === "pb") ok = final && ((S.off && S.off.aw) || []).some((a) => a === "Pro Bowl" || a === "First-team All-Pro" || a === "MVP");
      if (ok) { g.done = true; hit.push(g); addSP(GOAL_SP); }
    }
    if (!S.goals.all && S.goals.list.every((g) => g.done)) { S.goals.all = true; addSP(GOAL_ALL); hit.push({ t: "All three goals", bonus: true }); }
    if (hit.length) {
      ui.goalHits = (ui.goalHits || []).concat(hit);
      ui.msg = hit.map((g) => g.bonus ? `🏅 All three season goals! +${GOAL_ALL * 2} skill points` : `🎯 Goal done: ${g.t}. +${GOAL_SP * 2} skill points`).join(" ");
    }
    return hit;
  }
  function goalsCard() {
    if (!S.goals || S.goals.y !== S.year) makeGoals();
    const G = S.goals, n = G.list.filter((g) => g.done).length, over = S.phase !== "season";
    return `<div class="cr-goals"><div class="cr-goalh"><b>🎯 ${S.year} goals</b><span>${n}/3 · +${GOAL_SP * 2} pts each${G.all ? " · 🏅 all done" : `, +${GOAL_ALL * 2} for all 3`}</span></div>
      ${G.list.map((g) => {
        const p = goalProg(g), pct = g.done ? 100 : p ? Math.min(100, Math.round(p[0] / p[1] * 100)) : 0;
        const right = g.done ? "✓" : p ? `${fmt(p[0])}/${fmt(p[1])}` : g.id === "pb" ? "end of season" : over ? "✗" : "—";
        return `<div class="cr-goal${g.done ? " done" : ""}"><span>${esc(g.t)}</span><em>${right}</em><i><b style="width:${pct}%"></b></i></div>`;
      }).join("")}</div>`;
  }
  function upBanner() {
    const m = S.me, pa = m.skills && pendingAbility();
    if (!m.skills || (!pa && (m.sp || 0) < 3)) return "";
    return `<button class="cr-upb" data-tab="player">${pa ? `🔓 New ability unlocked at ${pa[0]}! Pick it →` : `⭐ You have ${m.sp} skill points. Upgrade your player →`}</button>`;
  }
  function snapshot() {
    const m = S.me, s = m.sea, k = KEY[m.pos];
    return `<h2 class="fr-h2">${S.year} season</h2>
      <div class="cr-tiles">${k.slice(0, 4).map((x) => `<div><b>${fmt(s[x])}</b><span>${x === "pd" ? "Passes defended" : STAT_NAME[x]}</span></div>`).join("")}</div>
      ${rivalShown() ? `<p class="cr-rivbar">🔥 You ${fmt(s[k[0]])} · ${esc(S.rival.name)} ${fmt(S.rival.sea[k[0]])} <span>${esc(statWord(k[0]))}</span></p>` : ""}
      ${posRankLine()}
      ${goatLine()}
      ${divTable()}
      <p class="in-note">${m.yrs} year${m.yrs === 1 ? "" : "s"} left on your deal · ${money(m.sal)} a year</p>`;
  }
  // where you rank at your position this season (League -> Leaders)
  function leaders(k) {
    const m = S.me, rows = Object.values(S.lg || {}).map((r) => ({ n: r.n, t: r.t, p: r.p, v: r.st[k] || 0 }));
    rows.push({ n: m.name, t: m.team, p: m.pos, v: m.sea[k], me: true });
    if (S.rival && S.rival.team && !S.rival.retired) rows.push({ n: S.rival.name, t: S.rival.team, p: S.rival.pos, v: S.rival.sea[k], riv: storyOn() });
    const o = duo();       // Story Mode: the other boy is in the same league
    if (o && o.me && o.me.team && o.me.sea && o.year === S.year && o.phase !== "retired") rows.push({ n: o.me.name, t: o.me.team, p: o.me.pos, v: o.me.sea[k] || 0, duo: true });
    return rows.sort((a, b) => b.v - a.v);
  }
  function posRankLine() {
    const k = headline(), L = leaders(k), i = L.findIndex((r) => r.me) + 1;
    if (!S.me.sea.g) return "";
    return `<p class="cr-rankline">You're <b>#${i}</b> in the NFL in ${esc(statWord(k))}</p>`;
  }
  function divTable() {
    const t = S.me.team, div = DIVS[DIV_OF[t]].slice().sort((a, b) => S.rec[b][0] - S.rec[a][0] || (S.rec[b][2] - S.rec[b][3]) - (S.rec[a][2] - S.rec[a][3]));
    return `<h2 class="fr-h2">${esc(DIV_OF[t])}</h2><ol class="cr-div">${div.map((x) => `<li class="${x === t ? "me" : ""}"><b>${esc(short(x))}</b><em>${S.rec[x][0]}-${S.rec[x][1]}</em></li>`).join("")}</ol>`;
  }
  function leagueTab() {
    const v = ui.lv || "leaders";
    let h = `<div class="fr-seg fh-seg">${[["leaders", "Leaders"], ["standings", "Standings"], ["scores", "Scores"]].map(([k, l]) => `<button class="fr-segb${v === k ? " on" : ""}" data-lv="${k}">${l}</button>`).join("")}</div>`;
    if (!S.rec) return h + `<div class="fh-empty">The season hasn't started.</div>`;
    if (v === "leaders") {
      const mine = KEY[S.me.pos], all = ["py", "ptd", "ry", "rtd", "rec", "rcy", "rctd", "tk", "sk", "dint", "pd"];
      const keys = [...mine, ...all.filter((x) => !mine.includes(x))], k = keys.includes(ui.lk) ? ui.lk : keys[0];
      const L = leaders(k), i = L.findIndex((r) => r.me);
      const row = (r, n) => `<li class="${r.me ? "me" : ""}${r.riv ? " riv" : ""}${r.duo ? " duo" : ""}"><span>${n}</span><b>${esc(r.n)}${r.me ? " (you)" : r.riv ? " 🔥" : r.duo ? " 👥" : ""}</b><em>${esc(short(r.t))} · ${r.p || ""}</em><strong>${fmt(r.v)}</strong></li>`;
      h += `<div class="fr-chips">${keys.map((x) => `<button class="fr-chip${x === k ? " on" : ""}" data-lk2="${x}">${esc(x === "pd" ? "Passes defended" : STAT_NAME[x])}</button>`).join("")}</div>
        <p class="fh-sub">${S.year} NFL leaders · everyone</p>
        <ol class="cr-leaders">${L.slice(0, 15).map((r, j) => row(r, j + 1)).join("")}${(() => { const di = L.findIndex((r) => r.duo), extra = [i, di].filter((x) => x >= 15).sort((a, b) => a - b); return extra.length ? `<li class="gap">…</li>${extra.map((x) => row(L[x], x + 1)).join("")}` : ""; })()}</ol>`;
    } else if (v === "standings") {
      for (const conf of ["AFC", "NFC"]) {
        h += `<h2 class="fr-h2">${conf}</h2><div class="cr-stand">`;
        for (const d of Object.keys(DIVS).filter((x) => x.startsWith(conf))) {
          const div = DIVS[d].slice().sort((a, b) => S.rec[b][0] - S.rec[a][0] || (S.rec[b][2] - S.rec[b][3]) - (S.rec[a][2] - S.rec[a][3]));
          h += `<div><p class="fh-sub">${esc(d.slice(4))}</p><ol class="cr-div">${div.map((x) => `<li class="${x === S.me.team ? "me" : ""}"><b>${esc(short(x))}</b><em>${S.rec[x][0]}-${S.rec[x][1]}</em></li>`).join("")}</ol></div>`;
        }
        h += `</div>`;
      }
    } else {
      const wk = clamp(ui.sw || Math.max(1, S.week - 1), 1, 18);
      const games = S.sched.filter((g) => g[0] === wk);
      h += `<div class="cr-wkpick"><button data-sw="${wk - 1}" ${wk <= 1 ? "disabled" : ""}>‹</button><b>Week ${wk}</b><button data-sw="${wk + 1}" ${wk >= 18 ? "disabled" : ""}>›</button></div>
        <ol class="cr-scores">${games.map((g) => {
          const done = g[3] != null, mine = g[1] === S.me.team || g[2] === S.me.team;
          return `<li class="${mine ? "me" : ""}"><span class="${done && g[3] > g[4] ? "w" : ""}">${esc(short(g[1]))} <b>${done ? g[3] : ""}</b></span><i>@</i><span class="${done && g[4] > g[3] ? "w" : ""}">${esc(short(g[2]))} <b>${done ? g[4] : ""}</b></span></li>`;
        }).join("")}</ol>`;
    }
    return h;
  }
  // ---------- the season recap: your stats count up, with where you ranked at your position and in the NFL ----------
  const REVIEW = {
    QB: [["py"], ["ptd"], ["cmpPct", "Completion %"], ["int", "Interceptions", true], ["ry"], ["rtd"]],
    RB: [["ry"], ["rtd"], ["ypc", "Yards per carry"], ["scrim", "Scrimmage yards"], ["rec"], ["rcy"]],
    WR: [["rcy"], ["rec"], ["rctd"], ["ypr", "Yards per catch"]],
    TE: [["rcy"], ["rec"], ["rctd"], ["ypr", "Yards per catch"]],
    EDGE: [["sk"], ["tk"], ["ff", "Forced fumbles"]], IDL: [["sk"], ["tk"], ["ff", "Forced fumbles"]],
    LB: [["tk"], ["sk"], ["dint"], ["pd", "Passes defended"]],
    CB: [["dint"], ["pd", "Passes defended"], ["tk"]], S: [["tk"], ["dint"], ["pd", "Passes defended"]]
  };
  const derived = (st, k) => k === "cmpPct" ? (st.att ? st.cmp / st.att * 100 : 0) : k === "ypc" ? (st.car ? st.ry / st.car : 0)
    : k === "ypr" ? (st.rec ? st.rcy / st.rec : 0) : k === "scrim" ? st.ry + st.rcy : (st[k] || 0);
  // rate stats only count players with enough volume (e.g. 200 passes, 100 carries, 30 catches)
  const qualifies = (st, k) => k === "cmpPct" || k === "int" ? st.att >= 200 : k === "ypc" ? st.car >= 100 : k === "ypr" ? st.rec >= 30 : true;
  function seasonRanks(k, mine, low, rate) {
    const m = S.me, rows = Object.values(S.lg || {}).map((r) => ({ p: r.p, st: r.st }));
    if (S.rival && S.rival.team && !S.rival.retired) rows.push({ p: S.rival.pos, st: S.rival.sea });
    const pool = rows.filter((r) => qualifies(r.st, k));
    const better = (r) => (low ? derived(r.st, k) < mine : derived(r.st, k) > mine);
    const posRank = pool.filter((r) => r.p === m.pos && better(r)).length + 1;
    const nflRank = rate || low ? null : pool.filter(better).length + 1;
    return { posRank, nflRank, ok: qualifies(m.seasons[m.seasons.length - 1].st, k) };
  }
  function seasonReview(last) {
    const m = S.me, st = last.st, anim = ui.reviewed !== S.year;
    const [w, l] = last.rec.split("-");
    const tiles = (REVIEW[m.pos] || []).map(([k, label, low], i) => {
      const rate = ["cmpPct", "ypc", "ypr"].includes(k), v = derived(st, k), dec = rate ? 1 : 0;
      const R = st.g ? seasonRanks(k, v, low, rate) : { ok: false };
      const top = R.ok && R.posRank <= 5;
      return `<div class="cr-rv${top ? " top" : ""}" style="animation-delay:${anim ? 0.35 + i * 0.12 : 0}s">
        <span>${esc(label || STAT_NAME[k])}</span><b data-count="${v.toFixed(dec)}" data-dec="${dec}">${anim ? (0).toFixed(dec) : (dec ? v.toFixed(1) : fmt(v))}</b>
        ${R.ok ? `<em>${low ? "Fewest: " : ""}<i>#${R.posRank}</i> ${m.pos}${R.nflRank ? ` · <i>#${R.nflRank}</i> NFL` : ""}</em>` : `<em class="na">${st.g ? "Not enough to rank" : "Didn't play"}</em>`}
      </div>`;
    }).join("");
    return `<div class="fr-result cr-sum cr-review${anim ? " anim" : ""}">${gmImg(m.team, last.res === "Won the Super Bowl" ? "happy" : "neutral", 110)}
      <span class="fr-eyebrow">${S.year} SEASON · YEAR ${m.yearsPro + 1}</span>
      <h2 class="fr-big"><span data-count="${w}">${anim ? 0 : w}</span>-<span data-count="${l}">${anim ? 0 : l}</span></h2>
      <p class="fr-headline">${esc(last.res)}${last.res === "Won the Super Bowl" ? " 🏆" : ""}</p>
      <p class="in-note">${st.g} games · ${st.gs} starts</p>
      <div class="cr-rvgrid">${tiles}</div></div>`;
  }
  // count the numbers up the first time you see a season's recap
  function runCounters() {
    const box = app.querySelector(".cr-review.anim");
    if (!box) return;
    ui.reviewed = S.year;
    const els = [...box.querySelectorAll("[data-count]")], t0 = performance.now(), dur = 1100;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      for (const el of els) {
        const to = Number(el.dataset.count), dec = Number(el.dataset.dec || 0), v = to * e;
        el.textContent = dec ? v.toFixed(dec) : Math.round(v).toLocaleString();
      }
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function offseason() {
    const m = S.me, o = S.off, last = m.seasons[m.seasons.length - 1];
    let h = seasonReview(last);
    h += upBanner();
    h += legendClimb(o.leg) || goatLine();
    if (o.aw.length) h += `<h2 class="fr-h2">Awards</h2><div class="cr-awards">${o.aw.map((a) => `<span class="cr-aw">🏅 ${esc(a)}</span>`).join("")}</div>`;
    if (S.goals && S.goals.y === S.year) h += goalsCard();
    if (o.step === "review") {
      if (m.yrs <= 1 && m.age < maxAge(m)) {
        o.offers = o.offers || offers();
        h += `<h2 class="fr-h2">Your contract is up</h2><p class="in-note">Pick where you'll play next. Team rating shows how good each team is.</p>
          <div class="cr-offers">${o.offers.map((x, i) => `<button class="cr-offer" data-offer="${i}">${gmImg(x.t, "happy", 40)}<span><b>${esc(short(x.t))}${x.home ? " (stay)" : ""}${x.contender ? " 💍 Contender" : ""}</b><em>${x.yrs} yr · ${money(x.sal)}/yr · team ${x.ovr} OVR</em></span></button>`).join("")}</div>`;
      } else if (m.age >= maxAge(m)) {
        h += `<div class="fh-next"><span>OFFSEASON</span><b>Your body says it's time.</b><p class="cr-nextsub">Nobody plays ${m.pos} at ${m.age + 1}. That's a career.</p><button class="fh-go" id="cr-retire2">Walk off into the sunset</button></div>`;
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
    if (S.flags.farewell && S.flags.farewellYear === S.year) return h.replace(/<div class="fh-next">[\s\S]*$/, "") + `<div class="fh-next"><span>FAREWELL TOUR</span><b>That's a career.</b><button class="fh-go" id="cr-retire2">Walk off into the sunset</button></div>`;
    if (m.yearsPro >= 2 || m.age >= 33) h += `<button class="cr-link cr-retire" id="cr-retire">Retire</button>`;
    return h;
  }
  function retiredView() {
    const m = S.me;
    const cnt = (a) => m.awards.filter((x) => x.a === a).length;
    return `<div class="fr-result cr-sum">${jersey(110, "happy", true)}<span class="fr-eyebrow">${m.yearsPro + 1} SEASONS · ${S.year - m.yearsPro}-${S.year}</span>
      <h2 class="fr-big cr-hof">${esc(S.hof)}</h2>
      <p class="in-note">Legacy score ${S.hofScore} · ${cnt("Pro Bowl")} Pro Bowls · ${cnt("First-team All-Pro")} All-Pro · ${m.rings} ring${m.rings === 1 ? "" : "s"} · ${money(m.earned)} earned</p></div>
      <button class="cr-goatline big" data-goat>${S.legP >= LEG_N ? "🐐 The Greatest of All Time" : S.legP ? `🏛️ #${legRank(S.legP)} on the all-time Legends list` : "🏛️ Unranked on the Legends list"}</button>
      ${S.sagaText ? `<div class="cr-card cr-epi cr-end ${S.sagaEnd}"><p class="cr-eye">${S.sagaEnd === "hero" ? "🦸 HOW YOUR STORY ENDED" : S.sagaEnd === "villain" ? "😈 HOW YOUR STORY ENDED" : "⚖️ HOW YOUR STORY ENDED"}</p><p class="cr-q">${esc(S.sagaText)}</p></div>` : ""}
      ${S.epilogue ? `<div class="cr-card cr-epi"><p class="cr-eye">EPILOGUE</p><p class="cr-q">${esc(S.epilogue)}</p></div>` : ""}
      <h2 class="fr-h2">Career</h2><p class="cr-line">${esc(lineText(Object.assign({}, m.car)))}</p>
      ${(m.fam || []).length ? `<h2 class="fr-h2">Family legacy</h2><ol class="cr-div">${m.fam.map((x) => `<li><b>${esc(x.name)} <small>#${esc(x.num)} ${esc(x.pos)}</small></b><em>${esc(x.hi)}</em></li>`).join("")}<li class="me"><b>${esc(m.name)}</b><em>${esc(S.hof)}</em></li></ol>` : ""}
      <button class="fh-go cr-again" id="cr-son">👶 Start his son's career</button>
      <p class="in-note">Legacy mode: his son starts high school in College Career with the family name, his number and a head start.</p>
      <button class="cr-link" id="cr-newc">Start a new career</button>
      <button class="cr-link" id="cr-loadopen">📂 Load a career</button>`;
  }
  // legacy: hand the family to College Career, where the son starts high school
  function startSon() {
    const m = S.me, cnt = (a) => m.awards.filter((x) => x.a === a).length, last = m.name.trim().split(/\s+/).slice(-1)[0] || m.name.trim();
    const hi = [S.hof, m.rings ? `${m.rings} ring${m.rings > 1 ? "s" : ""}` : "", cnt("Pro Bowl") ? `${cnt("Pro Bowl")} Pro Bowls` : ""].filter(Boolean).join(" · ");
    const fam = (m.fam || []).concat({ name: m.name, pos: m.pos, num: m.num, hi, gen: (m.fam || []).length + 1 });
    try { localStorage.setItem("bhg-legacy-next", JSON.stringify({ last, num: m.num, pos: m.pos, skin: m.look && m.look.skin, fam })); } catch (e) { /* ignore */ }
    location.href = "college.html?legacy";
  }

  // ---------- Legends views ----------
  function legChips(L) {
    const [, , , t, mvp, ap, pb, old] = L;
    return `<span class="cr-lgc">${t ? `${old ? "🏆" : "💍"} ${t}${old ? ` NFL title${t > 1 ? "s" : ""}` : ""}` : "💍 0"}</span>${mvp ? `<span class="cr-lgc">MVP ${mvp}</span>` : ""}<span class="cr-lgc">All-Pro ${ap}</span><span class="cr-lgc">Pro Bowl ${pb}</span>`;
  }
  function legRow(L, rank, cls, extra) {
    return `<li class="cr-lgr ${cls}"><span class="cr-lgn">#${rank}</span><div><b>${esc(L[0])}${L.duo ? " 👥" : ""}</b><em>${L[1]} · ${L[2]}</em><p>${legChips(L)}</p>${extra || ""}</div></li>`;
  }
  function goatLine() {
    if (!S.me.car) return "";
    const p = S.legP || 0, nx = LEG_N - 1 - p;
    return `<button class="cr-goatline" data-goat>${p >= LEG_N ? "🐐 You're the GOAT · see the Legends list" : `🏛️ ${p ? `#${legRank(p)} all-time` : "Unranked"} · next up: ${nx === 0 ? "👑 ???" : esc(LEGENDS[nx][0])}`} →</button>`;
  }
  // ---------- the Legends lane: left (#129) to right (#1), your player runs past the legends ----------
  // a cartoon look for each legend, the same every time (made up from his name, not a likeness)
  function legLook(name) {
    let h = 2166136261;
    for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const r = (n) => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n; };
    return { skin: r(6), top: r(9), eyes: [0, 0, 1, 3, 4][r(5)], brows: r(4), mouth: [0, 1, 3, 3][r(4)], beard: [0, 0, 1, 2, 3, 4, 5][r(7)], glasses: [0, 0, 0, 0, 0, 1][r(6)], outfit: r(8) };
  }
  const LANE_W = 84;
  const lastName = (n) => n.split(" ").slice(-1)[0];
  function legSlot(i, st, at) {
    const L = LEGENDS[i], hid = st === "hid" && !L.duo;
    if (L.duo && st === "hid") st = "next";
    const sil = `<i class="cr-sil"></i>`, dp = L.duo ? withOther(() => storyPic(false)) : null;
    const pic = hid ? sil : dp ? `<img class="cr-av story" src="${dp}" alt="" width="57" height="64">` : avatar(legLook(L[0]), st === "done" ? "sad" : "neutral", 64, false, sil);
    return `<button class="cr-ls ${st}${at != null ? " run" : ""}"${at != null ? ` style="--at:${at.toFixed(2)}s"` : ""}${hid ? " disabled" : ` data-lg="${i}"`}>
      <span class="cr-lsr">#${st === "done" ? i + 2 : i + 1}</span>${pic}<b>${hid ? (i === 0 ? "👑 ???" : "???") : esc(lastName(L[0]))}</b></button>`;
  }
  function meSlot(run, rank) {
    return `<div class="cr-ls me${run ? " run" : ""}"${run ? ` style="--k:${run.k};--t:${run.t.toFixed(2)}s;--bobs:${run.bobs}"` : ""}>
      <span class="cr-lsr">${rank ? `#${rank}` : "YOU"}</span>${avatar(S.me.look, "happy", 78, false, `<i class="cr-sil me"></i>`)}<b>${esc(lastName(S.me.name))}</b></div>`;
  }
  // timing for a run past k legends: when you reach each one
  function runPlan(k) {
    const t = 0.5 + k * 0.55, dist = k * LANE_W + 40;
    return { k, t, bobs: Math.max(2, Math.round(t / 0.3)), at: (j) => 0.3 + t * (40 + j * LANE_W + LANE_W / 2) / dist };
  }
  // everything you've won, all in one place
  function trophyCase() {
    const m = S.me, aw = m.awards || [], cnt = (x) => aw.filter((w) => w.a === x).length;
    const known = ["MVP", "Offensive Player of the Year", "Defensive Player of the Year", "Offensive Rookie of the Year", "Defensive Rookie of the Year", "First-team All-Pro", "Pro Bowl"];
    const T = [["💍", m.rings || 0, m.rings === 1 ? "Ring" : "Rings"], ["🏆", cnt("MVP"), "MVP"],
      POS[m.pos].off ? ["⭐", cnt("Offensive Player of the Year"), "Off. Player of the Year"] : ["⭐", cnt("Defensive Player of the Year"), "Def. Player of the Year"],
      ["🥇", cnt("First-team All-Pro"), "First-team All-Pro"], ["🎖️", cnt("Pro Bowl"), "Pro Bowl"],
      ["🌱", cnt("Offensive Rookie of the Year") + cnt("Defensive Rookie of the Year"), "Rookie of the Year"]];
    const other = {};
    aw.forEach((w) => { if (!known.includes(w.a)) other[w.a] = (other[w.a] || 0) + 1; });
    Object.entries(other).forEach(([a, n]) => T.push(["🏅", n, a]));
    const car = m.car || {}, seasons = (m.seasons || []).length;
    const stats = (KEY[m.pos] || []).slice(0, 3).map((k) => [Number(car[k] || 0), STAT_NAME[k] || k, k === "sk" ? 1 : 0]);
    return `<div class="cr-trophy"><h3>🏛️ Trophy case</h3><div class="cr-tc">${T.map(([e, n, l]) => `<div class="${n ? "" : "zero"}"><span>${e}</span><b>${n}</b><em>${esc(l)}</em></div>`).join("")}</div>
      <div class="cr-tcs">${S.hof ? `<span class="cr-lgc hof">🏛️ ${esc(S.hof)}</span>` : ""}<span class="cr-lgc">Legacy ${hofScore()}</span><span class="cr-lgc">${seasons} season${seasons === 1 ? "" : "s"}</span>
      ${stats.map(([v, l, d]) => `<span class="cr-lgc">${(d ? v.toFixed(1).replace(/\.0$/, "") : Math.round(v).toLocaleString())} ${esc(l.toLowerCase().replace("tds", "TDs"))}</span>`).join("")}</div></div>`;
  }
  function legendsView() {
    const p = S.legP || 0, nx = LEG_N - 1 - p, me = hofScore(), rank = legRank(p);
    // the run plays once, the first time you open the list after a season where you climbed
    const lg = S.off && S.off.leg, ran = lg && lg.to > lg.from && ui.laneRan !== `${S.year}-${lg.to}`;
    const k = ran ? Math.min(8, lg.to - lg.from) : 0, plan = k ? runPlan(k) : null;
    if (ran) ui.laneRan = `${S.year}-${lg.to}`;
    let h = `<div class="cr-goat${p >= LEG_N ? " is" : ""}"><span>${p >= LEG_N ? "🐐 THE GOAT" : rank ? `#${rank} ALL-TIME` : "UNRANKED"}</span><b>${esc(S.me.name)}</b>
      ${nx >= 0 ? meter("Legacy", me, legNeed(nx), "hof") + `<p class="in-note">${Math.max(0, legNeed(nx) - me)} more legacy to pass ${nx === 0 ? "#1" : esc(LEGENDS[nx][0])}. You move up at the end of each season.</p>` : `<p class="in-note">You passed all ${LEG_N}. Nobody has done more.</p>`}</div>`;
    h += trophyCase();
    h += `<div class="cr-lanehd"><span>⬅ #${LEG_N}</span><b>The climb</b><span>#1 👑 ➡</span></div><div class="cr-lane${plan ? " running" : ""}" data-k="${k}"${plan ? ` data-t="${plan.t}"` : ""}>`;
    for (let i = LEG_N - 1; i > nx; i--) {
      const j = k - (i - nx);                       // 0 = the first one you passed this season
      h += legSlot(i, "done", plan && j >= 0 ? plan.at(j) : null);
    }
    h += meSlot(plan, rank);
    for (let i = nx; i >= 0; i--) h += legSlot(i, i === nx && i > 0 ? "next" : "hid");
    if (nx < 0) h += `<div class="cr-ls goatend"><span class="cr-lsr">🐐</span><i class="cr-goatico">🐐</i><b>GOAT</b></div>`;
    h += `</div><ol class="cr-legends cr-lgsel" id="cr-lgsel">${nx > 0 ? legRow(LEGENDS[nx], nx + 1, "next", `<small>Next up · legacy ${legNeed(nx)} to pass</small>`) : nx === 0 ? `<li class="cr-lgr hid one next"><span class="cr-lgn">#1</span><div><b>👑 ???</b><em>The greatest ever. Pass him to find out who he is.</em><small>Legacy ${legNeed(0)} to pass</small></div></li>` : ""}</ol>
      <p class="in-note">Tap a legend to see his résumé. Legacy comes from All-Pros, Pro Bowls, MVPs, Player of the Year awards, rings, records and career stats. Legends ahead of you stay hidden until you're chasing them.</p>`;
    return h;
  }
  // the end-of-season climb: your player runs past everyone you passed
  function legendClimb(lg) {
    if (!lg || lg.to <= lg.from) return "";
    const anim = ui.climbed !== S.year, passed = [];
    for (let i = LEG_N - 1 - lg.from; i >= LEG_N - lg.to; i--) passed.push(i);
    const goat = lg.to >= LEG_N, more = Math.max(0, passed.length - 8), shown = passed.slice(more);
    const plan = anim ? runPlan(shown.length) : null, nx = LEG_N - 1 - lg.to;
    if (anim) ui.climbed = S.year;
    let lane = more ? `<div class="cr-ls morel"><span class="cr-lsr">&nbsp;</span><i class="cr-more">+${more}</i><b>more</b></div>` : "";
    lane += shown.map((i, j) => legSlot(i, "done", plan ? plan.at(j) : null)).join("");
    lane += meSlot(plan, legRank(lg.to));
    lane += nx >= 0 ? legSlot(nx, nx > 0 ? "next" : "hid") : `<div class="cr-ls goatend"><span class="cr-lsr">🐐</span><i class="cr-goatico">🐐</i><b>GOAT</b></div>`;
    const d = plan ? plan.t + 0.4 : 0;
    return `<div class="cr-climb${anim ? " anim" : ""}${goat ? " goat" : ""}" style="--d:${d.toFixed(2)}s">
      <p class="cr-eye">${goat ? "🐐 GREATEST OF ALL TIME" : "🏛️ LEGENDS LIST"}</p>
      <div class="cr-lane mini${plan ? " running" : ""}" data-k="${shown.length}"${plan ? ` data-t="${plan.t}"` : ""}>${lane}</div>
      <h2>${goat ? "You're the GOAT." : lg.from ? `#${legRank(lg.from)} → #${legRank(lg.to)}` : `You're on the list at #${legRank(lg.to)}`}</h2>
      <p class="in-note">${passed.length === 1 ? `You passed ${esc(LEGENDS[passed[0]][0])}` : `You passed ${passed.length} legends`}</p>
      ${goat ? `<p class="cr-goatsay">Nobody in the history of the game has done more than ${esc(S.me.name)}.</p>` : `<p class="cr-climbnext">Next up: <b>${nx === 0 ? "👑 #1. Who is he? Pass him to find out." : esc(LEGENDS[nx][0])}</b></p>`}
      <button class="cr-link" data-goat>See the full list</button></div>`;
  }

  function statsTab() {
    const m = S.me;
    const v = ui.stv;
    let h = `<div class="fr-seg fh-seg">${[["log", "Game log"], ["seasons", "Seasons"], ["records", "Records"], ["legends", "Legends"]].map(([k, l]) => `<button class="fr-segb${v === k ? " on" : ""}" data-stv="${k}">${l}</button>`).join("")}</div>`;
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
    } else if (v === "legends") {
      h += legendsView();
    } else {
      h += `<p class="in-note">Your numbers against the real NFL record book (regular season, through 2025). Tackles are unofficial and tracked since 1987.</p>`;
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
  function playerTab() {
    const m = S.me, sk = SKILLS[m.pos];
    if (ui.edit) return `<h2 class="fr-h2">Your look</h2>${lookEditor(S.me.look)}<button class="fh-go cr-start" id="cr-lookdone">Done</button>`;
    let h = `<div class="cr-plr">${jersey(150, "happy", true)}<div><b>${m.rating}</b><span>overall</span><em>⭐ ${m.sp || 0} skill point${m.sp === 1 ? "" : "s"}</em>
      <p class="in-note">Earn points with big games, wins, playoff wins, awards and records. Your ${esc(POS[m.pos].arch.find((a) => a[0] === m.arch)?.[1] || "style")} style sets each skill's max. Max out your style to reach 99.</p></div></div>
      <h2 class="fr-h2">Skills</h2>${m.sp ? `<button class="cr-auto" id="cr-auto">⚡ Auto upgrade <small>spend all ${m.sp} point${m.sp > 1 ? "s" : ""} for the most overall</small></button>` : ""}<div class="cr-skills">${(SK_ORDER[m.pos] || [0, 1, 2, 3, 4, 5, 6, 7]).map((i) => { const name = sk[i];
        const v = m.skills[i], c = skillCost(v), P = skillPlan(m), cap = P.cap[i], can = m.sp >= c && v < cap;
        const tag = P.order[0] === i ? "⭐ " : "";
        return `<div class="cr-sk"><span>${tag}${esc(name)}<small class="cr-skcap">max ${cap}</small></span><i><b style="width:${v}%"></b><u style="left:${cap}%"></u></i><strong>${v}</strong><button data-up="${i}" ${can ? "" : "disabled"} aria-label="Upgrade ${esc(name)}">+<small>${v >= cap ? "max" : `${c} pt${c > 1 ? "s" : ""}`}</small></button></div>`;
      }).join("")}</div>
      <h2 class="fr-h2">Abilities</h2><div class="cr-abils">${milestones().map(([t, ids]) => {
        const got = m.abil[t];
        if (got) return `<div class="cr-ab on"><span>${t}</span><div><b>${esc(abilName(got)[0])}</b><p>${esc(abilName(got)[1])}</p></div></div>`;
        if (m.rating >= t) return `<div class="cr-ab pick"><span>${t}</span><div><b>Pick one</b>${ids.map((id) => `<button data-ab="${t}:${id}"><b>${esc(abilName(id)[0])}</b><small>${esc(abilName(id)[1])}</small></button>`).join("")}</div></div>`;
        return `<div class="cr-ab"><span>${t}</span><div><b>🔒 Reach ${t} overall</b><p>Choose: ${ids.map((id) => esc(abilName(id)[0])).join(" or ")}</p></div></div>`;
      }).join("")}</div>`;
    const T = sideTier(), act = [...heroList().slice(0, T.h).map((x, i) => [i === 3 ? "🌟" : "🦸", x]), ...villList().slice(0, T.v).map((x, i) => [i === 3 ? "💀" : "😈", x])];
    if (act.length) h += `<h2 class="fr-h2">Story abilities</h2><div class="cr-abils">${act.map(([ic, [, nm, gain, cost]]) => `<div class="cr-ab on"><span>${ic}</span><div><b>${esc(nm)}</b><p>${esc(gain)}</p>${cost ? `<p class="cr-cost">⚠️ ${esc(cost)}</p>` : ""}</div></div>`).join("")}</div>`;
    return h + `<button class="cr-link" id="cr-look">✏️ Change your look</button>
      <button class="cr-link" id="cr-storytog">${storyOn() ? "📖 Story mode is ON · turn it off" : "🏈 Story mode is OFF · turn it on"}</button>
      <p class="cr-lab cr-difl">Difficulty</p><div class="fr-chips cr-wrap cr-diff">${Object.entries(DIFF).map(([k, x]) => `<button class="fr-chip${(S.diff || "pro") === k ? " on" : ""}" data-setdiff="${k}">${x.e} ${x.n}</button>`).join("")}</div>
      <p class="in-note">${esc(dif().d)}</p>` + trophiesTab();
  }
  function trophiesTab() {
    const m = S.me;
    const d = m.draft;
    const cnt = {}; m.awards.forEach((x) => { cnt[x.a] = (cnt[x.a] || 0) + 1; });
    const h = hofScore();
    return `<div class="cr-card"><p class="cr-eye">DRAFTED</p><b>${d.round ? `${d.year} · Round ${d.round}, pick ${d.pick} (${ord(d.pick)} overall)` : `${d.year} · Undrafted free agent`}</b><p class="in-note">${esc(full(d.team))} · ${esc(m.college)}</p></div>
      <h2 class="fr-h2">Hall of Fame meter</h2>${meter("Legacy", h, 110, "hof")}
      <p class="in-note">${h >= 110 ? "First-ballot lock." : h >= 75 ? "You're in. Keep stacking." : h >= 50 ? "On the bubble. Need more All-Pros or rings." : "Long way to go."}</p>
      ${goatLine()}
      <h2 class="fr-h2">Trophy case</h2>
      ${m.rings || Object.keys(cnt).length ? `<div class="cr-awards">${m.rings ? `<span class="cr-aw ring">💍 ${m.rings}x Super Bowl champ</span>` : ""}${Object.entries(cnt).map(([a, n]) => `<span class="cr-aw">🏅 ${n > 1 ? `${n}x ` : ""}${esc(a)}</span>`).join("")}</div>` : `<div class="fh-empty">No trophies yet.</div>`}
      <h2 class="fr-h2">NFL records</h2>
      ${S.broke.length ? `<ol class="cr-div">${S.broke.map((b) => `<li><b>🏆 ${esc(STAT_NAME[b.k])} in a ${b.type}</b><em>${fmt(b.v)} · ${b.y}</em></li>`).join("")}</ol>` : `<div class="fh-empty">None yet. Check Stats → Records to see how close you are.</div>`}
      <h2 class="fr-h2">Career earnings</h2><p class="cr-line">${money(m.earned)}</p>
      ${careerButtons()}`;
  }

  // ----- setup screens -----
  function createView() {
    const f = ui.f || (ui.f = { name: "", pos: "WR", arch: "deep", num: "1", college: COLLEGES[0], look: randLook() });
    return `<div class="cr-new">
      ${lookEditor(f.look)}
      <div class="cr-form">
      <button class="cr-link cr-back" id="cr-menu">← Career menu</button>
      <p class="in-note">Create your player, get drafted and play out a whole NFL career, one week at a time.</p>
      <label class="cr-lab">Name<input id="cr-name" maxlength="24" placeholder="Your player's name" value="${esc(f.name)}"></label>
      <p class="cr-lab">Position</p>
      <div class="fr-chips cr-wrap">${Object.keys(POS).map((p) => `<button class="fr-chip${f.pos === p ? " on" : ""}" data-pos="${p}">${p}</button>`).join("")}</div>
      <p class="cr-lab">Style</p>
      <div class="cr-arch">${POS[f.pos].arch.map(([k, l, d]) => `<button class="cr-fb${f.arch === k ? " on" : ""}" data-arch="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>
      <div class="cr-row2"><label class="cr-lab">Number<input id="cr-num" inputmode="numeric" maxlength="2" value="${esc(f.num)}"></label>
      <label class="cr-lab">College<select id="cr-col">${COLLEGES.map((c) => `<option${c === f.college ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label></div>
      <p class="cr-lab">Story mode</p>
      <div class="cr-arch cr-two">${[[true, "📖 Story on", "College start, a rival, a mentor and big choices"], [false, "🏈 Just football", "Straight to the draft. No chapters, rival or mentor"]].map(([v, l, d]) => `<button class="cr-fb${(f.story !== false) === v ? " on" : ""}" data-story="${v}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>
      <p class="cr-lab">Difficulty</p>
      <div class="cr-arch cr-two">${Object.entries(DIFF).map(([k, x]) => `<button class="cr-fb${(f.diff || "pro") === k ? " on" : ""}" data-diff="${k}"><b>${x.e} ${x.n}</b><span>${x.d}</span></button>`).join("")}</div>
      <button class="fh-go cr-start" id="cr-create">${f.story === false ? "Go to the combine" : "Start your senior year"}</button>
      </div>
    </div>`;
  }
  function combineView() {
    const m = S.me;
    return `<div class="fr-result cr-sum">${jersey(100, "neutral", true)}<span class="fr-eyebrow">${esc(m.college.toUpperCase())} · ${m.pos}</span><h2 class="fr-big">${esc(m.name)}</h2>
      ${m.legend ? `<p class="in-note cr-colres">🏅 College Legend (${esc(m.legend)}): +3 rating in every playoff game of your NFL career.</p>` : ""}
      ${m.colLine ? `<p class="in-note cr-colres">🎓 ${esc(m.colLine)}${m.colAwards && m.colAwards.length ? `<br>${m.colAwards.slice(-6).map(esc).join(" · ")}` : ""}</p>` : ""}
      <p class="in-note">Rating ${m.rating} · Potential ${m.pot}. ${(S.stock || 0) >= 3 ? "Scouts are buzzing about you." : (S.stock || 0) <= -1 ? "Scouts have some doubts." : "Scouts aren't sure yet where you'll go."}</p></div>
      <h2 class="fr-h2">The combine. How do you prepare?</h2>
      <div class="cr-focus">${[["speed", "⏱ Train for the forty", "Big risk, big reward"], ["interviews", "🧠 Ace the interviews", "Safe bump, coaches trust you"], ["proday", "🏟 Skip it, do a pro day", "Anything can happen"]].map(([k, l, d]) => `<button class="cr-fb" data-comb="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>`;
  }
  function draftView() {
    const m = S.me, d = m.draft, dn = S.dn;
    if (!dn) return oldDraftView();
    const yr = d.year;
    if (dn.stage === "pre") {
      return `<div class="dn dn-pre"><p class="cr-eye">${yr} NFL DRAFT · DRAFT NIGHT</p>
        <h2 class="dn-big">Tonight's the night</h2>
        <div class="dn-me">${jersey(120, "neutral")}<div><b>${esc(m.name)}</b><span>${m.pos} · ${esc(m.college)} · ${m.rating} OVR</span>
          <em>${S.combineNote ? esc(S.combineNote) : ""}</em></div></div>
        ${dn.joint && duo() ? `<div class="dn-me">${withOther(() => jersey(120, "neutral"))}<div><b>${esc(duo().me.name)}</b><span>${duo().me.pos} · ${esc(duo().me.college)} · ${duo().me.rating} OVR</span><em>${duo().combineNote ? esc(duo().combineNote) : ""}</em></div></div>` : ""}
        <div class="dn-proj"><small>${dn.joint && duo() ? `WHERE THE EXPERTS HAVE ${esc(first(S).toUpperCase())}` : "WHERE THE EXPERTS HAVE YOU"}</small><b>${dn.n || dn.udfa ? projText(dn.proj) : ""}</b></div>
        ${dn.joint && duo() ? `<div class="dn-proj"><small>WHERE THE EXPERTS HAVE ${esc(first(duo()).toUpperCase())}</small><b>${duo().dn.n || duo().dn.udfa ? projText(duo().dn.proj) : ""}</b></div>` : ""}
        <p class="dn-room">${dn.room === "green" ? "🎟 You got the call: a seat in the <b>green room</b>, with the cameras on you." : "🏠 You're watching at home with family and friends. The phone's on the table."}</p>
        <div class="dn-board"><small>TOP OF THE BOARD</small><ol>${(S.storyKey ? dn.picks.filter((p) => p[4] !== "me").slice(0, 5).map((p) => ({ name: p[1], position: p[2], college: p[3] })) : (BOARD || []).slice(0, 5)).map((x, i) => `<li><span>${i + 1}</span><b>${esc(x.name)}</b><i>${esc(x.position)} · ${esc(x.college)}</i></li>`).join("")}</ol></div>
        <button class="fh-go" data-dn="start">Start the draft</button></div>`;
    }
    if (dn.stage === "live" || dn.stage === "break") {
      const k = dn.i, next = dn.picks[k] || null, clockTeam = next ? next[0] : dn.n ? d.team : null;
      const feed = dn.picks.slice(Math.max(0, k - 6), k).map((p, j, arr) => pickRow(p, k - arr.length + j + 1, j === arr.length - 1 ? " new" : "")).reverse().join("");
      const left = dn.n ? dn.n - k - 1 : null;
      return `<div class="dn dn-live"><div class="dn-top"><p class="cr-eye">${yr} NFL DRAFT · ROUND ${roundOf(Math.min(k + 1, 257))}</p>
          <div class="dn-clock">${clockTeam ? gmImg(clockTeam, "neutral", 64) : ""}<div><small>ON THE CLOCK · PICK ${k + 1}</small><b>${clockTeam ? esc(full(clockTeam)) : "—"}</b><i class="dn-bar" style="animation-duration:${dnSpeed()}ms"></i></div></div>
          <p class="dn-status">${dn.n ? (left > 0 ? `${left} pick${left > 1 ? "s" : ""} until yours` : "You could be next…") : "Waiting on your name…"} · Projected ${projText(dn.proj)}</p></div>
        ${dn.ev ? `<div class="dn-ev ${dn.ev.t}"><b>${esc(dn.ev.h)}</b><p>${esc(dn.ev.b)}</p></div>` : ""}
        ${dn.stage === "break" ? `<div class="dn-ev brk"><b>${k === 32 ? "Round 1 is over" : "Day 2 is over"}</b><p>${k === 32 ? "32 names called. Not yours. Day 2 starts with the second round." : "Rounds 2 and 3 are done. Day 3 is a long one."} You're still on the board.</p><button class="fh-go" data-dn="go">Keep watching</button></div>` : ""}
        <ol class="dn-feed">${feed}</ol>
        <button class="dn-skip" data-dn="skip">⏩ Skip to ${dn.n ? "my pick" : "the end of the draft"}</button></div>`;
    }
    if (dn.stage === "call") {
      return `<div class="dn dn-call"><p class="cr-eye">PICK ${dn.n} · ${esc(full(d.team)).toUpperCase()} ON THE CLOCK</p>
        <div class="dn-phone"><span class="dn-ring">${gmImg(d.team, "happy", 120)}</span><b>Incoming call</b><span>${esc(full(d.team))}</span></div>
        <button class="fh-go dn-answer" data-dn="answer">📞 Answer</button></div>`;
    }
    if (dn.stage === "talk") {
      return `<div class="dn dn-call"><div class="cr-say">${gmImg(d.team, "happy", 80)}<div><b>${esc(short(d.team))} GM</b>
        <p>"${esc(m.name.split(" ")[0])}! We're taking you at ${dn.n}. ${dn.trade ? "We traded up to get you, so don't make me look bad. " : ""}You ready to be a ${esc(short(d.team).replace(/s$/, ""))}?"</p></div></div>
        <button class="fh-go" data-dn="podium">Let's go!</button></div>`;
    }
    if (dn.stage === "udfa") {
      return `<div class="dn dn-call"><p class="cr-eye">${yr} NFL DRAFT · OVER</p><h2 class="dn-big">257 picks. None of them you.</h2>
        <p class="dn-room">It stings. Then the phone starts buzzing: teams want you as an undrafted free agent. You get to pick.</p>
        <div class="dn-udfa">${dn.udfa.map((o) => `<button class="cr-fb" data-udfa="${o.t}">${gmImg(o.t, "neutral", 44)}<b>${esc(full(o.t))}</b><span>$${o.bonus}K signing bonus · a real shot at the roster</span></button>`).join("")}</div></div>`;
    }
    // the podium
    const round = d.round, chip = (k, v) => `<span><small>${k}</small>${v}</span>`;
    return `<div class="dn dn-podium" style="--tm:${tint(d.team)}">
      <p class="cr-eye">${round ? `ROUND ${round} · PICK ${d.pick}` : "UNDRAFTED FREE AGENT"}</p>
      <p class="dn-comm">${round ? `"With the ${ord(d.pick)} pick in the ${yr} NFL Draft, the ${esc(full(d.team))} select…"` : `"The ${esc(full(d.team))} have signed…"`}</p>
      <div class="dn-hero">${jersey(150, "happy")}<i class="dn-conf" aria-hidden="true">${"<b></b>".repeat(18)}</i></div>
      <h2 class="dn-name">${esc(m.name)}</h2>
      <p class="dn-sub">${POS[m.pos].name} · ${esc(m.college)}</p>
      <div class="dn-chips">${chip("Team", esc(short(d.team)))}${chip("Rookie deal", `${m.yrs} yrs · ${money(m.sal)}/yr`)}${chip("Overall", m.rating)}</div>
      ${S.combineNote ? `<p class="in-note">${esc(S.combineNote)}</p>` : ""}
      ${podiumDuo()}
      ${storyOn() && S.rival && S.rival.team ? `<div class="cr-card"><div class="cr-say">${speaker("rival")}<div><b>${esc(S.rival.name)}</b><p>Your rival went pick ${S.rival.draft.pick} to the ${esc(full(S.rival.team))}. ${S.rival.draft.pick < (d.pick || 999) ? "He went before you. Remember that." : "You went first. He won't forget it."}</p></div></div></div>` : ""}
      ${duo() && duo().phase === "draft" && duo().dn && duo().dn.stage === "wait" ? `<button class="fh-go cr-start" data-dn="next">Keep watching: ${esc(first(duo()))} is still on the board</button>` : `<button class="fh-go cr-start" id="cr-rookie">${duo() && duo().phase === "draft" ? "Start their rookie seasons" : "Start your rookie season"}</button>`}</div>`;
  }
  function podiumDuo() {
    const o = duo(); if (!o || !o.me || !o.me.draft || !o.dn || o.dn.stage === "wait") return "";
    const d = o.me.draft;
    return `<div class="cr-card"><p class="cr-eye">${esc(first(o).toUpperCase())}</p><b>${d.round ? `Round ${d.round}, pick ${d.pick} · ${esc(full(d.team))}` : `Undrafted · signed with the ${esc(full(d.team))}`}</b></div>`;
  }
  function oldDraftView() {
    const m = S.me, d = m.draft;
    return `<div class="fr-result cr-sum cr-draft">${gmImg(d.team, "happy", 120)}
      <span class="fr-eyebrow">${d.year} NFL DRAFT${d.round ? ` · ROUND ${d.round}` : ""}</span>
      <h2 class="fr-big">${d.round ? `Pick ${d.pick}` : "Undrafted"}</h2>
      <p class="fr-headline">${d.round ? `The ${esc(full(d.team))} select ${esc(m.name)}, ${m.pos}, ${esc(m.college)}.` : `You go undrafted, but the ${esc(full(d.team))} sign you right after.`}</p>
      <p class="in-note">${esc(S.combineNote || "")} Rookie deal: ${m.yrs} years, ${money(m.sal)} a year.</p></div>
      <button class="fh-go cr-start" id="cr-rookie">Start your rookie season</button>`;
  }

  function sidebar() {
    const m = S.me, rl = S.phase !== "retired" ? role() : null, r = S.rec && S.rec[m.team];
    const status = S.phase === "season" ? `${S.year} · Week ${S.week}` : S.phase === "playoffs" ? `${S.year} playoffs` : S.phase === "offseason" ? `${S.year} offseason` : "Retired";
    return `<div class="cr-sidecard">
        <div class="cr-sideav">${jersey(230, S.last && S.last.won === false ? "mad" : "neutral", true)}</div>
        <b class="cr-sidename">${esc(m.name)}</b>
        <span class="cr-sidesub">${m.pos}${rl ? ` · ${esc(full(m.team))} · ${rl.start ? "Starter" : "Backup"}` : ""} · Age ${m.age}</span>
        <div class="cr-sidenums"><div><b>${m.rating}</b><span>Overall</span></div><div><b>${m.sp || 0}</b><span>Skill pts</span></div><div><b>${r ? `${r[0]}-${r[1]}` : "-"}</b><span>Record</span></div></div>
        <p class="cr-status">${status}${m.inj > 0 && S.phase !== "retired" ? ` · <em>${m.injWhy || "Injured"} (${m.inj} wk)</em>` : ""}</p>
      </div>
      ${S.rec && S.phase !== "retired" ? snapshot() : ""}`;
  }
  // notices float over the page instead of pushing it down, so a tap never lands on the wrong button
  let toastT = 0;
  function toast(html) {
    let el = document.getElementById("cc-toast");
    if (!el) { el = document.createElement("div"); el.id = "cc-toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.innerHTML = html; el.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 3800);
  }
  function render(toTop) {
    if (QUIET) return;
    return withLeg(() => render0(toTop));
  }
  function render0(toTop) {
    document.body.classList.toggle("cr-wide", !S || !["college", "combine", "draft"].includes(S.phase));
    if (ui.choose) { document.body.classList.remove("cr-wide"); app.innerHTML = `<div class="cr-body">${chooseView()}</div>`; bind(); top(toTop); return; }
    if (ui.menu) { document.body.classList.remove("cr-wide"); app.innerHTML = `<div class="cr-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${menuView()}</div>`; ui.msg = ""; bind(); top(toTop); return; }
    if (ui.load) { document.body.classList.remove("cr-wide"); app.innerHTML = `<div class="cr-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${careersView()}</div>`; ui.msg = ""; bind(); top(toTop); return; }
    if (!S) { app.innerHTML = `<div class="cr-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${createView()}</div>`; ui.msg = ""; bind(); return; }
    if (S.phase === "college") { app.innerHTML = `<div class="cr-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${collegeView()}</div>`; ui.msg = ""; bind(); top(toTop); return; }
    if (S.phase === "combine") { app.innerHTML = `<div class="cr-body">${ui.msg ? `<p class="fh-msg">${esc(ui.msg)}</p>` : ""}${combineView()}</div>`; ui.msg = ""; bind(); top(toTop); return; }
    if (S.phase === "draft") { app.innerHTML = `<div class="cr-body">${draftView()}</div>`; bind(); if (toTop) top(toTop); dnSchedule(); return; }
    const y = window.scrollY;
    const body = { home: homeTab, story: storyTab, league: leagueTab, stats: statsTab, team: teamTab, player: playerTab, trophies: trophiesTab }[ui.tab]();
    // the website on a wide screen gets a sidebar (CSS hides it in the app and on phones)
    app.innerHTML = `<div class="cr-desk"><aside class="cr-side">${sidebar()}</aside>
      <div class="cr-main">${duoSwitch()}${header()}<div class="fh-body">${pairCard()}${body}</div></div></div>${dock()}${reveal()}`;
    document.body.classList.toggle("cr-docked", !!app.querySelector(".cr-dock"));
    if (ui.msg && app.querySelector(".cr-reveal")) ui.revealMsg = ui.msg;
    else if (ui.msg) toast(`<p class="fh-msg">${esc(ui.msg)}</p>`);
    ui.msg = "";
    bind();
    if (toTop) top(true); else window.scrollTo(0, y);
    runCounters();
    runReveal();
  }

  // the Play button lives in a bar pinned to the bottom of every tab
  function dock() {
    if (!S || !S.me || !["season", "playoffs"].includes(S.phase) || ui.edit) return "";
    if (pairNeed()) return `<div class="cr-dock"><span><small>${esc(first(duo()).toUpperCase())}</small><b>${esc(pairNeed())}</b></span><button class="fh-go" data-swap>Go →</button></div>`;
    if (curStory() || S.ev) return `<div class="cr-dock"><span><small>DECISION</small><b>Something needs your call</b></span><button class="fh-go" data-tab="home">Open →</button></div>`;
    if (S.phase === "playoffs") return `<div class="cr-dock po"><span><small>PLAYOFFS · #${S.po.seed} SEED</small><b>${ROUNDS[S.po.round]}</b></span><button class="cr-dsim" id="cr-simall" aria-label="Sim the playoffs">⏩ Sim</button><button class="fh-go" data-po="go">Play</button></div>`;
    const g = myGame(S.week), r = S.rec[S.me.team];
    const opp = g ? (g[1] === S.me.team ? g[2] : g[1]) : null;
    return `<div class="cr-dock"><span><small>WEEK ${S.week} · ${r[0]}-${r[1]}</small><b>${g ? `${g[2] === S.me.team ? "vs" : "@"} ${esc(short(opp))}` : "Bye week"}</b></span><button class="cr-dsim" id="cr-simall" aria-label="Sim to the next chapter">⏩ Sim</button><button class="fh-go" data-play="go">${g ? "Play" : "Skip bye"}</button></div>`;
  }
  function duoLine() {
    const d = ui.duoLast; if (!d || d.bye) return "";
    return `<p class="cr-rvduo"><b>${esc(d.who)}</b> · ${esc(short(d.team))} ${d.won ? "W" : "L"} ${d.us}-${d.them} ${d.home ? "vs" : "@"} ${esc(short(d.opp))}${d.played ? ` · ${esc(lineText(Object.assign({}, d.line), d.pos))}` : d.out ? " · out" : " · didn't play"}</p>`;
  }
  // after you play a game: a full-screen result
  function reveal() {
    const L = S.last;
    if (!ui.reveal || !L || L.bye) return "";
    const sb = L.po === "Super Bowl";
    const head = L.won ? (sb ? "SUPER BOWL CHAMPIONS" : L.po ? "ADVANCING" : "VICTORY") : (L.po ? "SEASON OVER" : "DEFEAT");
    const hits = ui.goalHits || [];
    return `<div class="cr-reveal ${L.won ? "w" : "l"}${sb && L.won ? " sb" : ""}" role="dialog" aria-label="Game result">
      <div class="cr-rvbox">
        <p class="cr-eye">${L.po ? esc(L.po.toUpperCase()) : `WEEK ${L.wk}`} · ${L.home ? "vs" : "@"} ${esc(full(L.opp)).toUpperCase()}</p>
        <h2 class="cr-rvhead">${head}</h2>
        <div class="cr-rvscore"><b data-rv="${L.us}">0</b><i>–</i><b data-rv="${L.them}">0</b></div>
        <div class="cr-rvme">${jersey(110, L.won ? "happy" : L.out ? "sad" : "mad")}${L.gr ? `<span class="cr-rvgr g${L.gr[0]}">${L.gr}</span>` : ""}</div>
        ${duoLine()}
        <p class="cr-rvline">${L.out ? "Out injured" : esc(lineText(L.line)) || "Didn't see the field"}</p>
        ${(L.recs || []).map((r) => `<p class="cr-rec">${esc(r)}</p>`).join("")}
        <div class="cr-rvchips">${ui.up ? `<span>⭐ +${ui.up} skill point${ui.up > 1 ? "s" : ""}</span>` : ""}${L.fp ? `<span>${L.fp} fantasy pts</span>` : ""}${hits.map((g) => `<span class="gl">${g.bonus ? "🏅 All 3 goals" : `🎯 ${esc(g.t)}`}</span>`).join("")}</div>
        <button class="fh-go" id="cr-rvgo">Continue</button>
      </div></div>`;
  }
  function runReveal() {
    const box = document.querySelector(".cr-reveal");
    if (!box) { document.body.classList.remove("cr-rvopen"); return; }
    const els = [...box.querySelectorAll("[data-rv]")], t0 = performance.now(), dur = 900;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      for (const el of els) el.textContent = Math.round(Number(el.dataset.rv) * e);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const msg = ui.revealMsg; ui.revealMsg = "";
    const close = () => { ui.reveal = false; ui.goalHits = []; box.remove(); document.body.classList.remove("cr-rvopen"); if (msg) toast(`<p class="fh-msg">${esc(msg)}</p>`); };
    document.body.classList.add("cr-rvopen");
    box.querySelector("#cr-rvgo").addEventListener("click", close);
    box.addEventListener("click", (e) => { if (e.target === box) close(); });
  }
  function top(go) { if (go) { const t = app.getBoundingClientRect().top + window.scrollY - 70; window.scrollTo(0, Math.max(0, t)); } }

  function bind() {
    const on = (sel, fn) => app.querySelectorAll(sel).forEach((el) => el.addEventListener("click", () => fn(el)));
    const by = (id) => document.getElementById(id);
    // create
    const keep = () => { if (by("cr-name")) { ui.f.name = by("cr-name").value; ui.f.num = by("cr-num").value; ui.f.college = by("cr-col").value; } };
    if (!S && ui.f) { app.querySelectorAll("[data-skin],[data-lk]").forEach((el) => el.addEventListener("click", keep, true)); bindLook(ui.f.look); }
    else if (S && ui.edit) bindLook(S.me.look);
    on("[data-pos]", (el) => { keep(); ui.f.pos = el.dataset.pos; ui.f.arch = POS[ui.f.pos].arch[0][0]; render(); });
    on("[data-arch]", (el) => { keep(); ui.f.arch = el.dataset.arch; render(); });
    on("[data-story]", (el) => { keep(); ui.f.story = el.dataset.story === "true"; render(); });
    on("[data-diff]", (el) => { keep(); ui.f.diff = el.dataset.diff; render(); });
    on("[data-setdiff]", (el) => { S.diff = el.dataset.setdiff; save(); ui.msg = `Difficulty: ${dif().n}.`; render(); });
    if (by("cr-create")) by("cr-create").addEventListener("click", () => {
      keep();
      const f = ui.f;
      if (!f.name.trim()) { by("cr-name").focus(); by("cr-name").classList.add("bad"); return; }
      f.num = String(clamp(parseInt(f.num, 10) || 1, 0, 99));
      create({ name: f.name.trim(), pos: f.pos, arch: f.arch, num: f.num, college: f.college, look: f.look, story: f.story !== false, diff: f.diff || "pro" });
    });
    on("[data-comb]", (el) => { el.disabled = true; loadDraftData().then(() => { combine(el.dataset.comb); afterCombine(); }); });
    on("[data-dn]", (el) => {
      if (el.dataset.dn === "next" && duo()) {             // Story Mode: keep watching until the other boy's name is called
        const at = S.dn.n || S.dn.i; swapDuo(); S.dn.stage = "live"; S.dn.i = Math.max(S.dn.i, at); S.dn.ev = null; save(); render(true); return;
      }
      const dn = S.dn, a = el.dataset.dn;
      if (a === "start" || a === "go") { dn.stage = "live"; dn.ev = null; if (a === "go" && dn.n) dn.i = Math.max(dn.i, dn.n - 9); else if (a === "go") dn.i = Math.max(dn.i, dn.picks.length - 9); }
      if (a === "skip") { dn.stage = "live"; dn.ev = null; dn.i = Math.max(dn.i, (dn.n ? dn.n : dn.picks.length + 1) - 4); }
      if (a === "answer") dn.stage = "talk";
      if (a === "podium") { dn.stage = "podium"; dn.i = dn.n; }
      save(); render(true);
    });
    on("[data-udfa]", (el) => { const t2 = el.dataset.udfa; S.me.team = t2; S.me.draft.team = t2; S.dn.stage = "podium"; save(); render(true); });
    if (by("cr-rookie")) by("cr-rookie").addEventListener("click", () => {
      S.me.earned += 0; startSeason();
      if (duo() && duo().phase === "draft" && duo().dn && duo().dn.stage === "podium") withOther(() => startSeason());   // both rookie seasons start together
      ui.tab = "home"; save(); render(true);
    });
    // hub
    on("[data-tab]", (el) => { ui.tab = el.dataset.tab; ui.quit = false; render(true); });
    on("[data-stv]", (el) => { ui.stv = el.dataset.stv; render(); });
    on("[data-goat]", () => { ui.tab = "stats"; ui.stv = "legends"; render(true); });
    on("[data-lg]", (el) => withLeg(() => {
      const i = Number(el.dataset.lg), box = by("cr-lgsel"), p = S.legP || 0;
      app.querySelectorAll(".cr-ls.sel").forEach((x) => x.classList.remove("sel")); el.classList.add("sel");
      if (box) box.innerHTML = legRow(LEGENDS[i], i < LEG_N - p ? i + 1 : i + 2, i < LEG_N - p ? "next" : "done", `<small>${i < LEG_N - p ? `Next up · legacy ${legNeed(i)} to pass` : "Passed ✓"}</small>`);
    }));
    app.querySelectorAll(".cr-lane").forEach((lane) => {
      const meEl = lane.querySelector(".cr-ls.me"); if (!meEl) return;
      const k = Number(lane.dataset.k) || 0, t = Number(lane.dataset.t) || 0;
      const end = Math.max(0, meEl.offsetLeft + LANE_W * 1.5 - lane.clientWidth * 0.62);
      if (!t || !lane.classList.contains("running")) { lane.scrollLeft = end; return; }
      const start = Math.max(0, meEl.offsetLeft - k * LANE_W - 60 - 20);
      lane.scrollLeft = start;
      const t0 = performance.now() + 300;
      const tick = (now) => {
        const f = clamp((now - t0) / (t * 1000), 0, 1);
        lane.scrollLeft = start + (Math.max(start, end) - start) * f;
        if (f < 1 && lane.isConnected) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    on("[data-play]", (el) => { if (pairNeed()) return render(); ui.goalHits = []; ui.duoLast = null; const wk = S.week; payWeek(); playWeek(el.dataset.play); duoWeek(wk); ui.reveal = !!(S.last && !S.last.bye); save(); render(); });
    on("[data-po]", (el) => { if (pairNeed()) return render(); ui.goalHits = []; ui.duoLast = null; ui.reveal = true; const r = S.po.round; QUIET = !!duo(); try { playPlayoffRound("none"); } finally { QUIET = false; } duoRound(r); save(); render(true); });
    on("[data-swap]", () => { if (!duo()) return; swapDuo(); freshUi({ tab: ui.tab }); save(); render(true); });
    on("[data-lv]", (el) => { ui.lv = el.dataset.lv; render(); });
    on("[data-up]", (el) => upgrade(Number(el.dataset.up)));
    on("#cr-auto", () => autoUp());
    on("[data-ab]", (el) => { const [t, id] = el.dataset.ab.split(":"); S.me.abil[t] = id; ui.msg = `Unlocked: ${abilName(id)[0]}!`; save(); render(); });
    on("[data-lk2]", (el) => { ui.lk = el.dataset.lk2; render(); });
    on("[data-sw]", (el) => { ui.sw = Number(el.dataset.sw); render(); });
    on("[data-ev]", (el) => answerEvent(Number(el.dataset.ev)));
    on("[data-st]", (el) => answerStory(Number(el.dataset.st)));
    if (by("cr-look")) by("cr-look").addEventListener("click", () => { ui.edit = true; ui.tab = "player"; render(true); });
    if (by("cr-storytog")) by("cr-storytog").addEventListener("click", () => {
      S.noStory = !S.noStory;
      if (S.noStory) { S.storyQ = []; ui.msg = "Story mode off. Just football from here."; }
      else { ui.msg = "Story mode on. New chapters will show up as your career goes."; if (S.me.team && !S.done.mentor && S.me.age <= 28) { S.mentor = S.mentor || pickMentor(); if (S.mentor) queueStory("mentor"); } }
      save(); render();
    });
    if (by("cr-lookdone")) by("cr-lookdone").addEventListener("click", () => { ui.edit = false; save(); render(true); });
    if (by("cr-retire2")) by("cr-retire2").addEventListener("click", retire);
    if (by("cr-simall")) by("cr-simall").addEventListener("click", () => {
      // sims until the next story chapter, so you never skip the story
      QUIET = !!duo();
      try {
        while (S.phase === "season" && !curStory() && !S.ev && !pairNeed()) { const wk = S.week; payWeek(); playWeek("none"); duoWeek(wk); }
        while (S.phase === "playoffs" && !curStory() && !pairNeed()) { const r = S.po.round; playPlayoffRound("none"); QUIET = false; duoRound(r); QUIET = !!duo(); }
      } finally { QUIET = false; }
      ui.duoLast = null;
      ui.msg = ""; ui.goalHits = []; save(); render(true);
    });
    on("[data-offer]", (el) => sign(S.off.offers[Number(el.dataset.offer)]));
    if (by("cr-next")) by("cr-next").addEventListener("click", nextSeason);
    if (by("cr-trade")) by("cr-trade").addEventListener("click", () => {
      const ct = TEAMS.filter((t) => t !== S.me.team).sort((a, b) => teamStrength(b).ovr - teamStrength(a).ovr).slice(0, 4); S.off.trade = [pick(ct), ...TEAMS.filter((t) => t !== S.me.team && !ct.includes(t)).sort(() => Math.random() - 0.5).slice(0, 2)]; S.off.step = "trade"; save(); render();
    });
    on("[data-tr]", (el) => {
      const t = S.off.trade[Number(el.dataset.tr)];
      S.moves.push({ y: S.year + 1, from: S.me.team, to: t, how: "Trade" }); S.me.team = t; S.me.trust = 5; S.off.step = "done";
      ui.msg = `Traded to the ${full(t)}!`; save(); render();
    });
    if (by("cr-stay")) by("cr-stay").addEventListener("click", () => { S.off.step = "review"; render(); });
    if (by("cr-retire")) by("cr-retire").addEventListener("click", () => { if (S.off && S.off.confirm) retire(); else { S.off.confirm = true; ui.msg = "Tap Retire again to hang up your cleats for good."; render(); } });
    on("#cr-newc", () => newCareer());
    on("#cr-son", () => startSon());
    on("#cr-pro", () => { ui.choose = false; render(true); });
    on("#cr-choose", () => { ui.choose = true; render(true); });
    on("#cr-cont", () => { ui.menu = false; render(true); });
    on("#cr-menu", () => { ui.menu = true; render(true); });
    on("#cr-loadopen", () => { ui.menu = false; ui.load = true; ui.del = null; render(true); });
    on("#cr-loadback", () => { ui.load = false; ui.menu = true; render(true); });
    on("[data-load]", (el) => loadCareer(el.dataset.load));
    on("[data-del]", (el) => { if (ui.del === el.dataset.del) deleteCareer(el.dataset.del); else { ui.del = el.dataset.del; render(); } });
  }
  // paychecks: 1/18 of the salary each week
  function payWeek() { S.me.earned = Math.round((S.me.earned + S.me.sal / 18) * 100) / 100; }

  // ---------- start ----------
  fetch(`franchise-data.json?v=${app.dataset.v || 1}`).then((r) => r.json()).then((d) => {
    D = d;
    S = load();
    if (S && S.phase !== "retired" && S.phase !== "combine" && S.phase !== "draft" && !S.R) S = null;
    if (S && S.me && !S.me.look) S.me.look = randLook();
    if (S && S.me && S.me.team && !S.me.skills) initSkills(S.me);
    if (S && S.me) { fixStyle(S.me); grow8(S.me); fixOvr(S.me); fixSpd(S.me); }
    if (S && (!S.id || !idx().some((x) => x.id === S.id))) save();
    if (S && S.rival && !S.rival.look) S.rival.look = randLook();
    if (S && S.mentor && !S.mentor.look) S.mentor.look = randLook(true);
    if (S) { S.flags = S.flags || {}; S.journal = S.journal || []; S.storyQ = S.storyQ || []; S.done = S.done || {}; S.rep = S.rep || 0; }
    fixLeg();
    if (duo()) withOther(() => { if (S.me) { fixStyle(S.me); grow8(S.me); fixOvr(S.me); fixSpd(S.me); } });
    if (location.search.includes("crdebug")) window.__cr = { get S() { return S; }, swap: () => { swapDuo(); render(true); }, role, teamStrength, hofScore, legNeed, LEGENDS, myLine, playWeek, playPlayoffRound, nextSeason, curStory, ovrOf, skillPlan, upgrade, autoUp, offers, render: () => render(true) };
    // a player coming up from College Career: shelve whatever you were playing and start his pro career at the combine
    let hand = null;
    if (/[?&]from=college\b/.test(location.search)) { try { hand = JSON.parse(localStorage.getItem("bhg-college-to-pro") || "null"); } catch (e) { hand = null; } }
    if (hand) {
      ui.menu = false; ui.choose = false;
      const list = Array.isArray(hand) ? hand : [hand];     // Story Mode sends both boys at once
      (S ? shelve() : Promise.resolve(true)).then(async (ok) => {
        if (!ok || idx().length + list.length > MAX_CAREERS) { S = null; ui.load = true; ui.msg = `You have ${MAX_CAREERS} careers saved. Delete ${list.length > 1 ? "two" : "one"}, then reload this page to take your college ${list.length > 1 ? "players" : "player"} pro.`; render(true); return; }
        try { localStorage.removeItem("bhg-college-to-pro"); } catch (e) { /* ignore */ }
        for (const h of list) if (!h.look) h.look = randLook();
        if (list.length > 1) {                             // Story Mode: both boys in one save, like college
          QUIET = true; create(list[1]); const B = S; QUIET = false;
          create(list[0]); B.year = S.year; B.R = JSON.parse(JSON.stringify(S.R)); delete B.id; S.duo = { other: B };
          ui.msg = `${first(S)} and ${first(B)} head to the combine together.`; save(); render(true);
        } else {
          create(list[0]);
          if (await mergePair()) { ui.msg = `${first(S)} joins ${first(duo())} in the NFL.`; render(true); }   // the boy who went pro later joins the other's save
        }
      });
      loadArt();
      return;
    }
    render();
    loadArt();
    mergePair().then((ok) => { if (ok) { ui.msg = `${first(S)} and ${first(duo())} are in one career now, like in college.`; render(true); } });
  }).catch(() => { app.innerHTML = `<p class="in-note">Couldn't load the league. Check your connection and refresh.</p>`; });
})();
