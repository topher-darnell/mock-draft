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
  const SAVE = "bhg-college-save", HANDOFF = "bhg-college-to-pro";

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
  const NAME = (t) => SCHOOLS[t][0], ABBR = (t) => SCHOOLS[t][1], CONF = (t) => SCHOOLS[t][2], PR = (t) => SCHOOLS[t][3];
  const badge = (t, big) => `<span class="pr-badge${big ? " big" : ""}" style="background:${SCHOOLS[t][4]}">${esc(ABBR(t))}</span>`;
  const YR = ["", "Freshman", "Sophomore", "Junior", "Senior"];

  // ---------- positions (same styles as the pro Career) ----------
  const POS = {
    QB: { name: "Quarterback", arch: [["pocket", "Pocket passer", "Accurate, few picks"], ["dual", "Dual threat", "Runs for yards and TDs"], ["gun", "Gunslinger", "Big arm, big plays, more picks"]] },
    RB: { name: "Running back", arch: [["power", "Power back", "Goal-line TDs"], ["speed", "Speed back", "Big runs"], ["receiving", "Receiving back", "Catches out of the backfield"]] },
    WR: { name: "Wide receiver", arch: [["deep", "Deep threat", "Big yards per catch"], ["route", "Route runner", "Lots of catches"], ["red", "Red zone target", "Touchdowns"]] },
    TE: { name: "Tight end", arch: [["receiving", "Receiving TE", "A big target"], ["block", "Blocking TE", "Coaches love him"], ["hybrid", "Hybrid", "Bit of both"]] },
    EDGE: { name: "Edge rusher", arch: [["speed", "Speed rusher", "Sacks"], ["power", "Power rusher", "Sacks and stops"], ["stand", "Stand-up rusher", "Sacks and coverage"]] },
    IDL: { name: "Defensive tackle", arch: [["pass", "Pass rusher", "Sacks from the middle"], ["nose", "Run stuffer", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] },
    LB: { name: "Linebacker", arch: [["tackle", "Tackling machine", "Tackles"], ["rush", "Blitzer", "Sacks"], ["cover", "Coverage LB", "Picks and pass breakups"]] },
    CB: { name: "Cornerback", arch: [["ballhawk", "Ballhawk", "Interceptions"], ["lockdown", "Lockdown", "Pass breakups"], ["physical", "Physical", "Tackles"]] },
    S: { name: "Safety", arch: [["ballhawk", "Ballhawk", "Interceptions"], ["box", "Box safety", "Tackles"], ["hybrid", "Hybrid", "Bit of both"]] },
  };
  const AWARD = { QB: "Davey O'Brien Award", RB: "Doak Walker Award", WR: "Biletnikoff Award", TE: "Mackey Award", LB: "Butkus Award", CB: "Thorpe Award", S: "Thorpe Award", EDGE: "Nagurski Trophy", IDL: "Nagurski Trophy" };
  const BASE = { QB: 24, RB: 19, WR: 17, TE: 11, EDGE: 9, IDL: 6.5, LB: 10.5, CB: 8, S: 9.5 };      // fantasy-style points a game from an All-American
  const START = { 5: 72, 4: 66, 3: 60, 2: 55 };

  let C = null, ui = { f: null };
  const blank = () => ({ g: 0, att: 0, cmp: 0, py: 0, ptd: 0, int: 0, car: 0, ry: 0, rtd: 0, rec: 0, rcy: 0, rctd: 0, tkl: 0, sck: 0, dint: 0, pbu: 0, ff: 0 });
  const add = (a, b) => { for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; };
  const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(C)); } catch (e) { /* ignore */ } };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.v === 1 ? s : null; } catch (e) { return null; } };

  // ---------- the depth chart: who starts ----------
  const startLine = (t) => 58 + PR(t) * 4.5;                   // rating you need to start there
  const starter = () => C.me.rating >= startLine(C.me.school);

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

  // ---------- a season ----------
  function newSeason() {
    const me = C.me, t = me.school;
    const conf = SCHOOLS.map((s, i) => i).filter((x) => x !== t && (CONF(t) === "Independent" ? CONF(x) === "ACC" : CONF(x) === CONF(t)));
    const non = SCHOOLS.map((s, i) => i).filter((x) => x !== t && !conf.includes(x));
    const opps = shuffle(non).slice(0, 3).concat(shuffle(conf).slice(0, 9));
    C.season = { year: C.year, games: opps.map((o, i) => ({ o, home: i % 2 === 0, conf: i >= 3, res: null, line: null })), wk: 0, w: 0, l: 0, sea: blank(), post: [], postStep: null, confW: false, champ: false, wasStarter: starter() };
    C.phase = "season";
  }
  function teamRating() {
    const me = C.me, t = me.school;
    return 60 + PR(t) * 4 + (starter() ? (me.rating - startLine(t)) * (me.pos === "QB" ? 0.45 : 0.18) + (me.pos === "QB" ? 1.5 : 0.5) : 0);
  }
  function statLine(st, big) {
    const me = C.me, a = me.arch, f = clamp(0.7 + (me.rating - 65) * 0.025, 0.55, 1.5) * (st ? 1 : 0.22) * (big ? 1.08 : 1);
    const L = blank(); L.g = 1;
    switch (me.pos) {
      case "QB": {
        if (!st) { L.att = ri(0, 6); L.cmp = Math.round(L.att * 0.6); L.py = L.cmp * ri(7, 11); L.ptd = Math.random() < 0.15 ? 1 : 0; break; }
        L.att = Math.max(14, Math.round(norm(31, 5)));
        L.cmp = Math.round(L.att * clamp(0.56 + (me.rating - 65) * 0.006 + (a === "pocket" ? 0.03 : 0) + rnd(-0.07, 0.07), 0.42, 0.82));
        L.py = Math.round(L.cmp * Math.max(6, norm(11.4 + (me.rating - 70) * 0.08 + (a === "gun" ? 1 : 0), 1.6)));
        L.ptd = pois(1.5 * f + (a === "gun" ? 0.3 : 0)); L.int = pois(a === "gun" ? 0.85 : a === "pocket" ? 0.45 : 0.6);
        L.car = a === "dual" ? ri(7, 13) : ri(1, 5); L.ry = Math.round(L.car * norm(a === "dual" ? 5.6 * f : 1.5, 2)); L.rtd = pois(a === "dual" ? 0.6 : 0.08);
        break;
      }
      case "RB":
        L.car = Math.round(Math.max(2, norm(18, 4)) * (st ? 1 : 0.3)); L.ry = Math.round(L.car * norm(4.6 + (f - 1) * 2.4 + (a === "speed" ? 0.45 : 0), 1.4));
        L.rtd = pois(1.05 * f + (a === "power" ? 0.35 : 0)); L.rec = pois((1.8 + (a === "receiving" ? 1.6 : 0)) * (st ? 1 : 0.3)); L.rcy = Math.round(L.rec * Math.max(2, norm(8, 3))); L.rctd = pois((0.12 + (a === "receiving" ? 0.12 : 0)) * f);
        break;
      case "WR": case "TE": {
        const te = me.pos === "TE";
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
  function points(L, pos) {
    pos = pos || C.me.pos;
    if (pos === "QB") return L.py / 25 + L.ptd * 4 - L.int * 2 + L.ry / 10 + L.rtd * 6;
    if (pos === "RB") return L.ry / 10 + L.rtd * 6 + L.rcy / 10 + L.rctd * 6 + L.rec * 0.5;
    if (pos === "WR" || pos === "TE") return L.rcy / 10 + L.rctd * 6 + L.rec;
    if (pos === "EDGE" || pos === "IDL") return L.tkl + L.sck * 5 + L.ff * 3 + L.pbu;
    if (pos === "LB") return L.tkl + L.sck * 4 + L.dint * 6 + L.pbu * 2;
    return L.tkl + L.dint * 7.5 + L.pbu * 2.6;
  }
  function lineText(L) {
    const p = C.me.pos, out = [];
    if (p === "QB") { out.push(`${L.cmp}/${L.att}, ${fmt(L.py)} yds, ${L.ptd} TD${L.int ? `, ${L.int} INT` : ""}`); if (L.car && (L.ry >= 20 || L.rtd)) out.push(`${L.car} car, ${L.ry} rush yds${L.rtd ? `, ${L.rtd} TD` : ""}`); }
    else if (p === "RB") { out.push(`${L.car} car, ${fmt(L.ry)} yds${L.rtd ? `, ${L.rtd} TD` : ""}`); if (L.rec) out.push(`${L.rec} rec, ${L.rcy} yds${L.rctd ? `, ${L.rctd} TD` : ""}`); }
    else if (p === "WR" || p === "TE") out.push(`${L.rec} rec, ${fmt(L.rcy)} yds${L.rctd ? `, ${L.rctd} TD` : ""}`);
    else { out.push(`${L.tkl} tkl`); if (L.sck) out.push(`${L.sck} sack${L.sck > 1 ? "s" : ""}`); if (L.dint) out.push(`${L.dint} INT`); if (L.pbu) out.push(`${L.pbu} PBU`); if (L.ff) out.push(`${L.ff} FF`); }
    return out.join(" · ");
  }
  function seasonText(L) {
    const p = C.me.pos;
    if (p === "QB") return `${fmt(L.py)} pass yds · ${L.ptd} TD · ${L.int} INT${L.ry > 150 ? ` · ${fmt(L.ry)} rush yds · ${L.rtd} rush TD` : ""}`;
    if (p === "RB") return `${fmt(L.ry)} rush yds · ${L.rtd} TD · ${L.rec} rec · ${fmt(L.rcy)} rec yds`;
    if (p === "WR" || p === "TE") return `${L.rec} rec · ${fmt(L.rcy)} yds · ${L.rctd} TD`;
    return `${L.tkl} tkl · ${L.sck} sacks · ${L.dint} INT · ${L.pbu} PBU`;
  }

  function playGame(g, oppRating) {
    const me = C.me, T = teamRating(), O = oppRating != null ? oppRating : 60 + PR(g.o) * 4 + rnd(-3, 3), home = g.neutral ? 0 : g.home ? 1.5 : -1.5;
    let us = Math.max(0, Math.round(norm(27 + (T - O) * 0.65 + home, 8.5))), them = Math.max(0, Math.round(norm(27 + (O - T) * 0.65 - home, 8.5)));
    if (us === them) { if (Math.random() < 0.5 + (T - O) * 0.02) us += pick([3, 7]); else them += pick([3, 7]); }
    const st = starter();
    const line = statLine(st, us > them);
    g.res = [us, them]; g.line = line; g.st = st;
    add(C.season.sea, line);
    const won = us > them;
    if (won) C.season.w++; else C.season.l++;
    // you get better as you play
    me.xp = (me.xp || 0) + (st ? 1.6 : 0.9) + points(line) / BASE[me.pos] * 1.1;
    const was = starter();
    while (me.xp >= 14) { me.xp -= 14; me.rating = Math.min(99, me.rating + 1); }
    if (!was && starter()) C.flash = `🔥 You won the starting job at ${NAME(me.school)}!`;
    me.hype = clamp((me.hype || 0) + (points(line) / BASE[me.pos] - 0.6) * 4 + (won ? 1 : -0.5), 0, 100);
    return won;
  }

  function playWeek() {
    const s = C.season, g = s.games[s.wk];
    const won = playGame(g);
    s.wk++;
    C.last = g;
    buzz(won ? "SUCCESS" : null);
    if (s.wk >= 12) startPost();
  }

  // ---------- postseason ----------
  function startPost() {
    const s = C.season, me = C.me;
    s.postStep = null;
    if (s.w >= 10 && CONF(me.school) !== "Independent") {
      const foes = SCHOOLS.map((x, i) => i).filter((t) => t !== me.school && CONF(t) === CONF(me.school) && PR(t) >= 3);
      s.post.push({ o: pick(foes), kind: `${CONF(me.school)} Championship`, neutral: true, opp: 74 + rnd(-2, 4), res: null });
      s.postStep = "ccg";
    } else { s.postStep = null; nextPost(); }
    C.phase = "post";
  }
  const ROUNDS = ["Playoff first round", "Playoff quarterfinal", "Playoff semifinal", "National Championship"];
  const isCCG = (g) => g && /Championship$/.test(g.kind) && g.kind !== "National Championship";
  function nextPost() {
    const s = C.season, last = s.post[s.post.length - 1];
    if (last && last.res && !isCCG(last) && last.res[0] < last.res[1]) { s.postStep = "done"; return; }
    if (s.postStep === "playoff") {
      if (last.kind === "National Championship") { s.champ = true; s.postStep = "done"; return; }
      s.round++; s.post.push(playoffGame(s.round)); return;
    }
    // after the regular season (or the title game): playoff, bowl or home
    const inField = s.w >= 11 || (s.w >= 10 && s.confW) || (s.w >= 9 && PR(C.me.school) >= 5 && Math.random() < 0.5);
    if (inField) {
      const bye = s.confW && s.w >= 12;
      s.round = bye ? 1 : 0;
      s.post.push(playoffGame(s.round));
      s.postStep = "playoff";
      C.flash = bye ? "🎉 You made the playoff with a first-round bye!" : "🎉 You made the 12-team playoff!";
    } else if (s.w >= 6) {
      const pool = SCHOOLS.map((x, i) => i).filter((t) => t !== C.me.school);
      s.post.push({ o: pick(pool), kind: pick(["Citrus Bowl", "Gator Bowl", "Alamo Bowl", "Holiday Bowl", "Music City Bowl", "Las Vegas Bowl", "Pop-Tarts Bowl", "Liberty Bowl", "Sun Bowl"]), neutral: true, opp: 66 + rnd(0, 8), res: null });
      s.postStep = "bowl";
    } else s.postStep = "done";
  }
  function playoffGame(r) {
    const good = SCHOOLS.map((x, i) => i).filter((t) => t !== C.me.school && PR(t) >= 4);
    return { o: pick(good), kind: ROUNDS[r], neutral: r > 0, home: r === 0, opp: 74 + r * 2 + rnd(-2, 3), res: null };
  }
  function playPost() {
    const s = C.season, g = s.post[s.post.length - 1];
    const won = playGame(g, g.opp);
    buzz(won ? "SUCCESS" : null);
    if (isCCG(g)) { s.confW = won; s.postStep = null; nextPost(); return; }
    if (s.postStep === "bowl" || !won) { s.postStep = "done"; return; }
    nextPost();
  }

  // ---------- the end of a season ----------
  function closeSeason() {
    const s = C.season, me = C.me, L = s.sea, gp = L.g || 1;
    const ratio = points(L) / gp / BASE[me.pos];
    const st = s.games.filter((g) => g.st).length >= 6;
    const aw = [];
    if (st && me.yr === 1 && ratio >= 0.75) aw.push("Freshman All-American");
    if (st && ratio >= 0.85) aw.push(`All-${CONF(me.school) === "Independent" ? "Independent" : CONF(me.school)}`);
    if (st && ratio >= 1.08) aw.push("All-American");
    if (st && ratio >= 1.25 && Math.random() < 0.7) aw.push(AWARD[me.pos]);
    const hs = ratio * ({ QB: 1.15, RB: 1.05, WR: 1 }[me.pos] || 0.82) + s.w * 0.025;
    let heis = "";
    if (st && hs >= 1.62 + rnd(-0.1, 0.1) && s.w >= 9) { aw.push("Heisman Trophy"); heis = "won"; count("college-heisman", "College Career: Heisman"); }
    else if (st && hs >= 1.35 && s.w >= 8) heis = "finalist";
    if (s.champ) aw.push("National champion");
    if (s.confW) aw.push(`${CONF(me.school)} champion`);
    for (const a of aw) me.awards.push({ y: s.year, a });
    add(me.car, L);
    const result = s.champ ? "🏆 National champions" : s.post.some((g) => g.kind.indexOf("Playoff") === 0 || g.kind === "National Championship") ? `Lost in the ${s.post[s.post.length - 1].kind.replace("Playoff ", "playoff ")}` : s.post.find((g) => /Bowl/.test(g.kind)) ? `${s.post.find((g) => /Bowl/.test(g.kind)).kind}: ${s.post.find((g) => /Bowl/.test(g.kind)).res[0] > s.post.find((g) => /Bowl/.test(g.kind)).res[1] ? "won" : "lost"}` : "No bowl";
    const nil = Math.round(((me.hype || 0) * 1800 + PR(me.school) * 15000 + aw.length * 25000) * rnd(0.8, 1.2) / 1000) * 1000;
    me.nil = (me.nil || 0) + nil;
    me.seasons.push({ y: s.year, yr: me.yr, school: me.school, w: s.w, l: s.l, line: L, aw, heis, result, st, nil });
    count("college-season", "College Career: season finished");
    // offseason growth
    const grow = ri(2, 4) + (me.stars >= 5 ? 1 : 0) + (me.yr <= 2 ? 1 : 0);
    me.rating = Math.min(99, me.rating + grow);
    C.grow = grow;
    C.phase = "off";
  }

  // NFL projection: rating + what you won
  function stockBonus() {
    const me = C.me, has = (a) => me.awards.filter((x) => x.a === a).length;
    return has("Heisman Trophy") * 6 + has("All-American") * 2.5 + has(AWARD[me.pos]) * 2 + has("National champion") * 1;
  }
  function projPick() {
    const s = C.me.rating + stockBonus() + (C.me.pos === "QB" ? 2 : C.me.pos === "RB" ? -2 : 0);
    return clamp(Math.round((100 - s) / 28 * 224) + 1, 1, 270);
  }
  const projText = (n) => (n > 224 ? "Undrafted (you could still sign after the draft)" : `Round ${Math.ceil(n / 32)} (around pick ${n})`);

  // ---------- handing your player to the pro Career ----------
  function goPro() {
    const me = C.me;
    const f = {
      name: me.name, pos: me.pos, arch: me.arch, num: me.num, college: NAME(me.school), story: false,
      rating: clamp(Math.round(58 + (me.rating - 60) * 0.36), 60, 73),
      stock: clamp(Math.round(stockBonus() / 2), 0, 6),
      colAwards: me.awards.map((x) => `${x.y} ${x.a}`),
      colLine: seasonText(me.car), colRec: me.seasons.reduce((a, x) => [a[0] + x.w, a[1] + x.l], [0, 0]),
    };
    try { localStorage.setItem(HANDOFF, JSON.stringify(f)); } catch (e) { /* ignore */ }
    C.phase = "pro"; save();
    location.href = "career.html?from=college";
  }

  // ---------- screens ----------
  function render(html) { app.innerHTML = html; const t = app.getBoundingClientRect().top + window.scrollY - 80; if (window.scrollY > t) window.scrollTo(0, Math.max(0, t)); }
  function head() {
    const me = C.me, s = C.season;
    return `<div class="pr-head">${badge(me.school, true)}<div><b>${esc(me.name)} <em class="cc-num">#${esc(me.num)}</em></b>
      <span>${esc(NAME(me.school))} · ${YR[me.yr]} · ${me.pos} · ${me.rating} OVR${s ? ` · ${s.w}-${s.l}` : ""}</span></div></div>
      ${C.flash ? `<p class="cc-flash">${esc(C.flash)}</p>` : ""}`;
  }

  function menu() {
    C = load();
    const live = C && C.phase !== "pro";
    render(`<div class="pr-hero cc-hero">
        <img class="pr-cover" src="college-cover.webp?v=1" alt="A college quarterback in an orange helmet about to throw while a defender in red closes in" width="1200" height="800">
        <p class="pr-kicker">CAREER MODE · COLLEGE</p>
        <h2>From recruit to <span>first-rounder.</span></h2>
        <p>Pick your offer, win the starting job, chase the Heisman and the national title. Then declare for the NFL Draft and take your player pro.</p>
      </div>
      ${live ? `<button class="pr-btn" data-act="resume">▶ Continue: ${esc(C.me.name)} · ${esc(NAME(C.me.school))} · ${YR[C.me.yr]}</button>` : ""}
      <button class="pr-btn${live ? " ghost" : ""}" data-act="create">${live ? "Start a new college career" : "Create your player"}</button>
      <a class="pr-btn ghost cc-link" href="career.html?pro">Go to the pro Career instead</a>`);
  }

  function createView() {
    const f = ui.f || (ui.f = { name: "", pos: "QB", arch: "dual", num: "7", stars: 4 });
    render(`<h2 class="pr-h2">Create your recruit</h2>
      <label class="cc-lab">Name<input id="cc-name" maxlength="24" placeholder="Your player's name" value="${esc(f.name)}"></label>
      <p class="cc-lab">Position</p>
      <div class="in-chips cc-chips">${Object.keys(POS).map((p) => `<button class="filter${f.pos === p ? " active" : ""}" data-pos="${p}">${p}</button>`).join("")}</div>
      <p class="cc-lab">Style</p>
      <div class="cc-arch">${POS[f.pos].arch.map(([k, l, d]) => `<button class="pr-rec${f.arch === k ? " on" : ""}" data-arch="${k}"><span class="pr-rec-m"><b>${l}</b><small>${d}</small></span></button>`).join("")}</div>
      <label class="cc-lab">Jersey number<input id="cc-num" maxlength="2" inputmode="numeric" value="${esc(f.num)}"></label>
      <p class="cc-lab">How good are you coming out of high school?</p>
      <div class="cc-arch">${[[5, "5★ blue-chipper", "Easy: every big program wants you"], [4, "4★ recruit", "Normal: good offers, you'll have to earn it"], [3, "3★ sleeper", "Hard: prove everyone wrong"], [2, "2★ walk-on", "Very hard: the long road"]]
        .map(([k, l, d]) => `<button class="pr-rec${f.stars === k ? " on" : ""}" data-stars="${k}"><span class="pr-rec-l">${stars(k)}</span><span class="pr-rec-m"><b>${l}</b><small>${d}</small></span></button>`).join("")}</div>
      <p class="cc-msg" id="cc-msg"></p>
      <button class="pr-btn" data-act="offers">See your offers →</button>
      <button class="pr-btn ghost" data-act="menu">Back</button>`);
  }

  function offersView(transfer) {
    const me = C.me, list = C.offers;
    render(`${transfer ? head() : ""}<h2 class="pr-h2">${transfer ? "Transfer portal offers" : "Your scholarship offers"}</h2>
      <p class="pr-note">${transfer ? "These schools want you. Pick one, or stay where you are." : `${me.stars}★ ${esc(POS[me.pos].name.toLowerCase())}: pick your school. A better program wins more and gets you seen, but you'll have to beat out better players to start.`}</p>
      <ul class="pr-schools">${list.map((x, i) => {
        const line = startLine(x.t), st = me.rating >= line, yrs = Math.max(1, Math.ceil((line - me.rating) / 7));
        return `<li><button class="pr-school" data-offer="${i}">${badge(x.t)}<span><b>${esc(NAME(x.t))}</b><small>${esc(CONF(x.t))} · ${st ? "✅ You'd start right away" : `Backup at first · starter in about ${yrs} year${yrs === 1 ? "" : "s"}`} · NIL $${fmt(x.nil / 1000)}K</small></span>${stars(PR(x.t))}</button></li>`;
      }).join("")}</ul>
      ${transfer ? `<button class="pr-btn ghost" data-act="stay">Stay at ${esc(NAME(me.school))}</button>` : ""}`);
  }

  function seasonView() {
    const s = C.season, me = C.me;
    const L = C.last;
    const lastHTML = L ? (() => { const won = L.res[0] > L.res[1]; return `<div class="pr-last ${won ? "w" : "l"}"><b>${won ? "W" : "L"} ${L.res[0]}-${L.res[1]}</b> ${L.kind ? esc(L.kind) + " vs " : L.home ? "vs " : "at "}${esc(NAME(L.o))}<span class="cc-line">You: ${esc(lineText(L.line))}${L.st ? "" : " (off the bench)"}</span></div>`; })() : "";
    let card = "";
    if (C.phase === "season") {
      const g = s.games[s.wk];
      card = `<div class="pr-game"><p class="pr-wk">Week ${s.wk + 1} of 12${g.conf ? ` · ${esc(CONF(me.school) === "Independent" ? "ACC" : CONF(me.school))} game` : ""}</p>
        <div class="pr-vs"><div>${badge(me.school, true)}<b>${esc(ABBR(me.school))}</b><span>${s.w}-${s.l}</span></div><i>${g.home ? "vs" : "at"}</i><div>${badge(g.o, true)}<b>${esc(ABBR(g.o))}</b><span>${stars(PR(g.o))}</span></div></div>
        <p class="pr-note cc-role">${starter() ? `You're the starter. ` : `You're a backup: you need about ${Math.ceil(startLine(me.school) - me.rating)} more rating points to start.`}</p>
        <button class="pr-btn" data-act="play">🏈 Play ${esc(NAME(g.o))}</button><button class="pr-btn ghost" data-act="sim">Sim the rest of the season</button></div>`;
    } else if (C.phase === "post") {
      const g = s.post[s.post.length - 1];
      if (s.postStep !== "done" && g && !g.res) card = `<div class="pr-game"><p class="pr-wk">${esc(g.kind)}</p>
        <div class="pr-vs"><div>${badge(me.school, true)}<b>${esc(ABBR(me.school))}</b><span>${s.w}-${s.l}</span></div><i>vs</i><div>${badge(g.o, true)}<b>${esc(ABBR(g.o))}</b><span>${stars(PR(g.o))}</span></div></div>
        <button class="pr-btn" data-act="post">🏈 Play the ${esc(g.kind)}</button></div>`;
      else card = `${s.champ ? `<div class="pr-champ">🏆 <b>NATIONAL CHAMPIONS</b><span>${esc(NAME(me.school))} · ${s.year}</span></div>` : ""}<button class="pr-btn" data-act="close">Season's over: see your awards →</button>`;
    }
    const S2 = s.sea;
    const tot = `<div class="cc-sea"><b>This season</b><span>${S2.g} games · ${esc(seasonText(S2))}</span></div>`;
    render(`${head()}${lastHTML}${card}${tot}${scheduleHTML()}`);
    C.flash = "";
  }
  function scheduleHTML() {
    const s = C.season;
    return `<h3 class="pr-h3">Schedule</h3><ol class="pr-sched">${s.games.concat(s.post).map((g, i) => {
      const r = g.res ? `<em class="${g.res[0] > g.res[1] ? "w" : "l"}">${g.res[0] > g.res[1] ? "W" : "L"} ${g.res[0]}-${g.res[1]}</em>` : `<small>${stars(PR(g.o))}</small>`;
      return `<li><span>${g.kind ? "🏆" : "Wk " + (i + 1)}</span>${badge(g.o)}<b>${g.kind ? esc(g.kind) + ": " : g.home ? "" : "at "}${esc(NAME(g.o))}</b>${r}</li>`;
    }).join("")}</ol>`;
  }

  function offView() {
    const me = C.me, last = me.seasons[me.seasons.length - 1], n = projPick();
    const canDeclare = me.yr >= 3, mustDeclare = me.yr >= 4;
    render(`${head()}<h2 class="pr-h2">${last.y} season: ${YR[last.yr]} year</h2>
      <div class="pr-recap"><div><b>${last.w}-${last.l}</b><span>team record</span></div><div><b>${me.rating}</b><span>rating (+${C.grow})</span></div><div><b>$${fmt(last.nil / 1000)}K</b><span>NIL money</span></div></div>
      <p class="pr-result">${esc(last.result)}</p>
      <div class="cc-sea"><b>Your season${last.st ? "" : " (mostly a backup)"}</b><span>${esc(seasonText(last.line))}</span></div>
      ${last.heis === "finalist" ? `<p class="pr-note">🎟 Heisman finalist! You were in New York, but someone else took it home.</p>` : ""}
      ${last.aw.length ? `<ul class="cc-awards">${last.aw.map((a) => `<li>${a === "Heisman Trophy" ? "🏆" : a.includes("champion") ? "💍" : "🏅"} ${esc(a)}</li>`).join("")}</ul>` : `<p class="pr-note">No awards this year.</p>`}
      <div class="cc-proj"><b>NFL Draft projection</b><span>${projText(n)}</span></div>
      ${mustDeclare ? "" : `<button class="pr-btn ghost" data-act="portal">🔁 Enter the transfer portal</button>`}
      ${canDeclare ? `<button class="pr-btn" data-act="declare">🎓 Declare for the ${last.y + 1} NFL Draft</button>` : ""}
      ${mustDeclare ? "" : `<button class="pr-btn${canDeclare ? " ghost" : ""}" data-act="return">${canDeclare ? "Come back for another year" : `Start your ${YR[me.yr + 1].toLowerCase()} season →`}</button>`}`);
  }

  function doneView() {
    const me = C.me, rec = me.seasons.reduce((a, x) => [a[0] + x.w, a[1] + x.l], [0, 0]);
    const schools = [...new Set(me.seasons.map((x) => x.school))];
    render(`<div class="pr-hero cc-done"><p class="pr-kicker">COLLEGE CAREER COMPLETE</p><h2>${esc(me.name)}</h2>
        <p>${esc(me.pos)} · ${schools.map((t) => esc(NAME(t))).join(" → ")} · ${me.seasons.length} season${me.seasons.length === 1 ? "" : "s"} · ${rec[0]}-${rec[1]}</p></div>
      <div class="cc-sea"><b>College career</b><span>${esc(seasonText(me.car))} · $${fmt((me.nil || 0) / 1000)}K in NIL</span></div>
      ${me.awards.length ? `<ul class="cc-awards">${me.awards.map((x) => `<li>${x.a === "Heisman Trophy" ? "🏆" : x.a.includes("champion") ? "💍" : "🏅"} ${x.y} ${esc(x.a)}</li>`).join("")}</ul>` : ""}
      <div class="cc-proj"><b>NFL Draft projection</b><span>${projText(projPick())}</span></div>
      <button class="pr-btn" data-act="pro">🏈 Go pro: start your NFL career</button>
      <p class="pr-note">Your player goes to the combine and the draft in Career, with his name, position, style, school and college resume.</p>
      <button class="pr-btn ghost" data-act="create">Start a new college career</button>`);
  }

  function screen() {
    if (!C) return menu();
    if (C.phase === "offers") return offersView(false);
    if (C.phase === "portal") return offersView(true);
    if (C.phase === "season" || C.phase === "post") return seasonView();
    if (C.phase === "off") return offView();
    if (C.phase === "done") return doneView();
    return menu();
  }

  // ---------- taps ----------
  const keep = () => { const n = document.getElementById("cc-name"), u = document.getElementById("cc-num"); if (n) ui.f.name = n.value; if (u) ui.f.num = u.value.replace(/\D/g, "").slice(0, 2) || "1"; };
  app.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.act;
    if (b.dataset.pos) { keep(); ui.f.pos = b.dataset.pos; ui.f.arch = POS[ui.f.pos].arch[0][0]; return createView(); }
    if (b.dataset.arch) { keep(); ui.f.arch = b.dataset.arch; return createView(); }
    if (b.dataset.stars) { keep(); ui.f.stars = +b.dataset.stars; return createView(); }
    if (b.dataset.offer != null) {
      const x = C.offers[+b.dataset.offer], me = C.me;
      if (C.phase === "portal") C.flash = `🔁 You transferred to ${NAME(x.t)}.`;
      me.school = x.t; me.nil = (me.nil || 0) + x.nil;
      if (C.phase === "portal") { me.yr++; C.year++; }
      delete C.offers; newSeason(); save(); return seasonView();
    }
    if (act === "menu") return menu();
    if (act === "resume") { C = load(); return screen(); }
    if (act === "create") { ui.f = null; return createView(); }
    if (act === "offers") {
      keep();
      const f = ui.f;
      if (f.name.trim().length < 2) { document.getElementById("cc-msg").textContent = "Give your player a name."; return; }
      C = { v: 1, year: 2026, phase: "offers", me: { name: f.name.trim(), pos: f.pos, arch: f.arch, num: f.num, stars: f.stars, rating: START[f.stars] + ri(-1, 1), yr: 1, hype: f.stars * 5, nil: 0, awards: [], seasons: [], car: blank(), xp: 0, school: null } };
      C.offers = makeOffers(f.stars);
      save(); count("college-start", "College Career: new player"); return offersView(false);
    }
    if (act === "play") { playWeek(); save(); return seasonView(); }
    if (act === "sim") { while (C.phase === "season") playWeek(); save(); return seasonView(); }
    if (act === "post") { playPost(); save(); return seasonView(); }
    if (act === "close") { closeSeason(); save(); return offView(); }
    if (act === "return") { C.me.yr++; C.year++; newSeason(); save(); return seasonView(); }
    if (act === "portal") {
      const last = C.me.seasons[C.me.seasons.length - 1];
      C.offers = makeOffers(C.me.stars, clamp(points(last.line) / (last.line.g || 1) / BASE[C.me.pos], 0.3, 1.4));
      C.phase = "portal"; save(); return offersView(true);
    }
    if (act === "stay") { delete C.offers; C.me.yr++; C.year++; newSeason(); save(); return seasonView(); }
    if (act === "declare") { C.phase = "done"; save(); return doneView(); }
    if (act === "pro") return goPro();
  });

  if (/[?&]cctest\b/.test(location.search)) window.__cc = { get C() { return C; }, screen };
  menu();
})();
