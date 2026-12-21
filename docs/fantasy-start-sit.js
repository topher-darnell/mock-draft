// Big Head GM: fantasy start/sit lookup. Look up any player and get a start, flex or sit call for this week.
// Numbers come from the JSON that build_pages.py puts in the page (rest-of-season projections + trends).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const D = JSON.parse($("ss-data").textContent);
  const TEAM = { ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears",
    CIN: "Bengals", CLE: "Browns", DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans",
    IND: "Colts", JAX: "Jaguars", KC: "Chiefs", LV: "Raiders", LAC: "Chargers", LAR: "Rams", MIA: "Dolphins",
    MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants", NYJ: "Jets", PHI: "Eagles", PIT: "Steelers",
    SF: "49ers", SEA: "Seahawks", TB: "Buccaneers", TEN: "Titans", WAS: "Commanders" };
  // the start line and the flex line at each position (weekly projection rank)
  const LINE = { QB: [12, 18], RB: [24, 36], WR: [30, 42], TE: [12, 18], K: [12, 16], DEF: [12, 16] };
  const POSW = { QB: "quarterbacks", RB: "running backs", WR: "receivers", TE: "tight ends", K: "kickers", DEF: "defenses" };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const count = (path, title) => { try { window.BHG && BHG.countEvent(path, title); } catch (e) { /* ignore */ } };
  const bySlug = Object.fromEntries(D.players.map((p) => [p.slug, p]));
  const away = new Set(D.away || []);
  const params = new URLSearchParams(location.search);
  const mine = () => (window.BHG && BHG.team ? BHG.team() : []).filter((s) => bySlug[s]);

  let fmt = "ppr", cur = null;
  try { fmt = localStorage.getItem("bhg-ff-format") || fmt; } catch (e) { /* private window */ }
  if (params.get("fmt")) fmt = params.get("fmt");
  if (!["std", "half", "ppr", "tep"].includes(fmt)) fmt = "ppr";

  const grade = (m) => (!m ? "bye" : m >= 1.1 ? "g2" : m >= 1.04 ? "g1" : m > 0.96 ? "n" : m > 0.9 ? "r1" : "r2");
  const word = { g2: "Easy matchup", g1: "Good matchup", n: "Average matchup", r1: "Tough matchup", r2: "Very tough matchup", bye: "On bye" };
  const proj = (p) => (p.m ? p.ppg[fmt] * p.m * (p.a == null ? 1 : p.a) * (p.q || 1) : 0);
  const posLabel = (p) => (p.p === "DEF" ? "D/ST" : p.p);
  const vs = (p) => (p.opp ? `${away.has(p.t) ? "at" : "vs"} ${p.opp}` : "bye");
  function injLabel(p) {
    const i = p.inj;
    if (!i) return "";
    const what = i.inj ? ` (${i.inj.split(" (")[0].toLowerCase()})` : "";
    if (i.s === "season") return `Out for the season${what}`;
    if (p.a === 0) return (i.s === "ir" ? "On IR" : "Out") + what + (i.back && i.back < 99 ? `. Expected back about Week ${i.back}` : "");
    if (i.s === "doubtful") return `Doubtful${what}`;
    if (i.s === "questionable") return `Questionable${what}`;
    return "";
  }
  const range = (p) => { const x = proj(p), s = p.sd * 0.85; return [Math.max(0, x * (1 - s)), x * (1 + s)]; };
  const span = D.span[0] ? (D.span[0] === D.span[1] ? `Week ${D.span[1]}` : `Weeks ${D.span[0]}–${D.span[1]}`) : "";

  // this week's rank at his position, by projection
  function rankOf(p) {
    const same = D.players.filter((x) => x.p === p.p).map(proj).sort((a, b) => b - a);
    return same.indexOf(proj(p)) + 1;
  }

  function call(p) {
    if (!p.m) return { c: "sit", t: "Sit", s: `${p.n} is on bye in Week ${D.week}.` };
    if (p.a === 0) return { c: "sit", t: "Sit", s: `${injLabel(p) || "Out this week"}.` };
    const rk = rankOf(p), [st, fx] = LINE[p.p] || [12, 18];
    const where = `#${rk} of ${POSW[p.p] || "players"} this week`;
    if (rk <= st) return { c: "start", t: rk <= Math.ceil(st / 2) ? "Start him" : "Start", s: `Projected ${where}.`, rk };
    if (rk <= fx) return { c: "flex", t: "Flex", s: `Projected ${where}: fine in a flex spot or a deeper league.`, rk };
    return { c: "sit", t: "Sit", s: `Projected ${where}, below the start line (top ${st}).`, rk };
  }

  function reasons(p) {
    const out = [], usual = p.ppg[fmt], x = proj(p);
    if (!p.m || p.a === 0) return out;
    if (p.a < 1 && p.inj) out.push(`Injury: ${injLabel(p).toLowerCase()}. We count him a little lower.`);
    if (p.out) out.push(`He hasn't played since Week ${p.out}. Check his status before kickoff.`);
    const g = grade(p.m), foe = TEAM[p.opp] || p.opp, pct = Math.round(Math.abs(p.m - 1) * 100);
    if (g === "g2" || g === "g1") out.push(`${word[g]}: the ${foe} give up ${pct}% more fantasy points to ${POSW[p.p] || "his position"} than an average defense.`);
    if (g === "r1" || g === "r2") out.push(`${word[g]}: the ${foe} allow ${pct}% fewer fantasy points to ${POSW[p.p] || "his position"} than an average defense.`);
    if (p.hot && p.hot[1] - p.hot[0] >= 3) out.push(`Heating up: ${p.hot[1].toFixed(1)} PPR points a game in ${span}, up from ${p.hot[0].toFixed(1)}.`);
    if (p.hot && p.hot[0] - p.hot[1] >= 3) out.push(`Cooling off: ${p.hot[1].toFixed(1)} PPR points a game in ${span}, down from ${p.hot[0].toFixed(1)}.`);
    if (p.use && p.use[1] - p.use[0] >= 3) out.push(`More work lately: ${p.use[1].toFixed(1)} touches a game, up from ${p.use[0].toFixed(1)}.`);
    if (p.use && p.use[0] - p.use[1] >= 3) out.push(`Less work lately: ${p.use[1].toFixed(1)} touches a game, down from ${p.use[0].toFixed(1)}.`);
    if (p.fill) out.push(`More of the ball: ${p.fill.t}.`);
    if (p.qb) out.push(`New quarterback: ${p.qb.name}${p.qb.status === "expected" ? " is expected to start" : " takes over"}, ${p.qb.m > 1 ? "a step up" : "a step down"} for him.`);
    if (!out.length) out.push(`About his usual: ${x.toFixed(1)} projected vs ${usual.toFixed(1)} a game this season.`);
    return out.slice(0, 4);
  }

  function show(slug, push) {
    const p = bySlug[slug];
    if (!p) return;
    cur = slug;
    const v = call(p), [lo, hi] = range(p), g = grade(p.m);
    const name = p.p === "K" || p.p === "DEF" ? esc(p.n) : `<a href="fantasy/${p.slug}.html">${esc(p.n)}</a>`;
    const why = reasons(p);
    $("ss-result").innerHTML = `<article class="ss-call is-${v.c}">
      <div class="ss-call-top">
        <span class="fd-pos ${p.p.toLowerCase()}">${posLabel(p)}</span>
        <span class="ss-call-who"><b>${name}</b><span>${esc(TEAM[p.t] || p.t)} · Week ${D.week} ${esc(vs(p))}</span></span>
      </div>
      <p class="ss-call-v">${esc(v.t)}</p>
      <p class="ss-call-s">${esc(v.s)}</p>
      ${p.m && p.a !== 0 ? `<div class="ss-nums">
        <div><b>${proj(p).toFixed(1)}</b><span>projected</span></div>
        <div><b>${p.ppg[fmt].toFixed(1)}</b><span>his usual</span></div>
        <div><b>${lo.toFixed(0)}–${hi.toFixed(0)}</b><span>range</span></div>
        <div><b class="rs-m ${g}">${esc(word[g].replace(" matchup", ""))}</b><span>matchup</span></div>
      </div>` : ""}
      ${why.length ? `<ul class="ss-why">${why.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
    </article>`;
    $("ss-q").value = ""; $("ss-sug").hidden = true;
    if (push !== false) count("start-sit-lookup", "Looked up a player on start/sit");
    const q = new URLSearchParams({ p: slug, fmt });
    history.replaceState(null, "", `${location.pathname}?${q}`);
    renderChips();
  }

  // your saved team (My Team) and a few examples, one tap to look up
  function renderChips() {
    const t = mine(), box = $("ss-mine");
    box.hidden = !t.length;
    if (t.length) {
      const list = t.map((s) => bySlug[s]).sort((a, b) => proj(b) - proj(a));
      box.innerHTML = `<span class="fd-h">Your team</span><div class="mt-chips">` + list.map((p) => {
        const v = call(p);
        return `<button class="mt-chip ss-chip-${v.c}${p.slug === cur ? " on" : ""}" data-look="${p.slug}"><span class="fd-pos ${p.p.toLowerCase()}">${posLabel(p)}</span>${esc(p.n)}<i>${esc(v.c.toUpperCase())}</i></button>`;
      }).join("") + `</div>`;
    }
    const tryBox = $("ss-try");
    if (t.length) { tryBox.innerHTML = ""; return; }
    const pick = (pos, i) => D.players.filter((p) => p.p === pos && p.m && !p.out && p.a !== 0).sort((a, b) => proj(b) - proj(a))[i];
    const ex = [pick("QB", 13), pick("RB", 22), pick("WR", 28), pick("TE", 9)].filter(Boolean);
    tryBox.innerHTML = `<span class="fd-h">Try</span>` + ex.map((p) => `<button class="mt-chip${p.slug === cur ? " on" : ""}" data-look="${p.slug}"><span class="fd-pos ${p.p.toLowerCase()}">${posLabel(p)}</span>${esc(p.n)}</button>`).join("");
  }

  // ---------- search ----------
  function search() {
    const q = $("ss-q").value.trim().toLowerCase(), list = $("ss-sug");
    if (!q) { list.hidden = true; return; }
    const hay = (p) => (p.n + " " + (TEAM[p.t] || "") + (p.p === "DEF" ? " defense dst def" : p.p === "K" ? " kicker" : "")).toLowerCase();
    const hits = D.players.filter((p) => hay(p).includes(q)).sort((a, b) => proj(b) - proj(a)).slice(0, 8);
    list.innerHTML = hits.map((p) => {
      const v = call(p);
      return `<li role="option"><button data-look="${p.slug}">
      <span class="fd-pos ${p.p.toLowerCase()}">${posLabel(p)}</span><span class="fd-who"><b>${esc(p.n)}</b><span>${esc(TEAM[p.t] || p.t)} · ${esc(vs(p))}</span></span>
      <span class="ss-mini ss-mini-${v.c}">${esc(v.c.toUpperCase())}</span></button></li>`;
    }).join("") || '<li class="ft-none">No player by that name.</li>';
    list.hidden = false;
  }

  function setFmt() {
    for (const b of document.querySelectorAll("#ss-fmt .filter")) { const on = b.dataset.fmt === fmt; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); }
  }

  document.addEventListener("click", (e) => {
    const f = e.target.closest("#ss-fmt [data-fmt]");
    if (f) { fmt = f.dataset.fmt; try { localStorage.setItem("bhg-ff-format", fmt); } catch (er) { /* private */ } setFmt(); if (cur) show(cur, false); else renderChips(); return; }
    const lk = e.target.closest("[data-look]");
    if (lk) { show(lk.dataset.look); return; }
    if (!e.target.closest(".ss-look")) $("ss-sug").hidden = true;
  });
  $("ss-q").addEventListener("input", search);
  $("ss-q").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const first = $("ss-sug").querySelector("[data-look]"); if (first) { e.preventDefault(); show(first.dataset.look); } }
    if (e.key === "Escape") $("ss-sug").hidden = true;
  });
  $("ss-share").addEventListener("click", () => {
    const note = $("ss-share-note");
    const done = () => { note.textContent = "Link copied."; count("start-sit-share", "Copied a start/sit link"); };
    try { navigator.clipboard.writeText(location.href).then(done, () => { note.textContent = location.href; }); }
    catch (er) { note.textContent = location.href; }
  });

  // ---------- start ----------
  setFmt();
  const first = (params.get("p") || "").split(",").find((s) => bySlug[s]);
  if (first) show(first, false);
  else {
    $("ss-result").innerHTML = `<p class="ss-empty">Type a name above, or tap a player.</p>`;
    renderChips();
  }
})();
