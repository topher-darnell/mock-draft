// Big Head GM website

const POSITIONS = ["All", "QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "IDL", "LB", "CB", "S"];

// Settings: the same ones you tuned in config.py
const NEED_BONUS = [8, 6, 4, 3, 2];  // bonus (in rank spots) for top need, 2nd need, ...
// Teams with an established starting QB: no QB in rounds 1-3, rarely a backup later (same list as config.py)
const FRANCHISE_QB = new Set(["Baltimore Ravens", "Buffalo Bills", "Carolina Panthers", "Chicago Bears", "Cincinnati Bengals", "Dallas Cowboys", "Denver Broncos", "Detroit Lions", "Green Bay Packers", "Houston Texans", "Jacksonville Jaguars", "Kansas City Chiefs", "Las Vegas Raiders", "Los Angeles Chargers", "New England Patriots", "New York Giants", "Philadelphia Eagles", "San Francisco 49ers", "Tennessee Titans", "Washington Commanders"]);
const QB_PENALTY = { 1: 1000, 2: 1000, 3: 1000, 4: 60, 5: 60, 6: 25, 7: 25 };
// another player at a position the team already drafted costs rank spots (a second QB costs a lot more)
function stackPenalty(position, already, pickNumber) {
  return already ? (10 + 0.3 * pickNumber) * already * (position === "QB" ? 4 : 1) : 0;
}
const RANDOMNESS = 5;                // random swing for the top players
const DEEP_RANDOMNESS = 0.4;         // deeper players swing more: rank x this
const LOOK_AHEAD = 15;               // computer only considers this many best-available players
const PICK_DELAY = 350;              // milliseconds between computer picks at Normal speed

// Draft style settings (saved on this device)
const CHAOS_LEVELS = [
  { name: "Chalk", mult: 0.25, hint: "Teams stick close to the big board. Few surprises." },
  { name: "Steady", mult: 0.6, hint: "A little movement, mostly by the board." },
  { name: "Normal", mult: 1, hint: "Like a real draft: some reaches, some players fall." },
  { name: "Wild", mult: 1.7, hint: "Reaches and fallers all over the place." },
  { name: "Chaos", mult: 2.6, hint: "Anything goes. Good luck." },
];
const SPEEDS = [
  { name: "Slow", ms: 800 },
  { name: "Normal", ms: PICK_DELAY },
  { name: "Fast", ms: 120 },
  { name: "Instant", ms: 15 },
];
const SETTINGS_KEY = "bhg-settings";
const settings = { chaos: 2, speed: 1 };   // indexes into the lists above
const VALUE_MIN_MARGIN = 3;          // value labels: cushion for early picks
const VALUE_MARGIN_RATE = 0.12;      // value labels: cushion for later picks
const LABEL_POINTS = { STEAL: 3, Value: 2, Fair: 1, Reach: 0 };  // grade points per pick
const TRADE_WINDOW = 15;             // teams within this many picks of you make offers
const TRADE_UP_PREMIUM = 1.05;       // moving up costs 5% more than the pick is worth
// computer teams trading up with each other (same numbers as config.py / cpu_trade_up in draft_logic.py)
const CPU_TRADE = { window: 10, gap: 5, max: { 1: 4, 2: 2 }, picks: 3, odds: { QB: 0.25, 0: 0.05, 1: 0.025 }, no1: 0.35 };
let cpuDone = { teams: new Set() };

// Data, filled in once the files load
let allPlayers = [];
let allTeams = [];
let baseOrder = [];    // the real draft order, never changed
let draftOrder = [];   // this mock's order (trades change who owns picks)
let tradeChart = {};   // pick number -> points

// What the user has chosen
let myTeam = null;
let rounds = 1;
let currentFilter = "All";

// The draft in progress
let available = [];   // players not drafted yet, best first
let needs = {};       // team name -> list of needs still open
let results = [];     // every pick made so far: { pick, player }
let lockRoll = {};   // per draft, one roll per pick: which of our calls (mock_locks.csv) holds this time
const lockHolds = (p) => { const r = (p.lock in lockRoll) ? lockRoll[p.lock] : (lockRoll[p.lock] = Math.random() * 100); return r >= (p.lockLo ?? 0) && r < (p.lockHi ?? 100); };
let nextPick = 0;     // index into draftOrder of the pick on the clock
let callOpen = false;  // a team is on the phone, so the draft waits
let upCallRounds = new Set();   // rounds where a team already offered you a move up
let onClock = false;  // true while you're making a pick
let paused = false;   // true while the trade panel is open
let userPaused = false; // true after you tap Pause
let draftTimer = null;
let tradeTab = "down";
let clockTurns = 0;   // how many times you've been on the clock this draft

// ---------- Big-head GMs (drawn by gm.js) ----------

const HAS_GM = typeof GM !== "undefined";   // the site still works if gm.js is missing

// A GM on a tile in their team color
function avatar(teamName, mood, size, extraClass) {
  if (!HAS_GM) return "";
  return `<span class="avatar ${extraClass || ""}" style="background:${GM.tint(teamName)}">${GM.img(teamName, mood, size)}</span>`;
}

function gmName(teamName) {
  return HAS_GM ? `${GM.short(teamName)} GM` : teamName;
}

function quip(kind) {
  return HAS_GM ? GM.quip(kind) : "";
}

function moodForLabel(label) {
  if (label === "Reach") return "shocked";
  if (label === "Fair") return "neutral";
  return "happy";   // STEAL and Value
}

function moodForGrade(grade) {
  if (grade === "A" || grade === "B") return "happy";
  if (grade === "C") return "neutral";
  if (grade === "D") return "sad";
  return "angry";
}

// Your GM in the top corner of the draft screen
function setMyGM(mood) {
  const box = document.getElementById("my-gm");
  if (!HAS_GM || !myTeam) {
    box.innerHTML = "";
    return;
  }
  box.style.background = GM.tint(myTeam);
  box.innerHTML = GM.img(myTeam, mood, 64, "", gmName(myTeam));
}

// A status line with a GM next to it
function statusWithGM(teamName, mood, html, className) {
  const status = document.getElementById("status");
  status.className = "status " + (className || "");
  status.innerHTML = `<div class="status-row">${avatar(teamName, mood, 40)}<div class="status-text">${html}</div></div>`;
}

// ---------- Share my draft: a picture of your class to text or post ----------

let lastResult = null;   // { me, mine, of } from the last finished draft
let shareBlob = null;

const GRADE_COLORS = { A: "#6CD39A", B: "#5FB3F9", C: "#B4BFCC", D: "#F2A93B", F: "#F2876B" };
const LABEL_COLORS = {
  STEAL: ["rgba(108,211,154,0.18)", "#6CD39A"], Value: ["rgba(95,179,249,0.18)", "#5FB3F9"],
  Fair: ["#222A35", "#B4BFCC"], Reach: ["rgba(242,135,107,0.18)", "#F2876B"],
};

function loadImage(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);   // draw the card without it
    im.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

// shorten text with "…" so it fits a width
function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

// a roast headline for each grade: the part people screenshot
const GRADE_HEADLINES = {
  A: ["GM OF THE YEAR 🏆", "HALL OF FAME GM 🐐", "THIS DRAFT COOKED 🔥"],
  B: ["NOT MAD AT IT 😤", "SOLID WORK, GM 👏", "RESPECTABLE 🫡"],
  C: ["MID. VERY MID. 😐", "IT'S GIVING AVERAGE", "PLAYOFFS? DON'T TALK ABOUT PLAYOFFS"],
  D: ["WHO LET HIM COOK? 😬", "THE FANS ARE CONCERNED", "SEND HELP 🚨"],
  F: ["FIRE THE GM 💀", "GENUINELY HOW? 😭", "CERTIFIED FRAUD GM 💀"],
};
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

// the share picture: 1080x1920, sized for Instagram/TikTok stories (and fine for X)
async function drawShareCard() {
  const { me, mine, of } = lastResult;
  const W = 1080, H = 1920, ORANGE = "#F2A93B", X = 72;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  try {
    await Promise.all([
      document.fonts.load('italic 900 60px Inter'), document.fonts.load('700 40px "Space Grotesk"'),
      document.fonts.load('600 30px Inter'), document.fonts.load('700 30px Inter'), document.fonts.load('900 30px Inter'),
    ]);
  } catch (e) { /* fall back to system fonts */ }
  const [head, gm] = await Promise.all([
    loadImage("icons/mascot-head.png"),
    HAS_GM ? GM.picture(myTeam, moodForGrade(me.grade)) : Promise.resolve(null),
  ]);
  const gradeColor = GRADE_COLORS[me.grade] || ORANGE;

  // background: dark with a glow in the grade's color
  ctx.fillStyle = "#0D1117";
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 520, 0, W / 2, 520, 900);
  glow.addColorStop(0, gradeColor + "40");
  glow.addColorStop(1, gradeColor + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // header
  ctx.textBaseline = "alphabetic";
  if (head) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(X, 90, 84, 84, 20); ctx.clip();
    ctx.drawImage(head, X, 90, 84, 84); ctx.restore();
  }
  ctx.font = 'italic 900 52px Inter, sans-serif';
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("BIG HEAD", X + 104, 148);
  ctx.fillStyle = ORANGE;
  ctx.fillText(" GM", X + 104 + ctx.measureText("BIG HEAD").width, 148);
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillStyle = "#9AA6B4";
  ctx.fillText(`MY 2027 MOCK DRAFT · ${rounds} ${rounds === 1 ? "ROUND" : "ROUNDS"}`, X + 106, 180);

  // best steal and biggest reach: the debate starters (worked out first so the layout can center itself)
  const order = ["STEAL", "Value", "Fair", "Reach"];
  const sorted = [...mine].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label) || a.pick.pick - b.pick.pick);
  const best = sorted[0], worst = mine.length > 1 && sorted[sorted.length - 1].label === "Reach" ? sorted[sorted.length - 1] : null;
  const rest = mine.filter((r) => r !== best && r !== worst);
  const blockH = 460 + 236 + 50 + ((best ? 1 : 0) + (worst ? 1 : 0)) * 132 + Math.min(rest.length, 12) * 58;
  const top = 250 + Math.max(0, (H - 170 - 60 - 250 - blockH) / 2);

  // the GM, big, with the grade stamped on him
  const tw = 420, th = 460, tx = (W - tw) / 2, ty = top;
  roundRect(ctx, tx, ty, tw, th, 48, HAS_GM ? GM.tint(myTeam) : "#222A35");
  if (gm) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 48); ctx.clip();
    const k = Math.max(tw / gm.sw, th / gm.sh), dw = gm.sw * k, dh = gm.sh * k;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(gm.image, gm.sx, gm.sy, gm.sw, gm.sh, tx + (tw - dw) / 2, ty + th - dh, dw, dh);
    ctx.restore();
  }
  const gs = 200, gx = tx + tw - gs + 60, gy = ty + th - gs + 40;
  ctx.save(); ctx.translate(gx + gs / 2, gy + gs / 2); ctx.rotate(-0.12);
  ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = 40;
  roundRect(ctx, -gs / 2, -gs / 2, gs, gs, 44, gradeColor);
  ctx.shadowBlur = 0;
  ctx.font = '700 150px "Space Grotesk", sans-serif';
  ctx.fillStyle = "#0D1117"; ctx.textAlign = "center";
  ctx.fillText(me.grade, 0, 54);
  ctx.restore(); ctx.textAlign = "left";

  // roast headline + team
  let y = ty + th + 130;
  ctx.textAlign = "center";
  let size = 78;
  const headline = pickOne(GRADE_HEADLINES[me.grade] || GRADE_HEADLINES.C);
  do { ctx.font = `italic 900 ${size}px Inter, sans-serif`; size -= 4; } while (size > 40 && ctx.measureText(headline).width > W - 2 * X);
  ctx.fillStyle = gradeColor;
  ctx.fillText(headline, W / 2, y);
  y += 62;
  size = 40;
  do { ctx.font = `700 ${size}px "Space Grotesk", sans-serif`; size -= 2; } while (size > 28 && ctx.measureText(myTeam).width > W - 2 * X);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(myTeam, W / 2, y);
  y += 44;
  ctx.font = '600 28px Inter, sans-serif';
  ctx.fillStyle = "#9AA6B4";
  ctx.fillText(`#${me.place} of ${of} GMs · ${me.avg.toFixed(2)} points per pick`, W / 2, y);
  ctx.textAlign = "left";

  y += 50;
  const callout = (title, r, fg, bg) => {
    roundRect(ctx, X, y, W - 2 * X, 112, 28, bg);
    ctx.font = '800 22px Inter, sans-serif'; ctx.fillStyle = fg;
    ctx.fillText(title, X + 32, y + 42);
    ctx.font = '800 36px Inter, sans-serif'; ctx.fillStyle = "#FFFFFF";
    const nm = fitText(ctx, r.player.name, W - 2 * X - 260);
    ctx.fillText(nm, X + 32, y + 88);
    ctx.font = '600 26px Inter, sans-serif'; ctx.fillStyle = "#9AA6B4";
    ctx.textAlign = "right";
    ctx.fillText(`#${r.pick.pick} · ${r.player.position}`, W - X - 32, y + 88);
    ctx.textAlign = "left";
    y += 132;
  };
  if (best) callout(best.label === "STEAL" ? "🔥 BEST STEAL" : "⭐ BEST PICK", best, "#6CD39A", "rgba(108,211,154,0.13)");
  if (worst) callout("😬 BIGGEST REACH", worst, "#F2876B", "rgba(242,135,107,0.13)");

  // the rest of the class, compact
  const maxRows = Math.max(0, Math.floor((H - 200 - y) / 58));
  for (const r of rest.slice(0, maxRows)) {
    ctx.fillStyle = "#1F2732"; ctx.fillRect(X, y, W - 2 * X, 2);
    const base = y + 40;
    ctx.font = '700 26px "Space Grotesk", sans-serif'; ctx.fillStyle = "#9AA6B4";
    ctx.fillText(`#${r.pick.pick}`, X, base);
    ctx.font = '700 28px Inter, sans-serif'; ctx.fillStyle = "#FFFFFF";
    const nm = fitText(ctx, r.player.name, 520);
    ctx.fillText(nm, X + 96, base);
    ctx.font = '600 24px Inter, sans-serif'; ctx.fillStyle = (LABEL_COLORS[r.label] || LABEL_COLORS.Fair)[1];
    ctx.textAlign = "right"; ctx.fillText(`${r.player.position} · ${r.label}`, W - X, base); ctx.textAlign = "left";
    y += 58;
  }
  if (rest.length > maxRows && maxRows >= 0) {
    ctx.font = '600 24px Inter, sans-serif'; ctx.fillStyle = "#9AA6B4";
    ctx.fillText(`+ ${rest.length - maxRows} more picks`, X, y + 36);
  }

  // footer: the challenge
  roundRect(ctx, 0, H - 170, W, 170, 0, ORANGE);
  ctx.textAlign = "center"; ctx.fillStyle = "#1B1206";
  ctx.font = 'italic 900 50px Inter, sans-serif';
  ctx.fillText(/[DF]/.test(me.grade) ? "CAN YOU DO BETTER? 😭" : `THINK YOU CAN BEAT ${me.grade === "A" ? "AN" : "A"} ${me.grade}?`, W / 2, H - 96);
  ctx.font = '800 30px Inter, sans-serif';
  ctx.fillText("bigheadgm.com · free on the App Store", W / 2, H - 46);
  ctx.textAlign = "left";

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

