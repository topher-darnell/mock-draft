// Friends and online franchise: the small layer that talks to Firestore (over REST, like account.js). Used by friends.js (the Friends
// tab, league lobbies) and games/franchise.js (the live draft). Who can read and write what is decided by the security rules in
// mockdraft/contest_admin.py. Friends only ever see your GM's name, look, level, XP and streak: never your email.
(function () {
  "use strict";
  if (window.BHGSOCIAL) return;
  const ROOT = (document.currentScript && document.currentScript.src || "").replace(/social\.js.*$/, "");
  const PID = "big-head-gm", DB = `projects/${PID}/databases/(default)/documents`, URL_ = `https://firestore.googleapis.com/v1/${DB}`;
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";                 // no 0/O or 1/I
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => LETTERS[b % LETTERS.length]).join("");
  const cleanCode = (s) => { const m = String(s || "").toUpperCase().match(/(?:JOIN=|ADD=|L=)([A-Z2-9]{6})/); return m ? m[1] : String(s || "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Firestore's typed JSON ----------
  const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const enc = (v) => v === null || v === undefined ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : v instanceof Uint8Array ? { bytesValue: b64(v) } : typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v }
    : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
    : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: fields(v) } };
  const fields = (o) => { const f = {}; for (const k in o) f[k] = enc(o[k]); return f; };
  const dec = (v) => "stringValue" in v ? v.stringValue : "integerValue" in v ? +v.integerValue : "booleanValue" in v ? v.booleanValue : "doubleValue" in v ? v.doubleValue
    : "bytesValue" in v ? Uint8Array.from(atob(v.bytesValue), (c) => c.charCodeAt(0)) : "timestampValue" in v ? Date.parse(v.timestampValue) : "arrayValue" in v ? (v.arrayValue.values || []).map(dec) : "mapValue" in v ? undoc(v.mapValue.fields) : null;
  const undoc = (f) => { const o = {}; for (const k in f || {}) o[k] = dec(f[k]); return o; };
  const unpack = (d) => Object.assign(undoc(d.fields), { id: d.name.split("/").pop(), _v: d.updateTime });

  // ---------- requests ----------
  let skew = 0;                                                      // Google's clock minus this phone's, so everyone sees the same countdown
  const now = () => Date.now() + skew;
  async function account() {
    if (!window.BHGACCT) {
      if (!document.querySelector("script[data-acct]")) { const s = document.createElement("script"); s.src = ROOT + "account.js?v=6"; s.dataset.acct = "1"; document.head.appendChild(s); }
      for (let i = 0; i < 100 && !window.BHGACCT; i++) await wait(50);
    }
    return window.BHGACCT;
  }
  async function auth() {
    const A = await account(), a = A && (await A.token());
    if (!a) throw Object.assign(new Error("Sign in first."), { code: "SIGNED_OUT" });
    return a;
  }
  async function post(path, body) {
    const a = await auth(); let r;
    try { r = await fetch(`${URL_}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + a.token }, body: JSON.stringify(body) }); }
    catch (e) { throw Object.assign(new Error("No connection. Check your internet and try again."), { code: "OFFLINE" }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const er = (Array.isArray(j) ? j[0] : j).error || {}; throw Object.assign(new Error("Something went wrong. Try again."), { code: er.status || "HTTP_" + r.status, detail: er.message }); }
    return j;
  }
  async function getMany(paths) {
    if (!paths.length) return [];
    const t0 = Date.now(), rows = await post(":batchGet", { documents: paths.map((p) => `${DB}/${p}`) }), t1 = Date.now();
    const rt = rows.find((x) => x.readTime); if (rt && t1 - t0 < 4000) skew = Date.parse(rt.readTime) - (t0 + t1) / 2;
    const by = {}; rows.forEach((x) => { if (x.found) by[x.found.name] = unpack(x.found); });
    return paths.map((p) => by[`${DB}/${p}`] || null);
  }
  const get = async (p) => (await getMany([p]))[0];
  async function find(col, field, value) {                          // every document whose list <field> has <value>
    const rows = await post(":runQuery", { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: "ARRAY_CONTAINS", value: enc(value) } }, limit: 60 } });
    return rows.filter((x) => x.document).map((x) => unpack(x.document));
  }
  // a plain query: ask("reports", {where: ["done", "EQUAL", false], order: "at", down: true, limit: 50, under: "friends/x"})
  async function ask(col, o) {
    const f = (k) => ({ fieldPath: k }), q = { from: [{ collectionId: col }], limit: o.limit || 60 };
    if (o.where) q.where = { fieldFilter: { field: f(o.where[0]), op: o.where[1], value: enc(o.where[2]) } };
    if (o.order) q.orderBy = [{ field: f(o.order), direction: o.down ? "DESCENDING" : "ASCENDING" }];
    return (await post(`${o.under ? "/" + o.under : ""}:runQuery`, { structuredQuery: q })).filter((x) => x.document).map((x) => unpack(x.document));
  }
  // one write: {path, set, mask, times, pre} or {path, del}
  const write = (w) => w.del ? { delete: `${DB}/${w.path}` } : Object.assign({ update: { name: `${DB}/${w.path}`, fields: fields(w.set) } },
    w.mask ? { updateMask: { fieldPaths: w.mask } } : {}, w.times ? { updateTransforms: w.times.map((t) => ({ fieldPath: t, setToServerValue: "REQUEST_TIME" })) } : {}, w.pre ? { currentDocument: w.pre } : {});
  const commit = (...ws) => post(":commit", { writes: ws.map(write) });
  const taken = (e) => ["ALREADY_EXISTS", "FAILED_PRECONDITION", "ABORTED"].includes(e.code);     // someone else changed it first

  // ---------- your public profile and friend code ----------
  const BAD = /f+u+c+k|sh[i1]t|b[i1]tch|c[u]nt|n[i1]gg|f[a4]gg|r[e3]tard|wh[o0]re|p[o0]rn|r[a4]p[ei]s?t?\b|h[i1]tler|naz[i1]|\bk+k+k\b|d[i1]ck\b|p[u]ssy|\bcock\b|\bsex/i;
  const okName = (n) => { n = String(n || "").trim(); return n.length >= 2 && n.length <= 20 && !BAD.test(n.replace(/[\s._-]/g, "")) && !BAD.test(n); };
  const uid = () => { try { return (JSON.parse(localStorage.getItem("bhg-account")) || {}).uid || null; } catch (e) { return null; } };
  const mine = () => { const X = window.BHGXP, p = X.load(); return { name: String(p.name || "").trim().slice(0, 20), look: X.code(p.look), lv: X.levelOf(p.xp).level, xp: Math.round(p.xp), streak: p.streak.n || 0 }; };
  let myCode = null;
  async function saveProfile() {
    const me = (await auth()).uid, m = mine();
    if (!okName(m.name)) throw Object.assign(new Error("Pick a GM name first."), { code: "NAME" });
    const old = await get("profiles/" + me);
    myCode = old && old.code;
    for (let i = 0; !myCode && i < 5; i++) {
      const c = newCode();
      try { await commit({ path: "fcodes/" + c, set: { uid: me }, pre: { exists: false } }); myCode = c; } catch (e) { if (!taken(e)) throw e; }
    }
    if (!old || ["name", "look", "lv", "xp", "streak"].some((k) => old[k] !== m[k])) await commit({ path: "profiles/" + me, set: Object.assign(m, { code: myCode }), times: ["updated"] });
    return Object.assign(m, { code: myCode, id: me });
  }

  // ---------- friends ----------
  const pair = (a, b) => (a < b ? [a, b] : [b, a]);
  async function friends() {                                        // {ok: [profile], in: [profile], out: [profile]}
    const me = (await auth()).uid, rows = await find("friends", "u", me), other = (r) => r.u.find((x) => x !== me);
    const ps = await getMany(rows.map((r) => "profiles/" + other(r))), out = { ok: [], in: [], out: [] };
    rows.forEach((r, i) => { if (ps[i]) out[r.ok ? "ok" : r.from === me ? "out" : "in"].push(Object.assign(ps[i], { pair: r.id, unread: !!r.la && r.lf !== me && !(r[r.u[0] === me ? "s0" : "s1"] >= r.la) })); });
    return out;
  }
  async function addFriend(code) {
    const me = (await auth()).uid; code = cleanCode(code);
    if (code.length !== 6) throw new Error("A friend code has 6 letters and numbers.");
    const hit = await get("fcodes/" + code);
    if (!hit) throw new Error("Nobody has that code. Check it and try again.");
    if (hit.uid === me) throw new Error("That's your own code. Send it to a friend.");
    const u = pair(me, hit.uid);
    try { await commit({ path: "friends/" + u.join("_"), set: { u, from: me, ok: false }, times: ["created"], pre: { exists: false } }); return "sent"; }
    catch (e) {
      if (!taken(e)) throw e;
      const r = await get("friends/" + u.join("_"));
      if (r && !r.ok && r.from !== me) { await accept(r.id); return "friends"; }       // they already asked you
      throw new Error(r && r.ok ? "You're already friends." : "You already sent a request. They have to accept it.");
    }
  }
  const accept = (id) => commit({ path: "friends/" + id, set: { ok: true }, mask: ["ok"], pre: { exists: true } });

  // ---------- messages between friends (chat.js draws them) ----------
  const slot = (id, me) => (id.split("_")[0] === me ? "s0" : "s1");
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => LETTERS[b % 31]).join("");
  const messages = async (id, after) => after ? ask("msgs", { under: "friends/" + id, where: ["at", "GREATER_THAN", new Date(after - 1)], order: "at", limit: 100 })
    : (await ask("msgs", { under: "friends/" + id, order: "at", down: true, limit: 60 })).reverse();
  async function send(id, text) {
    const me = (await auth()).uid, mid = newId();
    await commit({ path: `friends/${id}/msgs/${mid}`, set: { from: me, text }, times: ["at"], pre: { exists: false } },
      { path: "friends/" + id, set: { lf: me }, mask: ["lf"], times: ["la", slot(id, me)], pre: { exists: true } });
    return mid;
  }
  const saw = async (id) => { const me = (await auth()).uid; return commit({ path: "friends/" + id, set: {}, mask: [], times: [slot(id, me)], pre: { exists: true } }); };
  async function block(p) {                                          // p: {id, name, pair}
    const me = (await auth()).uid;
    await commit({ path: `blocks/${me}_${p.id}`, set: { by: me, who: p.id, name: p.name }, times: ["at"] });
    await unfriend(p.pair);
  }
  const blocks = async () => ask("blocks", { where: ["by", "EQUAL", (await auth()).uid] });
  const unblock = (id) => commit({ path: "blocks/" + id, del: true });
  async function report(p, m, why) {
    const me = (await auth()).uid;
    try { await commit({ path: `reports/${m.id}_${me}`, set: { by: me, who: p.id, pair: p.pair, mid: m.id, text: m.text, why, name: p.name, done: false }, times: ["at"], pre: { exists: false } }); }
    catch (e) { if (!taken(e)) throw e; }                            // already reported
  }

  const unfriend = (id) => commit({ path: "friends/" + id, del: true });

  // ---------- leagues ----------
  const L = (code) => "leagues/" + code;
  const myEntry = (team) => { const m = mine(); return { name: m.name, look: m.look, team: team || "", auto: false }; };
  async function leagues() {
    const me = (await auth()).uid, [a, b] = await Promise.all([find("leagues", "uids", me), find("leagues", "inv", me)]);
    return { mine: a.filter((l) => !(l.m[me] || {}).gone).sort((x, y) => y.updated - x.updated), invites: b.filter((l) => l.status === "lobby" && !l.uids.includes(me)) };
  }
  async function createLeague(name) {
    const me = (await auth()).uid;
    for (let i = 0; i < 5; i++) {
      const code = newCode();
      try {
        await commit({ path: L(code), set: { name, host: me, uids: [me], inv: [], m: { [me]: myEntry() }, status: "lobby", secs: 30, rounds: 10, cap: true, picks: [] }, times: ["created", "updated"], pre: { exists: false } });
        return code;
      } catch (e) { if (!taken(e)) throw e; }
    }
    throw new Error("Couldn't make the league. Try again.");
  }
  // read the league, change it, write it back; if someone else changed it in between, read again and retry
  async function change(code, fn) {
    for (let i = 0; ; i++) {
      const l = await get(L(code));
      if (!l) throw Object.assign(new Error("That league doesn't exist anymore."), { code: "GONE" });
      const c = fn(l);                                               // {set, mask, times} or null for "nothing to do"
      if (!c) return l;
      try { await commit({ path: L(code), set: c.set, mask: c.mask || Object.keys(c.set), times: ["updated"].concat(c.times || []), pre: { updateTime: l._v } }); return Object.assign(l, c.set); }
      catch (e) { if (!taken(e) || i >= 5) throw e; await wait(120 + Math.random() * 300); }
    }
  }
  const without = (o, k) => { const c = Object.assign({}, o); delete c[k]; return c; };
  async function join(code) {
    const me = (await auth()).uid;
    return change(code, (l) => {
      if (l.uids.includes(me)) return null;
      if (l.status !== "lobby") throw new Error("That league already started its draft.");
      if (l.uids.length >= 8) throw new Error("That league is full (8 GMs).");
      return { set: { uids: l.uids.concat([me]), m: Object.assign({}, l.m, { [me]: myEntry() }), inv: l.inv.filter((x) => x !== me) } };
    });
  }
  async function leave(code) {
    const me = (await auth()).uid, l = await get(L(code));
    if (!l) return;
    if (l.host === me && (l.status === "lobby" || l.uids.length === 1)) return commit(...(l.step ? [{ path: L(code) + "/state/s", del: true }] : []), { path: L(code), del: true });
    if (l.status === "lobby") return change(code, (x) => ({ set: { uids: x.uids.filter((u) => u !== me), m: without(x.m, me) } }));
    return change(code, (x) => ({ set: { m: Object.assign({}, x.m, { [me]: Object.assign({}, x.m[me], { name: "Computer", look: "", auto: true, gone: true }) }), away: (x.away || []).filter((u) => u !== me).concat([me]) } }));          // after the draft starts the computer takes your team
  }
  async function setMe(code, part) {
    const me = (await auth()).uid;
    return change(code, (l) => {
      if (part.team && Object.entries(l.m).some(([u, x]) => u !== me && x.team === part.team)) throw new Error("Somebody just took that team. Pick another one.");
      return { set: { m: Object.assign({}, l.m, { [me]: Object.assign({}, l.m[me], part) }) } };
    });
  }
  const setup = (code, part) => change(code, () => ({ set: part }));
  const kick = (code, u) => change(code, (l) => ({ set: { uids: l.uids.filter((x) => x !== u), m: without(l.m, u) } }));
  const invite = (code, u) => change(code, (l) => (l.inv.includes(u) || l.uids.includes(u) ? null : { set: { inv: l.inv.concat([u]) } }));
  const decline = async (code) => { const me = (await auth()).uid; return change(code, (l) => ({ set: { inv: l.inv.filter((x) => x !== me) } })); };

  // deleting your account (account.js) takes all of this with it
  async function wipe() {
    const me = (await auth()).uid, p = await get("profiles/" + me);
    for (const r of await find("friends", "u", me)) {
      if (r.la) for (let more = true; more;) { const ms = await ask("msgs", { under: "friends/" + r.id, where: ["from", "EQUAL", me], limit: 200 }); more = ms.length === 200; if (ms.length) await commit(...ms.map((m) => ({ path: `friends/${r.id}/msgs/${m.id}`, del: true }))); }
      await unfriend(r.id);
    }
    for (const b of await blocks()) await unblock(b.id);
    await commit({ path: "chatters/" + me, del: true });
    for (const l of await find("leagues", "uids", me)) if (!(l.m[me] || {}).gone) await leave(l.id);
    for (const l of await find("leagues", "inv", me)) await decline(l.id);
    if (p) { if (p.code) await commit({ path: "fcodes/" + p.code, del: true }); await commit({ path: "profiles/" + me, del: true }); }
  }

  // ---------- the shared dice: same seed, same rolls on every phone ----------
  function seeded(a, b) {
    let x = (a ^ Math.imul(b + 1, 0x9E3779B1)) >>> 0;
    return () => { x = (x + 0x6D2B79F5) >>> 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const TEAMS = "BUF MIA NE NYJ BAL CIN CLE PIT HOU IND JAX TEN DEN KC LV LAC DAL NYG PHI WAS CHI DET GB MIN ATL CAR NO TB ARI LAR SF SEA".split(" ");
  function draftOrder(seed) {
    const o = TEAMS.slice(), r = seeded(seed, 0);
    for (let i = 31; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    return o;
  }

  window.BHGSOCIAL = { ask, many: getMany, messages, send, saw, block, blocks, unblock, report, seeded, draftOrder, ROOT, now, uid, auth, account, get, commit, change, taken, cleanCode, okName, mine, saveProfile, friends, addFriend, accept, unfriend,
    leagues, createLeague, join, leave, setMe, setup, kick, invite, decline, wipe, league: (c) => get(L(c)), path: L };
})();
