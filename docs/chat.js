// Messages between two friends, inside the Friends tab (friends.js opens it). Everything that touches the database is in social.js, and the
// security rules in mockdraft/contest_admin.py decide what gets through: friends only, 13 and up, no bad words, phone numbers, emails or links.
(function () {
  "use strict";
  // the same two lists as contest_admin.py (tests/league_rules.py checks they match)
  const WORDS = "fu+c+k|fuk(in|er)|motherf|sh[i1]+t(ty|head|s)?([^a-z]|$)|bullsh|b[i1]tch|(^|[^a-z])cunts?([^a-z]|$)|n[i1]gg|f[a4]gg?(ot|s?([^a-z]|$))|retard|whore|(^|[^a-z])sluts?([^a-z]|$)|porn|(^|[^a-z])(rape|raped|rapist|nudes?|sext|sexting|pussy|cock|tits|kike|spic|chink|gook|tranny|beaner|coon|kkk|kys)([^a-z]|$)|(my|your|ur) dick|dick ?pic|naked pic|(kill|hang|hurt) (your|ur) ?self|go die";
  const PRIVATE = "(^|[^0-9])([0-9]{3}[ .()-]{0,3}){2}[0-9]{4}|[a-z0-9_.-]+@[a-z0-9-]+[.]|https?:|www[.]|[a-z0-9][.](com|net|org|gg|xyz|link|tv|ly|me/)([^a-z]|$)";
  const bad = new RegExp(WORDS), priv = new RegExp(PRIVATE);
  const plain = (t) => t.toLowerCase().replace(/[@4]/g, "a").replace(/3/g, "e").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/[1!|]/g, "i");
  const joined = (t) => t.toLowerCase().replace(/\b(\w)[\s._*-]+(?=\w\b)/g, "$1");      // f u c k
  function problem(t) {
    if (bad.test(t.toLowerCase()) || bad.test(plain(t)) || bad.test(joined(t))) return "That has a word we don't allow. Change it and try again.";
    if (priv.test(t.toLowerCase())) return "Keep phone numbers, emails and links out of messages.";
    return "";
  }
  const WHY = [["mean", "Mean or bullying"], ["sexual", "Sexual"], ["threat", "A threat, or someone could get hurt"], ["other", "Something else"]];
  const MONTHS = "January February March April May June July August September October November December".split(" ");

  // env: {S, X, me, box, sheet, face, esc, close()}
  function open(p, env) {
    const { S, me, box, sheet, face, esc, close } = env;
    let list = [], timer = null, dead = false, lastLa = 0, quiet = 0, picked = null;
    document.body.classList.add("chatting");
    box.innerHTML = `<div class="ch" id="ch"><header class="ch-top"><button class="ch-back" data-ch="back" aria-label="Back to Friends">‹</button>${face(p.look, 38)}<h1>${esc(p.name)}</h1><button class="ch-more" data-ch="more" aria-label="Report or block">⋯</button></header>
      <div class="ch-list" id="ch-list" role="log" aria-live="polite" tabindex="0"></div><div id="ch-foot"></div></div>`;
    const root = document.getElementById("ch"), log = document.getElementById("ch-list"), foot = document.getElementById("ch-foot"), vv = window.visualViewport;
    // stay above the iPhone keyboard
    const fit = () => { if (!vv) return; root.style.height = vv.height + "px"; root.style.top = vv.offsetTop + "px"; root.classList.toggle("typing", vv.height < innerHeight - 120); log.scrollTop = log.scrollHeight; };
    if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); fit(); }
    function leave() {
      if (dead) return; dead = true; clearTimeout(timer); document.body.classList.remove("chatting"); box.removeEventListener("click", tap); document.removeEventListener("visibilitychange", wake);
      if (vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); }
      close();
    }

    // ---------- turning messages on: once per account ----------
    async function start() {
      log.innerHTML = `<p class="ch-info">Loading…</p>`;
      try {
        const [mine, theirs, ban] = await S.many([`chatters/${me.id}`, `chatters/${p.id}`, `bans/${me.id}`]);
        if (dead) return;
        if (ban) return info("Messages are turned off for your account because of a report. Think it's a mistake? Contact support.", true);
        if (!mine) return ask();
        if (!mine.ok) return info("Messages aren't available for your account. You can still play in leagues together.");
        if (!theirs || !theirs.ok) return info(theirs ? `${esc(p.name)} can't get messages. You can still play in leagues together.` : `${esc(p.name)} hasn't turned on messages yet. They can do it by opening your chat in their Friends tab.`);
        compose(); await poll(true);
      } catch (e) { if (!dead) { info(esc(e.message)); foot.innerHTML = `<button class="secondary ch-wide" data-ch="retry">Try again</button>`; } }
    }
    const info = (t, help) => { log.innerHTML = `<p class="ch-info">${t}${help ? ' <a href="support.html">Support</a>' : ""}</p>`; foot.innerHTML = ""; };
    function ask() {
      const y = new Date().getFullYear();
      log.innerHTML = `<form class="fp-card fp-form ch-ask" id="ch-ask"><h2>Turn on messages</h2><p>When were you born? We don't save your birthday.</p>
        <div class="fp-two"><select name="m" aria-label="Month" required><option value="">Month</option>${MONTHS.map((m, i) => `<option value="${i}">${m}</option>`).join("")}</select>
        <select name="y" aria-label="Year" required><option value="">Year</option>${Array.from({ length: 100 }, (_, i) => `<option>${y - i}</option>`).join("")}</select></div>
        <ul class="ch-rules"><li>Be nice. No bullying, threats or sexual messages. Breaking the rules gets you banned from chat.</li><li>Don't share your phone number, address, school or passwords.</li><li>Report or block anyone who breaks the rules.</li><li>Reported messages are read by a person. Messages are deleted after 30 days.</li></ul>
        <button class="start">Agree and turn on</button><p class="cs-note bad" role="alert"></p></form>`;
      document.getElementById("ch-ask").addEventListener("submit", async (e) => {
        e.preventDefault(); const f = e.target, b = f.querySelector(".start"), d = new Date(), n = d.getFullYear() - f.y.value - (d.getMonth() > +f.m.value ? 0 : 1);     // the birth month itself counts as not yet
        b.disabled = true;
        try { await S.commit({ path: `chatters/${me.id}`, set: { ok: n >= 13 }, times: ["at"], pre: { exists: false } }); } catch (x) { if (!S.taken(x)) { b.disabled = false; f.querySelector(".cs-note").textContent = x.message; return; } }
        start();
      });
    }

    // ---------- the chat ----------
    function compose() {
      log.innerHTML = "";
      foot.innerHTML = `<p class="cs-note bad ch-err" id="ch-err" role="alert"></p><form class="ch-bar" id="ch-bar"><textarea name="t" rows="1" maxlength="300" placeholder="Message ${esc(p.name)}" aria-label="Message" autocomplete="off"></textarea><button aria-label="Send"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg></button></form>`;
      const f = document.getElementById("ch-bar"), t = f.t, err = document.getElementById("ch-err"); let busy = false;
      const grow = () => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 110) + "px"; };
      t.addEventListener("input", () => { grow(); err.textContent = ""; });
      t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } });
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); const text = t.value.trim(); if (!text || busy) return;
        const no = problem(text); if (no) { err.textContent = no; return; }
        busy = true; err.textContent = ""; f.classList.add("busy");
        try {
          for (let i = 0; ; i++) { try { await S.send(p.pair, text); break; } catch (x) { if (i || x.code !== "PERMISSION_DENIED") throw x; await new Promise((r) => setTimeout(r, 700)); } }      // two messages in half a second: wait and try once more
          t.value = ""; grow(); quiet = 0; await poll(false, true);
          try { window.BHG && BHG.countEvent("chat-send", "Friends: sent a message"); } catch (x) { /* ignore */ }
        } catch (x) { err.textContent = x.code === "PERMISSION_DENIED" ? "That didn't send. They may have turned messages off, or it has a word we don't allow." : x.message; }
        busy = false; f.classList.remove("busy");
      });
    }
    const day = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? "Today" : d.toDateString() === new Date(n - 864e5).toDateString() ? "Yesterday" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
    function draw() {
      const low = log.scrollHeight - log.scrollTop - log.clientHeight < 80; let last = "";
      log.innerHTML = list.length ? list.map((m, i) => {
        const d = day(m.at), h = d !== last ? `<p class="ch-day">${d}</p>` : "", nx = list[i + 1]; last = d;
        const end = !nx || nx.from !== m.from || nx.at - m.at > 3e5, time = new Date(m.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        return `${h}<div class="ch-m ${m.from === me.id ? "mine" : ""}">${m.from === me.id ? `<span>${esc(m.text)}</span>` : `<button data-ch="msg" data-id="${m.id}" aria-label="${esc(m.text)}. Tap to report.">${esc(m.text)}</button>`}${end ? `<small>${time}</small>` : ""}</div>`;
      }).join("") : `<p class="ch-info">Say hi to ${esc(p.name)}. Only the two of you can see this chat.</p>`;
      if (low || !draw.done) log.scrollTop = log.scrollHeight; draw.done = true;
    }
    // look at the pair's one document, and fetch messages only when there's something new. Slows down when nobody's writing.
    async function poll(first, sentNow) {
      clearTimeout(timer); if (dead) return;
      try {
        const d = first ? null : await S.get("friends/" + p.pair);
        if (dead) return;
        if (!first && !d) { foot.innerHTML = ""; return info(`You and ${esc(p.name)} aren't friends anymore.`); }
        if (first || d.la > lastLa) {
          const got = await S.messages(p.pair, first || !list.length ? 0 : list[list.length - 1].at);
          if (dead) return;
          const have = new Set(list.map((m) => m.id)), fresh = got.filter((m) => !have.has(m.id)); list = list.concat(fresh); lastLa = d ? d.la : (list.length ? list[list.length - 1].at : 0); quiet = 0; if (fresh.length || first) draw(); if (sentNow) log.scrollTop = log.scrollHeight;
          if (p.unread || fresh.some((m) => m.from !== me.id)) { if (!first || p.unread) S.saw(p.pair).catch(() => { /* the dot stays until next time */ }); p.unread = false; }
        } else quiet++;
      } catch (e) { if (dead) return; if (first) throw e; quiet += 3; }
      clearTimeout(timer); if (!dead) timer = setTimeout(poll, document.hidden ? 60000 : quiet < 15 ? 4000 : quiet < 40 ? 10000 : 30000);
    }
    const wake = () => { if (!document.hidden && list && document.getElementById("ch-bar")) { quiet = 0; poll(); } };
    document.addEventListener("visibilitychange", wake);

    // ---------- report and block ----------
    const done = (h, t, b) => { sheet.innerHTML = `<div class="fp-form"><h2>${h}</h2><p>${t}</p>${b || ""}<button class="secondary" data-close>Done</button></div>`; };
    const blockBtn = `<button class="fp-link" data-block>Block ${esc(p.name)}</button>`;
    function wireBlock() {
      const b = sheet.querySelector("[data-block]"); if (!b) return;
      b.addEventListener("click", async () => {
        if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to block"; return; }
        b.disabled = true;
        try { await S.block(p); sheet.close(); leave(); } catch (x) { b.disabled = false; b.textContent = x.message; }
      });
    }
    function reportSheet(m) {
      sheet.innerHTML = `<div class="fp-form"><button class="sh-x" data-close aria-label="Close">✕</button><h2>Report this message?</h2><p class="ch-quote">${esc(m.text)}</p>${WHY.map(([k, l]) => `<button class="secondary" data-why="${k}">${l}</button>`).join("")}<p class="cs-note bad" role="alert"></p>${blockBtn}</div>`;
      wireBlock(); if (!sheet.open) sheet.showModal();
      sheet.querySelectorAll("[data-why]").forEach((b) => b.addEventListener("click", async () => {
        sheet.querySelectorAll("[data-why]").forEach((x) => { x.disabled = true; });
        try { await S.report(p, m, b.dataset.why); done("Thanks for telling us", `A person will look at it within a day. ${esc(p.name)} won't know you reported it. ${b.dataset.why === "threat" ? "If someone is in danger right now, tell an adult you trust or call 911." : "You can block them too."}`, blockBtn); wireBlock(); }
        catch (x) { sheet.querySelectorAll("[data-why]").forEach((y) => { y.disabled = false; }); sheet.querySelector(".cs-note").textContent = x.message; }
      }));
    }
    function tap(e) {
      const b = e.target.closest("[data-ch]"); if (!b) return; const k = b.dataset.ch;
      if (k === "back") return leave();
      if (k === "retry") return start();
      if (k === "msg") { picked = list.find((m) => m.id === b.dataset.id); if (picked) reportSheet(picked); return; }
      if (k === "more") { sheet.innerHTML = `<div class="fp-form"><button class="sh-x" data-close aria-label="Close">✕</button>${face(p.look, 72)}<h2>${esc(p.name)}</h2><p>To report a message, tap it in the chat. Blocking removes them as a friend, and they can't add you or message you.</p>${blockBtn}</div>`; wireBlock(); sheet.showModal(); }
    }
    box.addEventListener("click", tap);
    start();
    return leave;
  }

  // ---------- moderators only: messages people reported ----------
  async function reports(env) {
    const { S, me, box, esc, close } = env, a = await S.get("admins/" + me.id);
    if (!a) return close();
    try { const c = window.BHGPush && (await BHGPush.check()); if (c && c.token && c.token !== a.push) await S.commit({ path: "admins/" + me.id, set: { push: c.token }, mask: ["push"] }); } catch (e) { /* no alerts on this device */ }
    const rows = await S.ask("reports", { where: ["done", "EQUAL", false], limit: 50 });
    box.innerHTML = `<button class="fp-back" data-rp="back">‹ Friends</button><h1 class="in-title">Reports</h1><p class="in-sub">Look at these within a day. Banning turns off messages for that account.</p>
      ${rows.sort((x, y) => x.at - y.at).map((r) => `<div class="fp-card fp-form" data-r="${esc(r.id)}"><h2>${esc(r.name)}</h2><p>${esc((WHY.find((w) => w[0] === r.why) || ["", r.why])[1])} · ${new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p><p class="ch-quote">${esc(r.text)}</p>
        <div class="fp-two"><button class="start" data-rp="ban">Ban from chat</button><button class="secondary" data-rp="ok">It's fine</button></div></div>`).join("") || `<div class="fp-card"><p class="fp-p">No reports. All good.</p></div>`}<p class="cs-note bad" role="alert" id="rp-err"></p>`;
    const tap = async (e) => {
      const b = e.target.closest("[data-rp]"); if (!b) return; const k = b.dataset.rp;
      if (k === "back") { box.removeEventListener("click", tap); return close(); }
      const card = b.closest("[data-r]"), r = rows.find((x) => x.id === card.dataset.r); b.disabled = true;
      const end = { path: "reports/" + r.id, set: { done: true, act: k }, mask: ["done", "act"] };
      try { await S.commit(...(k === "ban" ? [{ path: "bans/" + r.who, set: { why: r.why }, times: ["at"] }, end] : [end])); card.remove(); } catch (x) { b.disabled = false; document.getElementById("rp-err").textContent = x.message; }
    };
    box.addEventListener("click", tap);
  }
  window.BHGCHAT = { open, reports, problem, WORDS, PRIVATE };
})();
