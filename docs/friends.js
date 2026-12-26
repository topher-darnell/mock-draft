// Two pages share this file. friends.html (the Friends tab): your friend code, requests, a leaderboard, invite a friend to a league.
// games/online.html (in Play): online franchise leagues, make one, join with a code, the lobby.
// The draft itself is games/franchise.html?league=CODE. Everything that touches the database is in social.js.
(function () {
  "use strict";
  function main() {
    const S = window.BHGSOCIAL, X = window.BHGXP, box = document.getElementById("fp"), sheet = document.getElementById("fp-sheet"), acct = document.getElementById("mg-account");
    if (!S || !X || !box) return;
    const C = JSON.parse(document.getElementById("fp-data").textContent), TEAM = Object.fromEntries(C.teams), HAS = typeof GM !== "undefined";
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const face = (look, n) => X.svg(X.decode(look), n || 44);
    const teamPic = (t, n) => (HAS ? `<span class="avatar fr-av" style="background:${GM.tint(TEAM[t])}">${GM.img(TEAM[t], "neutral", n || 36)}</span>` : "");
    const nick = (t) => (HAS ? GM.short(TEAM[t]) : t);
    const ON = C.page === "online", TITLE = ON ? "Online Franchise" : "Friends", ROOT = ON ? "../" : "", LEAGUES = (s) => ROOT + "games/online.html" + (s || "");
    const q = new URLSearchParams(location.search), draftURL = (c) => `${ROOT}games/franchise.html?league=${c}`;
    try { localStorage.setItem("bhg-friends-on", "1"); document.documentElement.classList.add("friends-on"); } catch (e) { /* private mode */ }   // while it's being tried out, only phones that opened the link see the tab and the game card
    if (!ON && (q.get("l") || q.get("join"))) return location.replace(LEAGUES(location.search));      // links shared before leagues moved to Play
    let me = null, F = null, G = null, B = [], MOD = null, sort = "xp", code = S.cleanCode(q.get("l")), joining = S.cleanCode(q.get("join")), adding = S.cleanCode(q.get("add")), withId = ON && /^[\w-]{6,64}$/.test(q.get("with") || "") ? q.get("with") : null, timer = null, note = "", bad = false, busy = false;
    const say = (t, b) => { note = t || ""; bad = !!b; const n = document.getElementById("fp-note"); if (n) { n.textContent = note; n.classList.toggle("bad", bad); } };
    const noteHTML = () => `<p class="cs-note${bad ? " bad" : ""}" id="fp-note" role="status">${esc(note)}</p>`;
    const url = (s) => history.replaceState(null, "", (ON ? "online.html" : "friends.html") + (s || ""));
    async function share(text, link) {
      const d = { title: "Big Head GM", text, url: link };
      try { if (navigator.share) return await navigator.share(d); await navigator.clipboard.writeText(`${text} ${link}`); say("Copied. Paste it to your friend."); } catch (e) { /* closed the share sheet */ }
    }
    // one action at a time; errors show in plain words
    async function act(fn, after) {
      if (busy) return; busy = true; box.classList.add("busy"); say("");
      try { await fn(); if (after) await after(); } catch (e) { say(e.message, true); } finally { busy = false; box.classList.remove("busy"); }
    }

    // ---------- signed out, or no GM name yet ----------
    function signedOut() {
      clearTimeout(timer);
      box.innerHTML = `<h1 class="in-title">${TITLE}</h1><p class="in-sub">${joining || code ? "A friend invited you to their franchise. Make a free account or sign in to join." : ON ? "Up to 8 friends draft real NFL players live, one league. You need a free account to play." : "Add friends, see who has the most XP and invite them to play. You need a free account, so your friends can find you."}</p>`;
      acct.hidden = false; S.account().then((A) => A && A.panel());
    }
    function askName(err) {
      box.innerHTML = `<h1 class="in-title">${TITLE}</h1><form class="fp-card fp-form" id="fp-name"><h2>Name your GM</h2><p>This is the name your friends see. Don't use your full real name.</p>
        <input name="n" maxlength="20" autocomplete="nickname" placeholder="Coach Big Head" value="${esc(X.load().name || "")}" aria-label="GM name"><button class="start">Save</button><p class="cs-note bad" role="alert">${esc(err || "")}</p></form>`;
      document.getElementById("fp-name").addEventListener("submit", (e) => {
        e.preventDefault(); const n = e.target.n.value.trim();
        if (!S.okName(n)) return askName(n.length < 2 ? "Use at least 2 letters." : "Pick a different name.");
        const p = X.load(); p.name = n; X.save(p); load();
      });
    }

    // ---------- the main page ----------
    async function load() {
      clearTimeout(timer);
      if (!S.uid()) return signedOut();
      acct.hidden = true;
      if (!S.okName(X.load().name)) return askName();
      try {
        me = await S.saveProfile();
        if (joining) { const c = joining; joining = null; return joinCard(c); }
        if (code) return lobby(true);
        if (adding) { const c = adding; adding = null; url(); try { say((await S.addFriend(c)) === "sent" ? "Request sent. They'll see it in their Friends tab." : "You're friends now!"); } catch (e) { say(e.message, true); } }
        [F, G, B, MOD] = await Promise.all([S.friends(), S.leagues(), ON ? [] : S.blocks(), ON ? null : S.get("admins/" + me.id)]);
        if (MOD) MOD = (await S.ask("reports", { where: ["done", "EQUAL", false], limit: 50 })).length + 1;      // 1 = a moderator with nothing to do
        const chat = q.get("chat"), pal = !ON && chat && F.ok.find((x) => x.id === chat); q.delete("chat");
        if (pal) return openChat(pal);
        if (ON) leaguesPage(); else home();
        if (withId) { const p = F.ok.find((x) => x.id === withId); withId = null; url(); if (p) newLeague(p); }
      } catch (e) {
        if (e.code === "SIGNED_OUT") return signedOut();
        box.innerHTML = `<h1 class="in-title">${TITLE}</h1><p class="cs-note bad">${esc(e.message)}</p><button class="secondary" data-do="retry">Try again</button>`;
      }
    }
    const STAT = { lobby: "Waiting to start", draft: "Drafting now", drafted: "Draft done", season: "Season" };
    const waits = (l) => (l.status === "season" || l.status === "drafted") && !l.turn && !(l.away || []).includes(me.id) && !((l.till || {})[me.id] > (l.step || 0));
    function home() {
      const rows = F.ok.concat([Object.assign({}, me, { you: 1 })]).sort((a, b) => b[sort] - a[sort] || b.xp - a.xp);
      box.innerHTML = `<div class="sh-top"><h1 class="in-title">Friends</h1><button class="fp-add" data-do="add">+ Add friend</button></div>${noteHTML()}
        ${inviteCards()}
        ${F.in.map((p) => `<div class="fp-card fp-ask">${face(p.look, 48)}<div><b>${esc(p.name)} wants to be friends</b><span>Level ${p.lv}</span></div>
          <div class="fp-btns"><button class="start" data-do="yes" data-p="${p.pair}">Accept</button><button class="secondary" data-do="no" data-p="${p.pair}">Ignore</button></div></div>`).join("")}
        <section><div class="sh-row"><h2 class="sh-h">Leaderboard</h2><div class="fp-seg" role="group" aria-label="Rank by">${[["xp", "XP"], ["streak", "Streak"]].map(([k, l]) => `<button aria-pressed="${k === sort}" data-sort="${k}">${l}</button>`).join("")}</div></div>
          <ol class="fp-rank">${rows.map((p, i) => `<li class="${p.you ? "you" : ""}"><b class="fp-n">${i + 1}</b>${face(p.look, 40)}<span><b>${p.you ? "You" : esc(p.name)}</b><small>${sort === "xp" ? `Level ${p.lv} · ${p.xp.toLocaleString()} XP` : `${p.streak}-day streak`}</small></span>
            ${p.you ? "" : `<button class="fp-msg${p.unread ? " new" : ""}" data-do="chat" data-id="${p.id}" aria-label="Message ${esc(p.name)}${p.unread ? ", new message" : ""}"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg></button><button class="fp-more" data-do="friend" data-id="${p.id}" aria-label="Invite ${esc(p.name)} or see more">Invite</button>`}</li>`).join("")}</ol>
          ${F.ok.length ? "" : `<p class="fp-p">It's just you so far. Send a friend your code to add them.</p>`}${F.out.length ? `<p class="fp-p">Waiting on ${F.out.map((p) => esc(p.name)).join(", ")}.</p>` : ""}</section>
        ${codeCard()}
        ${MOD ? `<button class="secondary" data-do="reports">Chat reports (${MOD - 1})</button>` : ""}
        ${B.length ? `<section><h2 class="sh-h">Blocked</h2><ol class="fp-rank">${B.map((b) => `<li><span><b>${esc(b.name)}</b></span><button class="fp-more" data-do="unblock" data-id="${esc(b.id)}">Unblock</button></li>`).join("")}</ol></section>` : ""}`;
    }
    const chatEnv = () => ({ S, X, me, box, sheet, face, esc, close: () => { url(); scrollTo(0, 0); load(); } });
    function openChat(p) { url("?chat=" + p.id); BHGCHAT.open(p, chatEnv()); }
    // league invites show on both pages, so nobody misses one
    const inviteCards = () => G.invites.filter((l) => !B.some((b) => b.who === l.host)).map((l) => `<div class="fp-card fp-ask">${face((l.m[l.host] || {}).look, 48)}<div><b>${esc((l.m[l.host] || {}).name)} invited you</b><span>${esc(l.name)} · ${l.uids.length} of 8 GMs</span></div>
          <div class="fp-btns"><button class="start" data-do="join" data-c="${l.id}">Join</button><button class="secondary" data-do="nojoin" data-c="${l.id}">Not now</button></div></div>`).join("");
    function leaguesPage() {
      box.innerHTML = `<h1 class="in-title">${TITLE}</h1><p class="in-sub">Draft real NFL players live with up to 7 friends. Computer GMs run the other teams.</p>${noteHTML()}
        ${inviteCards()}
        <div class="fp-two"><button class="start" data-do="new">Start a league</button><button class="secondary" data-do="code">Join with a code</button></div>
        ${G.mine.length ? `<section><h2 class="sh-h">Your leagues</h2>${G.mine.map((l) => `<button class="fp-card fp-lg" data-do="open" data-c="${l.id}"><span class="fp-faces">${l.uids.slice(0, 4).map((u) => face(l.m[u].look, 34)).join("")}</span><span><b>${esc(l.name)}</b><small class="${l.status}">${l.status === "season" && l.label ? esc(l.label) : STAT[l.status]} · ${l.uids.length} GM${l.uids.length > 1 ? "s" : ""}${l.turn && l.turn === me.id ? " · your pick!" : waits(l) ? " · waiting on you" : ""}</small></span><i aria-hidden="true">›</i></button>`).join("")}</section>` : ""}
        <p class="fp-p">${F.ok.length ? "" : "You need a friend to play. "}<a href="../friends.html">${F.ok.length ? "Your friends" : "Add friends"}</a></p>`;
    }
    const codeCard = () => `<div class="fp-card fp-code"><span>Your friend code</span><b>${esc(me.code)}</b><button class="secondary" data-do="sharecode">Share</button></div>`;

    function form(title, text, field, go, run) {
      sheet.innerHTML = `<form class="fp-form"><button type="button" class="sh-x" data-close aria-label="Close">✕</button><h2>${title}</h2><p>${text}</p>${field}<button class="start">${go}</button><p class="cs-note bad" role="alert"></p></form>`;
      const f = sheet.querySelector("form");
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); const b = f.querySelector(".start"), m = f.querySelector(".cs-note"); b.disabled = true; m.textContent = "";
        try { await run(f); sheet.close(); } catch (x) { m.textContent = x.message; } finally { b.disabled = false; }
      });
      sheet.showModal(); const i = f.querySelector("input"); if (i) i.focus();
    }
    sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.close(); });
    function newLeague(pal) {
      form("Start a league", pal ? `Give it a name. ${esc(pal.name)} gets an invite.` : "Give it a name. You'll invite friends next.", `<input name="n" maxlength="30" autocomplete="off" aria-label="League name" value="${esc(me.name.slice(0, 20))}'s League">`, "Create league", async (f) => {
        const n = f.n.value.trim(); if (n.length < 2 || !S.okName(n.slice(0, 20)) || !S.okName(n.slice(-20))) throw new Error("Pick a different league name.");
        code = await S.createLeague(n); if (pal) { try { await S.invite(code, pal.id); } catch (x) { /* the lobby has an invite button too */ } }
        Lg = null; url("?l=" + code); try { window.BHG && BHG.countEvent("league-create", "Online franchise: made a league"); } catch (x) { /* ignore */ } scrollTo(0, 0); lobby(true);
      });
    }
    // a friend's card: their numbers, invite them to one of your leagues that hasn't started, or start a new one with them
    function friendCard(p) {
      const open = G.mine.filter((l) => l.status === "lobby" && l.uids.length < 8 && !l.uids.includes(p.id));
      sheet.innerHTML = `<div class="fp-form"><button class="sh-x" data-close aria-label="Close">✕</button>${face(p.look, 96)}<h2>${esc(p.name)}</h2><p>Level ${p.lv} · ${p.xp.toLocaleString()} XP · ${p.streak}-day streak</p>
        ${open.map((l) => `<button class="start" data-to="${l.id}" ${l.inv.includes(p.id) ? "disabled" : ""}>${l.inv.includes(p.id) ? `Invited to ${esc(l.name)}` : `Invite to ${esc(l.name)}`}</button>`).join("")}
        <a class="${open.length ? "secondary" : "start"}" href="${LEAGUES("?with=" + encodeURIComponent(p.id))}">${open.length ? "Start a new league" : "Invite to a league"}</a>
        <p class="cs-note bad" role="alert"></p><button class="fp-link" id="fp-un">Remove friend</button></div>`;
      sheet.querySelectorAll("[data-to]").forEach((b) => b.addEventListener("click", async () => {
        b.disabled = true; const l = open.find((x) => x.id === b.dataset.to);
        try { await S.invite(l.id, p.id); l.inv.push(p.id); b.textContent = `Invited to ${l.name}`; } catch (x) { b.disabled = false; sheet.querySelector(".cs-note").textContent = x.message; }
      }));
      document.getElementById("fp-un").addEventListener("click", (ev) => { if (!ev.target.dataset.sure) { ev.target.dataset.sure = 1; ev.target.textContent = "Tap again to remove"; return; } sheet.close(); act(() => S.unfriend(p.pair), load); });
      sheet.showModal();
    }
    const codeField = `<input name="c" maxlength="60" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="ABC234" aria-label="Code" class="fp-codein">`;

    async function joinCard(c) {
      const l = await S.league(c);
      if (l && l.uids.includes(me.id)) { code = c; url("?l=" + c); return lobby(true); }
      const why = !l ? "That league doesn't exist anymore." : l.status !== "lobby" ? "That league already started its draft." : l.uids.length >= 8 ? "That league is full." : "";
      box.innerHTML = `<h1 class="in-title">${TITLE}</h1>${noteHTML()}<div class="fp-card fp-form">${why ? `<h2>${why}</h2>` : `<h2>Join ${esc(l.name)}?</h2><p>${esc(l.m[l.host].name)}'s league · ${l.uids.length} of 8 GMs</p><button class="start" data-do="join" data-c="${c}">Join the league</button>`}<button class="secondary" data-do="back">${why ? "Back" : "Not now"}</button></div>`;
    }

    // ---------- a league's lobby: pick teams, settings, start the draft ----------
    let Lg = null;
    async function lobby(first) {
      clearTimeout(timer);
      if (!code) return;
      try {
        const l = await S.league(code);
        if (!code) return;
        if (!l || !l.uids.includes(me.id)) { code = null; url(); say(l ? "You're not in that league anymore." : "That league was deleted.", true); return load(); }
        if (l.status !== "lobby") { if (first) url(); location[first ? "replace" : "assign"](draftURL(code)); return; }
        if (first && !F) F = await S.friends();
        const change = !Lg || Lg._v !== l._v; Lg = l; if (change || first) drawLobby();
      } catch (e) { say(e.message, true); }
      timer = setTimeout(lobby, document.hidden ? 15000 : 4000);
    }
    function drawLobby() {
      const l = Lg, host = l.host === me.id, mine = l.m[me.id], used = Object.fromEntries(l.uids.map((u) => [l.m[u].team, u])), waiting = l.uids.filter((u) => !l.m[u].team);
      const mins = Math.round(l.uids.length * l.rounds * Math.min(l.secs, 15) / 60 / 5) * 5 || 5;
      const seg = (k, opts, label) => `<div class="fp-set"><span>${label}</span>${host ? `<div class="fp-seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button aria-pressed="${l[k] === v}" data-set="${k}" data-v="${v}">${t}</button>`).join("")}</div>` : `<b>${(opts.find((o) => o[0] === l[k]) || [0, l[k]])[1]}</b>`}</div>`;
      const can = F ? F.ok.filter((p) => !l.uids.includes(p.id)) : [];
      const y = scrollY;
      box.innerHTML = `<button class="fp-back" data-do="back">‹ Leagues</button><h1 class="in-title fp-lname">${esc(l.name)}</h1>${noteHTML()}
        <div class="fp-card fp-code"><span>League code</span><b>${esc(code)}</b><button class="start" data-do="sharelg">Invite</button></div>
        ${can.length && l.uids.length < 8 ? `<div class="fp-inv">${can.map((p) => `<button data-do="inv" data-id="${p.id}" ${l.inv.includes(p.id) ? "disabled" : ""}>${face(p.look, 30)}${esc(p.name)} <i>${l.inv.includes(p.id) ? "invited" : "+"}</i></button>`).join("")}</div>` : ""}
        <section><h2 class="sh-h">GMs · ${l.uids.length} of 8</h2><ol class="fp-rank">${l.uids.map((u) => { const m = l.m[u]; return `<li class="${u === me.id ? "you" : ""}">${face(m.look, 40)}<span><b>${u === me.id ? "You" : esc(m.name)}</b><small>${u === l.host ? "League creator" : "GM"}</small></span>
          <em>${m.team ? esc(nick(m.team)) : "Picking a team…"}</em>${host && u !== me.id ? `<button class="fp-more" data-do="kick" data-id="${u}" aria-label="Remove ${esc(m.name)}">✕</button>` : ""}</li>`; }).join("")}</ol></section>
        <section><h2 class="sh-h">Your team</h2><div class="fp-teams">${C.teams.map(([a, full]) => { const u = used[a]; return `<button data-team="${a}" aria-pressed="${mine.team === a}" ${u && u !== me.id ? "disabled" : ""} aria-label="${esc(full)}${u && u !== me.id ? ", taken by " + esc(l.m[u].name) : ""}">${teamPic(a, 36)}<span>${esc(nick(a))}</span></button>`; }).join("")}</div></section>
        <section><h2 class="sh-h">Draft settings</h2><div class="st-box">
          ${seg("rounds", [[6, "6"], [10, "10"], [22, "All 22"]], "Rounds you pick")}${seg("secs", [[20, "20s"], [30, "30s"], [60, "60s"]], "Time per pick")}${seg("cap", [[true, "On"], [false, "Off"]], "Salary cap")}</div>
          <p class="fp-p">${l.rounds < 22 ? `Everyone picks ${l.rounds} players and the computer fills the other ${22 - l.rounds} spots.` : "Everyone picks all 22 starters."} About ${mins} minutes. Be online together: if your time runs out, the computer picks for you.</p></section>
        <div class="fp-go">${host ? `<button class="start" data-do="start" ${l.uids.length < 2 || waiting.length ? "disabled" : ""}>Start the draft</button><p class="fp-p">${l.uids.length < 2 ? "You need at least one friend in the league." : waiting.length ? `Waiting for ${waiting.map((u) => (u === me.id ? "you" : esc(l.m[u].name))).join(", ")} to pick a team.` : "Everyone's ready."}</p>`
          : `<p class="fp-p">${mine.team ? `${esc(l.m[l.host].name)} starts the draft when everyone's here. Keep this page open.` : "Pick your team."}</p>`}
        <button class="fp-link" data-do="leave">${host ? "Delete league" : "Leave league"}</button></div>`;
      scrollTo(0, y);
    }

    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      const k = b.dataset.do, again = () => lobby();
      if (b.dataset.sort) { sort = b.dataset.sort; return home(); }
      if (b.dataset.team) return act(() => S.setMe(code, { team: b.dataset.team, name: me.name, look: me.look }), again);
      if (b.dataset.set) return act(() => S.setup(code, { [b.dataset.set]: b.dataset.set === "cap" ? b.dataset.v === "true" : +b.dataset.v }), again);
      if (k === "retry") return load();
      if (k === "back") { code = null; Lg = null; url(); say(""); return load(); }
      if (k === "yes") return act(() => S.accept(b.dataset.p), load);
      if (k === "no") return act(() => S.unfriend(b.dataset.p), load);
      if (k === "open") { const l = G.mine.find((x) => x.id === b.dataset.c); if (l.status !== "lobby") return location.assign(draftURL(l.id)); code = l.id; Lg = null; url("?l=" + code); scrollTo(0, 0); return lobby(true); }
      if (k === "join") return act(() => S.join(b.dataset.c), () => { if (!ON) return location.assign(LEAGUES("?l=" + b.dataset.c)); code = b.dataset.c; Lg = null; url("?l=" + code); return lobby(true); });
      if (k === "nojoin") return act(() => S.decline(b.dataset.c), load);
      if (k === "inv") return act(() => S.invite(code, b.dataset.id), again);
      if (k === "sharecode") return share(`Add me on Big Head GM. My friend code is ${me.code}.`, `https://bigheadgm.com/friends.html?add=${me.code}`);
      if (k === "sharelg") return share(`Join my Big Head GM franchise "${Lg.name}". League code: ${code}`, `https://bigheadgm.com/games/online.html?join=${code}`);
      if (k === "add") return form("Add a friend", "Type your friend's code. It's at the bottom of their Friends tab.", codeField, "Send request", async (f) => { const r = await S.addFriend(f.c.value); say(r === "sent" ? "Request sent. They'll see it in their Friends tab." : "You're friends now!"); load(); });
      if (k === "code") return form("Join a league", "Type the league code your friend sent you.", codeField, "Join", async (f) => { const c = S.cleanCode(f.c.value); if (c.length !== 6) throw new Error("A league code has 6 letters and numbers."); await S.join(c); code = c; Lg = null; url("?l=" + c); lobby(true); });
      if (k === "new") return newLeague();
      if (k === "chat") return openChat(F.ok.find((x) => x.id === b.dataset.id));
      if (k === "reports") return act(() => BHGCHAT.reports(chatEnv()));
      if (k === "unblock") return act(() => S.unblock(b.dataset.id), load);
      if (k === "friend") return friendCard(F.ok.find((x) => x.id === b.dataset.id));
      if (k === "kick" || k === "leave") { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = k === "kick" ? "Remove?" : "Tap again to confirm"; return; }
        return k === "kick" ? act(() => S.kick(code, b.dataset.id), again) : act(() => S.leave(code), () => { code = null; Lg = null; url(); return load(); }); }
      if (k === "start") return act(async () => {
        await S.change(code, (l) => {
          if (l.uids.length < 2 || l.uids.some((u) => !l.m[u].team)) throw new Error("Everyone has to pick a team first.");
          const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
          return { set: { status: "draft", seed, dv: C.dv, turn: firstUp(l, seed), inv: [] }, times: ["at"] };
        });
        location.assign(draftURL(code));
      });
    });
    // whose friend-pick comes first: the same shuffle franchise.js does with this seed
    function firstUp(l, seed) {
      const o = S.draftOrder(seed), t = o.find((x) => l.uids.some((u) => l.m[u].team === x));
      return l.uids.find((u) => l.m[u].team === t);
    }
    document.addEventListener("bhg-account", () => { if (!!S.uid() !== !!me) { me = null; load(); } });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && code) lobby(); });
    load();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main); else main();
})();
