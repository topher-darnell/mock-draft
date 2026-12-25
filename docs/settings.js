// The Settings tab: your GM and account, the app's alert switches (getapp.js does the scheduling), fantasy scoring.
(function () {
  "use strict";
  function main() {
    const X = window.BHGXP, $ = (id) => document.getElementById(id);
    if (!$("st-lv")) return;
    const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    function me() {
      if (X) { const p = X.load(); $("st-av").innerHTML = X.svg(p.look, 58); $("st-lv").textContent = `${p.name || "My GM"} · Level ${X.levelOf(p.xp).level}`; }
      let a = null; try { a = JSON.parse(get("bhg-account")); } catch (e) { /* none */ }
      $("st-acct").textContent = a ? a.email || "Signed in" : "Sign up or sign in";
    }
    me(); document.addEventListener("bhg-account", me);

    // while Friends and Online Franchise are being tried out: tap the word Settings 5 times to turn them on (or off) on this phone
    const h = document.querySelector(".st h1"); let taps = 0, last = 0;
    h.style.cssText = "-webkit-user-select:none;user-select:none;touch-action:manipulation";
    h.addEventListener("click", () => {
      const t = Date.now(); taps = t - last < 1500 ? taps + 1 : 1; last = t;
      if (taps < 5) return;
      taps = 0; const on = !get("bhg-friends-on");
      try { if (on) localStorage.setItem("bhg-friends-on", "1"); else localStorage.removeItem("bhg-friends-on"); } catch (e) { return; }
      document.documentElement.classList.toggle("friends-on", on);
      if (on) location.assign("friends.html");
    });

    const f = $("st-fmt"); f.value = get("bhg-ff-format") || "ppr"; if (!f.value) f.value = "ppr";
    f.addEventListener("change", () => { try { localStorage.setItem("bhg-ff-format", f.value); } catch (e) { /* private window */ } });

    // alerts only work inside the iPhone app; a switch shows up only when this version of the app can do it
    const A = window.BHGApp || {}, N = window.BHGPush;
    let any = false;
    function wire(id, on, set) {
      const row = $(id), box = row.querySelector("input"); any = true;
      row.hidden = false; box.checked = on();
      box.addEventListener("change", async () => { box.disabled = true; box.checked = !!(await set(box.checked)); box.disabled = false; });
      return box;
    }
    if (A.setDaily) wire("st-daily", A.dailyOn, A.setDaily);
    if (A.setTeamAlerts) wire("st-team", A.teamAlertsOn, A.setTeamAlerts);
    if (N) {
      const box = wire("st-news", N.on, async (on) => { const r = await N.set(on); $("st-denied").hidden = N.error !== "denied"; return r; });
      document.addEventListener("visibilitychange", async () => {     // back from iPhone Settings with notifications allowed
        if (document.visibilityState !== "visible" || $("st-denied").hidden) return;
        if (await N.granted()) { box.checked = await N.set(true); $("st-denied").hidden = N.error !== "denied"; }
      });
    }
    $("st-web").hidden = any;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main); else main();
})();