function shareFileName() {
  return `big-head-gm-${(HAS_GM ? GM.short(myTeam) : myTeam).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-mock.png`;
}

async function openShareSheet() {
  if (!lastResult) return;
  const sheet = document.getElementById("share-sheet");
  const preview = document.getElementById("share-preview");
  document.getElementById("share-status").textContent = "Making your picture…";
  preview.removeAttribute("src");
  sheet.hidden = false;
  document.getElementById("close-share").focus();
  shareBlob = await drawShareCard();
  if (!shareBlob) {
    document.getElementById("share-status").textContent = "Couldn't make the picture on this device.";
    return;
  }
  if (preview.dataset.url) URL.revokeObjectURL(preview.dataset.url);
  preview.dataset.url = URL.createObjectURL(shareBlob);
  preview.src = preview.dataset.url;
  const file = new File([shareBlob], shareFileName(), { type: "image/png" });
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  document.getElementById("share-native").hidden = !canShare;
  document.getElementById("share-status").textContent = canShare ? "" : "Save it, then post it anywhere.";
}

async function shareNative() {
  if (!shareBlob) return;
  const file = new File([shareBlob], shareFileName(), { type: "image/png" });
  try {
    await navigator.share({ files: [file], text: `I got ${/^[AF]/.test(lastResult.me.grade) ? "an" : "a"} ${lastResult.me.grade} on my Big Head GM mock draft 👀 Think you can beat it? https://bigheadgm.com` });
    countEvent("shared-draft", "Shared a draft picture");
  } catch (e) { /* cancelled */ }
}

function saveShareImage() {
  if (!shareBlob) return;
  const a = document.createElement("a");
  a.href = document.getElementById("share-preview").dataset.url;
  a.download = shareFileName();
  countEvent("saved-draft-picture", "Saved a draft picture");
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function closeShareSheet() {
  document.getElementById("share-sheet").hidden = true;
}

function setUpShare() {
  document.getElementById("share-button").addEventListener("click", openShareSheet);
  document.getElementById("close-share").addEventListener("click", closeShareSheet);
  document.getElementById("share-native").addEventListener("click", shareNative);
  document.getElementById("share-save").addEventListener("click", saveShareImage);
  document.getElementById("share-sheet").addEventListener("click", (e) => { if (e.target.id === "share-sheet") closeShareSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.getElementById("share-sheet").hidden) closeShareSheet(); });
}

// ---------- My mocks: your last 10 drafts, saved on this device ----------

const MOCKS_KEY = "bhg-mocks";
const MAX_MOCKS = 10;
let openMockId = null;

