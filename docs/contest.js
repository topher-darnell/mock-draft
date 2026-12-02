// Lock your mock: the 2027 first-round mock draft contest.
// Your entry lives in Firestore at contest/<your id>, written with an anonymous Firebase sign-in (no email, no account).
// The security rules let you write only your own entry, once a week, until round 1 starts.
// The public leaderboard (board/all) is built every few hours by .github/workflows/contest.yml (mockdraft/contest_admin.py),
// and on draft night after every real pick.
(function () {
  "use strict";
  const dataEl = document.getElementById("contest-data");
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent);
  const CFG = D.firebase || {};
  const ON = !!(CFG.projectId && CFG.apiKey);
  const BASE = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
  const DOC = (p) => `projects/${CFG.projectId}/databases/(default)/documents/${p}`;
  const AUTH_KEY = "bhg-contest-auth", DRAFT_KEY = "bhg-contest-draft";
  const LOCK = Date.parse(D.lock);
  const WEEK = 6 * 864e5;                       // "once a week": 6 days, so the same day each week always works
  const P = new Map(D.players.map((r) => [r[0], { name: r[0], pos: r[1], college: r[2], rank: r[3], slug: r[4] }]));
  const POS = ["All", "QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "IDL", "LB", "CB", "S"];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nick = (t) => t.split(" ").pop();
  const plain = (s) => String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const count = (key, label) => { try { window.BHG && BHG.countEvent(key, label); } catch (e) { /* ignore */ } };
  const buzz = () => { try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && C.Haptics.impact({ style: "MEDIUM" }); } catch (e) { /* ignore */ } };

  // ---------- scoring (the same rules the leaderboard uses) ----------
  function pts(mine, real) {
    if (!real) return 0;
    const d = Math.abs(mine - real);
    return d === 0 ? 5 : d <= 2 ? 3 : d <= 5 ? 2 : 1;
  }
  // trades: +2 if you called the team that really traded into a pick, +1 if your player went to the team you had him going to (at a different pick)
  const teamAt = (teams, i) => (teams && teams[i]) || D.order[i] || "";
  function score(picks, against, teams, realTeams) {
    const at = new Map(), wentTo = new Map();
    against.forEach((n, i) => { if (n) { at.set(n, i + 1); if (realTeams && realTeams[i]) wentTo.set(n, realTeams[i]); } });
    let s = 0, exact = 0;
    const each = picks.map((n, i) => {
      let p = pts(i + 1, at.get(n));
      if (p === 5) exact++;
      const rt = realTeams && realTeams[i];
      if (rt && rt !== D.order[i] && teams && teams[i] === rt) p += 2;
      if (at.has(n) && at.get(n) !== i + 1 && wentTo.get(n) === teamAt(teams, i)) p += 1;
      s += p;
      return p;
    });
    return { s, exact, each };
  }
  // before the draft nobody is ranked (you could just copy the experts); you see how many fans agree with each pick
  const crowd = () => (board && Array.isArray(board.crowd) && board.crowd.length === 32 && board.count > 0 ? board.crowd : null);
  function agree(i, n) { const c = crowd(); if (!c) return null; const hit = (c[i] || []).find((x) => x.n === n); return hit ? hit.p : 0; }

  // ---------- Firebase: anonymous sign-in and Firestore over REST ----------
  const enc = (v) => typeof v === "string" ? { stringValue: v }
    : Number.isInteger(v) ? { integerValue: String(v) }
    : typeof v === "number" ? { doubleValue: v }
    : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } }
    : v && typeof v === "object" ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } }
    : { nullValue: null };
  const dec = (f) => !f ? null : "stringValue" in f ? f.stringValue : "integerValue" in f ? +f.integerValue
    : "doubleValue" in f ? f.doubleValue : "timestampValue" in f ? f.timestampValue : "booleanValue" in f ? f.booleanValue
    : "arrayValue" in f ? (f.arrayValue.values || []).map(dec)
    : "mapValue" in f ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : null;
  const decDoc = (j) => Object.fromEntries(Object.entries(j.fields || {}).map(([k, x]) => [k, dec(x)]));

  async function auth(create) {
    let a = store.get(AUTH_KEY);
    if (a && a.exp > Date.now() + 60000) return a;
    let r;
    if (a && a.refresh) {
      r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(a.refresh) });
      if (!r.ok) throw new Error("signin");
      const j = await r.json();
      a = { uid: j.user_id, refresh: j.refresh_token, token: j.id_token, exp: Date.now() + 1000 * (+j.expires_in || 3600) };
    } else {
      if (!create) return null;
      r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CFG.apiKey}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
      if (!r.ok) throw new Error("signin");
      const j = await r.json();
      a = { uid: j.localId, refresh: j.refreshToken, token: j.idToken, exp: Date.now() + 1000 * (+j.expiresIn || 3600) };
    }
    store.set(AUTH_KEY, a);
    return a;
  }

  async function loadEntry() {
    const a = await auth(false);
    if (!a) return null;
    const r = await fetch(`${BASE}/contest/${a.uid}`, { headers: { Authorization: "Bearer " + a.token } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("load");
    const e = decDoc(await r.json());
    e.uid = a.uid;
    return e;
  }

  async function saveEntry(name, picks, teams, log, isNew) {
    const a = await auth(true);
    const edits = isNew ? 0 : (entry.edits || 0) + 1;
    const look = window.BHGXP ? BHGXP.code() : "";
    const fields = enc({ name, picks, teams, edits, log, look }).mapValue.fields;
    const write = {
      update: { name: DOC("contest/" + a.uid), fields },
      updateMask: { fieldPaths: ["name", "picks", "teams", "edits", "log", "look"] },
      updateTransforms: [{ fieldPath: "updated", setToServerValue: "REQUEST_TIME" }],
      currentDocument: { exists: !isNew },
    };
    if (isNew) write.updateTransforms.push({ fieldPath: "created", setToServerValue: "REQUEST_TIME" });
    const r = await fetch(`${BASE}:commit`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token },
      body: JSON.stringify({ writes: [write] }) });
    if (!r.ok) throw new Error(r.status === 403 ? "denied" : "save");
    return loadEntry();
  }

  // likes: likes/<entry id> counts them; likes/<entry id>/by/<you> makes sure it's one like each
  const LIKE_KEY = "bhg-contest-likes";
  const myLikes = () => new Set(store.get(LIKE_KEY) || []);
  const likeDelta = {};
  async function sendLike(id, on) {
    const a = await auth(true);
    const by = DOC(`likes/${id}/by/${a.uid}`);
    const writes = [{ transform: { document: DOC(`likes/${id}`), fieldTransforms: [{ fieldPath: "n", increment: { integerValue: on ? "1" : "-1" } }] } },
      on ? { update: { name: by, fields: {} }, currentDocument: { exists: false } } : { delete: by, currentDocument: { exists: true } }];
    const r = await fetch(`${BASE}:commit`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token }, body: JSON.stringify({ writes }) });
    return r.ok;
  }

  async function loadBoard() {
    if (!ON) return null;
    try {
      const r = await fetch(`${BASE}/board/all?key=${CFG.apiKey}`);
      if (!r.ok) return null;
      return decDoc(await r.json());
    } catch (e) { return null; }
  }

  // ---------- state ----------
  let entry = null;          // your locked entry from Firestore
  let board = null;          // the public leaderboard
  let work = null;           // the mock you're editing: { name, picks[32] }
  let editing = false;
  let graded = null;         // the change log card for the update you just saved
  let sheetSlot = -1, sheetPos = "All";
  let offline = !ON;         // Firebase isn't reachable (or not set up yet): you can still build, just not lock

  const target = () => (board && board.target && board.target.length === 32 ? board.target : D.target);
  const mode = () => (board && board.mode) || "pre";
  const locked = () => Date.now() >= LOCK || mode() !== "pre";
  const nextOpen = () => entry ? Date.parse(entry.updated) + WEEK : 0;
  const canUpdate = () => entry && !locked() && Date.now() >= nextOpen();
  const me = () => (board && entry && (board.entries || []).find((x) => x.id === entry.uid)) || null;
  const blank = () => Array(32).fill("");
  function keepWork() { if (work) store.set(DRAFT_KEY, work); }
  function day(ms) { return new Date(ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }); }

  // ---------- the hero numbers ----------
  function stats() {
    const left = LOCK - Date.now();
    $("ct-clock").textContent = left <= 0 ? "Locked" : left > 2 * 864e5 ? `${Math.ceil(left / 864e5)} days` : `${Math.ceil(left / 36e5)} hrs`;
    $("ct-count").textContent = board && board.count != null ? Number(board.count).toLocaleString() : "—";
    const m = me();
    const pre = mode() === "pre";
    $("ct-rank").innerHTML = pre ? "Apr 29" : m ? `#${m.r}${moveTag(m)}` : "—";
    $("ct-rank").nextElementSibling.textContent = pre ? "leaderboard opens" : "your rank";
    const tb = document.querySelector('.ct-tabs [data-tab="board"]');
    if (tb) tb.textContent = pre ? "All mocks" : "Leaderboard";
  }
  function moveTag(m) {
    if (!m.w || m.w === m.r) return "";
    const d = m.w - m.r;
    return ` <small class="${d > 0 ? "up" : "down"}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</small>`;
  }

  const teamLabel = (teams, i) => esc(nick(teamAt(teams, i))) + (teams && teams[i] ? "<small>🔁 trade</small>" : "");

  // ---------- My mock ----------
  function playerBit(n) {
    const p = P.get(n);
    if (!n) return `<span class="ct-empty">+ Pick a player</span>`;
    return `<b>${esc(n)}</b><span>${esc(p ? `${p.pos} · ${p.college}` : "")}</span>`;
  }

  function editorHTML() {
    const filled = work.picks.filter(Boolean).length;
    const isNew = !entry;
    return `
      ${isNew ? `<div class="ct-start"><span>Start from:</span>
        <button class="filter" data-start="ours">Our mock</button>
        <button class="filter" data-start="target">Experts' consensus</button>
        <button class="filter" data-start="blank">Blank</button></div>` : `<p class="ct-note">Week update: change anything you want, then save. You get one save a week.</p>`}
      <p class="ct-tip">Tap a team to make a trade.</p>
      <ol class="ct-list ct-edit">${work.picks.map((n, i) => `
        <li class="ct-row"><span class="ct-n">${i + 1}</span><button class="ct-team ct-tbtn${work.teams[i] ? " traded" : ""}" data-team="${i}" aria-label="Trade pick ${i + 1}">${teamLabel(work.teams, i)}</button>
          <button class="ct-slot" data-slot="${i}">${playerBit(n)}</button>
          <span class="ct-mv"><button data-up="${i}" aria-label="Move up" ${i ? "" : "disabled"}>▲</button><button data-down="${i}" aria-label="Move down" ${i < 31 ? "" : "disabled"}>▼</button></span></li>`).join("")}
      </ol>
      <div class="ct-save">
        ${isNew ? `<label class="ct-name"><span>Leaderboard name</span><input id="ct-name" maxlength="20" placeholder="e.g. DraftGuru23" value="${esc(work.name || "")}"></label>` : ""}
        <button class="ct-lock" id="ct-lock" ${filled < 32 ? "disabled" : ""}>${filled < 32 ? `${32 - filled} picks to go` : isNew ? "🔒 Lock it in" : "💾 Save this week's update"}</button>
        ${!isNew ? `<button class="ct-cancel" id="ct-cancel">Cancel</button>` : ""}
        <p class="ct-msg" id="ct-msg">${offline ? "Locking opens soon. Your mock is saved on this device for now." : isNew ? "After you lock in, you can update once a week until the draft." : ""}</p>
      </div>`;
  }

  function gradeCard(g) {
    if (!g) return "";
    return `<div class="ct-graded">
      <div class="ct-graded-top"><span class="ct-big-g">${g.first ? "🔒" : "#" + g.edits}</span><div><b>${g.first ? "Locked in!" : `Update #${g.edits} saved`}</b>
        <span>${g.first ? "You're in. Come back next week to update it." : `${g.moved} pick${g.moved === 1 ? "" : "s"} changed this week`}</span></div></div>
      ${g.notes.length ? `<ul>${g.notes.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}
      <button class="ct-share" id="ct-share">Share my mock</button></div>`;
  }

  function viewHTML() {
    const m = me();
    const md = mode();
    const real = board && board.actual ? board.actual : [];
    const sc = score(entry.picks, real, entry.teams, board && board.actualTeams);
    const madeAt = new Map(real.map((n, i) => [n, i + 1]));
    let head;
    if (md === "pre") {
      head = `<p class="ct-note"><b>${esc(entry.name)}</b> · locked ${day(Date.parse(entry.created))}${entry.edits ? ` · ${entry.edits} update${entry.edits === 1 ? "" : "s"}` : ""}</p>
        ${(() => {
          const ag = entry.picks.map((n, i) => agree(i, n));
          const mine = (board && board.entries || []).find((x) => x.id === entry.uid);
          const likesLine = mine ? `<p class="ct-note">❤️ <b>${mine.l || 0}</b> like${mine.l === 1 ? "" : "s"} on your mock</p>` : "";
          if (ag[0] == null || board.count < 2) return likesLine + `<div class="ct-me"><div><b>${board ? Number(board.count || 0).toLocaleString() : "—"}</b><span>mocks locked so far</span></div><div><b>Apr 29</b><span>rankings start on draft night</span></div></div>`;
          const avg = Math.round(ag.reduce((a, b) => a + b, 0) / 32), hot = ag.filter((x) => x < 10).length;
          return likesLine + `<div class="ct-me"><div><b>${avg}%</b><span>of fans agree with your picks, on average</span></div><div><b>🌶️ ${hot}</b><span>hot take${hot === 1 ? "" : "s"}: picks under 10% of fans made</span></div></div>`;
        })()}
        ${locked() ? "" : canUpdate() ? `<button class="ct-lock" id="ct-edit">✏️ Make this week's update</button>` : `<p class="ct-wait">Your next update opens <b>${day(nextOpen())}</b>.</p>`}`;
    } else {
      head = `<p class="ct-note"><b>${esc(entry.name)}</b> · ${md === "final" ? "final score" : `LIVE · ${real.filter(Boolean).length} of 32 picks in`}</p>
        <div class="ct-me"><div><b>${m ? "#" + m.r : "—"}</b><span>of ${board ? Number(board.count).toLocaleString() : "—"}</span></div><div><b>${sc.s}</b><span>points · ${sc.exact} exact</span></div></div>`;
    }
    const rows = entry.picks.map((n, i) => {
      let tag = "";
      if (md === "pre") {
        const a = agree(i, n);
        if (a != null && board.count >= 2) tag = a < 10 ? `<em class="ct-hit hot">🌶️ hot take</em>` : `<em class="ct-hit">${a}% agree</em>`;
      } else {
        const at = madeAt.get(n), p = sc.each[i], realHere = real[i];
        tag = at ? `<em class="ct-hit p${p}">+${p}${at === i + 1 ? " ✓" : ` (went #${at})`}</em>` : "";
        if (realHere && realHere !== n) tag += `<small class="ct-real">Real: ${esc(realHere)}</small>`;
      }
      return `<li class="ct-row"><span class="ct-n">${i + 1}</span><span class="ct-team${entry.teams && entry.teams[i] ? " traded" : ""}">${teamLabel(entry.teams, i)}</span><span class="ct-slot ro">${playerBit(n)}</span>${tag}</li>`;
    }).join("");
    const log = (entry.log || []).slice().reverse().map((l) => `<li><b>${day(Date.parse(l.at))}</b>: ${l.first ? "locked in" : `${l.moved} change${l.moved === 1 ? "" : "s"}`}${l.note ? ` · ${esc(l.note)}` : ""}</li>`).join("");
    return `${gradeCard(graded)}${head}<ol class="ct-list">${rows}</ol>${log ? `<h3 class="ct-h3">Your change log</h3><ul class="ct-log">${log}</ul>` : ""}`;
  }

  function renderMine() {
    const box = $("ct-mine");
    if (editing || !entry) {
      if (!work) work = store.get(DRAFT_KEY) || { name: "", picks: blank() };
      if (!Array.isArray(work.teams) || work.teams.length !== 32) work.teams = blank();
      if (!Array.isArray(work.picks) || work.picks.length !== 32) work.picks = blank();
      if (locked() && !entry) { box.innerHTML = `<p class="ct-note">Mocks are locked for 2027. Check the leaderboard!</p>`; return; }
      box.innerHTML = editorHTML();
    } else {
      box.innerHTML = viewHTML();
    }
    stats();
  }

  // ---------- Leaderboard ----------
  function renderBoard() {
    const box = $("ct-board");
    if (!board || !board.entries) {
      box.innerHTML = `<p class="ct-note">${offline ? "The leaderboard opens soon." : "The leaderboard updates every few hours. Lock in your mock and check back."}</p>`;
      return;
    }
    const md = mode();
    if (md === "pre") { box.innerHTML = fieldHTML(); return; }
    const mine = me();
    const list = board.entries.slice(0, 100);
    if (mine && mine.r > 100) list.push(mine);
    const crown = board.entries[0];
    const title = md === "final" ? `🏆 Best Mocker in America: <b>${esc(crown.n)}</b> (${crown.s} points)`
      : md === "live" ? `LIVE · ${(board.actual || []).filter(Boolean).length} of 32 picks in. Scored against the real draft.`
      : "";
    box.innerHTML = `<p class="ct-note">${title}</p>
      <table class="ct-table"><thead><tr><th>#</th><th>Name</th><th>Points</th><th>Exact</th></tr></thead><tbody>
      ${list.map((x) => `<tr class="${mine && x.id === mine.id ? "you" : ""}"><td>${x.r === 1 ? "👑" : x.r}${x.w && x.w !== x.r ? `<small class="${x.w > x.r ? "up" : "down"}">${x.w > x.r ? "▲" : "▼"}${Math.abs(x.w - x.r)}</small>` : ""}</td><td>${x.a && window.BHGXP ? `<span class="ct-av">${BHGXP.svg(BHGXP.decode(x.a), 26)}</span>` : ""}${esc(x.n)}${mine && x.id === mine.id ? ' <em class="vt-tag">YOU</em>' : ""}</td><td>${x.s}</td>
        <td>${x.x}</td></tr>`).join("")}
      </tbody></table>
      <p class="ct-foot">${Number(board.count).toLocaleString()} entries · updated ${new Date(board.updated).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>`;
  }

  // before the draft: the field and what the fans think (no rankings)
  let mocksSort = "liked", mocksShown = 20;
  const openMocks = new Set();
  function fieldHTML() {
    const av = (a) => a && window.BHGXP ? `<span class="ct-av">${BHGXP.svg(BHGXP.decode(a), 30)}</span>` : "";
    const c = crowd(), liked = myLikes();
    const likesOf = (x) => Math.max(0, (x.l || 0) + (likeDelta[x.id] || 0));
    let list = (board.entries || []).filter((x) => Array.isArray(x.p));
    list = mocksSort === "liked" ? list.slice().sort((x, y) => likesOf(y) - likesOf(x)) : list.slice().sort((x, y) => String(y.t).localeCompare(String(x.t)));
    const mocks = list.slice(0, mocksShown).map((x) => {
      const mine = entry && x.id === entry.uid, on = liked.has(x.id), open = openMocks.has(x.id);
      return `<li class="ct-mock">
        <div class="ct-mock-top">${av(x.a)}<div class="ct-mock-who"><div><b>${esc(x.n)}</b>${mine ? ' <em class="vt-tag">YOU</em>' : ""}</div><span>#1: ${esc(x.p[0])}${x.tm && x.tm.filter(Boolean).length ? ` · 🔁 ${x.tm.filter(Boolean).length} trade${x.tm.filter(Boolean).length === 1 ? "" : "s"}` : ""}${x.u ? ` · ${x.u} update${x.u === 1 ? "" : "s"}` : ""}</span></div>
          ${mine ? `<span class="ct-like own">❤️ ${likesOf(x)}</span>` : `<button class="ct-like${on ? " on" : ""}" data-like="${esc(x.id)}" aria-pressed="${on}">${on ? "❤️" : "🤍"} ${likesOf(x)}</button>`}</div>
        <button class="ct-more" data-open="${esc(x.id)}">${open ? "Hide picks" : "See all 32 picks"}</button>
        ${open ? `<ol class="ct-mini">${x.p.map((n, i) => `<li><span>${i + 1}</span><em${x.tm && x.tm[i] ? ' class="traded"' : ""}>${teamLabel(x.tm, i)}</em><b>${esc(n)}</b></li>`).join("")}</ol>` : ""}
      </li>`;
    }).join("");
    const ones = (board.ones || []).map((o) => `<li><b>${esc(o.n)}</b><span>${o.p}%</span><i><u style="width:${o.p}%"></u></i></li>`).join("");
    const fans = c ? c.map((top, i) => top[0] ? `<li class="ct-row"><span class="ct-n">${i + 1}</span><span class="ct-team">${esc(nick(D.order[i] || ""))}</span>
      <span class="ct-slot ro"><b>${esc(top[0].n)}</b><span>${top[0].p}% of fans${top[1] ? ` · next: ${esc(top[1].n)} ${top[1].p}%` : ""}</span></span></li>` : "").join("") : "";
    return `<div class="ct-wait"><b>The leaderboard opens on draft night.</b></div>
      <div class="ct-sort"><button class="filter${mocksSort === "liked" ? " active" : ""}" data-sort="liked">❤️ Most liked</button><button class="filter${mocksSort === "new" ? " active" : ""}" data-sort="new">🆕 Newest</button></div>
      <ul class="ct-mocks">${mocks || "<li class='ct-note'>No mocks yet. Be the first!</li>"}</ul>
      ${list.length > mocksShown ? `<button class="ct-cancel ct-showmore" data-more="1">Show more mocks</button>` : ""}
      ${ones && board.count >= 2 ? `<h3 class="ct-h3">Fans' #1 pick</h3><ul class="ct-ones">${ones}</ul>` : ""}
      ${fans && board.count >= 2 ? `<h3 class="ct-h3">The fans' mock</h3><p class="ct-note">The most popular player at every pick, from ${Number(board.count).toLocaleString()} mocks.</p><ol class="ct-list">${fans}</ol>` : ""}
      <p class="ct-foot">${Number(board.count).toLocaleString()} mocks · likes update every hour · ${new Date(board.updated).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>`;
  }

  // ---------- the player picker ----------
  let sheetMode = "player";
  function openTeams(i) {
    sheetSlot = i; sheetMode = "team";
    $("ct-sheet-h").textContent = `Who picks at #${i + 1}?`;
    $("ct-search").hidden = true; $("ct-pos").hidden = true;
    const orig = D.order[i], cur = work.teams[i];
    const teams = [...new Set((D.teams || []).concat(D.order))].filter((t) => t !== orig).sort();
    $("ct-plist").innerHTML = `<li><button class="ct-p${!cur ? " cur" : ""}" data-tm=""><span class="ct-rk"></span><b>${esc(orig)}</b><span>Keeps the pick (no trade)</span></button></li>` +
      teams.map((t) => `<li><button class="ct-p${cur === t ? " cur" : ""}" data-tm="${esc(t)}"><span class="ct-rk">🔁</span><b>${esc(t)}</b><span>${D.order.includes(t) ? `${D.order.indexOf(t) > i ? "Trades up" : "Trades back"} to #${i + 1} · normally picks #${D.order.indexOf(t) + 1}` : `Trades up to #${i + 1} · no first-round pick now`}</span></button></li>`).join("");
    $("ct-sheet").hidden = false;
  }
  function openSheet(i) {
    sheetSlot = i; sheetMode = "player";
    $("ct-search").hidden = false; $("ct-pos").hidden = false;
    $("ct-sheet-h").textContent = `Pick #${i + 1} · ${D.order[i] || ""}`;
    $("ct-search").value = "";
    $("ct-sheet").hidden = false;
    fillSheet();
    setTimeout(() => $("ct-search").focus(), 50);
  }
  function closeSheet() { $("ct-sheet").hidden = true; sheetSlot = -1; }
  function fillSheet() {
    $("ct-pos").innerHTML = POS.map((p) => `<button class="filter${p === sheetPos ? " active" : ""}" data-pos="${p}">${p}</button>`).join("");
    const q = plain($("ct-search").value.trim());
    const where = new Map(work.picks.map((n, i) => [n, i]));
    const cur = work.picks[sheetSlot];
    const rows = D.players.filter((r) => (sheetPos === "All" || r[1] === sheetPos) && (!q || plain(r[0] + " " + r[2]).includes(q))).slice(0, 80);
    $("ct-plist").innerHTML = (cur ? `<li><button class="ct-clear" data-clear="1">Clear this pick</button></li>` : "") + rows.map((r) => {
      const at = where.get(r[0]);
      return `<li><button class="ct-p${at === sheetSlot ? " cur" : ""}" data-name="${esc(r[0])}"><span class="ct-rk">${r[3]}</span><b>${esc(r[0])}</b><span>${esc(r[1])} · ${esc(r[2])}</span>${at != null && at !== sheetSlot ? `<em>at #${at + 1}</em>` : ""}</button></li>`;
    }).join("") || `<li class="ct-note">No one by that name in our top 160.</li>`;
  }
  function choose(name) {
    const from = work.picks.indexOf(name);
    if (from >= 0) work.picks[from] = work.picks[sheetSlot];   // he was already in your mock: swap them
    work.picks[sheetSlot] = name;
    keepWork();
    closeSheet();
    renderMine();
  }

  // ---------- saving ----------
  const BAD = /(fuck|shit|bitch|cunt|nigg|fag|retard|whore|slut|dick|cock|pussy|nazi|hitler|rape)/i;
  async function lock() {
    const msg = $("ct-msg"), btn = $("ct-lock");
    const isNew = !entry;
    const name = isNew ? $("ct-name").value.trim().replace(/\s+/g, " ") : entry.name;
    if (isNew) {
      work.name = name; keepWork();
      if (name.length < 2) { msg.textContent = "Pick a leaderboard name (at least 2 characters)."; $("ct-name").focus(); return; }
      if (!/^[\w .'\-]+$/.test(name)) { msg.textContent = "Use letters, numbers, spaces, dots, dashes or underscores."; return; }
      if (BAD.test(name.replace(/[^a-z]/gi, ""))) { msg.textContent = "Pick a different name."; return; }
    }
    if (offline) { msg.textContent = "Locking opens soon. Your mock is saved on this device for now."; return; }
    btn.disabled = true; btn.textContent = "Saving…";
    const before = isNew ? null : entry.picks.slice();
    const moved = before ? work.picks.filter((n, i) => n !== before[i]).length : 32;
    const nts = notes(before, work.picks);
    const logLine = { at: new Date().toISOString(), moved };
    if (!isNew && before[0] !== work.picks[0]) logLine.note = `new #1: ${work.picks[0]}`;
    if (isNew) logLine.first = 1;
    const log = ((entry && entry.log) || []).concat([logLine]).slice(-40);
    try {
      entry = await saveEntry(name, work.picks.slice(), work.teams.slice(), log, isNew);
      graded = { first: isNew, edits: entry.edits, moved, notes: nts };
      editing = false; work = null;
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
      count(isNew ? "contest-entry" : "contest-update", isNew ? "Locked a contest mock" : "Updated a contest mock");
      buzz();
      renderMine();
      window.scrollTo({ top: $("ct-mine").offsetTop - 80, behavior: "smooth" });
    } catch (e) {
      btn.disabled = false; btn.textContent = isNew ? "🔒 Lock it in" : "💾 Save this week's update";
      msg.textContent = e.message === "signin" ? "Couldn't connect right now. Your mock is saved on this device; try again in a bit."
        : e.message === "denied" ? (isNew ? "Couldn't lock it in right now. Try again in a bit." : `You already updated this week. Next update opens ${day(nextOpen())}.`)
        : "Couldn't save. Check your connection and try again.";
      if (e.message === "signin") { offline = true; }
    }
  }
  function notes(before, after) {
    const out = [];
    const one = after[0], p1 = P.get(one);
    const fan1 = board && board.count >= 2 ? (board.ones || []).find((o) => o.n === one) : null;
    if (!before) {
      out.push(`Your #1 pick: <b>${esc(one)}</b>${p1 ? ` (${esc(p1.pos)})` : ""}` +
        (board && board.count >= 2 ? (fan1 ? `. ${fan1.p}% of fans agree.` : ". Almost nobody else has him at #1. Bold.") : "."));
    } else {
      const added = after.filter((n) => !before.includes(n)), gone = before.filter((n) => !after.includes(n));
      if (added.length) out.push(`New to your first round: ${added.map((n) => `<b>${esc(n)}</b>`).join(", ")}`);
      if (gone.length) out.push(`Dropped out: ${gone.map(esc).join(", ")}`);
      let best = null;
      after.forEach((n, i) => { const j = before.indexOf(n); if (j > i && (!best || j - i > best[1])) best = [n, j - i, i]; });
      if (best) out.push(`Biggest riser: <b>${esc(best[0])}</b>, up ${best[1]} to #${best[2] + 1}`);
      if (before[0] !== after[0]) out.push(`New #1 pick: <b>${esc(after[0])}</b>`);
    }
    const tr = (work && work.teams || []).map((t, i) => t ? `<b>${esc(nick(t))}</b> up to #${i + 1}` : "").filter(Boolean);
    if (tr.length) out.push(`🔁 Your trade${tr.length === 1 ? "" : "s"}: ${tr.join(", ")}`);
    if (board && board.count >= 2) {
      const hot = after.filter((n, i) => (agree(i, n) || 0) < 10).length;
      if (hot) out.push(`🌶️ ${hot} hot take${hot === 1 ? "" : "s"}: picks fewer than 10% of fans made`);
    }
    return out;
  }

  // ---------- sharing ----------
  async function share() {
    const top = entry.picks.slice(0, 5).map((n, i) => `${i + 1}. ${nick(D.order[i])}: ${n}`).join("\n");
    const m = me();
    const text = `My 2027 mock is locked 🔒${m && mode() !== "pre" ? ` (I'm #${m.r} on the board)` : ""}\n${top}\nThink you can out-mock me? https://bigheadgm.com/contest.html`;
    try {
      if (navigator.share) { await navigator.share({ text }); count("contest-share", "Shared a contest mock"); return; }
    } catch (e) { return; }
    try { await navigator.clipboard.writeText(text); $("ct-share").textContent = "Copied! Paste it anywhere"; } catch (e) { /* ignore */ }
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.tab) {
      document.querySelectorAll(".ct-tabs .filter").forEach((b) => { const on = b === t; b.classList.toggle("active", on); b.setAttribute("aria-selected", on); });
      ["mine", "board", "how"].forEach((k) => { $("ct-" + k).hidden = k !== t.dataset.tab; });
      if (t.dataset.tab === "board") renderBoard();
      return;
    }
    if (t.dataset.sort) { mocksSort = t.dataset.sort; mocksShown = 20; renderBoard(); return; }
    if (t.dataset.more) { mocksShown += 20; renderBoard(); return; }
    if (t.dataset.open) { const id = t.dataset.open; openMocks.has(id) ? openMocks.delete(id) : openMocks.add(id); renderBoard(); return; }
    if (t.dataset.like) {
      const id = t.dataset.like, set = myLikes(), on = !set.has(id);
      if (!ON || locked()) return;
      on ? set.add(id) : set.delete(id);
      store.set(LIKE_KEY, [...set]);
      likeDelta[id] = (likeDelta[id] || 0) + (on ? 1 : -1);
      renderBoard();
      if (on) { count("contest-like", "Liked a contest mock"); try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && C.Haptics.impact({ style: "LIGHT" }); } catch (e) { /* ignore */ } }
      sendLike(id, on).then((ok) => {
        if (ok) return;
        const s2 = myLikes(); on ? s2.delete(id) : s2.add(id); store.set(LIKE_KEY, [...s2]);
        likeDelta[id] -= on ? 1 : -1; renderBoard();
      }).catch(() => { /* offline: keep it local */ });
      return;
    }
    if (t.dataset.start) {
      const s = t.dataset.start;
      work.picks = s === "ours" ? D.ours.slice(0, 32) : s === "target" ? target().slice() : blank();
      work.teams = s === "ours" ? (D.oursTeams || blank()).slice() : blank();
      while (work.picks.length < 32) work.picks.push("");
      keepWork(); renderMine(); return;
    }
    if (t.dataset.slot != null && !t.classList.contains("ro")) { openSheet(+t.dataset.slot); return; }
    if (t.dataset.up != null || t.dataset.down != null) {
      const i = +(t.dataset.up != null ? t.dataset.up : t.dataset.down), j = t.dataset.up != null ? i - 1 : i + 1;
      [work.picks[i], work.picks[j]] = [work.picks[j], work.picks[i]];
      keepWork(); renderMine(); return;
    }
    if (t.dataset.pos) { sheetPos = t.dataset.pos; fillSheet(); return; }
    if (t.dataset.name) { choose(t.dataset.name); return; }
    if (t.dataset.tm != null && sheetMode === "team") { work.teams[sheetSlot] = t.dataset.tm; keepWork(); closeSheet(); renderMine(); return; }
    if (t.dataset.team != null) { openTeams(+t.dataset.team); return; }
    if (t.dataset.clear) { work.picks[sheetSlot] = ""; keepWork(); closeSheet(); renderMine(); return; }
    if (t.id === "ct-sheet-x") { closeSheet(); return; }
    if (t.id === "ct-lock") { lock(); return; }
    if (t.id === "ct-edit") { editing = true; graded = null; work = { name: entry.name, picks: entry.picks.slice(), teams: (entry.teams || blank()).slice() }; renderMine(); return; }
    if (t.id === "ct-cancel") { editing = false; work = null; renderMine(); return; }
    if (t.id === "ct-share") { share(); return; }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "ct-search") fillSheet();
    if (e.target.id === "ct-name" && work) { work.name = e.target.value; keepWork(); }
  });
  $("ct-sheet").addEventListener("click", (e) => { if (e.target.id === "ct-sheet") closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("ct-sheet").hidden) closeSheet(); });

  // ---------- start ----------
  async function start() {
    stats();
    const [b] = await Promise.all([loadBoard(), (async () => {
      if (!ON) return;
      try { entry = await loadEntry(); } catch (e) { /* not reachable: build locally for now */ }
    })()]);
    board = b;
    renderMine();
    renderBoard();
    if (board && board.mode === "live") setInterval(async () => { const nb = await loadBoard(); if (nb) { board = nb; renderMine(); renderBoard(); } }, 30000);
  }
  // ?crtest: a look at every screen without Firebase (for testing)
  if (/[?&]cttest\b/.test(location.search)) window.__ct = { get entry() { return entry; }, set entry(v) { entry = v; }, set board(v) { board = v; }, renderMine, renderBoard, score };
  start();
})();
