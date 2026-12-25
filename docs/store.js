// The coin store (coins.html). RevenueCat takes the payment: Apple in the iPhone app, a card through Stripe on the website.
// It also keeps a running total of coins each person has BOUGHT (never spent there). credit() in xp.js adds whatever part of
// that total this wallet hasn't had yet, so a dropped connection, a second device or a refund all sort themselves out.
(function () {
  "use strict";
  function main() {                                   // xp.js (the wallet) loads after this file
  const box = document.getElementById("cs"), X = window.BHGXP;
  if (!box || !X) return;
  const C = JSON.parse(document.getElementById("cs-data").textContent), $ = (id) => document.getElementById(id);
  const cap = window.Capacitor, native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const plugin = native && cap.isPluginAvailable && cap.isPluginAvailable("Purchases") ? cap.Plugins.Purchases : null;
  const test = /[?&]test=1/.test(location.search);
  const live = native ? C.ios_live : C.web_live;
  // Before the website store opens, the test page only takes RevenueCat's sandbox key (typed in, kept for this tab only), so it can't charge a real card.
  const SB = "bhg-store-sandbox", sandbox = !native && test && !live;
  const sbKey = () => { try { return sessionStorage.getItem(SB) || ""; } catch (e) { return ""; } };
  const key = native ? C.ios_key : sandbox ? sbKey() : C.web_key;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const count = (k, t) => { try { window.BHG && BHG.countEvent(k, t); } catch (e) { /* ignore */ } };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private window */ } };
  const GUEST = "bhg-store-guest", PENDING = "bhg-store-pending";
  const signedIn = () => { try { return JSON.parse(get("bhg-account")); } catch (e) { return null; } };
  const say = (t, bad) => { const n = $("cs-note"); n.textContent = t || ""; n.classList.toggle("bad", !!bad); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let me = null, packs = {}, busy = false, web = null;

  // ---------- the same few calls for both shops ----------
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  const shop = native ? {
    async open(id) { await plugin.configure({ apiKey: key, appUserID: id }); },
    async become(id) { await plugin.logIn({ appUserID: id }); },
    async packs() { const o = (await plugin.getOfferings()).current; return ((o && o.availablePackages) || []).map((p) => ({ id: p.product.identifier, price: p.product.priceString, raw: p })); },
    async pay(p) { await plugin.purchasePackage({ aPackage: p.raw }); },
    async total() { await plugin.invalidateVirtualCurrenciesCache(); return (await plugin.getVirtualCurrencies()).virtualCurrencies.all[C.currency]; },
    cancelled: (e) => !!(e && (e.userCancelled || (e.data && e.data.userCancelled) || String(e.code) === "1")),
  } : {
    async open(id) { if (!window.Purchases) await loadScript("vendor/revenuecat-1.84.1.js"); web = window.Purchases.Purchases.configure({ apiKey: key, appUserId: id }); },
    async packs() { const o = (await web.getOfferings()).current; return ((o && o.availablePackages) || []).map((p) => ({ id: p.webBillingProduct.identifier, price: p.webBillingProduct.price.formattedPrice, raw: p })); },
    async pay(p) { const a = signedIn(); await web.purchase({ rcPackage: p.raw, customerEmail: (a && a.email) || undefined }); },
    async total() { web.invalidateVirtualCurrenciesCache(); return (await web.getVirtualCurrencies()).all[C.currency]; },
    cancelled: (e) => !!(e && e.errorCode === 1),
  };

  // add bought coins this wallet hasn't had yet; returns how many were added
  async function claim() {
    const t = await shop.total();
    return t && Number.isFinite(t.balance) ? X.credit(me, t.balance) : 0;
  }

  async function open() {
    const a = signedIn(), guest = get(GUEST);
    if (native) {
      // guests can buy in the app (Apple's rule); their coins live on this phone until they make an account
      me = guest || (a && a.uid) || "guest-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
      if (!a && !guest) set(GUEST, me);
      await shop.open(me);
      if (a && guest) { await claim(); await shop.become(a.uid); me = a.uid; set(GUEST, null); }   // finish the guest's coins, then switch to the account
    } else { me = (sandbox ? "test-" : "") + a.uid; await shop.open(me); }
    const got = await claim().catch(() => 0);
    if (got > 0) { set(PENDING, null); say(`${got.toLocaleString()} coins added.`); }
    for (const p of await shop.packs()) packs[p.id] = p;
  }

  async function buy(id) {
    const p = packs[id], c = C.packs.find((x) => x.id === id);
    if (busy || !p || !c) return;
    busy = true; draw(); say("");
    try {
      await shop.pay(p);
      set(PENDING, "1"); say("Payment done. Adding your coins…");
      let got = 0;
      for (let i = 0; i < 10 && !(got > 0); i++) { if (i) await wait(1500); got = await claim().catch(() => 0); }
      if (got > 0) { set(PENDING, null); say(`${got.toLocaleString()} coins added. Have fun!`); }
      else say("Your payment went through, but the coins are taking a while. Open this page again in a minute and they'll be added.");
      count("coins-bought-" + id, `Bought ${c.coins} coins`);
    } catch (e) {
      if (shop.cancelled(e)) say("");
      else say("That didn't go through. If you were charged, open this page again in a minute and your coins will be added.", true);
    } finally { busy = false; draw(); }
  }

  function draw() {
    box.querySelector("#cs-have").textContent = X.coins().toLocaleString();
    const best = Math.max(...C.packs.map((c) => c.coins / parseFloat(c.price.slice(1))));
    $("cs-packs").innerHTML = C.packs.map((c) => {
      const p = packs[c.id];
      return `<li><i class="coin" aria-hidden="true"></i><b>${c.coins.toLocaleString()}</b><small>coins${c.coins / parseFloat(c.price.slice(1)) === best ? " · best value" : ""}</small>` +
        `<button class="start" data-pack="${esc(c.id)}" ${p && !busy ? "" : "disabled"} aria-label="Buy ${c.coins.toLocaleString()} coins">${p ? esc(p.price) : "–"}</button></li>`;
    }).join("");
  }
  function closed(html) { if (box.dataset.shop && !live && !test) return; box.hidden = false; $("cs-shop").hidden = true; $("cs-closed").hidden = false; $("cs-closed").innerHTML = html; }

  function askKey() {
    closed(`<p><b>Test mode.</b> Paste the RevenueCat sandbox key (it starts with rcb_sb_). No real money is used.</p><form id="cs-sb"><input class="cs-key" aria-label="Sandbox key" autocomplete="off" spellcheck="false" placeholder="rcb_sb_…"><button class="start">Start test</button></form><p id="cs-sb-no" role="alert"></p>`);
    $("cs-sb").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = e.target.querySelector("input").value.trim();
      if (!/^rcb_sb_\w+$/.test(v)) { $("cs-sb-no").textContent = "That isn't a sandbox key. It has to start with rcb_sb_."; return; }
      try { sessionStorage.setItem(SB, v); } catch (x) { /* private window */ }
      location.reload();
    });
  }

  async function start() {
    if (box.dataset.shop && (live || test)) box.hidden = false;      // on the Shop tab this block only shows where the store is open
    draw();
    if (native && !plugin) return closed("<p>Update the Big Head GM app to buy coins.</p>");
    if (sandbox && signedIn() && !/^rcb_sb_/.test(key)) return askKey();
    if (!(live || test) || (!key && !sandbox)) return closed("<p>The coin store isn't open yet. For now, every game you play pays coins.</p>");
    if (!native && !signedIn()) return closed(`<p>Make a free account or sign in first, so the coins you buy are saved to you and not just this browser.</p><a class="start cs-in" href="my-gm.html#mg-account">Sign in on My GM</a>`);
    $("cs-guest").hidden = !(native && !signedIn());
    if (sandbox) $("cs-guest").insertAdjacentHTML("beforebegin", `<p class="cs-fine"><b>Test mode: fake money only.</b></p>`);
    try { await open(); if (!Object.keys(packs).length) say("The coin packs didn't load. Try again in a minute.", true); }
    catch (e) { say("The store didn't load. Check your connection and open this page again.", true); if (test) console.error(e); }
    draw();
  }
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-pack]"); if (b) buy(b.dataset.pack); });
  start();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main); else main();
})();