function loadMocks() {
  try {
    const list = JSON.parse(localStorage.getItem(MOCKS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];   // private browsing or storage turned off
  }
}

function storeMocks(list) {
  try {
    localStorage.setItem(MOCKS_KEY, JSON.stringify(list));
  } catch (e) {
    // can't save here; the draft still works
  }
}

function saveMock(me, mine, teamCount) {
  const mock = {
    id: Date.now(),
    date: new Date().toISOString(),
    team: myTeam,
    rounds,
    style: CHAOS_LEVELS[settings.chaos].name,
    grade: me.grade,
    place: me.place,
    of: teamCount,
    avg: Math.round(me.avg * 100) / 100,
    picks: mine.map((r) => ({
      pick: r.pick.pick, name: r.player.name, pos: r.player.position,
      college: r.player.college, rank: r.player.rank, label: r.label,
    })),
  };
  storeMocks([mock, ...loadMocks()].slice(0, MAX_MOCKS));
}

function mockDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " · " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function renderMyMocks() {
  const mocks = loadMocks();
  const section = document.getElementById("my-mocks");
  section.hidden = mocks.length === 0;
  const list = document.getElementById("mock-list");
  list.innerHTML = "";
  for (const m of mocks) {
    const button = document.createElement("button");
    button.className = "mock-card";
    button.setAttribute("aria-label", `${m.team} mock, grade ${m.grade}, ${mockDate(m.date)}`);
    const first = m.picks.slice(0, 2).map((p) => `#${p.pick} ${p.name}`).join(" · ");
    button.innerHTML = `
      ${avatar(m.team, moodForGrade(m.grade), 46)}
      <span class="mock-text">
        <span class="mock-team">${HAS_GM ? GM.short(m.team) : m.team}</span>
        <span class="mock-meta">${mockDate(m.date)} · ${m.rounds} ${m.rounds === 1 ? "round" : "rounds"}</span>
        <span class="mock-picks">${first}${m.picks.length > 2 ? ` +${m.picks.length - 2}` : ""}</span>
      </span>
      <span class="grade-small grade-${m.grade.toLowerCase()}">${m.grade}</span>`;
    button.addEventListener("click", () => openMock(m.id));
    list.appendChild(button);
  }
}

function openMock(id) {
  const m = loadMocks().find((x) => x.id === id);
  if (!m) return;
  openMockId = id;
  document.getElementById("mock-title").textContent = m.team;
  document.getElementById("mock-body").innerHTML = `
    <div class="mock-summary">
      <span class="grade-letter grade-${m.grade.toLowerCase()}">${m.grade}</span>
      <span class="meta">${m.avg.toFixed(2)} points per pick · ${m.place} of ${m.of}<br>${mockDate(m.date)} · ${m.rounds} ${m.rounds === 1 ? "round" : "rounds"}${m.style && m.style !== "Normal" ? " · " + m.style : ""}</span>
    </div>
    <ol class="board mock-class">
      ${m.picks.map((p) => `
        <li class="player">
          <span class="rank">#${p.pick}</span>
          <div class="info">
            <span class="name">${p.name}</span>
            <span class="meta">${p.pos} · ${p.college} · rank ${p.rank}</span>
          </div>
          <span class="label-pill ${p.label.toLowerCase()}">${p.label}</span>
        </li>`).join("")}
    </ol>
    <div class="mock-buttons">
      <button class="secondary" id="delete-mock">Delete</button>
      <button class="start" id="redo-mock">Draft as the ${HAS_GM ? GM.short(m.team) : m.team} again</button>
    </div>`;
  document.getElementById("delete-mock").addEventListener("click", () => {
    storeMocks(loadMocks().filter((x) => x.id !== id));
    closeMock();
    renderMyMocks();
  });
  document.getElementById("redo-mock").addEventListener("click", () => {
    closeMock();
    rounds = m.rounds;
    openSetup(m.team);
  });
  document.getElementById("mock-sheet").hidden = false;
  document.getElementById("close-mock").focus();
}

function closeMock() {
  document.getElementById("mock-sheet").hidden = true;
  openMockId = null;
}

function setUpMyMocks() {
  document.getElementById("close-mock").addEventListener("click", closeMock);
  document.getElementById("mock-sheet").addEventListener("click", (e) => { if (e.target.id === "mock-sheet") closeMock(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openMockId !== null) closeMock(); });
  document.getElementById("clear-mocks").addEventListener("click", () => {
    if (!confirm("Delete all your saved mocks?")) return;
    storeMocks([]);
    renderMyMocks();
  });
}

// ---------- Home page, and moving between it and the draft ----------

const APP_SCREENS = ["setup-screen", "draft-screen", "results-screen"];

function currentAppScreen() {
  return APP_SCREENS.find((id) => !document.getElementById(id).hidden) || "setup-screen";
}

// Home -> the app. Adds one history step, so the phone's Back button comes back home.
function enterApp(screenId) {
  if (!(history.state && history.state.app)) history.pushState({ app: true }, "");
  document.getElementById("home-screen").hidden = true;
  document.getElementById("app").hidden = false;
  if (screenId) {
    for (const id of APP_SCREENS) document.getElementById(id).hidden = id !== screenId;
  }
  window.scrollTo(0, 0);
}

// Start fresh on the setup screen (optionally with a team already picked)
function openSetup(teamName) {
  if (teamName) myTeam = teamName;
  if (HAS_GM && myTeam) GM.preload(myTeam);
  enterApp("setup-screen");
  renderSetup();
}

// Leaving mid-draft pauses it, so no picks happen while you're away
function pauseForHome() {
  const draftRunning = !document.getElementById("draft-screen").hidden &&
    !document.getElementById("action-bar").hidden;
  if (!draftRunning || onClock || userPaused) return;
  clearTimeout(draftTimer);
  userPaused = true;
  updatePauseButton();
  statusWithGM(myTeam, "neutral", `<b>Paused</b><span class="status-quote">Tap Resume to keep drafting.</span>`);
}

// fromBack: the browser puts you back where you were on the page, so don't jump to the top
function showHome(fromBack) {
  if (!document.getElementById("app").hidden) pauseForHome();
  document.getElementById("app").hidden = true;
  document.getElementById("home-screen").hidden = false;
  renderResume();
  renderMyMocks();
  if (!fromBack) window.scrollTo(0, 0);
}

// From the setup screen's logo: same as the Back button
function goHome() {
  if (history.state && history.state.app) {
    history.back();   // the popstate listener shows the home page
  } else {
    showHome();
  }
}

// "Back to your draft" on the home page, if you left one going
function renderResume() {
  const button = document.getElementById("resume-button");
  const screen = currentAppScreen();
  const started = myTeam && screen !== "setup-screen";
  button.hidden = !started;
  if (started) {
    button.textContent = screen === "results-screen" ? "Back to your grades" : `Back to your ${HAS_GM ? GM.short(myTeam) : myTeam} draft`;
  }
}

function renderHome() {
  renderMyMocks();
  if (document.getElementById("hero-stats")) document.getElementById("hero-stats").textContent =
    `${allPlayers.length} prospects · ${baseOrder.length} picks · ${allTeams.length} GMs`;

  // a GM in each "How it works" step
  for (const box of document.querySelectorAll(".step-gm")) {
    if (!HAS_GM) {
      box.innerHTML = "";
      continue;
    }
    box.style.background = GM.tint(box.dataset.gm);
    box.innerHTML = GM.img(box.dataset.gm, box.dataset.mood, 84);
  }

  // every team: tap one to set up a draft as that team
  const grid = document.getElementById("home-teams");
  if (!grid) return;            // the homepage no longer lists the teams (design B)
  grid.innerHTML = "";
  const sorted = [...allTeams].sort((a, b) => a.name.localeCompare(b.name));
  for (const team of sorted) {
    const button = document.createElement("button");
    button.className = "home-team";
    const short = HAS_GM ? GM.short(team.name) : team.name;
    button.setAttribute("aria-label", `Draft as the ${team.name}`);
    button.innerHTML = `
      ${avatar(team.name, "neutral", 60)}
      <span class="home-team-name${short.length > 9 ? " long" : ""}">${short}</span>
      <span class="home-team-picks">${roundOnePicks(team.name) || "No 1st"}</span>`;
    button.addEventListener("click", () => openSetup(team.name));
    if (HAS_GM) {
      // the GM cheers when you point at him
      button.addEventListener("pointerenter", () => GM.setMood(button.querySelector(".gm"), "happy"));
      button.addEventListener("pointerleave", () => GM.setMood(button.querySelector(".gm"), "neutral"));
    }
    grid.appendChild(button);
  }
}

function setUpHome() {
  setUpMyMocks();
  setUpShare();
  for (const button of document.querySelectorAll("[data-start]")) {
    button.addEventListener("click", () => openSetup());
  }
  if (document.getElementById("how-button")) document.getElementById("how-button").addEventListener("click", () => {
    document.getElementById("how").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.getElementById("brand-top").addEventListener("click", (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.getElementById("resume-button").addEventListener("click", () => enterApp(null));
  document.querySelectorAll(".app-home, .app-leave").forEach((b) => b.addEventListener("click", goHome));

  // Back and Forward buttons
  window.addEventListener("popstate", (e) => {
    if (e.state && e.state.app) {
      enterApp(null);   // Forward: back where you were
    } else {
      showHome(true);
    }
  });
  // a reload always starts on the home page
  if (history.state && history.state.app) history.replaceState(null, "");
}

// ---------- Screen 1: pick your team ----------

function roundOnePicks(teamName) {
  const picks = baseOrder.filter((p) => p.round === 1 && p.team === teamName);
  return picks.map((p) => "#" + p.pick).join(", ");
}

function renderTeams() {
  const grid = document.getElementById("team-grid");
  grid.innerHTML = "";
  const sorted = [...allTeams].sort((a, b) => a.name.localeCompare(b.name));
  for (const team of sorted) {
    const button = document.createElement("button");
    button.className = team.name === myTeam ? "team selected" : "team";
    button.innerHTML = `
      ${avatar(team.name, "neutral", 46)}
      <span class="team-text">
        <span class="team-name">${team.name}</span>
        <span class="team-picks">${roundOnePicks(team.name) || "No 1st-round pick"}</span>
      </span>`;
    button.addEventListener("click", () => {
      myTeam = team.name;
      if (HAS_GM) GM.preload(myTeam);
      renderSetup();
    });
    grid.appendChild(button);
  }
}

function renderRounds() {
  const box = document.getElementById("rounds");
  box.innerHTML = "";
  for (let n = 1; n <= 7; n++) {
    const button = document.createElement("button");
    button.textContent = n;
    button.className = n === rounds ? "round selected" : "round";
    button.setAttribute("aria-label", n === 1 ? "1 round" : n + " rounds");
    button.addEventListener("click", () => {
      rounds = n;
      renderSetup();
    });
    box.appendChild(button);
  }
}

// ---------- Draft style: how predictable the computer is, and how fast it picks ----------

function chaosMult() { return CHAOS_LEVELS[settings.chaos].mult; }
function pickDelay() { return SPEEDS[settings.speed].ms; }

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (Number.isInteger(saved.chaos) && CHAOS_LEVELS[saved.chaos]) settings.chaos = saved.chaos;
    if (Number.isInteger(saved.speed) && SPEEDS[saved.speed]) settings.speed = saved.speed;
  } catch (e) { /* use the defaults */ }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* not saved */ }
}

function renderSettings() {
  const slider = document.getElementById("chaos");
  slider.value = settings.chaos + 1;
  const level = CHAOS_LEVELS[settings.chaos];
  document.getElementById("chaos-value").textContent = level.name;
  document.getElementById("chaos-hint").textContent = level.hint;
  slider.setAttribute("aria-valuetext", level.name);
  slider.style.setProperty("--fill", `${(settings.chaos / (CHAOS_LEVELS.length - 1)) * 100}%`);

  const box = document.getElementById("speed");
  box.innerHTML = "";
  SPEEDS.forEach((sp, i) => {
    const button = document.createElement("button");
    button.textContent = sp.name;
    button.className = i === settings.speed ? "round selected" : "round";
    button.setAttribute("aria-pressed", i === settings.speed ? "true" : "false");
    button.addEventListener("click", () => {
      settings.speed = i;
      saveSettings();
      renderSettings();
    });
    box.appendChild(button);
  });
}

function setUpSettings() {
  loadSettings();
  document.getElementById("chaos").addEventListener("input", (e) => {
    settings.chaos = Number(e.target.value) - 1;
    saveSettings();
    renderSettings();
  });
}

// the style shown on the draft screen and saved with your mock (blank when Normal)
function styleTag() {
  return settings.chaos === 2 ? "" : CHAOS_LEVELS[settings.chaos].name.toUpperCase();
}

function renderSetup() {
  renderTeams();
  renderRounds();
  renderSettings();
  const start = document.getElementById("start-button");
  if (myTeam) {
    start.disabled = false;
    start.textContent = HAS_GM ? `Start draft as the ${gmName(myTeam)}` : `Start draft as the ${myTeam}`;
  } else {
    start.disabled = true;
    start.textContent = "Pick a team to start";
  }
}

// Count a moment on the visit counter (GoatCounter), like "finished a draft".
// Does nothing if the counter is blocked or hasn't loaded.
function countEvent(path, title) {
  try {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title, event: true });
  } catch (e) { /* never let the counter break the site */ }
}

