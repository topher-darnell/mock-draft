// Big Head GM NFL trade machine: trade real players and draft picks between two teams, graded in draft pick points.
// Data comes from the page (build_pages.py: franchise ratings, the current 2027 draft order and the mock draft's trade chart).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const D = JSON.parse($("tm-data").textContent);
  const count = (path, title) => { try { window.BHG && BHG.countEvent(path, title); } catch (e) { /* ignore */ } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = (s) => s.toLowerCase().replace(/['.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  const ORD = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th"];

  const TEAM = {}; for (const [a, full, nick, needs] of D.teams) TEAM[a] = { a, full, nick, needs };
  const CHART = D.chart;                                   // index 0 = pick 1
  const NEXT = D.season + 1, LATER = D.season + 2;         // 2027 and 2028 drafts

  // ---------- values (draft pick points: #1 = 3,000) ----------
  const POSV = { QB: 1.6, EDGE: 1.15, WR: 1.05, OT: 1.05, CB: 1.0, IDL: 0.95, TE: 0.85, S: 0.8, IOL: 0.8, LB: 0.75, RB: 0.75 };
  const PEAK = { QB: 33, RB: 27, WR: 29, TE: 29, OT: 31, IOL: 31, EDGE: 29, IDL: 29, LB: 28, CB: 28, S: 29 };
  const DROP = { RB: 0.25, QB: 0.12 };
  function playerValue(p) {
    const eff = p.age <= 25 ? p.rating + (p.pot - p.rating) * 0.5 : p.rating;   // young players: part of what they can become
    const r = Math.max(0, eff - 60) / 39;
    const over = Math.max(0, p.age - (PEAK[p.pos] || 29));
    const ageF = Math.max(0.12, 1 - over * (DROP[p.pos] || 0.15));
    return 3000 * Math.pow(r, 3.2) * (POSV[p.pos] || 0.8) * ageF;
  }
  const PLAYERS = D.players.map(([name, team, pos, rating, age, pot, line, exp]) => {
    const p = { kind: "p", id: "p:" + slug(name) + "-" + team.toLowerCase(), name, team, pos, rating, age, pot, line, exp };
    p.v = playerValue(p);
    return p;
  });
  const BYID = {}; for (const p of PLAYERS) BYID[p.id] = p;
  // 2027 picks: who owns each one now; 2028: each team's own picks, valued as a typical pick in that round, a year out
  const PICKS = [];
  for (const [pick, round, owner, from] of D.picks) {
    const k = { kind: "k", id: "k:" + pick, owner, round, pick, from, v: CHART[pick - 1] || 1,
      label: `${NEXT} ${ORD[round]} round, pick ${pick}` + (from && from !== owner ? ` (from ${TEAM[from] ? TEAM[from].nick : from})` : "") };
    PICKS.push(k); BYID[k.id] = k;
  }
  for (const t of D.teams) for (let r = 1; r <= 7; r++) {
    const k = { kind: "f", id: `f:${t[0]}:${r}`, owner: t[0], round: r, v: (CHART[(r - 1) * 32 + 15] || 1) * 0.85, label: `${LATER} ${ORD[r]} round pick` };
    BYID[k.id] = k;
  }
  const owner = (x) => (x.kind === "p" ? x.team : x.owner);
  const assetsOf = (team) => [...PICKS.filter((k) => k.owner === team), ...Object.values(BYID).filter((k) => k.kind === "f" && k.owner === team)];
  // what a gap in value is "like": the pick whose chart value is closest
  const likePick = (v) => { let best = 1, d = Infinity; CHART.forEach((c, i) => { if (Math.abs(c - v) < d) { d = Math.abs(c - v); best = i + 1; } }); return best; };

  // ---------- state ----------
  const st = { a: D.teams[0][0], b: D.teams[1][0], send: { a: [], b: [] } };
  const q = new URLSearchParams(location.search);
  if (TEAM[q.get("a")]) st.a = q.get("a");
  if (TEAM[q.get("b")] && q.get("b") !== st.a) st.b = q.get("b");
  if (st.b === st.a) st.b = D.teams.find((t) => t[0] !== st.a)[0];
  for (const s of ["a", "b"]) st.send[s] = (q.get(s + "s") || "").split(",").filter((id) => BYID[id] && owner(BYID[id]) === st[s]);

  function syncUrl() {
    const p = new URLSearchParams({ a: st.a, b: st.b });
    if (st.send.a.length) p.set("as", st.send.a.join(","));
    if (st.send.b.length) p.set("bs", st.send.b.join(","));
    history.replaceState(null, "", location.pathname + "?" + p.toString());
  }

  // ---------- drawing ----------
  function teamOptions(sel, cur, other) {
    sel.innerHTML = D.teams.map(([a, full]) => `<option value="${a}"${a === cur ? " selected" : ""}${a === other ? " disabled" : ""}>${esc(full)}</option>`).join("");
  }
  function pickOptions(sel, s) {
    const have = new Set(st.send[s]);
    const list = assetsOf(st[s]).filter((k) => !have.has(k.id));
    sel.innerHTML = `<option value="">+ Add a draft pick</option>` + list.map((k) => `<option value="${k.id}">${esc(k.label)} · ${fmt(k.v)}</option>`).join("");
  }
  function itemRow(x, s) {
    const sub = x.kind === "p" ? `${x.pos} · ${x.rating} OVR · age ${x.age}` : (x.kind === "k" ? "Draft pick" : "Future pick");
    const title = x.kind === "p" ? x.name : x.label;
    return `<li class="ft-item"><div class="tm-it"><b>${esc(title)}</b><small>${esc(sub)}</small></div><span class="ft-val">${fmt(x.v)}</span>` +
      `<button class="ft-x" data-rm="${s}|${x.id}" aria-label="Remove ${esc(title)}">✕</button></li>`;
  }
  const total = (s) => st.send[s].reduce((n, id) => n + BYID[id].v, 0);

  function draw() {
    for (const s of ["a", "b"]) {
      const o = s === "a" ? "b" : "a";
      teamOptions($(`tm-${s}-team`), st[s], st[o]);
      pickOptions($(`tm-${s}-pick`), s);
      $(`tm-${s}-list`).innerHTML = st.send[s].length ? st.send[s].map((id) => itemRow(BYID[id], s)).join("")
        : `<li class="ft-empty">Nothing yet. Add players or picks the ${esc(TEAM[st[s]].nick)} send.</li>`;
      $(`tm-${s}-total`).textContent = fmt(total(s));
      $(`tm-${s}-q`).placeholder = `+ Add a ${TEAM[st[s]].nick} player`;
    }
    verdict();
    syncUrl();
  }

  function verdict() {
    const A = TEAM[st.a], B = TEAM[st.b];
    const getA = total("b"), getB = total("a");               // what each team receives
    const box = $("tm-verdict"), bal = $("tm-balance"), imp = $("tm-impact");
    if (!st.send.a.length && !st.send.b.length) {
      box.className = "ft-verdict"; bal.hidden = true; imp.hidden = true;
      box.innerHTML = `<p class="ft-v-title">Build a trade</p><p class="ft-v-sub">Add players or draft picks on both sides, or tap <b>Random trade</b> for ideas.</p>`;
      return;
    }
    const diff = getA - getB, big = Math.max(getA, getB, 1), pct = Math.abs(diff) / big;
    const W = diff > 0 ? A : B, L = diff > 0 ? B : A;
    let cls = "fair", title;
    if (pct < 0.1) title = "Fair trade";
    else { cls = diff > 0 ? "win" : "lose"; title = pct < 0.25 ? `The ${W.nick} win` : pct < 0.5 ? `The ${W.nick} win big` : `Robbery: the ${W.nick} fleece the ${L.nick}`; }
    const gap = Math.abs(diff);
    const sub = pct < 0.1 ? `Both sides are within 10%: the ${A.nick} get ${fmt(getA)}, the ${B.nick} get ${fmt(getB)}.`
      : `The ${W.nick} get ${fmt(gap)} more in value, about what pick #${likePick(gap)} is worth.`;
    const pos = Math.max(4, Math.min(96, 50 + (diff / big) * 50));
    box.className = "ft-verdict " + cls;
    box.innerHTML = `<p class="ft-v-title">${esc(title)}</p><p class="ft-v-sub">${esc(sub)}</p>` +
      `<div class="ft-meter"><span class="ft-meter-mid"></span><span class="ft-meter-dot" style="left:${pos.toFixed(1)}%"></span></div>` +
      `<div class="ft-meter-labels"><span>${esc(B.nick)} win</span><span>Fair</span><span>${esc(A.nick)} win</span></div>`;
    // make it fair: the winner adds the asset closest to the gap
    bal.hidden = true;
    if (pct >= 0.1) {
      const ws = diff > 0 ? "a" : "b";                         // the winner is the team that RECEIVES more, so it should SEND more
      const have = new Set(st.send[ws]);
      const pool = [...PLAYERS.filter((p) => p.team === st[ws] && p.v > 20), ...assetsOf(st[ws])].filter((x) => !have.has(x.id));
      const best = pool.sort((x, y) => Math.abs(x.v - gap) - Math.abs(y.v - gap)).slice(0, 3);
      if (best.length) {
        bal.hidden = false;
        bal.innerHTML = `<p class="ft-b-title">To even it out, the ${esc(W.nick)} add one of these:</p><ul class="ft-b-list">` +
          best.map((x) => `<li><button class="ft-b-add" data-add="${ws}|${x.id}"><span class="ft-plus">+</span><span>${esc(x.kind === "p" ? `${x.name} (${x.pos})` : x.label)}</span><span class="ft-val">${fmt(x.v)}</span></button></li>`).join("") + `</ul>`;
      }
    }
    // what changes on each roster
    const lines = [];
    for (const [s, o] of [["a", "b"], ["b", "a"]]) {
      const T = TEAM[st[o]];                                   // players s sends land on team o
      for (const id of st.send[s]) {
        const p = BYID[id]; if (p.kind !== "p") continue;
        const sentAway = new Set(st.send[o]);
        const room = PLAYERS.filter((x) => x.team === st[o] && x.pos === p.pos && !sentAway.has(x.id)).concat([p]).sort((x, y) => y.rating - x.rating);
        const slots = D.slots[p.pos] || 1, at = room.indexOf(p);
        const bump = at < slots && room.length > slots ? room[slots] : null;
        let txt = at < slots ? `starts at ${p.pos} for the ${T.nick}` + (bump && bump !== p ? `, moving ${bump.name} to the bench` : "") : `backs up at ${p.pos} for the ${T.nick}`;
        if (T.needs.includes(p.pos)) txt += " · fills a need";
        lines.push(`<li><b>${esc(p.name)}</b> ${esc(txt)}</li>`);
      }
    }
    imp.hidden = !lines.length;
    imp.innerHTML = lines.length ? `<h2 class="ft-b-title">What changes</h2><ul class="tm-imp">${lines.join("")}</ul>` : "";
  }

  // ---------- search ----------
  function suggest(s) {
    const inp = $(`tm-${s}-q`), box = $(`tm-${s}-sug`);
    const t = inp.value.trim().toLowerCase(), have = new Set(st.send[s]);
    const list = PLAYERS.filter((p) => p.team === st[s] && !have.has(p.id) && (!t || p.name.toLowerCase().includes(t) || p.pos.toLowerCase() === t))
      .sort((x, y) => y.v - x.v).slice(0, 8);
    box.innerHTML = list.length ? list.map((p) => `<li><button type="button" data-add="${s}|${p.id}"><span class="tm-it"><b>${esc(p.name)}</b><small>${p.pos} · ${p.rating} OVR · age ${p.age}</small></span><span class="ft-val">${fmt(p.v)}</span></button></li>`).join("")
      : `<li class="ft-none">No ${esc(TEAM[st[s]].nick)} player matches.</li>`;
    box.hidden = false;
  }
  function add(s, id) {
    if (!BYID[id] || st.send[s].includes(id)) return;
    st.send[s].push(id);
    count("/trade-machine/add", "Trade machine: add");
    draw();
  }

  for (const s of ["a", "b"]) {
    const inp = $(`tm-${s}-q`), box = $(`tm-${s}-sug`);
    inp.addEventListener("focus", () => suggest(s));
    inp.addEventListener("input", () => suggest(s));
    inp.addEventListener("blur", () => setTimeout(() => { box.hidden = true; }, 180));
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const b = box.querySelector("button"); if (b) b.click(); } if (e.key === "Escape") inp.blur(); });
    $(`tm-${s}-team`).addEventListener("change", (e) => { st[s] = e.target.value; st.send[s] = []; draw(); });
    $(`tm-${s}-pick`).addEventListener("change", (e) => { if (e.target.value) add(s, e.target.value); });
  }
  document.addEventListener("mousedown", (e) => { const b = e.target.closest("[data-add]"); if (b && b.closest(".ft-sug")) e.preventDefault(); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-add]");
    if (a) { const [s, id] = a.dataset.add.split("|"); add(s, id); const inp = $(`tm-${s}-q`); inp.value = ""; $(`tm-${s}-sug`).hidden = true; return; }
    const r = e.target.closest("[data-rm]");
    if (r) { const [s, id] = r.dataset.rm.split("|"); st.send[s] = st.send[s].filter((x) => x !== id); draw(); }
  });
  $("tm-swap").addEventListener("click", () => { [st.a, st.b] = [st.b, st.a]; [st.send.a, st.send.b] = [st.send.b, st.send.a]; draw(); });
  $("tm-clear").addEventListener("click", () => { st.send = { a: [], b: [] }; $("tm-share-note").textContent = ""; draw(); });
  // a random, roughly balanced trade between two random teams: a good player for picks (and sometimes a player back)
  $("tm-random").addEventListener("click", () => {
    const ts = D.teams.map((t) => t[0]).sort(() => Math.random() - 0.5);
    st.a = ts[0]; st.b = ts[1]; st.send = { a: [], b: [] };
    const stars = PLAYERS.filter((p) => p.team === st.a && p.v > 300).sort(() => Math.random() - 0.5);
    const star = stars[0] || PLAYERS.filter((p) => p.team === st.a).sort((x, y) => y.v - x.v)[0];
    st.send.a.push(star.id);
    let need = star.v;
    const back = [...PLAYERS.filter((p) => p.team === st.b && p.v > 40 && p.v < need * 0.6), ...assetsOf(st.b)].sort(() => Math.random() - 0.5);
    for (const x of back) { if (need <= star.v * 0.08 || st.send.b.length >= 3) break; if (x.v <= need * 1.1 && x.v >= need * 0.25) { st.send.b.push(x.id); need -= x.v; } }
    count("/trade-machine/random", "Trade machine: random");
    draw();
  });
  $("tm-share").addEventListener("click", async () => {
    syncUrl();
    const url = location.href, A = TEAM[st.a].nick, B = TEAM[st.b].nick;
    const text = `My ${A}-${B} trade on the Big Head GM trade machine. Who wins?`;
    count("/trade-machine/share", "Trade machine: share");
    try {
      if (navigator.share) { await navigator.share({ title: "NFL trade machine", text, url }); return; }
      await navigator.clipboard.writeText(url);
      $("tm-share-note").textContent = "Link copied. Paste it anywhere to show this trade.";
    } catch (e) { $("tm-share-note").textContent = url; }
  });

  draw();
})();
