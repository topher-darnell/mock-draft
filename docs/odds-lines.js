// Big Head GM: betting lines on the Scores page, from odds.json (written by the game-day job from ESPN's scoreboard).
(function () {
  const cards = document.querySelectorAll(".sc-game[data-g]");
  if (!cards.length) return;
  const sign = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  const num = (n) => (Math.round(n * 10) / 10).toString().replace(/\.0$/, "");
  fetch("odds.json?t=" + Math.floor(Date.now() / 300000), { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.games) return;
      let shown = 0, book = "";
      cards.forEach((li) => {
        const o = d.games[li.dataset.g];
        if (!o) return;
        const [away, home] = li.dataset.g.split("@");
        const nm = (t) => (t === away ? li.dataset.an : li.dataset.hn);
        const dog = o.fav === away ? home : away;
        const chips = [];
        let res = "";
        if (o.spread != null) chips.push(o.fav && o.spread ? `<span><small>Spread</small>${nm(o.fav)} −${num(o.spread)}</span>` : `<span><small>Spread</small>Pick 'em</span>`);
        if (o.total != null) chips.push(`<span><small>Total</small>O/U ${num(o.total)}</span>`);
        if (o.ml && o.ml.away != null && o.ml.home != null) chips.push(li.dataset.s ? `<span><small>Moneyline</small>${li.dataset.an} ${sign(o.ml.away)} · ${li.dataset.hn} ${sign(o.ml.home)}</span>` : `<span class="ml"><small>ML</small>${li.dataset.an} ${sign(o.ml.away)}<br>${li.dataset.hn} ${sign(o.ml.home)}</span>`);
        if (!chips.length) return;
        if (li.dataset.s) {                                  // final: did the favorite cover, did it go over
          const [sa, sh] = li.dataset.s.split("-").map(Number);
          const out = [];
          if (o.spread != null) {
            const m = o.fav ? (o.fav === away ? sa - sh : sh - sa) - o.spread : Math.abs(sa - sh) && 1;
            if (!o.fav || !o.spread) out.push(sa === sh ? "Push" : `${sa > sh ? li.dataset.an : li.dataset.hn} covered`);
            else out.push(m > 0 ? `${nm(o.fav)} covered` : m < 0 ? `${nm(dog)} covered` : "Push on the spread");
          }
          if (o.total != null) { const t = sa + sh - o.total; out.push(t > 0 ? "Over hit" : t < 0 ? "Under hit" : "Push on the total"); }
          res = `<p class="sc-oddres">${out.join(" · ")}</p>`;
        }
        li.insertAdjacentHTML("beforeend", `<div class="sc-odds"><div class="sc-oddchips">${chips.join("")}</div>${res}</div>`);
        shown++; book = book || o.book;
      });
      const note = document.querySelector(".sc-oddsnote");
      if (shown && note) {
        note.hidden = false;
        if (book) note.querySelector(".sc-book").textContent = book;
        const u = new Date(d.updated.replace("Z", ":00Z"));
        note.querySelector(".sc-upd").textContent = isNaN(u) ? "today" : u.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
      }
    })
    .catch(() => {});
})();