function startDraft() {
  countEvent("started-draft", "Started a mock draft");
  document.getElementById("setup-screen").hidden = true;
  document.getElementById("draft-screen").hidden = false;
  document.getElementById("draft-eyebrow").textContent =
    `${rounds} ${rounds === 1 ? "ROUND" : "ROUNDS"}${styleTag() ? " · " + styleTag() : ""} · YOUR PICKS: ${roundOnePicks(myTeam) || "none in round 1"}`;
  document.getElementById("draft-title").textContent = myTeam;

  // fresh copies, so a new mock always starts clean
  available = [...allPlayers];
  needs = {};
  for (const team of allTeams) {
    needs[team.name] = [...team.needs];
  }
  results = [];
  lockRoll = {};
  hideIncomingCall();
  upCallRounds = new Set();
  nextPick = 0;
  onClock = false;
  paused = false;
  clockTurns = 0;
  if (HAS_GM) GM.preload(myTeam);
  setMyGM("neutral");
  document.getElementById("action-bar").hidden = false;
  draftOrder = baseOrder.map((p) => ({ ...p }));   // fresh copy, so trades don't carry over
  cpuDone = { teams: new Set() };

  renderFilters();
  renderBoard();
  renderFeed();
  window.scrollTo(0, 0);

  if (draftOrder[0].team === myTeam) {
    userPaused = false;
    runDraft();          // you pick first: you're on the clock right away
    return;
  }

  userPaused = true;     // wait for you to tap Start, so you can trade up before pick 1
  updatePauseButton();
  statusWithGM(myTeam, "neutral", `<b>Ready when you are.</b><span class="status-quote">Tap Start to begin, or Trade to move up first.</span>`);
}

// ---------- The draft ----------

// What expert mocks say (expert_signal.py): blend board rank with the player's average expert pick,
// and a round-1 bonus when experts keep sending him to this team
function expertValue(p) {
  const e = p.expert;
  if (!e) return p.rank;
  const w = Math.min(0.5, 0.15 * e.n);
  return p.rank * (1 - w) + e.avg * w;
}
function expertFit(p, teamName) {
  const e = p.expert;
  return e && e.teams[teamName] ? Math.min(7.5, 2.5 * e.teams[teamName]) : 0;
}

