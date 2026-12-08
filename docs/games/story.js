/*
  Story Mode: Tyrese Omah's story. This file holds the story (chapters, pictures, captions) and the chapter player.
  The football itself runs on College Career (college.js), which reads window.BHG_STORY and switches into Story Mode.
  Pictures: games/story/ch1/01.webp … 21.webp, in caption order. Captions are the author's words, as written.
*/
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const V = "4";

  // ---------- the story ----------
  // each slide: [caption, effect]. effect: "" (slow drift), "hold" (no caption, linger), "cut" (hard cut, flash and shake)
  const CHAPTERS = [
    {
      n: 1, title: "Tyrese Omah", dir: "story/ch1/",
      slides: [
        ["It's 9:47 PM on a Thursday night. Tyrese and his mom are walking home."],
        ["Coach made the middle school team run a snake at the end of practice. Now his legs felt it."],
        ["Tyrese offered to take another grocery bag, but his mom told him they were almost home."],
        ["Up ahead was Dale Robinson Field, named after the legendary Pohama High School football coach."],
        ["Tyrese's dad, Kenny, was the starting running back. By his junior year, he was All-State and receiving Division I offers."],
        ["Pohama won back-to-back state championships with Kenny in the backfield."],
        ["During his senior year, Kenny was diagnosed with ARVC. He passed away at just 20 years old. Tyrese was eight months old."],
        ["His mom worked two jobs. On those days, Tyrese stayed at school or went to daycare."],
        ["It wasn't really a daycare. It was an old lady's house with ten cats."],
        ["Tyrese had a math test tomorrow. If he failed, Friday movie night was off."],
        ["One light was still on at the football field. Coach Robinson was cleaning the benches."],
        ["Tyrese turned his head. A man dressed in black stood in front of them. His face was hidden beneath his hood, and his legs were shaking."],
        ["“GIMME YOUR PURSE!”"],
        ["", "hold"],
        ["Tyrese looked at his mom."],
        ["She set the grocery bags down on the sidewalk."],
        ["As she was about to hand him the purse..."],
        ["BANG!", "cut"],
        ["The man grabbed the purse and ran."],
        ["“Mom?”"],
        ["", "hold"],
        // three years later: Tyrese tells it himself, the words are drawn on the pictures
        ["", "art"],
        ["", "art"],
        ["", "art"],
        ["", "art"],
        ["", "art"],
        ["", "art"],
      ],
    },
  ];

  // ---------- the chapter player ----------
  let P = null;
  function play(n, done) {
    const ch = CHAPTERS.find((c) => c.n === n) || CHAPTERS[0];
    close();
    const el = document.createElement("div");
    el.className = "st-player";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `Chapter ${ch.n}: ${ch.title}`);
    el.innerHTML = `<div class="st-stage"></div>
      <div class="st-bar"><span class="st-prog">${ch.slides.map(() => "<i></i>").join("")}</span><button class="st-skip" type="button">Skip ›</button></div>
      <div class="st-cap" aria-live="polite"></div><p class="st-hint">Tap to continue</p>`;
    document.body.appendChild(el);
    document.body.classList.add("st-open");
    P = { ch, el, i: -1, typing: null, done, t0: 0 };
    // preload the first pictures
    ch.slides.slice(0, 3).forEach((s, i) => { const im = new Image(); im.src = src(ch, i); });
    title();
    el.addEventListener("click", (e) => { if (e.target.closest(".st-skip")) return finish(); next(); });
    el.querySelector(".st-skip").addEventListener("click", finish);
    document.addEventListener("keydown", key);
  }
  const src = (ch, i) => `${ch.dir}${String(i + 1).padStart(2, "0")}.webp?v=${V}`;
  function key(e) {
    if (!P) return;
    if (e.key === "Escape") finish();
    else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); next(); }
  }
  function title() {
    const { ch, el } = P;
    P.state = "title";
    el.querySelector(".st-stage").innerHTML = `<div class="st-title"><span>CHAPTER ${ch.n}</span><b>${esc(ch.title)}</b></div>`;
    el.querySelector(".st-cap").innerHTML = "";
    P.t0 = Date.now();
  }
  function next() {
    if (!P) return;
    if (P.typing) { clearInterval(P.typing); P.typing = null; P.capEl.textContent = P.full; return; }   // finish the line first
    if (P.state === "end") return finish();
    if (Date.now() - P.t0 < 350) return;                         // no double taps through a picture
    if (P.i + 1 >= P.ch.slides.length) return endCard();
    show(P.i + 1);
  }
  function show(i) {
    const { ch, el } = P, [cap, fx] = ch.slides[i];
    P.i = i; P.state = "slide"; P.t0 = Date.now();
    const stage = el.querySelector(".st-stage");
    const old = stage.querySelector(".st-img");
    const img = document.createElement("div");
    img.className = `st-img ${fx === "cut" ? "cut" : i % 2 ? "kb-b" : "kb-a"}`;
    img.innerHTML = `<img class="st-bg" src="${src(ch, i)}" alt="" aria-hidden="true"><img class="st-fg" src="${src(ch, i)}" alt="" decoding="async">`;
    if (fx === "cut") { stage.innerHTML = ""; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); stage.appendChild(img); buzz(); }
    else { stage.querySelector(".st-title") && stage.querySelector(".st-title").remove(); stage.appendChild(img); if (old) { old.classList.add("out"); setTimeout(() => old.remove(), 900); } }
    if (ch.slides[i + 1]) { const pre = new Image(); pre.src = src(ch, i + 1); }
    el.querySelectorAll(".st-prog i").forEach((d, k) => d.classList.toggle("on", k <= i));
    const capBox = el.querySelector(".st-cap");
    capBox.classList.toggle("empty", !cap);
    el.classList.toggle("art", fx === "art");
    if (fx === "art") P.t0 = Date.now() + 900;                    // words on the picture: a moment to read before a tap moves on
    capBox.classList.toggle("big", fx === "cut" || /^“/.test(cap));
    capBox.innerHTML = cap ? `<p></p>` : "";
    if (cap) type(capBox.querySelector("p"), cap, fx === "cut");
  }
  function type(p, text, instant) {
    P.capEl = p; P.full = text;
    if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) { p.textContent = text; return; }
    let k = 0;
    P.typing = setInterval(() => {
      k += 2; p.textContent = text.slice(0, k);
      if (k >= text.length) { clearInterval(P.typing); P.typing = null; }
    }, 22);
  }
  function endCard() {
    const { ch, el } = P;
    P.state = "end"; P.t0 = Date.now();
    el.querySelector(".st-stage").innerHTML = `<div class="st-title end"><span>END OF CHAPTER ${ch.n}</span><b>${esc(ch.title)}</b><em>Tap to continue</em></div>`;
    el.querySelector(".st-cap").innerHTML = "";
  }
  function finish() {
    const done = P && P.done, n = P ? P.ch.n : 1;
    close();
    try { window.BHG && BHG.countEvent("story-ch" + n, "Story Mode: chapter watched"); } catch (e) { /* ignore */ }
    if (done) done();
  }
  function close() {
    if (!P) return;
    if (P.typing) clearInterval(P.typing);
    document.removeEventListener("keydown", key);
    P.el.remove(); P = null;
    document.body.classList.remove("st-open");
  }
  function buzz() { try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && C.Haptics.impact({ style: "HEAVY" }); } catch (e) { /* ignore */ } }

  // ---------- the menu and the chapter strip (drawn inside College Career's screens) ----------
  function menu(o) {
    const live = o.live;
    return `<div class="st-menu">
      <div class="st-hero"><img src="story/ch1/21.webp?v=${V}" alt="Coach Robinson standing alone at the 50-yard line at night, looking toward the street" width="1600" height="901">
        <div class="st-herotxt"><span>STORY MODE</span><b>Tyrese Omah</b><em>Two boys. One coach. One house on Dale Robinson Field.</em></div></div>
      ${live ? `<button class="fh-go cr-menub st-go" data-act="cont">▶ Continue the story<small>${esc(o.year)} · ${esc(live.me.name.split(" ")[0])} ${live.me.rating} OVR</small></button>` : ""}
      <button class="${live ? "cr-menub alt" : "fh-go cr-menub st-go"}" data-act="newc">${live ? "➕ Start the story over" : "▶ Begin Chapter 1"}</button>
      ${o.saves ? `<button class="cr-menub alt" data-act="loadopen">📂 Load a saved story (${o.saves})</button>` : ""}
      <h3 class="st-h">Chapters</h3>
      <ol class="st-chs">${CHAPTERS.map((c) => `<li><button class="st-ch" data-act="chapter" data-ch="${c.n}"><img src="${c.dir}01.webp?v=${V}" alt="" width="160" height="90" loading="lazy"><span><small>CHAPTER ${c.n}</small><b>${esc(c.title)}</b></span><i>▶</i></button></li>`).join("")}
        <li class="st-soon"><span><small>CHAPTER 2</small><b>Coming soon</b></span></li></ol>
      <p class="in-note">Your story saves on this device. Story Mode doesn't touch your College Career saves.</p>
      <a class="cr-link cc-back" href="career.html">← All career modes</a></div>`;
  }
  function strip() {
    return `<div class="st-strip"><img src="story/ch1/04.webp?v=${V}" alt="" width="1600" height="941" loading="lazy">
      <div><small>CHAPTER 1</small><b>Tyrese Omah</b></div><button class="st-replay" data-act="chapter" data-ch="1">▶ Replay</button></div>`;
  }

  // ---------- the two boys ----------
  // behind: how far under a normal 3-star freshman each one starts. ht/wt: [freshman, pro] in inches and pounds.
  const PLAYERS = [
    { key: "tyrese", name: "Tyrese Omah", pos: "RB", arch: "elusive", num: "25", label: "Elusive back", behind: 10,
      ht: [63, 69], wt: [100, 195], avatar: `story/tyrese.webp?v=${V}`, head: `story/tyrese-head.webp?v=${V}`,
      blurb: "Small, quiet and fast. His dad Kenny wore 25 for Pohama. Elite speed, acceleration and elusiveness. Not much power yet.",
      look: { skin: 2, top: 0, eyes: 0, brows: 0, mouth: 3, beard: 0, glasses: 0, outfit: 4 } },
    { key: "thomas", name: "Thomas Robinson", pos: "QB", arch: "fg", num: "6", label: "Strong-arm field general", behind: 7,
      ht: [69, 76], wt: [130, 225], avatar: `story/thomas.webp?v=${V}`, head: `story/thomas-head.webp?v=${V}`,
      blurb: "Tall, skinny and calm. Reads defenses like he reads books. Elite arm and football IQ. Doesn't run much.",
      look: { skin: 0, top: 8, eyes: 0, brows: 0, mouth: 0, beard: 0, glasses: 1, outfit: 4 } },
  ];
  const who = (me) => PLAYERS.find((P) => P.key === (me && me.who)) || PLAYERS[0];
  // they grow up: freshman to senior in high school, then filling out in college
  function size(me, C) {
    const P = who(me), hs = C.hs && ["hs", "hsoff", "hsdone"].includes(C.phase);
    const step = hs ? (C.hs.yr || 1) - 1 : 3 + Math.min(4, (me.yr || 1));      // 0-3 in high school, 4-7 in college
    const f = Math.min(1, step / 6);
    const ht = Math.round(P.ht[0] + (P.ht[1] - P.ht[0]) * Math.min(1, step / 4)), wt = Math.round(P.wt[0] + (P.wt[1] - P.wt[0]) * f);
    return `${Math.floor(ht / 12)}'${ht % 12}", ${wt} lbs`;
  }
  function switcher(C, other) {
    const me = C.me, o = other.me, P = who(me), Q = who(o);
    return `<div class="st-switch" role="group" aria-label="Who you're playing as">
      <span class="on"><img src="${P.head}" alt="" width="28" height="28">${esc(P.name.split(" ")[0])} <b>${me.rating}</b></span>
      <button data-act="swap"><img src="${Q.head}" alt="" width="28" height="28">${esc(Q.name.split(" ")[0])} <b>${o.rating}</b>${o.sp ? `<i>⭐${o.sp}</i>` : ""}</button></div>`;
  }

  window.BHG_STORY = {
    name: "Tyrese Omah", num: "25", school: "Pohama High", town: "Pohama", state: "", coach: "Coach Robinson",
    avatar: PLAYERS[0].avatar, head: PLAYERS[0].head, look: PLAYERS[0].look,
    players: PLAYERS, who, size, switcher,
    chapters: CHAPTERS, play, menu, strip,
  };
})();
