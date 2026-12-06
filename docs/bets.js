// Big Head GM: the Best bets page, drawn from bets.json (mockdraft/best_bets.py, run by the game-day job).
(function () {
  const app = document.getElementById("bt-app");
  if (!app) return;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const odd = (n) => (n == null ? "" : n > 0 ? "+" + n : "−" + Math.abs(n));
  const num = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, "");
  const pct = (p) => Math.round(p * 100) + "%";
  const sgn = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + num(Math.abs(n));
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const when = (w) => {
    if (!w || !w[0]) return "";
    const d = new Date(w[0] + "T12:00:00"), [hh, mm] = (w[1] || "0:0").split(":").map(Number);
    return `${DAYS[d.getDay()]} ${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "PM" : "AM"}`;
  };
  const STAT = { pass_yds: "passing yards", rush_yds: "rushing yards", rec_yds: "receiving yards", rec: "catches" };

  fetch("bets.json?t=" + Math.floor(Date.now() / 300000), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) { app.innerHTML = `<p class="sc-wait">Picks aren't up yet. Check back closer to the games.</p>`; return; }
      const N = (t) => (d.names && d.names[t]) || t;
      const matchup = (l) => (l.g ? `${N(l.g.split("@")[0])} @ ${N(l.g.split("@")[1])}` : `${N(l.t)} vs ${N(l.opp)}`);
      const pick = (l) => {
        if (l.kind === "spread") return `${N(l.team)} ${l.line === 0 ? "pick 'em" : sgn(l.line)}`;
        if (l.kind === "total") return `${l.side === "over" ? "Over" : "Under"} ${num(l.line)}`;
        if (l.kind === "ml") return `${N(l.team)} to win`;
        if (l.kind === "prop") return `${esc(l.n)} ${l.side} ${num(l.line)} ${STAT[l.stat]}`;
        if (l.kind === "td") return `${esc(l.n)} anytime TD`;
        return "";
      };
      const why = (l) => {
        if (l.kind === "spread" || l.kind === "ml") {
          const [a, h] = l.g.split("@"), m = l.model_margin, b = l.blend_margin;
          const say = (x) => (Math.abs(x) < 0.5 ? "a toss-up" : `${N(x > 0 ? h : a)} by ${num(Math.abs(x))}`);
          return `Our model: ${say(m)}. Blended with the market: ${say(b)}.`;
        }
        if (l.kind === "total") return `Our model: ${num(l.model_total)} points. Blended with the market: ${num(l.blend_total)}.`;
        if (l.kind === "prop") return `We project ${num(l.proj)} ${STAT[l.stat]} against the ${N(l.opp)}.`;
        return "";
      };
      const card = (l) => `<li class="bt-card"><p class="bt-when">${esc(when(l.when))}${l.when && l.when[0] ? " · " : ""}${esc(matchup(l))}</p>
          <p class="bt-pick">${pick(l)} <span>${odd(l.odds)}</span></p>
          ${why(l) ? `<p class="bt-why">${why(l)}</p>` : ""}
          <div class="bt-nums"><span><small>Our chance</small>${pct(l.p)}</span><span><small>Worth it at</small>${odd(l.fair)} or better</span></div></li>`;
      let h = `<p class="bt-meta">Week ${d.week} · updated ${esc(new Date(d.updated.replace("Z", ":00Z")).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }))}</p>`;

      h += `<h2 class="home-h2">Game best bets</h2>`;
      h += d.games.length ? `<ol class="bt-list">${d.games.map(card).join("")}</ol>`
        : `<p class="sc-wait">${d.lines ? "No game where we see a real edge right now. That happens: passing is a pick too." : "Lines aren't up yet for the next games. Check back."}</p>`;

      if (d.props) {
        h += `<h2 class="home-h2">Player best bets</h2>`;
        h += d.players.length ? `<ol class="bt-list">${d.players.map(card).join("")}</ol>` : `<p class="sc-wait">No player prop with a real edge right now.</p>`;
        if (d.tds.length) h += `<h2 class="home-h2">Anytime touchdown</h2><ol class="bt-list">${d.tds.map(card).join("")}</ol>`;
      } else if (d.td_model.length) {
        h += `<h2 class="home-h2">Anytime touchdown: our top chances</h2>
          <p class="bt-sub">Touchdown odds aren't hooked up yet, so here's how likely we think each player is to score, and the worst odds worth taking.</p>
          <ol class="bt-tds">${d.td_model.map((v) => `<li><span class="gd-pos ${v.p_}">${v.p_}</span><b>${esc(v.n)}</b><i>vs ${esc(N(v.opp))}</i><em>${pct(v.p)}</em><small>${odd(v.fair)} or better</small></li>`).join("")}</ol>`;
      }

      if (d.parlays.length) {
        h += `<h2 class="home-h2">Parlays</h2><ol class="bt-parlays">${d.parlays.map((p) => `<li class="bt-par">
            <div class="bt-parh"><b>${esc(p.name)}</b><span>${odd(p.odds)}</span></div>
            <ol>${p.legs.map((l) => `<li><b>${pick(l)}</b> <span>${odd(l.odds)}</span><i>${esc(matchup(l))}</i></li>`).join("")}</ol>
            <p class="bt-parf">$10 pays $${Math.round(10 * (p.odds > 0 ? p.odds / 100 : 100 / -p.odds) + 10)} · our chance ${pct(p.p)}</p></li>`).join("")}</ol>`;
      }
      app.innerHTML = h;
    })
    .catch(() => { app.innerHTML = `<p class="sc-wait">Couldn't load the picks. Try again in a minute.</p>`; });
})();