// Same idea as cpu_pick in draft_logic.py: lowest score wins
function cpuPick(teamName, pick) {
  const mult = chaosMult();
  const mine = results.filter((r) => r.team === teamName).map((r) => r.player.position);
  const round = pick ? pick.round : 1, number = pick ? (pick.number || pick.pick || 1) : 1;
  const candidates = available.slice().sort((a, b) => expertValue(a) - expertValue(b)).slice(0, Math.round(LOOK_AHEAD * Math.max(1, mult)));
  const teamNeeds = needs[teamName];
  const locked = available.find((p) => p.lock === number && lockHolds(p));   // our call for this pick (mock_locks.csv), most drafts
  if (locked) return locked;
  let best = null;
  let bestScore = Infinity;

  for (const p of candidates) {
    let bonus = 0;
    const idx = teamNeeds.indexOf(p.position);
    if (idx !== -1) {
      bonus = idx < NEED_BONUS.length ? NEED_BONUS[idx] : 1;
    }
    const swing = Math.max(RANDOMNESS, p.rank * DEEP_RANDOMNESS) * mult;
    let extra = stackPenalty(p.position, mine.filter((x) => x === p.position).length, number);
    if (p.position === "QB" && FRANCHISE_QB.has(teamName)) extra += QB_PENALTY[round] || 25;
    if (round === 1) bonus += expertFit(p, teamName);
    const score = expertValue(p) - bonus + extra + (Math.random() * 2 - 1) * swing;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

// Same as value_label in draft_logic.py
function valueLabel(pickNumber, rank) {
  const diff = pickNumber - rank;   // positive = player fell
  const margin = Math.max(VALUE_MIN_MARGIN, Math.round(pickNumber * VALUE_MARGIN_RATE));
  if (diff >= margin * 2) return "STEAL";
  if (diff >= margin) return "Value";
  if (diff > -margin) return "Fair";
  return "Reach";
}

function makePick(pick, player) {
  available = available.filter((p) => p !== player);
  const label = valueLabel(pick.pick, player.rank);
  let score = LABEL_POINTS[label];
  let filledNeed = false;

  const teamNeeds = needs[pick.team];
  const idx = teamNeeds.indexOf(player.position);
  if (idx !== -1) {
    teamNeeds.splice(idx, 1);   // need filled
    score += 1;                 // bonus point for filling a need
    filledNeed = true;
  }
  results.push({ pick, team: pick.team, player, label, score, filledNeed });
  nextPick++;
  renderFeed();
  renderBoard();
}

// Computer teams pick one at a time until it's your turn or the draft ends
// ---------- Pause ----------

function updatePauseButton() {
  const button = document.getElementById("pause-button");
  if (userPaused) {
    button.textContent = results.length === 0 ? "Start" : "Resume";
  } else {
    button.textContent = "Pause";
  }
  button.className = userPaused ? "secondary paused" : "secondary";
  button.disabled = onClock;   // the draft already waits for you when you're on the clock
}

function togglePause() {
  if (onClock) return;
  userPaused = !userPaused;
  updatePauseButton();
  const status = document.getElementById("status");
  if (userPaused) {
    clearTimeout(draftTimer);
    statusWithGM(myTeam, "neutral", `<b>Paused</b><span class="status-quote">Tap Resume to keep drafting.</span>`);
  } else {
    scheduleNext(200);
  }
}

// Waits, then makes the next pick (cancels any pick already waiting)
function scheduleNext(delay) {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(runDraft, delay);
}

function runDraft() {
  if (paused || userPaused || callOpen) return;   // trade panel or a call is open, or you tapped Pause
  const pick = draftOrder[nextPick];
  const status = document.getElementById("status");

  if (!pick || pick.round > rounds) {
    showDraftComplete();
    return;
  }

  if (pick.team === myTeam) {
    onClock = true;
    updatePauseButton();
    showOnTheClock(pick);
    renderMine();
    renderBoard();
    return;   // wait for you to tap a Draft button
  }

  if (maybeMoveUpCall(pick)) return;   // a team ahead of you offers its pick; wait for your answer
  const deal = cpuTradeUp(pick);
  if (deal) {
    const old = pick.team, sh = (t) => (HAS_GM ? GM.short(t) : t);
    pick.from = pick.from || old;
    pick.team = deal.team;
    for (const p of deal.pkg) { p.from = p.from || deal.team; p.team = old; }
    pick.wants = deal.player;
    pick.trade = { from: old, gave: deal.pkg.map((p) => p.pick).sort((a, b) => a - b) };
    countEvent("cpu-trade", "Computer teams traded");
    statusWithGM(deal.team, "trade", `<b>🔁 TRADE! The ${sh(deal.team)} move up to #${pick.pick}</b><span class="status-quote">The ${sh(old)} get ${pick.trade.gave.map((n) => "#" + n).join(", ")}.</span>`);
    scheduleNext(Math.max(pickDelay(), 1800));
    return;
  }
  statusWithGM(pick.team, "focused", `<b>Pick ${pick.pick} · ${pick.team}</b><span class="status-quote">On the clock…</span>`);
  const target = myTarget(pick);
  const wanted = pick.wants && available.includes(pick.wants) ? pick.wants : null;
  const player = wanted || cpuPick(pick.team, pick);
  makePick(pick, player);
  if (target && player === target) {
    // they took the guy you were eyeing: your GM is not happy
    setMyGM("angry");
    const short = HAS_GM ? GM.short(pick.team) : pick.team;
    statusWithGM(myTeam, "angry",
      `<b>The ${short} took ${player.name}.</b><span class="status-quote">${pickOne(STOLEN_LINES)}</span>`, "stolen");
    clearTimeout(gmCalmTimer);
    gmCalmTimer = setTimeout(() => { if (!onClock) setMyGM("neutral"); }, 2600);
    scheduleNext(Math.max(pickDelay(), 1500));
    return;
  }
  scheduleNext(pickDelay());
}

// The player you're probably hoping falls to you: best available at your top need,
// while your next pick is close.
const STOLEN_LINES = ["That was OUR guy.", "Unbelievable. Get me the phone.", "They knew. Somebody leaked our board.",
  "Fine. We didn't want him anyway.", "Who told them?!", "I'm throwing this chair."];
let gmCalmTimer = null;
function myTarget(pick) {
  const myNext = draftOrder.slice(nextPick).find((p) => p.team === myTeam && p.round <= rounds);
  if (!myNext || myNext.pick - pick.pick > 8) return null;
  const top = (needs[myTeam] || [])[0];
  return top ? available.find((p) => p.position === top) || null : null;
}

// ---------- Your pick ----------

function showOnTheClock(pick) {
  const status = document.getElementById("status");
  status.className = "status on-clock";
  const via = pick.from ? `from ${pick.from}` : "";
  const chips = needs[myTeam]
    .map((need, i) => `<span class="${i === 0 ? "chip top" : "chip"}">${need}</span>`)
    .join("");
  clockTurns++;
  const line = HAS_GM ? (clockTurns === 1 ? GM.catchphrase(myTeam) : quip("clock")) : "";
  status.innerHTML = `
    <div class="clock-body">
      <div class="clock-main">
        <div class="clock-row">
          <span class="clock-label">ON THE CLOCK · PICK ${pick.pick}</span>
        </div>
        <div class="clock-team">${myTeam}</div>
        ${via ? `<div class="clock-via">${via}</div>` : ""}
        <div class="chips">${chips || '<span class="chip">All needs filled</span>'}</div>
        ${line ? `<p class="clock-quote">${line}</p>` : ""}
      </div>
      ${HAS_GM ? `<div class="clock-gm">${GM.img(myTeam, "focused", 92, "", gmName(myTeam))}</div>` : ""}
    </div>`;
  setMyGM("focused");

  // Best available player at each of your needs (first 3)
  const hints = document.getElementById("hints");
  hints.innerHTML = "";
  for (const need of needs[myTeam].slice(0, 3)) {
    const best = available.find((p) => p.position === need);
    if (!best) continue;
    const card = document.createElement("div");
    card.className = "hint";
    card.innerHTML = `
      <span class="hint-pos">${need}</span>
      <span class="hint-name">${best.name}</span>
      <span class="hint-meta">#${best.rank} ${best.college}</span>`;
    hints.appendChild(card);
  }
  hints.hidden = hints.children.length === 0;
  maybeIncomingCall(pick);
  status.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Trade calls: computer teams phone you with offers ----------

// Sometimes a team behind you wants a player who's still on the board,
// and calls to move up into your spot.
function findIncomingCall(myPick) {
  const offers = findTradeOffers(myPick);
  const calls = [];
  for (const offer of offers) {
    const teamNeeds = needs[offer.team] || [];
    // the best player they need who's still here and worth taking this high
    const target = available.slice(0, 12).find((p) => teamNeeds.slice(0, 3).includes(p.position));
    if (!target) continue;
    calls.push({ ...offer, target });
  }
  if (!calls.length) return null;
  return calls[Math.floor(Math.random() * calls.length)];
}

function hideIncomingCall() {
  callOpen = false;
  const box = document.getElementById("incoming");
  if (box) { box.hidden = true; box.innerHTML = ""; }
}

function maybeIncomingCall(myPick) {
  hideIncomingCall();
  if (myPick.called) return;          // one call per pick, so it never nags
  myPick.called = true;
  const chance = myPick.round === 1 ? 0.5 : myPick.round <= 3 ? 0.4 : 0.3;
  if (Math.random() > chance) return;
  const call = findIncomingCall(myPick);
  if (!call) return;

  const box = document.getElementById("incoming");
  const short = HAS_GM ? GM.short(call.team) : call.team;
  const extra = Math.round(call.total - value(myPick));
  const pickList = call.picks.map((p) => `<span class="offer-pick">R${p.round} #${p.pick}</span>`).join("");
  box.innerHTML = `
    <div class="call-top">
      ${avatar(call.team, "trade", 48)}
      <div class="call-text">
        <span class="call-label">📞 INCOMING TRADE OFFER</span>
        <b class="call-team">${call.team}</b>
        <span class="call-why">They want to move up for <b>${call.target.name}</b> (${call.target.position}, ${call.target.college}).</span>
      </div>
    </div>
    <div class="call-deal">
      <span class="call-side"><span class="meta">You give</span><span class="offer-pick give">R${myPick.round} #${myPick.pick}</span></span>
      <span class="call-arrow" aria-hidden="true">→</span>
      <span class="call-side"><span class="meta">You get</span><span class="offer-picks">${pickList}</span></span>
    </div>
    <p class="call-worth meta">${extra > 0 ? `You'd come out ${extra.toLocaleString()} pts ahead on the trade chart.` : "Even trade on the trade chart."}</p>
    <div class="call-buttons">
      <button class="secondary" id="call-no">No thanks</button>
      <button class="accept-button" id="call-yes">Accept</button>
    </div>`;
  box.hidden = false;
  countEvent("trade-call", "Got a trade call");
  document.getElementById("call-no").addEventListener("click", () => {
    hideIncomingCall();
    statusQuoteAfterDecline(short);
  });
  document.getElementById("call-yes").addEventListener("click", () => {
    if (!onClock || draftOrder[nextPick] !== myPick) return hideIncomingCall();
    countEvent("trade-call-accepted", "Took a trade call");
    myPick.wants = call.target;       // they'll take the player they called about
    hideIncomingCall();
    acceptTrade(myPick, call);
  });
}

// A team on the clock just ahead of you offers to move back, when a player
// you need is still there and probably won't last to your pick.
function findMoveUpCall(pick) {
  if (pick.offeredUp || upCallRounds.has(pick.round)) return null;
  pick.offeredUp = true;               // one try per pick
  const myNextIndex = draftOrder.findIndex((p, i) => i > nextPick && p.team === myTeam && p.round <= rounds);
  if (myNextIndex === -1) return null;
  const gap = myNextIndex - nextPick;
  if (gap < 2 || gap > 10) return null;

  const myNeeds = (needs[myTeam] || []).slice(0, 2);
  const target = available.slice(0, Math.min(gap, 6)).find((p) => myNeeds.includes(p.position));
  if (!target) return null;            // nobody you need is about to go

  const chance = pick.round === 1 ? 0.45 : 0.35;
  if (Math.random() > chance) return null;

  const myPool = draftOrder.filter((p) => p.team === myTeam && p.pick > pick.pick && p.round <= rounds);
  const cost = value(pick);            // they called you, so they ask a fair price
  const { pkg, total } = buildPackage(myPool, cost);
  if (total < cost || pkg.length > 3) return null;
  return { pick, target, pkg, total, myNext: draftOrder[myNextIndex] };
}

function maybeMoveUpCall(pick) {
  const call = findMoveUpCall(pick);
  if (!call) return false;
  upCallRounds.add(pick.round);
  callOpen = true;
  clearTimeout(draftTimer);

  const team = pick.team;
  const short = HAS_GM ? GM.short(team) : team;
  const t = call.target;
  const over = Math.round(call.total - value(pick));
  const give = call.pkg.map((p) => `<span class="offer-pick give">R${p.round} #${p.pick}</span>`).join("");
  statusWithGM(team, "trade", `<b>Pick ${pick.pick} · ${team}</b><span class="status-quote">Taking calls before we pick…</span>`);
  const box = document.getElementById("incoming");
  box.innerHTML = `
    <div class="call-top">
      ${avatar(team, "trade", 48)}
      <div class="call-text">
        <span class="call-label">📞 TRADE OFFER · MOVE UP</span>
        <b class="call-team">${team}</b>
        <span class="call-why">They're on the clock at #${pick.pick} and will move back. Jump up for <b>${t.name}</b> (${t.position}, ${t.college})? He might not last to #${call.myNext.pick}.</span>
      </div>
    </div>
    <div class="call-deal">
      <span class="call-side"><span class="meta">You give</span><span class="offer-picks">${give}</span></span>
      <span class="call-arrow" aria-hidden="true">→</span>
      <span class="call-side"><span class="meta">You get</span><span class="offer-pick">R${pick.round} #${pick.pick}</span></span>
    </div>
    <p class="call-worth meta${over > 0 ? " cost" : ""}">${over > 0 ? `You'd pay ${over.toLocaleString()} pts more than #${pick.pick} is worth on the trade chart.` : "Even trade on the trade chart."}</p>
    <div class="call-buttons">
      <button class="secondary" id="call-no">No thanks</button>
      <button class="accept-button" id="call-yes">Move up</button>
    </div>`;
  box.hidden = false;
  setMyGM("trade");
  countEvent("trade-call-up", "Got a move-up call");
  box.scrollIntoView({ behavior: "smooth", block: "center" });

  document.getElementById("call-no").addEventListener("click", () => {
    hideIncomingCall();
    setMyGM("neutral");
    statusWithGM(team, "neutral", `<b>Pick ${pick.pick} · ${team}</b><span class="status-quote">No deal. The ${short} stay put.</span>`);
    if (!paused && !userPaused) scheduleNext(900);
  });
  document.getElementById("call-yes").addEventListener("click", () => {
    if (draftOrder[nextPick] !== pick || pick.team !== team) return hideIncomingCall();
    countEvent("trade-call-up-accepted", "Took a move-up call");
    hideIncomingCall();
    pick.called = true;                // don't ring you again on the pick you just bought
    acceptTradeUp(pick, call.pkg);
  });
  return true;
}

function statusQuoteAfterDecline(short) {
  const q = document.querySelector("#status .clock-quote");
  if (q) q.textContent = `Told the ${short} no. We're picking.`;
}

function userPick(player) {
  if (!onClock) return;
  onClock = false;
  hideIncomingCall();
  document.getElementById("hints").hidden = true;
  const pick = draftOrder[nextPick];
  makePick(pick, player);
  updatePauseButton();

  // your GM reacts to the pick before the draft moves on
  const label = results[results.length - 1].label;
  const mood = moodForLabel(label);
  const kind = { STEAL: "steal", Value: "value", Fair: "fair", Reach: "reach" }[label];
  setMyGM(mood);
  statusWithGM(myTeam, mood,
    `<b>You took ${player.name} at #${pick.pick} · <span class="label ${label.toLowerCase()}">${label}</span></b><span class="status-quote">${quip(kind)}</span>`,
    "reaction");
  scheduleNext(1600);
}

// ---------- Trades ----------

function value(pick) {
  return tradeChart[pick.pick];
}

// Same as build_package in trades.py: add the smallest pick that closes
// the gap, so nobody overpays by much
function buildPackage(pool, needed) {
  pool = [...pool];
  const pkg = [];
  let total = 0;
  while (total < needed && pool.length > 0) {
    const gap = needed - total;
    const closers = pool.filter((p) => value(p) >= gap);
    let extra;
    if (closers.length > 0) {
      extra = closers.reduce((a, b) => (value(a) <= value(b) ? a : b));
    } else {
      extra = pool.reduce((a, b) => (value(a) >= value(b) ? a : b));
    }
    pkg.push(extra);
    pool = pool.filter((p) => p !== extra);
    total += value(extra);
  }
  return { pkg, total };
}

// A computer team picking soon after this pick sees a player it loves sliding and moves up for him.
// Same rules as cpu_trade_up in draft_logic.py.
function cpuTradeUp(pick) {
  const C = CPU_TRADE, owner = pick.team;
  if (pick.round > 2 || (cpuDone[pick.round] || 0) >= (C.max[pick.round] || 0) || cpuDone.teams.has(owner)) return null;
  if (available.some((p) => p.lock === pick.pick && lockHolds(p))) return null;
  const deal = (later, p) => {
    const need = value(pick) * TRADE_UP_PREMIUM;
    const rest = draftOrder.filter((x) => x.team === later.team && x.pick > later.pick);
    const extra = buildPackage(rest, need - value(later));
    const pkg = [later, ...extra.pkg], total = value(later) + extra.total;
    if (total < need || pkg.length > C.picks) return null;
    cpuDone[pick.round] = (cpuDone[pick.round] || 0) + 1;
    cpuDone.teams.add(later.team); cpuDone.teams.add(owner);
    return { team: later.team, pkg, player: p };
  };
  if (pick.pick === 1 && Math.random() < C.no1) {                      // the #1 pick: a QB-needy team in the top 10 jumps up for the best QB
    const qb = available.slice().sort((a, b) => expertValue(a) - expertValue(b)).slice(0, 8).find((p) => p.position === "QB");
    const seen1 = new Set();
    for (const later of qb ? draftOrder : []) {
      if (later.pick <= 1 || seen1.has(later.team)) continue;
      if (later.pick > 1 + C.window) break;
      seen1.add(later.team);
      if (later.team === myTeam || later.team === owner || FRANCHISE_QB.has(later.team) || !(needs[later.team] || []).slice(0, 3).includes("QB")) continue;
      const got = deal(later, qb);
      if (got) return got;
    }
  }
  const best = available.slice().sort((a, b) => expertValue(a) - expertValue(b)).slice(0, 3);
  const seen = new Set();                                              // each team only with its very next pick
  for (const later of draftOrder) {
    if (later.pick <= pick.pick) continue;
    if (later.pick > pick.pick + C.window) break;
    if (seen.has(later.team)) continue;
    seen.add(later.team);
    if (later.pick - pick.pick < 2) continue;                          // nobody trades up one spot
    if (later.team === myTeam || later.team === owner || cpuDone.teams.has(later.team)) continue;
    const tn = needs[later.team] || [];
    for (const p of best) {
      if (later.pick - expertValue(p) < C.gap) continue;               // he'd probably still be there
      if ((needs[owner] || [])[0] === p.position) continue;            // the team on the clock wants him too
      let odds;
      if (p.position === "QB") {
        if (FRANCHISE_QB.has(later.team) || !tn.slice(0, 3).includes("QB")) continue;
        odds = C.odds.QB;
      } else {
        const i = tn.indexOf(p.position);
        if (i < 0 || i > 1) continue;
        odds = C.odds[i];
      }
      if (Math.random() >= odds) continue;
      const need = value(pick) * TRADE_UP_PREMIUM;
      // they always give up their next pick (the one they're moving up from), plus whatever else it takes
      const rest = draftOrder.filter((x) => x.team === later.team && x.pick > later.pick);
      const extra = buildPackage(rest, need - value(later));
      const pkg = [later, ...extra.pkg], total = value(later) + extra.total;
      if (total < need || pkg.length > C.picks) continue;
      cpuDone[pick.round] = (cpuDone[pick.round] || 0) + 1;
      cpuDone.teams.add(later.team); cpuDone.teams.add(owner);
      return { team: later.team, pkg, player: p };
    }
  }
  return null;
}

// Teams picking soon after you offer their pick plus extras to match yours
function findTradeOffers(myPick) {
  const myValue = value(myPick);
  const offers = [];
  const seen = new Set();

  for (const p of draftOrder) {
    if (p.pick <= myPick.pick) continue;
    if (p.pick > myPick.pick + TRADE_WINDOW) break;
    if (p.team === myTeam || seen.has(p.team)) continue;
    seen.add(p.team);

    const theirOthers = draftOrder.filter((x) => x.team === p.team && x.pick > p.pick && x.round <= rounds);
    const extras = buildPackage(theirOthers, myValue - value(p));
    const total = value(p) + extras.total;
    if (total >= myValue) {
      offers.push({ team: p.team, picks: [p, ...extras.pkg], total });
    }
    if (offers.length === 3) break;
  }
  return offers;
}

// Your pick goes to them, their picks come to you
function makeTrade(myPick, offer) {
  hideIncomingCall();
  myPick.from = myPick.from || myTeam;
  myPick.team = offer.team;
  for (const p of offer.picks) {
    p.from = p.from || offer.team;
    p.team = myTeam;
  }
  renderMine();
}

function openTradeSheet() {
  if (callOpen) hideIncomingCall();   // opening trades hangs up the phone
  paused = true;               // stop the draft while you look at trades
  clearTimeout(draftTimer);
  setMyGM("trade");
  tradeTab = onClock ? "down" : "up";
  renderTradeSheet();
  document.getElementById("trade-sheet").hidden = false;
}

function closeTradeSheet() {
  document.getElementById("trade-sheet").hidden = true;
  setMyGM(onClock ? "focused" : "neutral");
  paused = false;
  if (!onClock && !userPaused) scheduleNext(pickDelay());   // pick up where the draft left off
}

function renderTradeSheet() {
  document.getElementById("tab-down").className = tradeTab === "down" ? "tab active" : "tab";
  document.getElementById("tab-up").className = tradeTab === "up" ? "tab active" : "tab";
  if (tradeTab === "down") {
    renderTradeDown();
  } else {
    renderTradeUp();
  }
}

function renderTradeDown() {
  const worth = document.getElementById("trade-worth");
  const box = document.getElementById("trade-offers");
  box.innerHTML = "";

  if (!onClock) {
    document.getElementById("trade-title").textContent = "Trade down";
    worth.innerHTML = "";
    box.innerHTML = '<p class="meta">You can trade down when you\'re on the clock.</p>';
    return;
  }

  const myPick = draftOrder[nextPick];
  const myValue = value(myPick);
  const offers = findTradeOffers(myPick);
  document.getElementById("trade-title").textContent = `Trade down from #${myPick.pick}`;
  worth.innerHTML = `<span>Your pick is worth</span><b>${Math.round(myValue).toLocaleString()} pts</b>`;

  if (offers.length === 0) {
    box.innerHTML = '<p class="meta">No teams want to trade up right now.</p>';
  }
  for (const offer of offers) {
    const diff = Math.round(offer.total - myValue);
    const card = document.createElement("div");
    card.className = "offer";
    card.innerHTML = `
      <div class="offer-top">
        <span class="offer-who">${avatar(offer.team, "trade", 40)}<span class="offer-team">${offer.team}</span></span>
        <span class="offer-diff">+${diff}</span>
      </div>
      <div class="offer-picks">${offer.picks.map((p) => `<span class="offer-pick">#${p.pick}</span>`).join("")}</div>
      <div class="offer-bottom">
        <span class="meta">${Math.round(offer.total).toLocaleString()} pts total</span>
      </div>`;
    const accept = document.createElement("button");
    accept.className = "accept-button";
    accept.textContent = "Accept";
    accept.addEventListener("click", () => acceptTrade(myPick, offer));
    card.querySelector(".offer-bottom").appendChild(accept);
    box.appendChild(card);
  }
}

// Picks coming up before your next one that you could move up to
function renderTradeUp() {
  const worth = document.getElementById("trade-worth");
  const box = document.getElementById("trade-offers");
  box.innerHTML = "";
  document.getElementById("trade-title").textContent = "Trade up";

  const inDraft = (p) => p.round <= rounds;
  let myNextIndex = draftOrder.findIndex((p, i) => i >= nextPick && p.team === myTeam && inDraft(p));
  if (myNextIndex === -1) myNextIndex = draftOrder.length;

  if (myNextIndex === nextPick) {
    worth.innerHTML = "";
    box.innerHTML = '<p class="meta">You\'re already on the clock. Nothing to move up to.</p>';
    return;
  }

  const myNext = draftOrder[myNextIndex];
  worth.innerHTML = myNext
    ? `<span>Your next pick is #${myNext.pick}</span><b>${Math.round(value(myNext)).toLocaleString()} pts</b>`
    : "<span>You have no more picks in this draft</span>";

  const targets = draftOrder.slice(nextPick, myNextIndex).filter(inDraft).slice(-8);   // the 8 picks right before yours
  for (const target of targets) {
    const myPool = draftOrder.filter((p) => p.team === myTeam && p.pick > target.pick && inDraft(p));
    const cost = value(target) * TRADE_UP_PREMIUM;
    const { pkg, total } = buildPackage(myPool, cost);
    const affordable = total >= cost;

    const card = document.createElement("div");
    card.className = affordable ? "offer" : "offer unaffordable";
    card.innerHTML = `
      <div class="offer-top">
        <span class="offer-who">${avatar(target.team, "trade", 40)}<span class="offer-team">#${target.pick} · ${target.team}</span></span>
        <span class="meta">${Math.round(value(target)).toLocaleString()} pts</span>
      </div>
      <div class="offer-bottom">
        <span class="meta">${affordable ? "You give " + pkg.map((p) => "#" + p.pick).join(", ") : "Not enough picks"}</span>
      </div>`;
    if (affordable) {
      const accept = document.createElement("button");
      accept.className = "accept-button";
      accept.textContent = "Move up";
      accept.addEventListener("click", () => acceptTradeUp(target, pkg));
      card.querySelector(".offer-bottom").appendChild(accept);
    }
    box.appendChild(card);
  }
}

function showTradeMessage(text) {
  setMyGM("happy");
  statusWithGM(myTeam, "happy", `<b>${text}</b><span class="status-quote">${quip("tradeDone")}</span>`, "traded");
}

function acceptTrade(myPick, offer) {
  makeTrade(myPick, offer);
  document.getElementById("trade-sheet").hidden = true;
  onClock = false;
  paused = false;
  userPaused = false;
  updatePauseButton();
  document.getElementById("hints").hidden = true;
  showTradeMessage(`Trade! #${myPick.pick} to ${offer.team} for ${offer.picks.map((p) => "#" + p.pick).join(", ")}`);
  renderMine();
  renderBoard();
  scheduleNext(1500);   // pause so you can read the trade
}

function acceptTradeUp(target, pkg) {
  const other = target.team;
  target.from = target.from || other;
  target.team = myTeam;
  for (const p of pkg) {
    p.from = p.from || myTeam;
    p.team = other;
  }
  document.getElementById("trade-sheet").hidden = true;
  paused = false;
  userPaused = false;
  updatePauseButton();
  renderMine();
  showTradeMessage(`Trade! You move up to #${target.pick}, sending ${pkg.map((p) => "#" + p.pick).join(", ")} to ${other}`);
  scheduleNext(1500);
}

function showDraftComplete() {
  document.getElementById("action-bar").hidden = true;
  statusWithGM(myTeam, "neutral", `<b>Draft complete</b><span class="status-quote">Grading every team…</span>`);
  setTimeout(showResults, 900);
}

// ---------- Screen 3: grades ----------

function average(numbers) {
  return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}

// Same curve as show_grades in draft_logic.py
function gradeTeams() {
  const byTeam = {};
  for (const r of results) {
    if (!byTeam[r.team]) byTeam[r.team] = [];
    byTeam[r.team].push(r.score);
  }

  const teams = Object.keys(byTeam).map((name) => ({
    name,
    avg: average(byTeam[name]),
    picks: byTeam[name].length,
  }));
  teams.sort((a, b) => b.avg - a.avg);

  teams.forEach((t, i) => {
    const spot = i / teams.length;   // 0 = best, close to 1 = worst
    if (spot < 0.20) t.grade = "A";
    else if (spot < 0.45) t.grade = "B";
    else if (spot < 0.75) t.grade = "C";
    else if (spot < 0.92) t.grade = "D";
    else t.grade = "F";
    t.place = i + 1;
  });
  return teams;
}

// every computer-to-computer trade this draft, under your grade
function tradeRecap() {
  const old = document.getElementById("trade-recap");
  if (old) old.remove();
  const done = draftOrder.filter((p) => p.trade && p.round <= rounds);
  const anchor = document.getElementById("my-grade-detail");
  if (!done.length || !anchor) return;
  const sh = (t) => (HAS_GM ? GM.short(t) : t);
  const box = document.createElement("div");
  box.id = "trade-recap";
  box.className = "trade-recap";
  box.innerHTML = `<p class="trade-recap-h">🔁 TRADES THIS DRAFT · ${done.length}</p>` + done.map((p) => {
    const r = results.find((x) => x.pick === p);
    return `<p><b>${sh(p.team)}</b> moved up to #${p.pick} with the ${sh(p.trade.from)} (${p.trade.gave.map((n) => "#" + n).join(", ")})${r ? ` for <b>${r.player.name}</b>` : ""}</p>`;
  }).join("");
  anchor.parentNode.insertBefore(box, anchor.nextSibling);
}

function showResults() {
  setTimeout(tradeRecap, 0);
  const teams = gradeTeams();
  const me = teams.find((t) => t.name === myTeam);
  const mine = results.filter((r) => r.team === myTeam);

  document.getElementById("results-eyebrow").textContent =
    `DRAFT COMPLETE · ${rounds} ${rounds === 1 ? "ROUND" : "ROUNDS"}`;
  document.getElementById("my-team-name").textContent = myTeam;

  const gradeGM = document.getElementById("grade-gm");
  const quote = document.getElementById("grade-quote");
  const myMood = me ? moodForGrade(me.grade) : "neutral";
  gradeGM.innerHTML = HAS_GM ? GM.img(myTeam, myMood, 100, "", gmName(myTeam)) : "";
  gradeGM.hidden = !HAS_GM;
  const kind = myMood === "happy" ? "gradeHigh" : myMood === "neutral" ? "gradeMid" : "gradeLow";
  quote.textContent = me && HAS_GM ? `“${quip(kind)}”` : "";
  quote.hidden = !quote.textContent;

  if (me) {
    const needsFilled = mine.filter((r) => r.filledNeed).length;
    document.getElementById("my-grade").textContent = me.grade;
    document.getElementById("my-grade").className = `grade-letter grade-${me.grade.toLowerCase()}`;
    document.getElementById("my-grade-detail").innerHTML =
      `${me.avg.toFixed(2)} points per pick<br>${me.place} of ${teams.length} · ${needsFilled} ${needsFilled === 1 ? "need" : "needs"} filled`;
    saveMock(me, mine, teams.length);
    countEvent("finished-draft", "Finished a mock draft");
    lastResult = { me, mine, of: teams.length };
  } else {
    lastResult = null;
    document.getElementById("my-grade").textContent = "–";
    document.getElementById("my-grade-detail").textContent = "You had no picks in these rounds.";
  }

  // Your class
  const classList = document.getElementById("my-class");
  classList.innerHTML = "";
  for (const r of mine) {
    const li = document.createElement("li");
    li.className = "player";
    li.innerHTML = `
      <span class="rank">#${r.pick.pick}</span>
      <div class="info">
        <span class="name">${r.player.name}</span>
        <span class="meta">${r.player.position} · ${r.player.college} · rank ${r.player.rank}</span>
      </div>
      <span class="label-pill ${r.label.toLowerCase()}">${r.label}</span>`;
    classList.appendChild(li);
  }

  // All teams
  const all = document.getElementById("all-grades");
  all.innerHTML = "";
  for (const t of teams) {
    const li = document.createElement("li");
    li.className = t.name === myTeam ? "grade-row mine" : "grade-row";
    li.innerHTML = `
      ${avatar(t.name, moodForGrade(t.grade), 30)}
      <span class="grade-small grade-${t.grade.toLowerCase()}">${t.grade}</span>
      <span class="grade-row-name">${t.name}</span>
      <span class="grade-row-avg">${t.avg.toFixed(2)}</span>`;
    all.appendChild(li);
  }

  document.getElementById("share-button").hidden = !lastResult;
  document.getElementById("draft-screen").hidden = true;
  document.getElementById("results-screen").hidden = false;
  window.scrollTo(0, 0);
}

function viewPicks() {
  document.getElementById("results-screen").hidden = true;
  document.getElementById("draft-screen").hidden = false;
  window.scrollTo(0, 0);
}

function newMock() {
  document.getElementById("results-screen").hidden = true;
  document.getElementById("draft-screen").hidden = true;
  document.getElementById("setup-screen").hidden = false;
  currentFilter = "All";
  renderSetup();
  window.scrollTo(0, 0);
}

// Every pick so far, left to right, oldest first.
// Only new picks get added, so long drafts stay fast on phones.
function renderFeed() {
  const ticker = document.getElementById("feed");

  if (results.length === 0) {
    ticker.innerHTML = '<div class="tick empty">Picks show up here</div>';
    ticker.dataset.count = "0";
    return;
  }

  let shown = Number(ticker.dataset.count || 0);
  if (shown === 0) ticker.innerHTML = "";

  for (let i = shown; i < results.length; i++) {
    const { pick, team, player, label } = results[i];
    const card = document.createElement("div");
    card.className = team === myTeam ? "tick mine" : "tick";
    card.innerHTML = `
      ${avatar(team, moodForLabel(label), 32)}
      <span class="tick-text">
        <span class="tick-top">${pick.trade ? "🔁 " : ""}${pick.pick} · ${HAS_GM ? GM.short(team) : team}</span>
        <span class="tick-name">${player.name}</span>
        <span class="tick-bottom">${player.position} · <span class="label ${label.toLowerCase()}">${label}</span></span>
        ${pick.trade ? `<span class="tick-trade">Traded up from ${HAS_GM ? GM.short(pick.trade.from) : pick.trade.from}</span>` : ""}
      </span>`;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `More about ${player.name}`);
    card.addEventListener("click", () => openPlayerCard(player));
    card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPlayerCard(player); } });
    ticker.appendChild(card);
  }
  ticker.dataset.count = String(results.length);

  // slide to the newest pick: on the right on phones, at the bottom on desktop
  ticker.scrollLeft = ticker.scrollWidth;
  ticker.scrollTop = ticker.scrollHeight;
  renderMine();
}

