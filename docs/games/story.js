/*
  Story Mode: Tyrese Omah's story. This file holds the story (chapters, pictures, captions) and the chapter player.
  The football itself runs on College Career (college.js), which reads window.BHG_STORY and switches into Story Mode.
  Pictures: games/story/ch1/01.webp … 21.webp, in caption order. Captions are the author's words, as written.
*/
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const V = "25";

  // ---------- the story ----------
  // each slide: [caption, effect]. effect: "" (slow drift), "hold" (no caption, linger), "cut" (hard cut, flash and shake)
  const CHAPTERS = [
    {
      n: 1, title: "Tyrese Omah", dir: "story/ch1/",
      slides: [
        // Chapter 1 is told by Dale (first person)
        ["It’s 9:47 PM on a Thursday. I just finished cleaning the benches after practice. I could see Tyrese and his mom walking home from the grocery store."],
        ["Tyrese was tired from a long day of football practice. He told me his coach had him do a snake at the end of practice."],
        ["Tyrese offered to hold more groceries for his mom, but she assured him that they would be home soon."],
        ["Pohama High School named their football field after me. I didn’t ever really want to be the name of the field."],
        ["I coached Tyrese’s father, Kenny. He had offers from D1 schools and was named All-State in his junior year."],
        ["Kenny was the starting running back for our team’s back-to-back championship run."],
        ["In his senior year, he was diagnosed with ARVC, which forced him to quit football. He suddenly passed away from a heart attack at just 20 years old. Tyrese was 8 months old."],
        ["Tyrese’s mother worked 2 jobs to support Tyrese. He told me when his mother was working, he stayed at school or at the local daycare."],
        ["He didn’t like the daycare because it wasn’t really a daycare. It was just an old lady’s house with 10 cats that, in his words, smelled like butt."],
        ["He was nervous about his 5th grade math test the next day. His mom told him if he failed it, they wouldn’t have their regular Friday movie night."],
        ["I haven’t seen his mother in a long time. She took a glance at me but quickly looked away. I think I reminded her of Kenny. Tyrese looked to the right and saw me. He always had something about him. I could see it in his eyes."],
        ["It was a man in all black, covered with a black hood. He had his right hand in his jacket pocket and his legs were shaking."],
        ["“GIMME YOUR PURSE!” the man shouted."],
        ["", "hold"],
        ["Tyrese stood there frozen and looked at his mom."],
        ["His mom had no expression. She looked at Tyrese and put the grocery bags down."],
        ["As she was about to hand him the purse, she reached for something in her purse..."],
        ["BANG!", "cut"],
        ["The man grabbed the purse and ran."],
        ["Tyrese was looking at his mom lying on the ground in the spotlight of the streetlamp."],
        ["It all happened in seconds."],
        // three years later: Tyrese tells it himself, the words are drawn on the pictures
        ["3 YEARS LATER", "card"],
        ["We just finished the Doomsday Heist.", "art"],
        ["Dale told me to go do the dishes for some reason, even though I did them this morning.", "art"],
        ["He had me do dishes this morning, take the trash out, run 2 laps around the field at practice, clean my room, and now do more dishes.", "art"],
        ["He is a lot harder on me than he is with Thomas. He says because Thomas is QB, he needs “more peace.” Are we playing good cop, bad cop?", "art"],
        ["Thomas does have peace though. He didn't talk once during the Heist.", "art"],
        ["I have to buy new cleats before the game next week. Mine literally exploded for some reason. School starts tomorrow, so Dale's making us both go to bed by 9:30.", "art"],
      ],
    },
    {
      // Chapter 2: the freshman state championship, at halftime. Plays right before that game. Pictures 1-4 are in; the rest are text until their pictures come.
      n: 2, title: "Kick It to 25", dir: "story/ch2/",
      slides: [
        // third person; the 14-years-earlier flashback sits between the walk-out and the kickoff
        ["Thomas and Tyrese were bored sitting on the sideline in the championship game.", "", "01"],
        ["Sitting out most of the season was tough. They both put in the work in practices and coach noticed.", "", "02"],
        ["After Socia County scored to make it 28-6 before halftime, coach thought he should make a change.", "", "03"],
        ["Their starting QB threw his third interception on the last play of the half, and the other one was injured.", "", "04"],
        ["", "", "04.1"],
        ["Before they walked out on the field, coach told Thomas he was going to start the opening drive and told Tyrese he was going to return the kickoff.", "", "05"],
        ["", "", "05.1"],
        ["When Tyrese stepped out onto the field, Socia County’s kids were a lot bigger than he imagined.", "", "06"],
        ["One of their players is a top 50 safety in the country and he looked like a linebacker on the field.", "", "06"],
        ["", "", "07.1"],
        ["Tyrese put his head down and looked at his number 25.", "", "08"],
        ["When he searched the crowd, a tear dropped from his eye. He wished his parents were there.", "", "09"],
        ["Coach saw Tyrese was surprisingly upright and had his head down looking at his number. Not stiff nor bent.", "", "10"],
        ["Coach could see it in his eyes. Just like when Kenny was on the field, but this time was different.", "", "11"],
        ["14 YEARS EARLIER", "card"],
        ["“TOUCHDOWN FOLES!”", "text"],
        ["“AHHHH!” Dale yelled quietly as the phone rang. “All he needed to do was look. That’s all he needed to do.”", "text"],
        ["Melissa picked up the phone. “It’s for you, honey,” she said.", "text"],
        ["“Hello, this is Dale.”", "text"],
        ["“Mr. Robinson?” she said.", "text"],
        ["“Yes? Who is this?”", "text"],
        ["“This is Sandra. You coached Kenny Omah,” she spoke.", "text"],
        ["“Yes, of course. Kenny. Is everything okay?” he asked.", "text"],
        ["It was silent for what seemed like a while.", "text"],
        ["“He’s gone.”", "text"],
        ["DING DING DING.", "text"],
        ["“Kenny? He’s gone?!”", "text"],
        ["DING DING DING.", "text"],
        ["“Melissa, can you get the door?” “Sandra, what happened?”", "text"],
        ["As Melissa answered the door, the cold breeze came into the house with no one there.", "text"],
        ["As she got ready to close the door, she looked down and saw a baby seat sitting at the doorstep.", "text"],
        ["“DALE! DALE!”", "text"],
        ["Dale ran to the door and saw a baby, nearly 4 months old, sitting at his doorstep.", "text"],
        ["“KICK IT TO 25! KICK IT TO 25!”", "text"],
        ["The kicker stood up, poised. The whistle blew and the ball sailed in the air.", "text"],
        ["Tyrese caught it. He ran to the 20 running behind two blockers.", "text"],
        ["5 defenders were coming straight towards him. With 2 blocked.", "text"],
        ["Tyrese spun one and got the other two defenders dancing to the ground.", "text"],
        ["Before they knew it, Tyrese was at the 50, the 40, the 30, 20, 10…", "text"],
      ],
    },
    {
      // Chapter 3: the summer after junior year. Text only until the pictures come in (fx "text": words on a dark screen).
      n: 3, title: "The Knock", dir: "story/ch3/",
      slides: [
        ["Virginia Tech Football scouts went to go watch Tyrese Omah play at Pohama HS championship after seeing his stellar speed on film.", "text"],
        ["When they watched him play, Tyrese Omah didn’t just blow them away, but so did Thomas Robinson.", "text"],
        ["Dale got a knock on the door in the summer after the kids’ junior year.", "text"],
        ["It was very sunny and hot day with the sun melting Tyrese as he mowed the backyard.", "text"],
        ["Thomas was helping Dale fix the table legs that broke the night before.", "text"],
        ["“I’ll get it…” said Dale, “Tyrese probably locked himself out again.”", "text"],
        ["When Dale answered the door, there stood the Head Coach of Virginia Tech Football.", "text"],
        ["Tyrese and Thomas were very well known in the area, but they were still 3-star recruits.", "text"],
        ["“Is this the house of Head Coach Dale Robinson?”, said Coach Janklin.", "text"],
        ["“How you know?”, said Dale.", "text"],
        ["“This is Coach Janklin of Vir…”", "text"],
        ["“I know damn well who you are coach.” Dale interrupted.", "text"],
        ["“Sorry for the surprise show, but I would like to invite Tyrese and Thomas to try out for the Virginia Tech football team after their senior year of school of course.”", "text"],
        ["“I will also be hosting a workout this weekend. I will leave my card with you.”", "text"],
        ["Coach Janklin hands Dale his card and details for both Tyrese and Thomas.", "text"],
        ["Coach Janklin leaves.", "text"],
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
      <div class="st-bar"><button class="st-back" type="button" aria-label="Previous picture">‹</button><span class="st-prog">${ch.slides.map((s, k) => `<i data-go="${k}" title="Go to ${k + 1}"></i>`).join("")}</span><button class="st-skip" type="button">Skip ›</button></div>
      <div class="st-cap" aria-live="polite"></div><p class="st-hint">Tap or swipe · tap the left side to go back</p>`;
    document.body.appendChild(el);
    document.body.classList.add("st-open");
    P = { ch, el, i: -1, typing: null, done, t0: 0 };
    // preload the first pictures
    ch.slides.slice(0, 3).forEach((s, i) => { if (!["card", "text"].includes(s[1])) { const im = new Image(); im.src = src(ch, i); } });
    title();
    el.addEventListener("click", (e) => {
      if (e.target.closest(".st-skip")) return finish();
      if (e.target.closest(".st-back")) return back();
      const d = e.target.closest("[data-go]");
      if (d) return jump(+d.dataset.go);
      if (P && P.swiped) { P.swiped = false; return; }
      if (e.clientX < innerWidth * 0.28 && !e.target.closest(".st-bar")) return back();   // left side of the screen: back
      next();
    });
    // swipe: left for the next picture, right to go back
    let sx = 0, sy = 0;
    el.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { P.swiped = true; setTimeout(() => P && (P.swiped = false), 400); if (dx < 0) next(true); else back(); }
    }, { passive: true });
    el.querySelector(".st-skip").addEventListener("click", finish);
    document.addEventListener("keydown", key);
  }
  // picture number for slide i: text cards (fx "card") have no picture, so they don't count
  // Pictures are numbered in order (01, 02...). A "between" picture like 4.1 or 5.2 names its own file as a third item,
  // ["", "", "04.1"], shows with no caption, and doesn't shift the numbers of the pictures after it.
  const picNo = (ch, i) => ch.slides.slice(0, i + 1).filter((s) => s[1] !== "card" && s[1] !== "text" && !s[2]).length;
  const src = (ch, i) => `${ch.dir}${ch.slides[i][2] || String(picNo(ch, i)).padStart(2, "0")}.webp?v=${V}`;
  function key(e) {
    if (!P) return;
    if (e.key === "Escape") finish();
    else if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
  }
  function title() {
    const { ch, el } = P;
    P.state = "title";
    el.querySelector(".st-stage").innerHTML = `<div class="st-title"><span>CHAPTER ${ch.n}</span><b>${esc(ch.title)}</b></div>`;
    el.querySelector(".st-cap").innerHTML = "";
    P.t0 = Date.now();
  }
  function back() {
    if (!P) return;
    if (P.typing) { clearInterval(P.typing); P.typing = null; }
    if (P.state === "end") return show(P.ch.slides.length - 1, true);
    if (P.i > 0) show(P.i - 1, true);
    else if (P.i === 0) { P.i = -1; title(); }
  }
  function jump(k) { if (!P) return; if (P.typing) { clearInterval(P.typing); P.typing = null; } show(k, true); }
  function next(force) {
    if (!P) return;
    if (P.typing) { clearInterval(P.typing); P.typing = null; P.capEl.textContent = P.full; return; }   // finish the line first
    if (P.state === "end") return finish();
    if (!force && Date.now() - P.t0 < 350) return;               // no double taps through a picture
    if (P.i + 1 >= P.ch.slides.length) return endCard();
    show(P.i + 1);
  }
  function show(i, again) {
    const { ch, el } = P, [cap, fx] = ch.slides[i];
    P.i = i; P.state = "slide"; P.t0 = Date.now();
    const stage = el.querySelector(".st-stage");
    el.querySelectorAll(".st-prog i").forEach((d, k) => d.classList.toggle("on", k <= i));
    el.classList.remove("art");
    if (fx === "text") {                                          // no picture yet: the words fill the screen
      stage.innerHTML = `<div class="st-words"><span>CHAPTER ${ch.n}</span><p></p></div>`;
      const cb = el.querySelector(".st-cap"); cb.innerHTML = ""; cb.classList.add("empty");
      type(stage.querySelector(".st-words p"), cap, again);
      return;
    }
    if (fx === "card") {                                          // a transition card: words on black, no picture
      stage.innerHTML = `<div class="st-title st-trans"><b>${esc(cap)}</b></div>`;
      el.querySelector(".st-cap").innerHTML = ""; el.querySelector(".st-cap").classList.add("empty");
      P.t0 = Date.now() + 500;
      return;
    }
    const olds = [...stage.querySelectorAll(".st-img:not(.out):not(.comic-out)")], old = olds[olds.length - 1] || null;
    olds.slice(0, -1).forEach((o) => o.remove());                // fast taps: only the last picture fades out, older ones go now
    const img = document.createElement("div");
    img.className = `st-img ${fx === "cut" ? "cut" : fx === "art" ? `comic ${i % 2 ? "cb" : "ca"}` : i % 2 ? "kb-b" : "kb-a"}`;
    img.innerHTML = `<img class="st-bg" src="${src(ch, i)}" alt="" aria-hidden="true"><img class="st-fg" src="${src(ch, i)}" alt="" decoding="async">`;
    if (stage.querySelector(".st-trans")) stage.innerHTML = "";
    if (fx === "cut" && !again) { stage.innerHTML = ""; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); stage.appendChild(img); buzz(); }
    else if (fx === "art") {                                       // comic panels: slam in, the old panel slides away, then hold still
      stage.querySelector(".st-title") && stage.querySelector(".st-title").remove();
      if (old) { old.classList.add(old.classList.contains("comic") ? "comic-out" : "out"); setTimeout(() => old.remove(), 450); }
      stage.appendChild(img); if (!again) buzz("LIGHT");
    }
    else { stage.querySelector(".st-title") && stage.querySelector(".st-title").remove(); stage.appendChild(img); if (old) { old.classList.add("out"); setTimeout(() => old.remove(), 900); } }
    if (ch.slides[i + 1] && !["card", "text"].includes(ch.slides[i + 1][1])) { const pre = new Image(); pre.src = src(ch, i + 1); }
    el.querySelectorAll(".st-prog i").forEach((d, k) => d.classList.toggle("on", k <= i));
    const capBox = el.querySelector(".st-cap");
    capBox.classList.toggle("empty", !cap);
    el.classList.toggle("art", fx === "art");
    if (fx === "art" && !again) P.t0 = Date.now() + 900;                    // words on the picture: a moment to read before a tap moves on
    capBox.classList.toggle("big", fx === "cut" || /^“/.test(cap));
    capBox.innerHTML = cap ? `<p></p>` : "";
    if (cap) type(capBox.querySelector("p"), cap, fx === "cut" || again);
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
  function buzz(s) { try { const C = window.Capacitor && Capacitor.Plugins; C && C.Haptics && C.Haptics.impact({ style: s || "HEAVY" }); } catch (e) { /* ignore */ } }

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
      <ol class="st-chs">${CHAPTERS.filter((c) => c.n === 1 || (live && live.story && live.story["s" + c.n])).map((c) => `<li><button class="st-ch" data-act="chapter" data-ch="${c.n}">${c.n === 1 ? `<img src="${c.dir}01.webp?v=${V}" alt="" width="160" height="90" loading="lazy">` : `<span class="st-chtxt">${c.n}</span>`}<span><small>CHAPTER ${c.n}</small><b>${esc(c.title)}</b></span><i>▶</i></button></li>`).join("")}
        <li class="st-soon"><span><small>CHAPTER 4</small><b>Coming soon</b></span></li></ol>
      <p class="in-note">Your story saves on this device. Story Mode doesn't touch your College Career saves.</p>
      <a class="cr-link cc-back" href="career.html">← All career modes</a></div>`;
  }
  function strip(C) {                                         // the latest chapter this story has reached
    const got = CHAPTERS.filter((c) => c.n === 1 || (C && C.story && C.story["s" + c.n])), c = got[got.length - 1];
    return `<div class="st-strip"><img src="story/ch1/04.webp?v=${V}" alt="" width="1600" height="941" loading="lazy">
      <div><small>CHAPTER ${c.n}</small><b>${esc(c.title)}</b></div><button class="st-replay" data-act="chapter" data-ch="${c.n}">▶ Replay</button></div>`;
  }

  // ---------- the two boys ----------
  // behind: how far under a normal 3-star freshman each one starts. ht/wt: [freshman, pro] in inches and pounds.
  const PLAYERS = [
    { key: "tyrese", name: "Tyrese Omah", pos: "RB", arch: "elusive", num: "25", label: "Elusive back", behind: 10,
      ht: [63, 69], wt: [100, 195], avatar: `story/tyrese.webp?v=${V}`, head: `story/tyrese-head.webp?v=${V}`,
      avatar2: `story/tyrese2.webp?v=${V}`, head2: `story/tyrese2-head.webp?v=${V}`,   // his look from freshman season on (Pohama jersey)
      blurb: "Small, quiet and fast. His dad Kenny wore 25 for Pohama. Elite speed, acceleration and elusiveness. Not much power yet.",
      look: { skin: 2, top: 0, eyes: 0, brows: 0, mouth: 3, beard: 0, glasses: 0, outfit: 4 } },
    { key: "thomas", name: "Thomas Robinson", pos: "QB", arch: "fg", num: "6", label: "Strong-arm field general", behind: 7,
      ht: [71, 76], wt: [130, 225], avatar: `story/thomas.webp?v=${V}`, head: `story/thomas-head.webp?v=${V}`,
      avatar2: `story/thomas2.webp?v=${V}`, head2: `story/thomas2-head.webp?v=${V}`,
      blurb: "Tall, skinny and calm. Reads defenses like he reads books. Elite arm and football IQ. Doesn't run much.",
      look: { skin: 0, top: 8, eyes: 0, brows: 0, mouth: 0, beard: 0, glasses: 1, outfit: 4 } },
  ];
  const who = (me) => PLAYERS.find((P) => P.key === (me && me.who)) || PLAYERS[0];
  // the pictures for one boy's save: the Pohama jersey look from the start of freshman season
  const art = (X) => { const P = who(X && X.me); return { avatar: P.avatar2, head: P.head2 }; };
  // they grow up: freshman to senior in high school, then filling out in college
  function size(me, C) {
    const P = who(me), hs = C.hs && ["hs", "hsoff", "hsdone"].includes(C.phase);
    const step = hs ? (C.hs.yr || 1) - 1 : 3 + Math.min(4, (me.yr || 1));      // 0-3 in high school, 4-7 in college
    const f = Math.min(1, step / 6);
    const ht = Math.round(P.ht[0] + (P.ht[1] - P.ht[0]) * Math.min(1, step / 4)), wt = Math.round(P.wt[0] + (P.wt[1] - P.wt[0]) * f);
    return `${Math.floor(ht / 12)}'${ht % 12}", ${wt} lbs`;
  }
  function switcher(C, other) {
    const me = C.me, o = other.me, P = Object.assign({}, who(me), art(C)), Q = Object.assign({}, who(o), art(other));
    return `<div class="st-switch" role="group" aria-label="Who you're playing as">
      <span class="on"><img src="${P.head}" alt="" width="28" height="28">${esc(P.name.split(" ")[0])} <b>${me.rating}</b></span>
      <button data-act="swap"><img src="${Q.head}" alt="" width="28" height="28">${esc(Q.name.split(" ")[0])} <b>${o.rating}</b>${o.sp ? `<i>⭐${o.sp}</i>` : ""}</button></div>`;
  }

  // ---------- coming soon: the page shows a teaser. Add ?preview to the address to play it anyway. ----------
  const SOON = false;   // Story Mode is live (set back to !/[?&]preview\b/.test(location.search) to show the teaser again)
  function teaser() {
    return `<div class="st-menu st-teaser">
      <div class="st-hero"><img src="story/ch1/21.webp?v=${V}" alt="Coach Robinson standing alone at the 50-yard line at night, looking toward the street" width="1600" height="901">
        <div class="st-herotxt"><span>STORY MODE · COMING SOON</span><b>Tyrese Omah</b><em>Two boys. One coach. One house on Dale Robinson Field.</em></div></div>
      <div class="st-duo">${PLAYERS.map((P) => `<div><img src="${P.avatar}" alt="" width="124" height="200"><b>${esc(P.name)}</b><span>#${P.num} · ${P.pos}</span></div>`).join("")}</div>
      <p class="st-soontxt">Play as Tyrese and Thomas from freshman year at Pohama High to college and the NFL. The story is still being written. Check back soon.</p>
      <a class="fh-go cr-menub st-go" href="career.html">Play Career mode for now →</a></div>`;
  }

  window.BHG_STORY = {
    soon: SOON, teaser, art,
    name: "Tyrese Omah", num: "25", school: "Pohama High", town: "Pohama", state: "", coach: "Coach Robinson",
    avatar: PLAYERS[0].avatar, head: PLAYERS[0].head, look: PLAYERS[0].look,
    players: PLAYERS, who, size, switcher, has: (n) => CHAPTERS.some((c) => c.n === n),
    chapters: CHAPTERS, play, menu, strip,
  };
})();
