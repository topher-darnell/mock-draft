// Big Head GM accounts: sign up with email + password so your GM, coins, level and closet follow you to any device.
// Your profile (the same one xp.js keeps on this device) is saved in Firestore at users/<your id> as one JSON string.
// The security rules (mockdraft/contest_admin.py) let only you read or write it. Delete your account any time on My GM.
// Also the first-visit welcome: name your GM, build him from the free parts, then make an account or play as a guest.
(function () {
  "use strict";
  if (window.BHGACCT) return;
  const X = window.BHGXP, AV = window.BHGAV;
  if (!X) return;
  const CFG = { apiKey: "AIzaSyAUEfzL8YeamTSVYF7TsScHusnCx8-60mI", projectId: "big-head-gm" };   // public web config (mockdraft/firebase_web.json)
  const BASE = `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/(default)/documents`;
  const DOC = (p) => `projects/${CFG.projectId}/databases/(default)/documents/${p}`;
  const KEY = "bhg-account", PULLED = "bhg-account-pulled";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const count = (key, label) => { try { window.BHG && BHG.countEvent(key, label); } catch (e) { /* ignore */ } };

  // ---------- sign-in (Firebase Auth over REST) ----------
  const WORDS = {
    EMAIL_EXISTS: "That email already has an account. Sign in instead.",
    EMAIL_NOT_FOUND: "No account with that email.", INVALID_PASSWORD: "Wrong password.",
    INVALID_LOGIN_CREDENTIALS: "Wrong password, or there's no account with this email yet. On the device you signed up on, My GM shows the email you're signed in with. Or tap Forgot password.", INVALID_EMAIL: "That email doesn't look right.",
    MISSING_PASSWORD: "Type a password.", WEAK_PASSWORD: "Use at least 6 characters for your password.",
    TOO_MANY_ATTEMPTS_TRY_LATER: "Too many tries. Wait a minute and try again.", USER_DISABLED: "This account is turned off.",
    OPERATION_NOT_ALLOWED: "Accounts are still being switched on. Try again in a few minutes.",
  };
  async function call(path, body) {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${CFG.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const code = ((j.error && j.error.message) || "").split(" ")[0].split(":")[0];
      throw new Error(WORDS[code] || "Something went wrong. Check your connection and try again.");
    }
    return j;
  }
  const me = () => store.get(KEY);
  function keep(j, email) {
    const a = { uid: j.localId, email: j.email || email, refresh: j.refreshToken, token: j.idToken, exp: Date.now() + 1000 * (+j.expiresIn || 3600) };
    store.set(KEY, a);
    return a;
  }
  async function token() {
    let a = me();
    if (!a) return null;
    if (a.exp > Date.now() + 60000) return a;
    const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${CFG.apiKey}`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(a.refresh) });
    if (!r.ok) { if (r.status === 400) store.set(KEY, null); return null; }
    const j = await r.json();
    a = Object.assign(a, { token: j.id_token, refresh: j.refresh_token, exp: Date.now() + 1000 * (+j.expires_in || 3600) });
    store.set(KEY, a);
    return a;
  }

  // ---------- your profile in the cloud ----------
  async function pull() {
    const a = await token();
    if (!a) return null;
    const r = await fetch(`${BASE}/users/${a.uid}`, { headers: { Authorization: "Bearer " + a.token } });
    if (r.status === 404) return { none: true };
    if (!r.ok) throw new Error("load");
    const j = await r.json();
    try { return JSON.parse(j.fields.p.stringValue); } catch (e) { return { none: true }; }
  }
  let pushing = null, again = false;
  async function push() {
    if (pushing) { again = true; return pushing; }
    pushing = (async () => {
      const a = await token();
      if (!a) return false;
      const p = X.load();
      const keepKeys = ["xp", "coins", "look", "lookV", "owned", "walletV", "freeV", "team", "streak", "log", "name", "onboarded", "t", "refund", "refundSeen", "paid"];
      const out = {}; keepKeys.forEach((k) => { if (p[k] !== undefined) out[k] = p[k]; });
      out.log = (out.log || []).slice(0, 10);
      const write = {
        update: { name: DOC("users/" + a.uid), fields: { p: { stringValue: JSON.stringify(out) }, name: { stringValue: String(p.name || "").slice(0, 20) } } },
        updateTransforms: [{ fieldPath: "updated", setToServerValue: "REQUEST_TIME" }],
      };
      const r = await fetch(`${BASE}:commit`, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token }, body: JSON.stringify({ writes: [write] }) });
      return r.ok;
    })().catch(() => false).finally(() => { pushing = null; if (again) { again = false; push(); } });
    return pushing;
  }
  let timer = null;
  function queue() { if (!me()) return; clearTimeout(timer); timer = setTimeout(push, 2500); }
  addEventListener("pagehide", () => { if (timer) { clearTimeout(timer); timer = null; push(); } });

  // bought coins the other copy had and this one didn't: never lose what someone paid for
  function absorbPaid(p, other) {
    p.paid = Object.assign({}, p.paid);
    let add = 0;
    for (const id in (other && other.paid) || {}) { const d = other.paid[id] - (p.paid[id] || 0); if (d > 0) { add += d; p.paid[id] = other.paid[id]; } }
    p.coins = (p.coins || 0) + add;
    return add;
  }
  // first sign-in on a device that already has progress: keep the best of both
  function merge(cloud, local) {
    if (!cloud || cloud.none) return local;
    const hi = (cloud.xp || 0) >= (local.xp || 0) ? cloud : local;
    const m = Object.assign({}, local, cloud, { look: hi.look, name: cloud.name || local.name });
    m.xp = Math.max(cloud.xp || 0, local.xp || 0);
    const rich = (cloud.coins || 0) >= (local.coins || 0) ? cloud : local;
    m.coins = rich.coins || 0; m.paid = rich.paid; absorbPaid(m, rich === cloud ? local : cloud);
    m.owned = {};
    for (const src of [cloud.freeV === 2 ? cloud.owned || {} : {}, local.freeV === 2 ? local.owned || {} : {}]) for (const k in src) m.owned[k] = [...new Set([...(m.owned[k] || []), ...src[k]])];
    m.streak = (cloud.streak && (!local.streak || (cloud.streak.last || "") >= (local.streak.last || ""))) ? cloud.streak : local.streak;
    if (m.streak) m.streak.best = Math.max((cloud.streak || {}).best || 0, (local.streak || {}).best || 0);
    m.onboarded = 1;
    // after the closet reset: keep what was bought since; an older copy's look gets the reset (xp.js) when it loads
    const v2 = [cloud, local].filter((x) => x.freeV === 2);
    if (v2.length) { m.freeV = 2; if (hi.freeV !== 2) { m.look = v2[0].look; m.team = v2[0].team; } } else m.freeV = 0;
    return m;
  }
  function writeLocal(p) { p.t = p.t || Date.now(); try { localStorage.setItem("bhg-xp", JSON.stringify(p)); } catch (e) { /* full */ } X.chip(); }
  async function afterSignIn() {
    const cloud = await pull().catch(() => null), local = X.load();
    const m = merge(cloud, local);
    m.t = Date.now();
    writeLocal(m);
    await push();
    store.set(PULLED, Date.now());
    document.dispatchEvent(new CustomEvent("bhg-account"));
  }
  // every page load (at most once a minute): the newer copy wins
  async function sync() {
    if (!me()) return;
    if (Date.now() - (store.get(PULLED) || 0) < 60000) return;
    store.set(PULLED, Date.now());
    const cloud = await pull().catch(() => null);
    if (!cloud) return;
    const local = X.load();
    if (cloud.none || (local.t || 0) > (cloud.t || 0)) { if (!cloud.none && absorbPaid(local, cloud)) writeLocal(local); push(); return; }
    if ((cloud.t || 0) > (local.t || 0)) { if (absorbPaid(cloud, local)) { cloud.t = Date.now(); queue(); } writeLocal(cloud); document.dispatchEvent(new CustomEvent("bhg-account")); }
  }

  async function signUp(email, pw) { keep(await call("accounts:signUp", { email, password: pw, returnSecureToken: true }), email); count("account-signup", "Made an account"); await afterSignIn(); }
  async function signIn(email, pw) { keep(await call("accounts:signInWithPassword", { email, password: pw, returnSecureToken: true }), email); count("account-signin", "Signed in"); await afterSignIn(); }
  async function reset(email) { await call("accounts:sendOobCode", { requestType: "PASSWORD_RESET", email }); }
  function signOut() { store.set(KEY, null); store.set(PULLED, null); document.dispatchEvent(new CustomEvent("bhg-account")); }
  // Google only deletes an account right after a sign-in, so this signs in again with the password first
  async function remove(pw) {
    const old = me();
    if (!old) throw new Error("Sign in again first.");
    let j;
    try { j = await call("accounts:signInWithPassword", { email: old.email, password: pw, returnSecureToken: true }); }
    catch (x) { throw new Error(x.message === WORDS.INVALID_LOGIN_CREDENTIALS ? "Wrong password. Nothing was deleted." : x.message); }
    const a = keep(j, old.email);
    clearTimeout(timer); timer = null;
    try {                                               // friends, friend code and leagues go first, while this sign-in still works
      if (!window.BHGSOCIAL) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = X.ROOT + "social.js?v=2"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      await window.BHGSOCIAL.wipe();
    } catch (e) { throw new Error("Couldn't remove you from your friends' lists. Nothing else was deleted. Check your connection and try again."); }
    const r = await fetch(`${BASE}/users/${a.uid}`, { method: "DELETE", headers: { Authorization: "Bearer " + a.token } });
    if (!r.ok && r.status !== 404) throw new Error("Couldn't delete your saved GM. Try again.");
    await call("accounts:delete", { idToken: a.token });
    count("account-delete", "Deleted account");
    signOut();
  }

  // ---------- the sign-up / sign-in form (used by the welcome and by My GM) ----------
  function formHTML(mode, email) {
    const up = mode !== "in";
    return `<form class="ac-form" data-mode="${up ? "up" : "in"}" novalidate>
      <label>Email<input type="email" name="email" autocomplete="email" inputmode="email" value="${esc(email || "")}" required></label>
      <label>Password<span class="ac-pw"><input type="password" name="pw" autocomplete="${up ? "new-password" : "current-password"}" minlength="6" autocapitalize="none" autocorrect="off" spellcheck="false" required><button type="button" data-ac="show" aria-label="Show password">Show</button></span></label>
      <p class="ac-err" role="alert"></p>
      <button class="ac-go" type="submit">${up ? "Create account" : "Sign in"}</button>
      <p class="ac-swap">${up ? `Have an account? <button type="button" data-ac="in">Sign in</button>` : `New here? <button type="button" data-ac="up">Create an account</button> · <button type="button" data-ac="reset">Forgot password</button>`}</p>
    </form>`;
  }
  function bindForm(box, done) {
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-ac]");
      if (!b) return;
      const f = box.querySelector(".ac-form");
      if (b.dataset.ac === "show") {
        const show = f.pw.type === "password";
        f.pw.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; b.setAttribute("aria-label", show ? "Hide password" : "Show password");
        return;
      }
      if (b.dataset.ac === "reset") {
        const em = f.email.value.trim(), err = f.querySelector(".ac-err");
        if (!em) { err.textContent = "Type your email first, then tap Forgot password."; return; }
        try { await reset(em); err.textContent = "If that email has an account, a link to set a new password is on its way. Check spam too. No email? There's no account yet, so tap Create an account."; } catch (x) { err.textContent = x.message; }
        return;
      }
      if (b.dataset.ac === "up" || b.dataset.ac === "in") { f.outerHTML = formHTML(b.dataset.ac, f.email.value.trim()); }
    });
    box.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, err = f.querySelector(".ac-err"), go = f.querySelector(".ac-go");
      const em = f.email.value.trim(), pw = f.pw.value;
      if (!/^\S+@\S+\.\S+$/.test(em)) { err.textContent = "That email doesn't look right."; return; }
      if (pw.length < 6) { err.textContent = "Use at least 6 characters for your password."; return; }
      go.disabled = true; err.textContent = "";
      try { await (f.dataset.mode === "up" ? signUp(em, pw) : signIn(em, pw)); done && done(); }
      catch (x) { err.textContent = x.message; }
      finally { go.disabled = false; }
    });
  }

  // ---------- first visit: build your GM, then save him ----------
  const BUILD = [["skin", "Skin"], ["face", "Face"], ["hair", "Hair"], ["beard", "Beard"], ["glasses", "Glasses"], ["hat", "Hat"], ["outfit", "Outfit"], ["shoes", "Shoes"], ["col", "Colors"]];
  const TEAMS = AV ? AV.COLORS.slice(1, 33).map((c, i) => [c[0], i + 1]).sort((a, b) => a[0].localeCompare(b[0])) : [];
  function welcome(isNew) {
    if (document.getElementById("ac-welcome")) return;
    const p = X.load();
    const look = p.look.slice(), slots = X.SLOTS;
    const free = (id) => { const s = slots.find((x) => x.id === id); return s.opts.map((o, i) => [o, i]).filter(([o]) => !o.price && !o.streak).map(([, i]) => i); };
    let team = 0, name = p.name || "";
    const el = document.createElement("div");
    el.id = "ac-welcome"; el.className = "ac-wrap"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Make your Big Head GM");
    document.body.appendChild(el);
    document.documentElement.classList.add("ac-open");
    const close = () => { el.remove(); document.documentElement.classList.remove("ac-open"); X.chip(); };
    const finish = (how) => {
      const q = X.load(); q.onboarded = 1; X.save(q); count("welcome-" + how, how === "account" ? "Welcome: made an account" : "Welcome: guest");
      close();
    };
    const preview = () => X.svg(look, 150, false, true);
    function step1() {
      el.innerHTML = `<div class="ac-card">
        <p class="ac-kick">Welcome to Big Head GM</p>
        <h2>Make your GM</h2>
        <p class="ac-sub">You start with 2 of everything (and every skin tone). Every game you play pays coins, and every level pays more, so you can unlock the rest in My GM.</p>
        <div class="ac-build">
          <div class="ac-prev" id="ac-prev">${preview()}</div>
          <div class="ac-ctl">
            <label class="ac-name">GM name<input id="ac-name" maxlength="20" autocomplete="nickname" value="${esc(name)}" placeholder="Coach Big Head"></label>
            ${BUILD.map(([id, label]) => {
              const i = slots.findIndex((s) => s.id === id), s = slots[i];
              if (id === "skin") return `<div class="ac-skins">${s.opts.map((o, j) => `<button type="button" class="ac-skin${look[i] === j ? " on" : ""}" style="background:${o.c}" data-skin="${j}" aria-label="${esc(o.n)} skin"></button>`).join("")}</div>`;
              return `<div class="ac-pick"><span>${label}</span><button type="button" data-step="${i}" data-d="-1" aria-label="Previous ${label}">‹</button><b id="ac-v${i}">${esc(s.opts[look[i]].n)}</b><button type="button" data-step="${i}" data-d="1" aria-label="Next ${label}">›</button></div>`;
            }).join("")}
            <label class="ac-team">Your team <small>(free: your GM can wear their colors)</small>
              <select id="ac-team"><option value="0">Pick later</option>${TEAMS.map(([n, i]) => `<option value="${i}"${team === i ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          </div>
        </div>
        <button class="ac-go" id="ac-next">Next</button>
        <button class="ac-skip" id="ac-later">Skip for now</button>
      </div>`;
      const redraw = () => { el.querySelector("#ac-prev").innerHTML = preview(); };
      el.querySelectorAll("[data-skin]").forEach((b) => b.addEventListener("click", () => {
        look[0] = +b.dataset.skin; el.querySelectorAll(".ac-skin").forEach((x) => x.classList.toggle("on", x === b)); redraw();
      }));
      el.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
        const i = +b.dataset.step, list = free(slots[i].id).concat(slots[i].id === "col" && team ? [team] : []);
        const at = Math.max(0, list.indexOf(look[i])), nx = list[(at + +b.dataset.d + list.length) % list.length];
        look[i] = nx; el.querySelector("#ac-v" + i).textContent = slots[i].opts[nx].n; redraw();
      }));
      el.querySelector("#ac-team").addEventListener("change", (e) => {
        team = +e.target.value;
        const ci = slots.findIndex((s) => s.id === "col");
        look[ci] = team || 0; el.querySelector("#ac-v" + ci).textContent = slots[ci].opts[look[ci]].n; redraw();
      });
      el.querySelector("#ac-name").addEventListener("input", (e) => { name = e.target.value; });
      const saveLook = () => {
        const q = X.load();
        q.look = look.slice(); q.name = name.trim().slice(0, 20);
        if (team) { const o = q.owned.col = q.owned.col || []; if (!o.includes(team)) o.push(team); q.team = team; }
        X.save(q);
      };
      el.querySelector("#ac-next").addEventListener("click", () => { saveLook(); step2(); });
      el.querySelector("#ac-later").addEventListener("click", () => { saveLook(); finish("guest"); });
    }
    function step2() {
      el.innerHTML = `<div class="ac-card ac-small">
        <div class="ac-prev ac-prev-sm">${X.svg(X.load().look, 96)}</div>
        <p class="ac-kick">${isNew ? "Last step" : "New: Big Head GM accounts"}</p>
        <h2>Save your GM</h2>
        <p class="ac-sub">Make a free account and your GM, coins, level and closet are saved, on this phone and any other device you sign in on.</p>
        <div id="ac-formbox">${formHTML("up")}</div>
        <button class="ac-skip" id="ac-guest">Play as a guest</button>
        <p class="ac-fine">Guests keep everything on this device only. You can make an account any time on My GM. We only use your email to sign you in. <a href="${X.ROOT}privacy.html">Privacy</a></p>
      </div>`;
      bindForm(el.querySelector("#ac-formbox"), () => finish("account"));
      el.querySelector("#ac-guest").addEventListener("click", () => finish("guest"));
      const f = el.querySelector("input[type=email]"); if (f && !("ontouchstart" in window)) f.focus();
    }
    if (isNew) step1(); else step2();
  }

  // ---------- My GM: the account box ----------
  function panel() {
    const box = document.getElementById("mg-account");
    if (!box) return;
    const a = me();
    if (a) {
      box.innerHTML = `<h2 class="mg-h2">Your account</h2>
        <p class="ac-who">Signed in as <b>${esc(a.email)}</b>. Your GM, coins and closet are saved to your account.</p>
        <div class="ac-row"><button class="ac-btn" id="ac-out">Sign out</button><button class="ac-btn ac-danger" id="ac-del">Delete account</button></div>
        <form class="ac-form ac-delform" id="ac-delform" hidden novalidate>
          <p class="ac-who">This deletes your account and the GM saved to it. Your GM stays on this device as a guest. Type your password to confirm.</p>
          <input type="email" autocomplete="username" value="${esc(a.email)}" hidden readonly>
          <label>Password<input type="password" name="pw" autocomplete="current-password" required></label>
          <button class="ac-btn ac-danger" type="submit">Delete forever</button>
        </form>
        <p class="ac-err" id="ac-msg" role="alert"></p>`;
      box.querySelector("#ac-out").addEventListener("click", () => { signOut(); panel(); });
      const df = box.querySelector("#ac-delform"), msg = box.querySelector("#ac-msg");
      box.querySelector("#ac-del").addEventListener("click", () => { df.hidden = !df.hidden; msg.textContent = ""; if (!df.hidden) df.pw.focus(); });
      df.addEventListener("submit", async (e) => {
        e.preventDefault();
        const b = df.querySelector("button");
        if (!df.pw.value) { msg.textContent = "Type your password."; return; }
        b.disabled = true; msg.textContent = "";
        try { await remove(df.pw.value); panel(); } catch (x) { msg.textContent = x.message; b.disabled = false; }
      });
    } else {
      box.innerHTML = `<h2 class="mg-h2">Save your GM</h2>
        <p class="ac-who">You're playing as a guest, so your GM lives on this device only. Make a free account to keep him on every device.</p>
        <div id="ac-formbox">${formHTML("up")}</div>`;
      bindForm(box.querySelector("#ac-formbox"), () => { panel(); });
    }
  }
  document.addEventListener("bhg-account", () => { panel(); try { window.BHGMyGM && BHGMyGM.refresh(); } catch (e) { /* ignore */ } });

  window.BHGACCT = { me, token, signUp, signIn, signOut, reset, remove, push, queue, sync, welcome, panel };
  panel();
  sync();
})();