// Your own picks so far, plus the picks you still have coming
function renderMine() {
  const list = document.getElementById("mine-list");
  const label = document.getElementById("my-picks-label");
  if (!list) return;
  const made = results.filter((r) => r.team === myTeam);
  const coming = draftOrder.slice(nextPick).filter((p) => p.team === myTeam && p.round <= rounds);
  label.textContent = made.length ? `YOUR PICKS · ${made.length}` : "YOUR PICKS";
  list.innerHTML = "";

  for (const { pick, player, label: value } of made) {
    const li = document.createElement("li");
    li.className = "mine-row";
    li.tabIndex = 0;
    li.setAttribute("role", "button");
    li.setAttribute("aria-label", `More about ${player.name}`);
    li.innerHTML = `
      <span class="mine-slot">R${pick.round}<b>#${pick.pick}</b></span>
      <span class="mine-text">
        <span class="mine-name">${player.name}</span>
        <span class="mine-meta">${player.position} · ${player.college} · <span class="label ${value.toLowerCase()}">${value}</span></span>
      </span>`;
    li.addEventListener("click", () => openPlayerCard(player));
    li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPlayerCard(player); } });
    list.appendChild(li);
  }
  coming.forEach((pick, i) => {
    const li = document.createElement("li");
    li.className = "mine-row upcoming";
    const now = i === 0 && onClock;
    li.innerHTML = `
      <span class="mine-slot">R${pick.round}<b>#${pick.pick}</b></span>
      <span class="mine-text"><span class="mine-name">${now ? "On the clock" : "Still to come"}</span></span>`;
    if (now) li.classList.add("now");
    list.appendChild(li);
  });
  if (!made.length && !coming.length) {
    list.innerHTML = '<li class="mine-row upcoming"><span class="mine-text"><span class="mine-name">No picks left. Try a trade.</span></span></li>';
  }
  // keep your newest pick in view
  const done = list.querySelectorAll(".mine-row:not(.upcoming)");
  const last = done[done.length - 1];
  if (last) list.scrollLeft = Math.max(0, last.offsetLeft - 20);
}

