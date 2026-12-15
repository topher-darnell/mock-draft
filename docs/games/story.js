/*
  Story Mode: Tyrese Omah's story. This file holds the story (chapters, pictures, captions) and the chapter player.
  The football itself runs on College Career (college.js), which reads window.BHG_STORY and switches into Story Mode.
  Pictures: games/story/ch1/01.webp … 21.webp, in caption order. Captions are the author's words, as written.
*/
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const V = "40";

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
        ["Before they walked out on the field, coach told Thomas he was going to start the opening drive and told Tyrese he was going to return the kickoff.", "art", "05"],
        ["", "", "05.1"],
        ["When Tyrese stepped out onto the field, Socia County’s kids were a lot bigger than he imagined.", "", "06"],
        ["One of their players is a top 50 safety in the country and he looked like a linebacker on the field.", "", "06"],
        ["", "", "07.1"],
        ["Tyrese put his head down and looked at his number 25.", "", "08"],
        ["When he searched the crowd, a tear dropped from his eye. He wished his parents were there.", "", "09"],
        ["Coach saw Tyrese was surprisingly upright and had his head down looking at his number. Not stiff nor bent.", "", "10"],
        ["Coach could see it in his eyes. Just like when Kenny was on the field, but this time was different.", "", "11"],
        ["14 YEARS EARLIER", "card"],
        // the dialogue is drawn in speech bubbles, so these pictures carry no caption under them
        ["", "art", "12"],
        ["", "art", "12.1"],
        ["", "art", "13"],
        ["", "art", "14"],
        ["", "art", "15-17"],
        ["", "art", "18-19"],
        ["", "art", "20-22"],
        ["", "art", "23"],
        ["", "art", "24"],
        ["", "art", "25"],
        ["The kicker stood up, poised. The whistle blew and the ball sailed in the air.", "", "26"],
        ["Tyrese caught it. He ran to the 20 running behind two blockers.", "", "27"],
        ["5 defenders were coming straight towards him. With 2 blocked.", "", "28"],
        ["Tyrese spun one and got the other two defenders dancing to the ground.", "", "29"],
        ["Before they knew it, Tyrese was at the 50, the 40, the 30, 20, 10…", "", "30"],
      ],
    },
    {
      // Chapter 3: the summer after junior year. Text only until the pictures come in (fx "text": words on a dark screen).
      n: 3, title: "The Knock", dir: "story/ch3/",
      slides: [
        // pictures with speech bubbles or drawn captions carry no caption under them ("art")
        ["Virginia Tech Football scouts went to go watch Tyrese Omah play at Pohama HS championship after seeing his stellar speed on film.", "", "01"],
        ["When they watched him play, Tyrese Omah didn’t just blow them away, but so did Thomas Robinson.", "", "02"],
        ["Dale got a knock on the door in the summer after the kids’ junior year.", "", "03-05"],
        ["It was very sunny and hot day with the sun melting Tyrese as he mowed the backyard.", "", "03-05"],
        ["Thomas was helping Dale fix the table legs that broke the night before.", "", "03-05"],
        ["", "art", "06"],
        ["", "art", "07"],
        ["", "art", "08"],
        ["", "art", "09-10"],
        ["", "art", "11-12"],
        ["", "art", "13"],
        ["", "art", "14"],
      ],
    },
  ];

  // ---------- the movie: sound cues per scene ----------
  // Each cue is matched to a slide by its picture file (third item) or the start of its caption.
  // m = music (keeps playing until another m; "" = silence), a = ambience (same), s = sound effect(s) ("name@seconds" delays it),
  // d = how long the picture stays up (seconds) when the movie plays by itself, cut = stop the music at once.
  const CUES = {
    1: [["It’s 9:47 PM", { m: "night", a: "street" }], ["It was a man in all black", { m: "dread" }], ["“GIMME YOUR PURSE!”", { s: "hit" }],
      ["BANG!", { m: "", a: "", s: "gunshot", cut: 1 }], ["The man grabbed the purse", { m: "grief", a: "street" }],
      ["3 YEARS LATER", { m: "home", a: "", s: "whoosh" }]],
    2: [["01", { m: "snowgame", a: "stadium" }], ["05", { s: "hit" }],
      ["14 YEARS EARLIER", { m: "flashback", a: "", s: "whoosh" }], ["12", { s: "tvcheer@0.2", d: 4 }], ["12.1", { d: 5.2 }], ["13", { s: "ring@0.3", d: 5 }],
      ["14", { d: 4 }], ["15-17", { d: 6.5 }], ["18-19", { d: 6 }], ["20-22", { m: "", s: "doorbell@1.8", d: 5.5 }],
      ["23", { d: 3.4 }], ["24", { s: "baby@0.3", d: 4.8 }], ["25", { m: "kickoff", a: "stadium", d: 3.6 }], ["26", { s: ["whistle", "kick@1.4"] }],
      ["30", { s: "cheer@0.4" }]],
    3: [["01", { m: "snowgame", a: "stadium" }], ["03-05", { m: "summer", a: "", s: "knock@0.7" }], ["07", { s: "hit" }],
      ["08", { stats: 1, d: 6 }], ["09-10", { d: 5 }], ["11-12", { d: 5 }], ["13", { d: 6.5 }], ["14", { d: 5.5 }]],
  };
  CHAPTERS.forEach((ch) => (CUES[ch.n] || []).forEach(([k, cue]) => {
    const s = ch.slides.find((x) => x[2] === k) || ch.slides.find((x) => !x[2] && x[0] && x[0].startsWith(k));   // a picture file first, then a caption
    if (s) { while (s.length < 3) s.push(""); s[3] = cue; }
  }));
  const cueOf = (ch, i) => (ch.slides[i] && ch.slides[i][3]) || {};
  function sceneAt(ch, i, key) {                                   // the music or ambience that should be playing at slide i
    for (let k = i; k >= 0; k--) { const c = cueOf(ch, k); if (key in c) return c[key]; }
    return "";
  }
  const VOL = { m: 0.55, a: 0.35, s: 0.95, b: 0.4 };
  const SND = {
    ctx: null, out: null, buf: {}, wait: {}, slot: { m: null, a: null, b: null }, fx: [], muted: false,
    init() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination);
        try { this.muted = localStorage.getItem("bhg-story-mute") === "1"; } catch (e) { /* ignore */ }
        this.out.gain.value = this.muted ? 0 : 1;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    },
    load(n) {
      if (!this.ctx || !n) return Promise.resolve(null);
      if (this.buf[n]) return Promise.resolve(this.buf[n]);
      return this.wait[n] || (this.wait[n] = fetch(`story/sound/${n}.mp3?v=${V}`).then((r) => r.arrayBuffer())
        .then((a) => new Promise((ok, no) => this.ctx.decodeAudioData(a, ok, no))).then((b) => (this.buf[n] = b)).catch(() => { delete this.wait[n]; return null; }));
    },
    scene(key, name, fast) {                                       // key "m" (music) or "a" (ambience); crossfades to name
      if (!this.ctx) return;
      const cur = this.slot[key];
      if ((cur ? cur.name : "") === (name || "")) return;
      if (cur) this.fade(cur, fast ? 0.06 : 1.4);
      this.slot[key] = null;
      if (!name) return;
      const e = { name }; this.slot[key] = e;
      this.load(name).then((b) => {
        if (!b || this.slot[key] !== e) return;
        const t = this.ctx.currentTime, g = this.ctx.createGain(), src = this.ctx.createBufferSource();
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL[key], t + 1.6);
        src.buffer = b; src.loop = true; src.connect(g); g.connect(this.out); src.start();
        e.src = src; e.g = g;
      });
    },
    fade(e, sec) {
      if (!e.g) return;
      const t = this.ctx.currentTime;
      e.g.gain.cancelScheduledValues(t); e.g.gain.setValueAtTime(e.g.gain.value, t); e.g.gain.linearRampToValueAtTime(0, t + sec);
      try { e.src.stop(t + sec + 0.05); } catch (x) { /* ignore */ }
    },
    hit(list) {                                                    // one-shot sound effects
      if (!this.ctx || !list) return;
      [].concat(list).forEach((spec) => {
        const [n, at] = spec.split("@"), when = this.ctx.currentTime + (+at || 0);
        this.load(n).then((b) => {
          if (!b || !P) return;
          const g = this.ctx.createGain(), src = this.ctx.createBufferSource();
          g.gain.value = VOL.s; src.buffer = b; src.connect(g); g.connect(this.out);
          src.start(Math.max(when, this.ctx.currentTime));
          const f = { src, g }; this.fx.push(f); src.onended = () => { this.fx = this.fx.filter((x) => x !== f); };
        });
      });
    },
    hush() { this.fx.forEach((f) => this.fade(f, 0.15)); this.fx = []; },
    stop(sec) { ["m", "a"].forEach((k) => { if (this.slot[k]) this.fade(this.slot[k], sec || 0.8); this.slot[k] = null; }); this.hush(); },
    mute(on) {
      this.muted = on;
      try { localStorage.setItem("bhg-story-mute", on ? "1" : "0"); } catch (e) { /* ignore */ }
      if (this.out) { const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(on ? 0 : 1, t, 0.05); }
    },
  };
  function sound(i, again) {                                       // bring the sound in line with slide i
    const ch = P.ch, c = cueOf(ch, i);
    SND.scene("m", sceneAt(ch, i, "m"), c.cut);
    SND.scene("a", sceneAt(ch, i, "a"), c.cut);
    if (!again && c.s) SND.hit(c.s);
  }
  // how long a slide stays up when the movie plays by itself
  function hold(i) {
    const [cap, fx] = P.ch.slides[i], c = cueOf(P.ch, i), n = (cap || "").length;
    if (c.d) return c.d * 1000;
    if (fx === "card") return 3200;
    if (fx === "text") return 1700 + n * 45;
    if (fx === "cut") return 2600;
    if (!cap) return 3600;
    if (fx === "art") return 2600 + n * 45;
    return Math.max(3600, 1900 + n * 42);
  }
  function roll(ms) {                                              // schedule the next slide
    if (!P) return;
    clearTimeout(P.timer);
    if (P.paused) return;
    P.timer = setTimeout(() => {
      if (!P || P.paused) return;
      if (P.typing) { clearInterval(P.typing); P.typing = null; if (P.capEl) P.capEl.textContent = P.full; }
      if (P.state === "title") show(0);
      else if (P.i + 1 >= P.ch.slides.length) endCard();
      else show(P.i + 1);
    }, ms);
  }
  function pause(on) {
    if (!P) return;
    P.paused = on;
    P.el.classList.toggle("paused", on);
    const b = P.el.querySelector(".st-pp");
    b.innerHTML = on ? ICON.play : ICON.pause; b.setAttribute("aria-label", on ? "Play" : "Pause");
    if (SND.ctx) { if (on) SND.ctx.suspend().catch(() => {}); else SND.ctx.resume().catch(() => {}); }
    if (on) clearTimeout(P.timer);
    else if (P.state === "title") roll(1500);
    else if (P.state === "slide") roll(Math.max(1200, hold(P.i) - (Date.now() - P.t0)));
  }
  const ICON = {
    pause: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    on: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };
  document.addEventListener("visibilitychange", () => {
    if (P) { if (document.hidden && !P.paused) pause(true); return; }
    if (SND.ctx && BG.want) { if (document.hidden) SND.ctx.suspend().catch(() => {}); else SND.ctx.resume().catch(() => {}); }
  });

  // ---------- music on the career screens between chapters (College Career calls bgm() each time it draws) ----------
  const BG = { want: "", btn: null };
  function bgm(name) {
    BG.want = name || "";
    if (!BG.btn && BG.want) {
      BG.btn = document.createElement("button");
      BG.btn.type = "button"; BG.btn.className = "st-music";
      BG.btn.addEventListener("click", (e) => { e.stopPropagation(); SND.init(); SND.mute(!SND.muted); musicIcon(); });
      document.body.appendChild(BG.btn);
    }
    if (BG.btn) { BG.btn.hidden = !BG.want; musicIcon(); }
    SND.init();
    if (!P) SND.scene("b", BG.want);
  }
  function musicIcon() { if (BG.btn) { BG.btn.innerHTML = SND.muted ? ICON.off : ICON.on; BG.btn.setAttribute("aria-label", SND.muted ? "Turn music on" : "Turn music off"); } }
  ["click", "touchend"].forEach((ev) => document.addEventListener(ev, () => { if (BG.want && SND.ctx && SND.ctx.state === "suspended" && !document.hidden) SND.ctx.resume().catch(() => {}); }, { capture: true, passive: true }));

  // Chapter 3, picture 8: write each boy's real junior-year numbers into the empty stat boxes of the picture
  function statCard(img, st) {
    const fg = img.querySelector(".st-fg"), bg = img.querySelector(".st-bg"), pic = new Image();
    pic.onload = () => {
      const W = pic.naturalWidth, H = pic.naturalHeight, cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const g = cv.getContext("2d");
      g.drawImage(pic, 0, 0);
      const n = (v) => Math.round(v || 0).toLocaleString("en-US");
      const boxes = [
        [0.067, 0.448, st.tyrese && [[n(st.tyrese.ry), "RUSH YDS"], [n(st.tyrese.rtd), "TD"], [st.tyrese.car ? (st.tyrese.ry / st.tyrese.car).toFixed(1) : "0.0", "YDS/CARRY"]]],
        [0.506, 0.887, st.thomas && [[n(st.thomas.py), "PASS YDS"], [n(st.thomas.ptd), "TD"], [st.thomas.att ? Math.round(st.thomas.cmp / st.thomas.att * 100) + "%" : "0%", "COMPLETION"]]],
      ];
      for (const [x0, x1, cells] of boxes) {
        if (!cells) continue;
        const w = (x1 - x0) * W / 3;
        cells.forEach(([v, lab], k) => {
          const cx = x0 * W + w * (k + 0.5);
          g.textAlign = "center"; g.fillStyle = "#fff";
          g.font = `italic 800 ${Math.round(H * 0.075)}px Inter, "Arial Narrow", Arial, sans-serif`;
          g.fillText(v, cx, H * 0.81, w * 0.92);
          g.fillStyle = "#F28A2E";
          g.font = `italic 800 ${Math.round(H * 0.026)}px Inter, Arial, sans-serif`;
          g.fillText(lab, cx, H * 0.865, w * 0.92);
          if (k) { g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x0 * W + w * k - 1, H * 0.74, 2, H * 0.14); }
        });
      }
      const url = cv.toDataURL("image/jpeg", 0.9);
      fg.src = url; if (bg) bg.src = url;
    };
    pic.src = fg.src;
  }

  // ---------- the chapter player ----------
  let P = null;
  function play(n, done, info) {
    const ch = CHAPTERS.find((c) => c.n === n) || CHAPTERS[0];
    close();
    const el = document.createElement("div");
    el.className = "st-player";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `Chapter ${ch.n}: ${ch.title}`);
    el.innerHTML = `<div class="st-stage"></div>
      <div class="st-bar"><button class="st-back" type="button" aria-label="Previous picture">‹</button><span class="st-prog">${ch.slides.map((s, k) => `<i data-go="${k}" title="Go to ${k + 1}"></i>`).join("")}</span><button class="st-pp" type="button" aria-label="Pause">${ICON.pause}</button><button class="st-snd" type="button" aria-label="Sound">${SND.muted ? ICON.off : ICON.on}</button><button class="st-skip" type="button">Skip ›</button></div>
      <div class="st-cap" aria-live="polite"></div><p class="st-hint">Plays by itself · tap to skip ahead · tap the left side to go back</p>`;
    document.body.appendChild(el);
    document.body.classList.add("st-open");
    P = { ch, el, i: -1, typing: null, done, t0: 0, timer: 0, paused: false, info: info || {} };
    SND.init();
    SND.scene("b", "");                                          // the career music steps aside for the movie
    el.querySelector(".st-snd").innerHTML = SND.muted ? ICON.off : ICON.on;
    [...new Set(ch.slides.flatMap((x) => { const c = x[3] || {}; return [c.m, c.a].concat(c.s ? [].concat(c.s).map((v) => v.split("@")[0]) : []); }).filter(Boolean))].forEach((n) => SND.load(n));
    // preload the first pictures
    ch.slides.slice(0, 3).forEach((s, i) => { if (!["card", "text"].includes(s[1])) { const im = new Image(); im.src = src(ch, i); } });
    title();
    el.addEventListener("click", (e) => {
      if (e.target.closest(".st-skip")) return finish();
      SND.init();
      if (e.target.closest(".st-pp")) return pause(!P.paused);
      if (e.target.closest(".st-snd")) { SND.mute(!SND.muted); e.target.closest(".st-snd").innerHTML = SND.muted ? ICON.off : ICON.on; return; }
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
    else if (e.key === "p" || e.key === "k") pause(!P.paused);
    else if (e.key === "m") { SND.mute(!SND.muted); P.el.querySelector(".st-snd").innerHTML = SND.muted ? ICON.off : ICON.on; }
  }
  function title() {
    const { ch, el } = P;
    P.state = "title";
    el.querySelector(".st-stage").innerHTML = `<div class="st-title"><span>CHAPTER ${ch.n}</span><b>${esc(ch.title)}</b></div>`;
    el.querySelector(".st-cap").innerHTML = "";
    P.t0 = Date.now();
    SND.scene("m", sceneAt(ch, 0, "m")); SND.scene("a", sceneAt(ch, 0, "a"));
    roll(3200);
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
    if (again) SND.hush();
    sound(i, again);
    roll(hold(i));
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
    if (cueOf(P.ch, i).stats && P.info.stats) statCard(img, P.info.stats);
    const fg = img.querySelector(".st-fg"), fit = () => {           // a picture whose shape doesn't match the screen is shown whole
      const r = fg.naturalWidth / fg.naturalHeight, R = stage.clientWidth / Math.max(1, stage.clientHeight);
      if (r && R > 4 / 3 && Math.abs(r / R - 1) > 0.1) img.classList.add("fit");
    };
    if (fg.complete) fit(); else fg.addEventListener("load", fit, { once: true });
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
    P.state = "end"; P.t0 = Date.now(); clearTimeout(P.timer);
    SND.stop(4);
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
    clearTimeout(P.timer);
    SND.stop(0.6);
    if (SND.ctx && SND.ctx.state === "suspended") SND.ctx.resume().catch(() => {});
    document.removeEventListener("keydown", key);
    P.el.remove(); P = null;
    document.body.classList.remove("st-open");
    musicIcon();
    if (BG.want) setTimeout(() => { if (!P) SND.scene("b", BG.want); }, 700);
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
      avatar3: `story/tyrese3.webp?v=${V}`, head3: `story/tyrese3-head.webp?v=${V}`,   // and from senior year on
      college: { "Virginia Tech": "tyrese-vt", "Virginia": "tyrese-uva" },             // his college look, by school
      blurb: "Small, quiet and fast. His dad Kenny wore 25 for Pohama. Elite speed, acceleration and elusiveness. Not much power yet.",
      look: { skin: 2, top: 0, eyes: 0, brows: 0, mouth: 3, beard: 0, glasses: 0, outfit: 4 } },
    { key: "thomas", name: "Thomas Robinson", pos: "QB", arch: "fg", num: "6", label: "Strong-arm field general", behind: 7,
      ht: [71, 76], wt: [130, 225], avatar: `story/thomas.webp?v=${V}`, head: `story/thomas-head.webp?v=${V}`,
      avatar2: `story/thomas2.webp?v=${V}`, head2: `story/thomas2-head.webp?v=${V}`,
      avatar3: `story/thomas3.webp?v=${V}`, head3: `story/thomas3-head.webp?v=${V}`,
      college: { "Virginia Tech": "thomas-vt" },
      blurb: "Tall, skinny and calm. Reads defenses like he reads books. Elite arm and football IQ. Doesn't run much.",
      look: { skin: 0, top: 8, eyes: 0, brows: 0, mouth: 0, beard: 0, glasses: 1, outfit: 4 } },
  ];
  const who = (me) => PLAYERS.find((P) => P.key === (me && me.who)) || PLAYERS[0];
  // the pictures for one boy's save: the Pohama jersey look from the start of freshman season
  const senior = (X) => !!(X && X.phase && (!["hs", "hsoff", "hsdone"].includes(X.phase) || ((X.hs && X.hs.yr) || 1) >= 4));
  const COLLEGE = ["season", "post", "off", "portal", "done", "pro"];
  const art = (X, school) => {                    // freshman-junior: Pohama jersey; senior year: the older look; college: his school's jersey
    const P = who(X && X.me), s = senior(X), c = X && COLLEGE.includes(X.phase) && P.college && P.college[school];
    if (c) return { avatar: `story/${c}.webp?v=${V}`, head: `story/${c}-head.webp?v=${V}` };
    return { avatar: s ? P.avatar3 : P.avatar2, head: s ? P.head3 : P.head2 };
  };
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
    soon: SOON, teaser, art, sound: SND, bgm,
    name: "Tyrese Omah", num: "25", school: "Pohama High", town: "Pohama", state: "", coach: "Coach Robinson",
    avatar: PLAYERS[0].avatar, head: PLAYERS[0].head, look: PLAYERS[0].look,
    players: PLAYERS, who, size, switcher, has: (n) => CHAPTERS.some((c) => c.n === n),
    chapters: CHAPTERS, play, menu, strip,
  };
})();