// ---------- Screen 2: the big board ----------

function renderFilters() {
  const box = document.getElementById("filters");
  box.innerHTML = "";
  for (const pos of POSITIONS) {
    const button = document.createElement("button");
    button.textContent = pos;
    button.className = pos === currentFilter ? "filter active" : "filter";
    button.addEventListener("click", () => {
      currentFilter = pos;
      renderFilters();
      renderBoard();
    });
    box.appendChild(button);
  }
}

function renderBoard() {
  const pool = available.length ? available : allPlayers;
  let shown = pool;
  if (currentFilter !== "All") {
    shown = pool.filter((p) => p.position === currentFilter);
  }

  const label = document.getElementById("board-label");
  label.textContent = currentFilter === "All" ? "BIG BOARD" : `${currentFilter} · ${shown.length} PLAYERS`;

  const board = document.getElementById("board");
  board.innerHTML = "";
  for (const p of shown) {
    const li = document.createElement("li");
    li.className = "player";
    const isNeed = onClock && needs[myTeam].includes(p.position);
    li.innerHTML = `
      <span class="rank">${p.rank}</span>
      <button class="info player-open" aria-label="More about ${p.name}">
        <span class="name">${p.name}</span>
        <span class="meta">${p.position} · ${p.college}${p.adp && p.adp.avg ? ` · ADP ${p.adp.avg.toFixed(1)}` : ""}</span>
      </button>
      ${isNeed ? '<span class="need-tag">NEED</span>' : ""}`;
    li.querySelector(".player-open").addEventListener("click", () => openPlayerCard(p));

    if (onClock) {
      const button = document.createElement("button");
      button.className = "draft-button";
      button.textContent = "Draft";
      button.addEventListener("click", () => userPick(p));
      li.appendChild(button);
    }
    board.appendChild(li);
  }
}

// ---------- Player cards ----------

let cardWasPaused = false;   // was the draft already stopped when the card opened?

function feetInches(h) {
  const [ft, inch] = String(h || "").split("-");
  return ft && inch !== undefined ? `${ft}'${inch}"` : (h || "—");
}

function openPlayerCard(player) {
  // stop the draft while you read, like the trade panel
  cardWasPaused = paused;
  paused = true;
  clearTimeout(draftTimer);
  renderPlayerCard(player);
  document.getElementById("player-sheet").hidden = false;
  document.getElementById("close-player").focus();
}

function closePlayerCard() {
  document.getElementById("player-sheet").hidden = true;
  paused = cardWasPaused;
  const draftRunning = !document.getElementById("draft-screen").hidden && !document.getElementById("action-bar").hidden;
  if (draftRunning && !paused && !onClock && !userPaused) scheduleNext(pickDelay());
}

// ---------- Player stats on the card ----------

// which stats to show for each position, best first: [label, how to get it]
const OFFENSE_LINE = ["OT", "IOL", "OL", "OG", "C"];
const STAT_SETS = {
  QB: [["Pass yds", (s) => s.pass_yds], ["Pass TD", (s) => s.pass_td], ["INT", (s) => s.pass_int],
       ["Comp %", (s) => (s.pass_cmp && s.pass_att ? (100 * s.pass_cmp / s.pass_att).toFixed(1) : null)],
       ["Rush yds", (s) => s.rush_yds], ["Rush TD", (s) => s.rush_td]],
  RB: [["Rush yds", (s) => s.rush_yds], ["Rush TD", (s) => s.rush_td],
       ["Yds/carry", (s) => (s.rush_yds && s.rush_att ? (s.rush_yds / s.rush_att).toFixed(1) : null)],
       ["Catches", (s) => s.rec], ["Rec yds", (s) => s.rec_yds]],
  CATCH: [["Catches", (s) => s.rec], ["Rec yds", (s) => s.rec_yds], ["Rec TD", (s) => s.rec_td],
          ["Yds/catch", (s) => (s.rec_yds && s.rec ? (s.rec_yds / s.rec).toFixed(1) : null)],
          ["Rush yds", (s) => s.rush_yds]],
  RUSH: [["Sacks", (s) => s.sacks], ["TFL", (s) => s.tfl], ["Tackles", (s) => s.tackles],
         ["INT", (s) => s.def_int], ["PBU", (s) => s.pass_breakups]],
  LB: [["Tackles", (s) => s.tackles], ["TFL", (s) => s.tfl], ["Sacks", (s) => s.sacks],
       ["INT", (s) => s.def_int], ["PBU", (s) => s.pass_breakups]],
  DB: [["INT", (s) => s.def_int], ["PBU", (s) => s.pass_breakups], ["Tackles", (s) => s.tackles],
       ["TFL", (s) => s.tfl], ["Sacks", (s) => s.sacks]],
};

function statSet(position) {
  if (position === "QB") return STAT_SETS.QB;
  if (position === "RB") return STAT_SETS.RB;
  if (position === "WR" || position === "TE") return STAT_SETS.CATCH;
  if (position === "EDGE" || position === "IDL" || position === "DL") return STAT_SETS.RUSH;
  if (position === "LB") return STAT_SETS.LB;
  return STAT_SETS.DB;   // CB, S
}

function statText(v) {
  if (typeof v === "string") return v;
  return Number.isInteger(v) ? v.toLocaleString("en-US") : String(v);
}

// where he went across the 1,000 simulated drafts (auto_mocks.py)
function adpLine(player) {
  const a = player.adp;
  if (!a) return "";
  if (!a.avg) return `<p class="pc-soon">He went undrafted in all 1,000 simulated drafts.</p>`;
  const often = a.pct < 100 ? ` He was drafted in ${a.pct}% of them.` : "";
  return `<p class="pc-soon"><b>In 1,000 simulated drafts</b> he went between picks ${a.min} and ${a.max}, ` +
    `most often to the ${a.team} (${a.teamPct}%).${often}</p>`;
}

function statsSection(player) {
  const s = player.stats;
  const season = s && s.season ? s.season : 2025;
  if (!s) {
    const why = OFFENSE_LINE.includes(player.position)
      ? "Offensive linemen don't get box-score stats."
      : "No stats for him yet.";
    return `<h3 class="pc-label">${season} STATS</h3><p class="pc-soon">${why}</p>`;
  }
  const tiles = statSet(player.position)
    .map(([label, get]) => [label, get(s)])
    .filter(([, v]) => v !== null && v !== undefined)
    .slice(0, 5);
  const bits = [];
  if (s.games) bits.push(`${s.games} games`);
  if (s.note) bits.push(s.note.replace(/^\d{4} at /, "at "));
  return `
    <h3 class="pc-label">${season} STATS${bits.length ? `<span class="pc-label-note"> · ${bits.join(" · ")}</span>` : ""}</h3>
    <dl class="pc-stats">${tiles.map(([k, v]) => `<div><dt>${k}</dt><dd>${statText(v)}</dd></div>`).join("")}</dl>`;
}

function renderPlayerCard(player) {
  const samePos = allPlayers.filter((q) => q.position === player.position);   // best first
  const posRank = samePos.indexOf(player) + 1;
  const taken = results.find((r) => r.player === player);
  const swing = Math.max(RANDOMNESS, player.rank * DEEP_RANDOMNESS) * chaosMult();
  const low = Math.max(1, Math.round(player.rank - swing));
  const high = Math.round(player.rank + swing);

  document.getElementById("pc-rank").textContent = `#${player.rank}`;
  document.getElementById("pc-name").textContent = player.name;
  document.getElementById("pc-meta").textContent =
    `${player.position}${posRank} · ${player.college}${player.year ? " · " + player.year : ""}`;

  const facts = [
    ["Big board", `#${player.rank}`],
    ["At ${pos}".replace("${pos}", player.position), `${posRank} of ${samePos.length}`],
    player.adp
      ? ["Avg pick", player.adp.avg ? player.adp.avg.toFixed(1) : "Undrafted"]
      : ["Usually goes", `#${low}–${high}`],
    ["Height", feetInches(player.height)],
    ["Weight", player.weight ? `${player.weight} lb` : "—"],
    ["Draft-day age", player.age ? player.age.toFixed(1) : "—"],
  ];

  // the top players at his position, with him highlighted
  const start = Math.max(0, Math.min(posRank - 3, samePos.length - 6));
  const top = samePos.slice(start, start + 6);
  const best = top[0].rank;
  const bars = top.map((q) => {
    const width = Math.max(12, Math.round(100 * Math.sqrt(best / q.rank)));
    const gone = results.find((r) => r.player === q);
    const note = gone ? `#${gone.pick.pick} ${HAS_GM ? GM.short(gone.team) : gone.team}` : `#${q.rank}`;
    return `
      <li class="pc-bar${q === player ? " me" : ""}${gone ? " gone" : ""}">
        <span class="pc-bar-name">${player.position}${samePos.indexOf(q) + 1} · ${q.name}</span>
        <span class="pc-bar-track"><span style="width:${width}%"></span></span>
        <span class="pc-bar-note">${note}</span>
      </li>`;
  }).join("");

  // during a draft: who's picking soon that needs this position
  let soon = "";
  if (!taken && results.length && nextPick < draftOrder.length) {
    const upcoming = [];
    for (let i = nextPick; i < draftOrder.length && upcoming.length < 3; i++) {
      const pk = draftOrder[i];
      if (pk.round > rounds || pk.team === myTeam) continue;
      if ((needs[pk.team] || []).includes(player.position)) upcoming.push(pk);
    }
    soon = upcoming.length
      ? `<p class="pc-soon"><b>Next teams that need a ${player.position}:</b> ${upcoming.map((pk) => `#${pk.pick} ${HAS_GM ? GM.short(pk.team) : pk.team}`).join(", ")}</p>`
      : `<p class="pc-soon">No team picking soon lists ${player.position} as a need.</p>`;
  }

  const status = taken
    ? `<p class="pc-taken">Drafted #${taken.pick.pick} by the ${taken.team} · <span class="label ${taken.label.toLowerCase()}">${taken.label}</span></p>`
    : "";

  const canDraft = onClock && !taken && available.includes(player);

  document.getElementById("pc-body").innerHTML = `
    ${status}
    <dl class="pc-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    ${adpLine(player)}
    ${statsSection(player)}
    <h3 class="pc-label">TOP ${player.position}s ON THE BOARD</h3>
    <ol class="pc-bars">${bars}</ol>
    ${soon}
    <a class="pc-profile" href="players/${pageSlug(player.name)}.html" target="_blank" rel="noopener">Full profile →</a>
    ${canDraft ? `<button class="start" id="pc-draft">Draft ${player.name}</button>` : ""}`;

  if (canDraft) {
    document.getElementById("pc-draft").addEventListener("click", () => {
      document.getElementById("player-sheet").hidden = true;
      paused = cardWasPaused;
      userPick(player);
    });
  }
}

// ---------- Load everything ----------

async function loadJSON(path) {
  const response = await fetch(path);
  return response.json();
}

async function start() {
  allPlayers = await loadJSON("data/players.json");
  allTeams = await loadJSON("data/teams.json");
  baseOrder = await loadJSON("data/draft_order.json");
  draftOrder = baseOrder;
  tradeChart = await loadJSON("data/trade_chart.json");

  document.getElementById("subtitle").textContent =
    `${allPlayers.length} prospects · ${draftOrder.length} picks`;
  document.getElementById("start-button").addEventListener("click", startDraft);
  setUpSettings();
  document.getElementById("view-picks-button").addEventListener("click", viewPicks);
  document.getElementById("new-mock-button").addEventListener("click", newMock);
  document.getElementById("trade-button").addEventListener("click", openTradeSheet);
  document.getElementById("pause-button").addEventListener("click", togglePause);
  document.getElementById("close-trade").addEventListener("click", closeTradeSheet);
  document.getElementById("close-player").addEventListener("click", closePlayerCard);
  document.getElementById("player-sheet").addEventListener("click", (e) => { if (e.target.id === "player-sheet") closePlayerCard(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !document.getElementById("player-sheet").hidden) closePlayerCard(); });
  document.getElementById("tab-down").addEventListener("click", () => { tradeTab = "down"; renderTradeSheet(); });
  document.getElementById("tab-up").addEventListener("click", () => { tradeTab = "up"; renderTradeSheet(); });
  renderSetup();
  renderHome();
  openFromLink();
}

// links from the team and player pages: ?team=new-york-jets or ?start=1 go straight to setup
function openFromLink() {
  const query = new URLSearchParams(location.search);
  if (!query.has("team") && !query.has("start")) return;
  const team = allTeams.find((t) => pageSlug(t.name) === query.get("team"));
  history.replaceState(null, "", location.pathname);
  openSetup(team ? team.name : undefined);
}

// the same page names build_pages.py uses: "A'Mauri Washington" -> "amauri-washington"
function pageSlug(name) {
  return name.toLowerCase().replace(/['.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

setUpHome();

// works offline once you've opened it (see sw.js)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* fine: the site works without it */ });
  });
}

start();
