"""
Short vertical videos (TikTok / Reels / Shorts / X) built to travel, in four series:

    story <1-7>        Story Mode as a serialized comic, one part per video, each ending on a cliffhanger
    money | who        "$100 million team" | "Who's better?" (talk/nfl.py)
    roast DAL-PHI      two rival GMs, only true stats
    cup <1-9>          the GM tournament; votes go in talk/cup.json
    team "<Team>"      "Three calls": another GM calls with three trade offers for the team's first pick (talk/)
    guess              Guess the NFL player: 5 clues one at a time with a countdown, then the reveal (nfl_guess.json)
    take <kind>        Data hot takes from the sims vs the experts (sleepers, overrated, qbs)
    auto               today's 7 PM video by the weekly rotation: the next Story Mode part / team / hot take
    guess (no name)    the next NFL player nobody has guessed yet (the daily 4 PM video)

    python3 mockdraft/viral.py auto --publish

Writes x_posts/<date>-viral-<key>.mp4, -caption.txt and -title.txt. With --publish it copies the video to
docs/x/, records it in viral_log.json (so the next run moves on) and prints URL:, TITLE:, CAPTION:, XTEXT:.
All music and sounds are Big Head GM's own (docs/games/story/sound). No logos, no real player photos.
"""
import datetime
import json
import math
import os
import re
import shutil
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
DOCS = os.path.join(ROOT, "docs")
STORY = os.path.join(DOCS, "games", "story")
SOUND = os.path.join(STORY, "sound")
OUT = os.path.join(ROOT, "x_posts")
LOG = os.path.join(HERE, "viral_log.json")
W, H, FPS, SR = 1080, 1920, 30, 44100
ANTON = "/usr/share/fonts/truetype/google-fonts/ofl/anton/Anton-Regular.ttf"
INTER = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
INTER_B = "/usr/share/fonts/opentype/inter/Inter-Bold.otf"
ORG = (242, 169, 59)
WHITE = (255, 255, 255)
MUTED = (170, 178, 192)
SITE = "bigheadgm.com"
TAGS = "#NFLDraft #NFL #football"

# ------------------------------------------------------------------ drawing helpers
_fonts = {}


def F(path, size):
    k = (path, size)
    if k not in _fonts:
        _fonts[k] = ImageFont.truetype(path, size)
    return _fonts[k]


def to_bgr(im):
    return np.ascontiguousarray(np.array(im.convert("RGB"))[:, :, ::-1])


def layer():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def lay_np(im):
    a = np.array(im)
    return np.ascontiguousarray(a[:, :, [2, 1, 0, 3]])


def over(fr, lay, k=1.0):
    if lay is None or k <= 0:
        return fr
    a = lay[:, :, 3:4].astype(np.float32) * (k / 255.0)
    return (fr * (1 - a) + lay[:, :, :3] * a).astype(np.uint8)


def ctext(d, y, text, font, fill=WHITE, stroke=0, sfill=(0, 0, 0)):
    tw = d.textlength(text, font=font)
    d.text(((W - tw) / 2, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=sfill)
    return tw


def ctext_parts(d, y, parts, font, stroke=0):
    tw = sum(d.textlength(t, font=font) for t, _ in parts)
    x = (W - tw) / 2
    for t, c in parts:
        d.text((x, y), t, font=font, fill=c, stroke_width=stroke, stroke_fill=(0, 0, 0))
        x += d.textlength(t, font=font)


def wrap(d, text, font, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=font) <= width or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def headline(d, y, text, size=120, width=960, hl=None, stroke=8):
    """big Anton lines, centred; words in `hl` come out orange. Returns the y under the text."""
    f = F(ANTON, size)
    for line in wrap(d, text, f, width):
        parts = [(w + " ", ORG if hl and re.sub(r"\W", "", w.upper()) in hl else WHITE) for w in line.split()]
        parts[-1] = (parts[-1][0].rstrip(), parts[-1][1])
        ctext_parts(d, y, parts, f, stroke)
        y += int(size * 1.06)
    return y


def brand_bg():
    """dark brand backdrop: deep navy, a warm glow and a faint grid (drawn once)"""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    base = np.zeros((H, W, 3), np.float32)
    base[:] = (32, 18, 12)                                   # BGR navy
    g = np.exp(-(((xx - W * 0.5) / 700) ** 2 + ((yy - H * 0.28) / 620) ** 2))
    base += g[:, :, None] * np.array([20, 70, 140], np.float32)
    img = np.clip(base, 0, 255).astype(np.uint8)
    for x in range(0, W, 90):
        cv2.line(img, (x, 0), (x, H), (52, 38, 30), 1)
    for y in range(0, H, 90):
        cv2.line(img, (0, y), (W, y), (52, 38, 30), 1)
    return img


_BG = None


def BG():
    global _BG
    if _BG is None:
        _BG = brand_bg()
    return _BG.copy()


def blurbg(src, dark=0.42):
    h, w = src.shape[:2]
    s = max(W / w, H / h)
    bw, bh = max(W, math.ceil(w * s)), max(H, math.ceil(h * s))
    small = cv2.GaussianBlur(cv2.resize(src, (bw // 4, bh // 4)), (0, 0), 12)
    big = cv2.resize(small, (bw, bh))
    y, x = (bh - H) // 2, (bw - W) // 2
    return cv2.convertScaleAbs(big[y:y + H, x:x + W], alpha=dark)


def load_img(p):
    return to_bgr(Image.open(p))


class Writer:
    def __init__(self, path):
        self.path, self.tmp = path, path + ".part.mp4"
        self.p = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}",
                                   "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                                   "-pix_fmt", "yuv420p", "-f", "mp4", self.tmp], stdin=subprocess.PIPE)
        self.n = 0

    def put(self, fr):
        self.p.stdin.write(fr.tobytes())
        self.n += 1

    def close(self):
        self.p.stdin.close()
        self.p.wait()
        if self.p.returncode:
            raise SystemExit("ffmpeg failed")
        os.replace(self.tmp, self.path)
        return self.n / FPS


# ------------------------------------------------------------------ audio: mixed in code
_snd = {}


def snd(name):
    if name not in _snd:
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", os.path.join(SOUND, name + ".mp3"), "-f", "f32le", "-ac", "2",
                              "-ar", str(SR), "-"], capture_output=True, check=True).stdout
        _snd[name] = np.frombuffer(raw, np.float32).reshape(-1, 2)
    return _snd[name]


def tone(freq, dur, vol=0.35):
    t = np.arange(int(SR * dur)) / SR
    env = np.exp(-t * 18)
    x = (np.sin(2 * np.pi * freq * t) * env * vol).astype(np.float32)
    return np.stack([x, x], 1)


class Mix:
    def __init__(self, dur):
        self.buf = np.zeros((int(SR * dur) + SR, 2), np.float32)
        self.dur = dur

    def add(self, clip, at, vol=1.0, length=None, fin=0.0, fout=0.0, loop=False):
        if isinstance(clip, str):
            clip = snd(clip)
        n0 = int(at * SR)
        n = int((length if length is not None else len(clip) / SR) * SR)
        n = min(n, len(self.buf) - n0)
        if n <= 0:
            return
        if loop and len(clip) < n:
            clip = np.tile(clip, (n // len(clip) + 1, 1))
        seg = clip[:n].copy() * vol
        m = len(seg)
        if fin:
            k = min(m, int(fin * SR)); seg[:k] *= np.linspace(0, 1, k)[:, None]
        if fout:
            k = min(m, int(fout * SR)); seg[m - k:] *= np.linspace(1, 0, k)[:, None]
        self.buf[n0:n0 + m] += seg

    def save(self, path):
        x = self.buf[:int(self.dur * SR)]
        peak = np.max(np.abs(x)) or 1
        if peak > 0.97:
            x = x * (0.97 / peak)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-",
                        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR),     # about as loud as a typical TikTok
                        "-c:a", "aac", "-b:a", "192k", path], input=x.astype(np.float32).tobytes(), check=True)


def mux(video, audio, out):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", video, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                    "-c:a", "copy", "-shortest", "-movflags", "+faststart", out], check=True)
    os.remove(video)
    os.remove(audio)


# ------------------------------------------------------------------ 1. Story Mode episodes
def story_data():
    js = open(os.path.join(DOCS, "games", "story.js"), encoding="utf-8").read()
    a = js.index("const CHAPTERS = [")
    b = js.index("// ---------- the movie")
    c = js.index("const CUES = {")
    d = js.index("CHAPTERS.forEach((ch) => (CUES[ch.n]")
    code = js[a:b] + js[c:d] + "\nprocess.stdout.write(JSON.stringify({CHAPTERS, CUES}));"
    out = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


# each part: chapter, slide indexes (0-based), the hook on the first second, the tease for the next part
EPISODES = {
    1: (1, [0, 1, 4, 5, 6, 11, 12], "THIS NIGHT CHANGED HIS LIFE FOREVER", "WHAT HAPPENED NEXT"),
    2: (1, list(range(13, 21)), "PART 2: IT ALL HAPPENED IN SECONDS", "3 YEARS LATER"),
    3: (1, list(range(21, 28)), "3 YEARS LATER, A COACH RAISED HIM", "THE STATE TITLE GAME"),
    4: (2, list(range(0, 14)), "DOWN 28-6 IN THE STATE TITLE GAME", "14 YEARS EARLIER"),
    5: (2, list(range(14, 25)), "14 YEARS EARLIER, THE DOORBELL RANG", "KICK IT TO 25"),
    6: (2, list(range(25, 30)), "THEY KICKED IT TO 25.", "THE KNOCK"),
    7: (3, list(range(0, 12)), "THEN A COLLEGE COACH KNOCKED", None),
}
HOOK_HL = {"FOREVER", "SECONDS", "COACH", "286", "DOORBELL", "25", "KNOCKED"}


def story_slides(ch):
    """the chapter's slides with picture file, caption, kind and the sound state at each slide"""
    pics, k, out = [], 0, []
    m = a = None
    cues = {}
    for key, cue in DATA["CUES"].get(str(ch["n"]), []):
        idx = next((i for i, s in enumerate(ch["slides"]) if len(s) > 2 and s[2] == key), None)
        if idx is None:
            idx = next((i for i, s in enumerate(ch["slides"]) if not (len(s) > 2 and s[2]) and s[0] and s[0].startswith(key)), None)
        if idx is not None:
            cues[idx] = cue
    for i, s in enumerate(ch["slides"]):
        text, fx = s[0], (s[1] if len(s) > 1 else "")
        if fx == "card":
            f = None
        elif len(s) > 2 and s[2]:
            f = s[2]
        else:
            k += 1
            f = "%02d" % k
        cue = cues.get(i, {})
        if "m" in cue:
            m = cue["m"]
        if "a" in cue:
            a = cue["a"]
        out.append({"text": text, "fx": fx, "file": f, "cue": cue, "m": m, "a": a})
    return out


DATA = None


def narrate(texts):
    """each text read out loud (stereo, SR), or None where there's nothing to read or the voice isn't available"""
    try:
        from talk import engine
        K = engine.voice()
        out = []
        for t in texts:
            t = re.sub(r"[“”\"]", "", t).strip()
            if not re.search(r"[A-Za-z0-9]", t):
                out.append(None)
                continue
            a, r = K.create(engine.spoken(t), voice=engine.VOICE, speed=1.05, lang="en-us")
            nz = np.where(np.abs(a) > .012)[0]
            a = a[max(0, nz[0] - 200):nz[-1] + 1200]
            a = np.interp(np.arange(int(len(a) * SR / r)) * r / SR, np.arange(len(a)), a).astype(np.float32)
            a = a * (0.85 / (np.abs(a).max() or 1))
            out.append(np.stack([a, a], 1))
        return out
    except Exception as e:
        print(f"WARNING-VOICE: no narrator ({type(e).__name__}: {e})")
        return [None] * len(texts)


def make_story(ep, date):
    global DATA
    DATA = DATA or story_data()
    chn, idxs, hook, nxt = EPISODES[ep]
    ch = next(c for c in DATA["CHAPTERS"] if c["n"] == chn)
    slides = [story_slides(ch)[i] for i in idxs]
    base = os.path.join(OUT, f"{date}-viral-story{ep}")
    vw = Writer(base + ".v.mp4")
    # what each slide shows, and for how long
    plan = []
    for s in slides:
        if s["fx"] == "card":
            plan.append((s, 1.7))
        elif s["fx"] == "hold":
            plan.append((s, 1.8))
        elif s["fx"] == "cut":
            plan.append((s, 1.4))
        elif s["text"]:
            plan.append((s, min(8.0, max(2.4, 1.2 + len(s["text"]) * 0.046))))
        else:
            plan.append((s, min(5.0, max(3.2, s["cue"].get("d", 3.8)))))
    said = narrate([s["text"] or "" for s, _ in plan])       # a narrator reads each caption; a slide stays up until he's done
    plan = [(s, max(d, len(v) / SR + 0.55) if v is not None else d) for (s, d), v in zip(plan, said)]
    head_lay = None
    t = 0.0
    starts = []
    for n, (s, d) in enumerate(plan):
        starts.append(t)
        frames = int(round(d * FPS))
        if s["fx"] == "card":
            fr0 = np.zeros((H, W, 3), np.uint8)
            im, dr = layer()
            headline(dr, 860, s["text"], size=130, hl={"YEARS", "LATER", "EARLIER"}, stroke=0)
            L = lay_np(im)
            for i in range(frames):
                vw.put(over(fr0, L, min(1, i / 6)))
            t += d
            continue
        src = load_img(os.path.join(STORY, f"ch{chn}", s["file"] + ".webp"))
        h, w = src.shape[:2]
        bg = blurbg(src)
        im, dr = layer()
        # header: PART n · STORY MODE
        dr.rounded_rectangle((300, 236, 520, 312), radius=38, fill=ORG)
        f = F(ANTON, 52)
        dr.text((410 - dr.textlength(f"PART {ep}", font=f) / 2, 240), f"PART {ep}", font=f, fill=(17, 17, 17))
        dr.text((548, 242), "STORY MODE", font=F(ANTON, 52), fill=WHITE)
        top = 380
        tall = bool(s["text"]) and s["fx"] != "art"     # captioned shots fill a taller frame and pan; drawn speech bubbles stay whole
        ph = 860 if tall else int(h * W / w)
        if s["text"]:
            fcap = F(INTER, 50 if len(s["text"]) < 170 else 44)
            lines = wrap(dr, s["text"], fcap, 930)
            y = top + ph + 54
            lh = int(fcap.size * 1.28)
            dr.rounded_rectangle((50, y - 26, W - 50, y + lh * len(lines) + 14), radius=26, fill=(0, 0, 0, 170))
            for ln in lines:
                ctext(dr, y, ln, fcap)
                y += lh
        L = lay_np(im)
        if n == 0:                                       # the hook sits over the header for the first 2 seconds
            imh, dh = layer()
            dh.rectangle((0, 150, W, 372), fill=(0, 0, 0, 0))
            headline(dh, 128, hook, size=96, width=980, hl=HOOK_HL)
            head_lay = lay_np(imh)
        if tall:
            win = np.zeros((ph, W, 3), np.uint8)
        for i in range(frames):
            tt = i / max(1, frames - 1)
            if tall:                                     # pan across the wide picture inside a 1080 x 860 window
                sc = ph / h * (1.0 + 0.04 * tt)
                vis = W / sc
                x0, x1 = (0.36, 0.64) if n % 2 == 0 else (0.64, 0.36)
                cx = min(max((x0 + (x1 - x0) * tt) * w, vis / 2), w - vis / 2)
                M = np.float32([[sc, 0, W / 2 - sc * cx], [0, sc, ph / 2 - sc * h / 2]])
                cv2.warpAffine(src, M, (W, ph), dst=win, flags=cv2.INTER_LINEAR)
                fr = bg.copy()
                fr[top:top + ph] = win
            else:
                z = 1.0 + 0.045 * tt
                sw, sh = W * z, ph * z
                M = np.float32([[sw / w, 0, (W - sw) / 2], [0, sh / h, top + (ph - sh) / 2]])
                fr = cv2.warpAffine(src, M, (W, H), dst=bg.copy(), borderMode=cv2.BORDER_TRANSPARENT, flags=cv2.INTER_LINEAR)
            if s["fx"] == "cut" and i < 4:
                fr = cv2.addWeighted(fr, 1 - (4 - i) / 5, np.full_like(fr, 255), (4 - i) / 5, 0)
            if n == 0 and i < 66:
                k = 1.0 if i < 56 else (66 - i) / 10
                fr = over(fr, L, 1 - k if i >= 56 else 0)
                fr = over(fr, head_lay, k)
            else:
                fr = over(fr, L, 1)
            vw.put(fr)
        t += d
    # end card
    end_d = 3.0
    last = load_img(os.path.join(STORY, f"ch{chn}", plan[-1][0]["file"] + ".webp")) if plan[-1][0]["file"] else np.zeros((H, W, 3), np.uint8)
    bg = blurbg(last, 0.3)
    im, dr = layer()
    if nxt:
        ctext(dr, 640, f"PART {ep + 1}", F(ANTON, 90), ORG)
        headline(dr, 750, nxt, size=120, width=980, stroke=0)
        ctext(dr, 1030, "is next. Follow so you don't miss it.", F(INTER, 46))
    else:
        headline(dr, 640, "WHAT HAPPENS NEXT IS UP TO YOU", size=110, width=960, hl={"YOU"}, stroke=0)
        ctext(dr, 1030, "Play their careers in Story Mode.", F(INTER, 46))
    dr.rounded_rectangle((190, 1150, 890, 1270), radius=60, fill=ORG)
    f = F(ANTON, 62)
    ctext(dr, 1166, "PLAY STORY MODE FREE", f, (17, 17, 17))
    ctext(dr, 1300, SITE, F(INTER, 52))
    L = lay_np(im)
    for i in range(int(end_d * FPS)):
        vw.put(over(bg, L, min(1, i / 5)))
    total = vw.close()
    # sound: music / ambience follow the game's own cues
    mx = Mix(total)
    mx.add("whoosh", 0, 0.5)
    cur_m = cur_a = None
    m_start = a_start = 0
    segs_m, segs_a = [], []
    for (s, d), st in zip(plan, starts):
        if s["m"] != cur_m or (s["cue"].get("cut")):
            if cur_m:
                segs_m.append((cur_m, m_start, st, bool(s["cue"].get("cut"))))
            cur_m, m_start = s["m"], st
        if s["a"] != cur_a:
            if cur_a:
                segs_a.append((cur_a, a_start, st))
            cur_a, a_start = s["a"], st
        for fx in ([s["cue"]["s"]] if isinstance(s["cue"].get("s"), str) else s["cue"].get("s", [])):
            name, _, at = fx.partition("@")
            mx.add(name, st + float(at or 0), 0.85)
        if s["fx"] == "card":
            mx.add("whoosh", st, 0.6)
    if cur_m:
        segs_m.append((cur_m, m_start, total, False))
    if cur_a:
        segs_a.append((cur_a, a_start, starts[-1] + plan[-1][1]))
    if not segs_m:
        segs_m.append(("night", 0, total, False))
    for name, a0, a1, cut in segs_m:
        mx.add(name, a0, 0.6, length=a1 - a0, fin=0.4, fout=0.05 if cut else 0.6, loop=True)
    for name, a0, a1 in segs_a:
        mx.add(name, a0, 0.22, length=a1 - a0, fin=0.5, fout=0.5, loop=True)
    for v, st in zip(said, starts):
        if v is not None:                                # the music drops while he talks
            a, b = int((st + 0.2) * SR), int((st + 0.2) * SR) + len(v)
            mx.buf[a:b] *= 0.42
            mx.add(v, st + 0.25)
    mx.save(base + ".a.m4a")
    mux(base + ".v.mp4", base + ".a.m4a", base + ".mp4")
    title = f"Story Mode Part {ep}: {hook.title()} #shorts"
    if ep == 1:
        cap = f"Part 1. {hook.capitalize()}. Follow for Part 2 🏈 Play the whole story free at {SITE} #storymode #football #story"
    elif nxt:
        cap = f"Part {ep}. Part {ep + 1} is next, follow so you don't miss it 🏈 Play Story Mode free at {SITE} #storymode #football #story"
    else:
        cap = f"Part {ep}. What happens next is up to you: play their careers in Story Mode, free at {SITE} 🏈 #storymode #football #NFLDraft"
    return base, title, cap


# ------------------------------------------------------------------ data
def players():
    return json.load(open(os.path.join(DOCS, "data", "players.json"), encoding="utf-8"))


def sims():
    return json.load(open(os.path.join(DOCS, "data", "sims.json"), encoding="utf-8"))


SHORT = {"Arizona Cardinals": "Cardinals", "Atlanta Falcons": "Falcons", "Baltimore Ravens": "Ravens", "Buffalo Bills": "Bills",
         "Carolina Panthers": "Panthers", "Chicago Bears": "Bears", "Cincinnati Bengals": "Bengals", "Cleveland Browns": "Browns",
         "Dallas Cowboys": "Cowboys", "Denver Broncos": "Broncos", "Detroit Lions": "Lions", "Green Bay Packers": "Packers",
         "Houston Texans": "Texans", "Indianapolis Colts": "Colts", "Jacksonville Jaguars": "Jaguars", "Kansas City Chiefs": "Chiefs",
         "Las Vegas Raiders": "Raiders", "Los Angeles Chargers": "Chargers", "Los Angeles Rams": "Rams", "Miami Dolphins": "Dolphins",
         "Minnesota Vikings": "Vikings", "New England Patriots": "Patriots", "New Orleans Saints": "Saints", "New York Giants": "Giants",
         "New York Jets": "Jets", "Philadelphia Eagles": "Eagles", "Pittsburgh Steelers": "Steelers", "San Francisco 49ers": "49ers",
         "Seattle Seahawks": "Seahawks", "Tampa Bay Buccaneers": "Buccaneers", "Tennessee Titans": "Titans", "Washington Commanders": "Commanders"}


def music_bed(mx, total, name="kickoff", vol=0.55):
    mx.add(name, 0, vol, length=total, fin=0.2, fout=1.2, loop=True)


def slide_in(frames_fn, n, vw, base_fr):
    for i in range(n):
        vw.put(frames_fn(i, base_fr))


# ------------------------------------------------------------------ 2. "Who do the <team> draft?"
def talk(lines_team, base):
    from talk import engine
    lines, team, nk = lines_team
    print(f"VOICED: {engine.make(lines, base + '.mp4', team, nk):.0f} seconds")


def talked(fn):
    """If the voiced video can't be made, stop. The old silent style never goes out (Topher, Dec 28)."""
    def go(arg, date):
        try:
            return fn(arg, date)
        except Exception as e:
            raise SystemExit(f"VIDEO-FAILED: no video was made ({type(e).__name__}: {e})")
    return go


@talked
def talk_gm(team, date):
    from talk import formats
    nick = SHORT.get(team, team); base = os.path.join(OUT, f"{date}-viral-call-{re.sub(r'[^a-z0-9]+', '-', nick.lower())}")
    v = formats.call(team)
    talk(v, base)
    return base, f"3 offers for the {nick}' pick. 1 is a rip-off #shorts", (f"The {nick}' phone is ringing ☎️ 3 trade offers: 1 steal, 1 rip-off. Which one do you take? "
        f"Comment 1, 2, 3 or HANG UP 👇 Try your own trades free at {SITE} #{nick} #NFL #NFLDraft")


@talked
def talk_nfl(what, date):
    """the four NFL shows in talk/nfl.py"""
    from talk import nfl
    kind, arg = what; tag = "#NFL #football #nfldebate"
    if kind == "money":
        lines, cast, x = nfl.money(arg or date)
        title, cap = f"$100 million. Sign 3. Is {x['star']} worth it?", f"You have $100 million. Sign 3 of these 5 stars 💰 Comment your three 👇 (ratings are ours, prices are made up) {tag}"
    elif kind == "roast":
        a, b = arg.split("-"); lines, cast, x = nfl.roast(a, b); p, q = x["names"]
        title, cap = f"{p} vs. {q} roast battle, but every stat is real", f"{p} vs. {q} roast battle 🔥 4 lines each, and every stat is real. Who won? 👇 #{p} #{q} {tag}"
    elif kind == "who":
        lines, cast, x = nfl.who(arg or date, load_log().get("who_used", [])); WHO_KEYS[:] = x["keys"]
        title, cap = "Who's better? You can't see their names", f"2 real stat lines. No names. Who's better? 👀 Comment who you'd rather have 👇 {tag}"
    else:
        lines, cast, x = nfl.cup(arg)
        title, cap = f"GM Tournament: {x['round'].title()}. You vote", f"32 GMs. 1 champion. You vote 🏆 {', '.join(x['names'])}? Comment your winners 👇 {tag}"
    base = os.path.join(OUT, f"{date}-viral-{kind}" + (f"-{str(arg).lower()}" if kind in ("roast", "cup") else ""))
    talk((lines, cast, ""), base)
    return base, title + " #shorts", cap


WHO_KEYS = []                                             # the pairs in this "Who's better?", so they aren't used again


@talked
def talk_guess(name, date):
    from talk import formats
    p = next(x for x in nfl_pool() if x["name"] == name); base = os.path.join(OUT, f"{date}-viral-guess-{re.sub(r'[^a-z0-9]+', '-', name.lower())}")
    talk(formats.guess(p), base)
    return base, "Guess the NFL Player in 5 Clues #shorts", ("Guess the NFL legend in 5 clues 🏈" if p.get("kind") == "legend" else "Guess the NFL player in 5 clues 🏈") + " 5 points on clue 1, 1 point on clue 5. Comment your points 👇 #NFL #football #guesstheplayer #nflquiz"


@talked
def talk_take(kind, date):
    from talk import formats
    t, _, rows, sub = take_rows(kind); base = os.path.join(OUT, f"{date}-viral-take-{kind}")
    talk(formats.take(t, rows, sub), base)
    return base, f"{t.title().replace('Qbs', 'QBs')} | 2027 NFL Draft #shorts", f"{t.capitalize().replace('qbs', 'QBs')}, by 1,000 simulated drafts. Agree or nah? 👇 {TAGS} #hottake"


def make_team(team, date):
    S = sims()
    slots = [s for s in S["slots"] if s["team"] == team]
    if not slots:
        raise SystemExit(f"{team} has no pick in the sims")
    first = slots[0]
    sections = [first]
    if first["round"] == 1:                     # what the team really ends up with: another team's trade-up at its pick doesn't count
        import sim_targets
        sections = [dict(first, top=sim_targets.early_targets()[team])]
    elif (len(first["top"]) < 2 or first["top"][0][2] >= 90) and len(slots) > 1:
        sections.append(slots[1])
    P = {p["name"]: p for p in players()}
    nick = SHORT.get(team, team)
    key = re.sub(r"[^a-z0-9]+", "-", nick.lower())
    base = os.path.join(OUT, f"{date}-viral-team-{key}")
    vw = Writer(base + ".v.mp4")
    bg = BG()
    # 1. hook (2.2s)
    im, dr = layer()
    ctext(dr, 470, "1,000 SIMULATED DRAFTS SAY", F(ANTON, 64), ORG)
    y = headline(dr, 580, f"THE {nick.upper()} DRAFT…", size=150, width=980, hl={nick.upper()})
    ctext(dr, y + 40, f"Round {first['round']}, pick {first['pick']}", F(INTER, 54), MUTED)
    L1 = lay_np(im)
    for i in range(int(2.4 * FPS)):
        vw.put(over(bg, L1, min(1, i / 4)))
    # 2. for each pick shown: the top candidates, rows slide in, bars fill
    t_each = 1.7
    hits, picks_out = [], []
    t_now = 2.4
    for sec in sections:
        rows = []
        for name, pos, pct in sec["top"][:3]:
            p = P.get(name, {})
            rows.append((name, pos, p.get("college", ""), pct, p.get("rank")))
        picks_out.append((sec["pick"], rows[0]))
        im, dr = layer()
        ctext(dr, 250, f"{nick.upper()} · ROUND 1" if sec["round"] == 1 else f"{nick.upper()} · PICK {sec['pick']}", F(ANTON, 76), ORG)
        ctext(dr, 350, "Who they take most often, trades included", F(INTER, 46), MUTED)
        L2 = lay_np(im)
        row_y = [520, 830, 1140]
        order = list(range(len(rows)))[::-1]            # #3 first, the favourite last
        dur = t_each * len(rows) + 1.1
        for k in range(len(rows)):
            hits.append(t_now + k * t_each)
        for i in range(int(dur * FPS)):
            fr = over(bg, L2, 1)
            im2, d2 = layer()
            for k, j in enumerate(order):
                tt = i / FPS - k * t_each
                if tt < 0:
                    continue
                name, pos, col, pct, rk = rows[j]
                x_off = int(max(0, 1 - tt / 0.18) * 600)
                y = row_y[j]
                hot = j == 0
                d2.rounded_rectangle((60 + x_off, y, W - 60 + x_off, y + 250), radius=30, fill=(28, 34, 48, 235) if not hot else (60, 44, 20, 240),
                                     outline=ORG if hot else (70, 80, 100), width=4)
                d2.text((100 + x_off, y + 26), name, font=F(ANTON, 72 if len(name) < 18 else 60), fill=WHITE)
                d2.text((100 + x_off, y + 116), f"{pos} · {col}" + (f" · #{rk} on our board" if rk else ""), font=F(INTER_B, 36), fill=MUTED)
                fill = min(1, max(0, (tt - 0.2) / 0.7)) * pct
                bx0, bx1, by = 100 + x_off, W - 260 + x_off, y + 180
                d2.rounded_rectangle((bx0, by, bx1, by + 34), radius=17, fill=(255, 255, 255, 40))
                d2.rounded_rectangle((bx0, by, bx0 + max(34, (bx1 - bx0) * fill / 100), by + 34), radius=17, fill=ORG)
                d2.text((W - 230 + x_off, y + 152), f"{fill:.0f}%", font=F(ANTON, 74), fill=ORG if hot else WHITE)
            vw.put(over(fr, lay_np(im2), 1))
        t_now += dur
    # 3. the answer + comment prompt
    im, dr = layer()
    if len(picks_out) == 1:
        pk, (name, pos, col, pct, rk) = picks_out[0]
        ctext(dr, 420, f"THE {nick.upper()} PICK:", F(ANTON, 80), MUTED)
        y = headline(dr, 540, name.upper(), size=150, width=1000, hl=set(re.sub(r"\W", "", w) for w in name.upper().split()))
        ctext(dr, y + 30, f"{pos} · {col}", F(INTER, 56))
        ctext(dr, y + 110, f"in {pct:.0f}% of 1,000 sims", F(INTER, 50), ORG)
    else:
        ctext(dr, 330, f"THE {nick.upper()} HAUL:", F(ANTON, 84), MUTED)
        y = 470
        for pk, (name, pos, col, pct, rk) in picks_out:
            ctext(dr, y, f"PICK {pk}", F(ANTON, 60), ORG)
            y = headline(dr, y + 72, name.upper(), size=110, width=1000)
            ctext(dr, y + 22, f"{pos} · {col} · {pct:.0f}% of sims", F(INTER_B, 40))
            y += 110
    dr.rounded_rectangle((110, 1240, 970, 1380), radius=70, fill=ORG)
    ctext(dr, 1262, "COMMENT YOUR TEAM", F(ANTON, 80), (17, 17, 17))
    ctext(dr, 1420, "I'll do yours next · full mock at " + SITE, F(INTER_B, 40), WHITE)
    L3 = lay_np(im)
    for i in range(int(3.8 * FPS)):
        vw.put(over(bg, L3, min(1, i / 4)))
    total = vw.close()
    mx = Mix(total)
    music_bed(mx, total, "kickoff", 0.5)
    mx.add("whoosh", 0, 0.5)
    for h_ in hits:
        mx.add("hit", h_, 0.45)
    mx.add("cheer", t_now, 0.35, length=3, fout=1.5)
    mx.save(base + ".a.m4a")
    mux(base + ".v.mp4", base + ".a.m4a", base + ".mp4")
    name = picks_out[0][1][0]
    title = f"Who Do the {nick} Draft in 2027? 1,000 Sims Say… #shorts"
    cap = f"1,000 simulated drafts: the {nick} take {name} more than anyone. Comment your team and I'll do yours next 👇 Full mock at {SITE} {TAGS} #{nick}"
    return base, title, cap


# ------------------------------------------------------------------ 3. Guess the prospect
def stat_lines(p):
    pos = p["position"]
    out = []
    for key in ("stats", "stats_prev"):
        s = p.get(key)
        if not s:
            continue
        yr = s.get("season")
        if pos == "QB" and s.get("pass_yds"):
            out.append(f"{yr}: {s['pass_yds']:,} pass yds, {s.get('pass_td', 0)} TD, {s.get('pass_int', 0)} INT")
        elif pos == "RB" and s.get("rush_yds"):
            out.append(f"{yr}: {s['rush_yds']:,} rush yds, {s.get('rush_td', 0)} TD")
        elif pos in ("WR", "TE") and s.get("rec_yds"):
            out.append(f"{yr}: {s.get('rec', 0)} catches, {s['rec_yds']:,} yds, {s.get('rec_td', 0)} TD")
        elif s.get("sacks") is not None and pos in ("EDGE", "IDL", "LB") and (s.get("sacks") or s.get("tackles")):
            out.append(f"{yr}: {s.get('tackles', 0)} tackles, {s.get('tfl', 0)} TFL, {s.get('sacks', 0)} sacks")
        elif pos in ("CB", "S") and (s.get("def_int") is not None or s.get("pass_breakups") is not None):
            out.append(f"{yr}: {s.get('def_int', 0)} INT, {s.get('pass_breakups', 0)} PBU, {s.get('tackles', 0)} tackles")
    return out


def nfl_pool():
    return json.load(open(os.path.join(HERE, "nfl_guess.json"), encoding="utf-8"))["players"]


def guess_pick(used):
    for p in sorted(nfl_pool(), key=lambda p: p.get("order", 9999)):
        if p["name"] not in used:
            return p
    return None


def ftin(inches):
    try:
        n = int(inches)
        return f"{n // 12}-{n % 12}"
    except (TypeError, ValueError):
        return ""


def make_guess(name, date):
    """Guess the NFL player: 5 clues, hardest first, each with a 3-second countdown, then the reveal"""
    p = next(x for x in nfl_pool() if x["name"] == name)
    key = re.sub(r"[^a-z0-9]+", "-", name.lower())
    base = os.path.join(OUT, f"{date}-viral-guess-{key}")
    POSN = {"QB": "Quarterback", "RB": "Running back", "WR": "Wide receiver", "TE": "Tight end", "EDGE": "Edge rusher"}
    college = p["college"].split(";")[0].strip()
    if p.get("kind") == "legend":                       # retired: years played, and the team he spent the most seasons with
        clues = [f"{POSN.get(p['pos'], p['pos'])} · played {p['rookie']}-{p['last']}",
                 f"College: {college}",
                 f"Drafted: {p['draft']}",
                 f"Best year: {p['lines'][0]}",
                 f"Played most of his career for the {p['team']}"]
    else:
        clues = [f"{POSN.get(p['pos'], p['pos'])} · in the NFL since {p['rookie']}",
                 f"College: {college}",
                 f"Drafted: {p['draft']}",
                 p["lines"][0],
                 f"Wears #{p['num']} for the {p['team']}"]
    vw = Writer(base + ".v.mp4")
    bg = BG()
    im, dr = layer()
    y = headline(dr, 150, "GUESS THE NFL PLAYER", size=118, width=900, hl={"GUESS"})
    ctext(dr, y + 30, "5 clues. Comment the clue you got it on.", F(INTER_B, 40), MUTED)
    Lh = lay_np(im)
    clue_t, hook_t = 3.0, 1.3
    card_y = [520 + k * 172 for k in range(5)]
    total_clues = hook_t + clue_t * len(clues)
    for i in range(int(total_clues * FPS)):
        tt = i / FPS
        im2, d2 = layer()
        shown = 0 if tt < hook_t else min(len(clues), int((tt - hook_t) / clue_t) + 1)
        for k in range(len(clues)):
            y0 = card_y[k]
            if k >= shown:                                   # still hidden: an empty card with a question mark
                d2.rounded_rectangle((60, y0, W - 60, y0 + 148), radius=30, fill=(255, 255, 255, 18), outline=(255, 255, 255, 50), width=3)
                d2.ellipse((88, y0 + 34, 168, y0 + 114), fill=(255, 255, 255, 30))
                d2.text((128 - d2.textlength(str(k + 1), font=F(ANTON, 52)) / 2, y0 + 38), str(k + 1), font=F(ANTON, 52), fill=(255, 255, 255, 110))
                d2.text((200, y0 + 40), "?", font=F(ANTON, 60), fill=(255, 255, 255, 90))
                continue
            age = tt - hook_t - k * clue_t
            x_off = int(max(0, 1 - age / 0.16) * 500)
            cur = k == shown - 1
            d2.rounded_rectangle((60 + x_off, y0, W - 60 + x_off, y0 + 148), radius=30, fill=(60, 44, 20, 245) if cur else (28, 34, 48, 245),
                                 outline=ORG if cur else (80, 90, 110), width=4)
            d2.ellipse((88 + x_off, y0 + 34, 168 + x_off, y0 + 114), fill=ORG)
            d2.text((128 + x_off - d2.textlength(str(k + 1), font=F(ANTON, 52)) / 2, y0 + 38), str(k + 1), font=F(ANTON, 52), fill=(17, 17, 17))
            room = W - 60 - 200 - 150                       # always leave space for the countdown circle
            for sz in (46, 42, 38, 34, 30):
                fc = F(INTER, sz)
                if d2.textlength(clues[k], font=fc) <= room:
                    break
            d2.text((200 + x_off, y0 + 74), clues[k], font=fc, fill=WHITE, anchor="lm")
            if cur:                                          # the countdown sits in the newest card
                left = clue_t - age
                cx, cy, r = W - 130 + x_off, y0 + 74, 48
                d2.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, 70), width=8)
                d2.arc((cx - r, cy - r, cx + r, cy + r), -90, -90 + 360 * max(0, left) / clue_t, fill=ORG, width=8)
                n = str(max(1, math.ceil(left)))
                d2.text((cx, cy), n, font=F(ANTON, 54), fill=WHITE, anchor="mm")
        fr = over(bg, Lh, 1)
        vw.put(over(fr, lay_np(im2), 1))
    # reveal
    im, dr = layer()
    ctext(dr, 360, "IT'S…", F(ANTON, 96), MUTED)
    y = headline(dr, 480, name.upper(), size=150, width=1000, hl=set(re.sub(r"\W", "", w) for w in name.upper().split()))
    ctext(dr, y + 46, f"{p['pos']} · {p['team']}" + (" · legend" if p.get("kind") == "legend" else ""), F(INTER, 58))
    ctext(dr, y + 132, p["lines"][0], F(INTER_B, 42), ORG)
    dr.rounded_rectangle((110, 1180, 970, 1320), radius=70, fill=ORG)
    ctext(dr, 1202, "WHICH CLUE GOT YOU?", F(ANTON, 76), (17, 17, 17))
    ctext(dr, 1360, "Comment 1-5 · new one every day", F(INTER_B, 42), WHITE)
    Lr = lay_np(im)
    for i in range(int(3.8 * FPS)):
        fr = bg if i > 2 else cv2.addWeighted(bg, 0.5, np.full_like(bg, 255), 0.5, 0)
        vw.put(over(fr, Lr, min(1, i / 3)))
    total = vw.close()
    mx = Mix(total)
    music_bed(mx, total, "career_col", 0.45)
    for k in range(len(clues)):
        t0 = hook_t + k * clue_t
        mx.add("whoosh", t0, 0.3, length=0.8)
        for s_ in range(3):                                  # one tick per countdown number
            mx.add(tone(1200 if s_ < 2 else 1500, 0.12), t0 + s_, 0.6)
    mx.add("hit", total_clues, 0.7)
    mx.add("cheer", total_clues + 0.1, 0.4, length=3, fout=1.5)
    mx.save(base + ".a.m4a")
    mux(base + ".v.mp4", base + ".a.m4a", base + ".mp4")
    title = "Guess the NFL Player in 5 Clues #shorts"
    cap = ("Guess the NFL legend in 5 clues 🏈" if p.get("kind") == "legend" else "Guess the NFL player in 5 clues 🏈") + " 5 points on clue 1, 1 point on clue 5. Comment your points 👇 #NFL #football #guesstheplayer #nflquiz"
    return base, title, cap


# ------------------------------------------------------------------ 4. Hot takes from the data
def take_rows(kind):
    ps = [p for p in players() if (p.get("adp") or {}).get("avg") and (p.get("expert") or {}).get("avg") and p["expert"].get("n", 0) >= 4]
    if kind == "sleepers":           # first-rounders in our sims that most expert mocks leave out of round 1
        allp = players()
        nmax = max((p.get("expert") or {}).get("n", 0) for p in allp) or 10
        rows = sorted([p for p in allp if (p.get("adp") or {}).get("avg") and p["adp"]["avg"] <= 34],
                      key=lambda p: ((p.get("expert") or {}).get("n", 0), p["adp"]["avg"]))[:5]
        for p in rows:
            p["_info"] = f"In {(p.get('expert') or {}).get('n', 0)} of {nmax} expert mocks  ·  Our sims: pick {p['adp']['avg']:.0f}"
        rows.sort(key=lambda p: p["adp"]["avg"])
        return ("5 FIRST-ROUNDERS EXPERTS ARE SLEEPING ON", {"SLEEPING"}, rows,
                "Most mocks skip them in round 1. Our drafts don't.")
    if kind == "overrated":          # experts take them much earlier than our sims
        rows = sorted([p for p in ps if p["expert"]["avg"] <= 40], key=lambda p: p["expert"]["avg"] - p["adp"]["avg"])[:5]
        return ("5 PLAYERS THE EXPERTS ARE TOO HIGH ON", {"TOO", "HIGH"}, rows,
                "Experts mock them early. Our 1,000 drafts don't.")
    if kind == "qbs":
        rows = sorted([p for p in players() if p["position"] == "QB" and (p.get("adp") or {}).get("avg")], key=lambda p: p["adp"]["avg"])[:5]
        return ("THE 5 QBS GOING FIRST IN 2027", {"QBS"}, rows, "Ranked by where they go in 1,000 simulated drafts.")
    raise SystemExit("take kinds: sleepers, overrated, qbs")


def make_take(kind, date):
    title_txt, hl, rows, sub = take_rows(kind)
    base = os.path.join(OUT, f"{date}-viral-take-{kind}")
    vw = Writer(base + ".v.mp4")
    bg = BG()
    im, dr = layer()
    y = headline(dr, 200, title_txt, size=96, width=1010, hl=hl)
    ctext(dr, y + 34, sub, F(INTER_B, 38), MUTED)
    Lh = lay_np(im)
    hook_t, each = 1.8, 1.9
    order = list(range(len(rows)))[::-1]        # #5 first, #1 last
    total_rows = hook_t + each * len(rows) + 1.0
    for i in range(int(total_rows * FPS)):
        tt = i / FPS
        im2, d2 = layer()
        for k, j in enumerate(order):
            age = tt - hook_t - k * each
            if age < 0:
                continue
            p = rows[j]
            y0 = 560 + j * 190
            x_off = int(max(0, 1 - age / 0.16) * 600)
            hot = j == 0
            d2.rounded_rectangle((50 + x_off, y0, W - 50 + x_off, y0 + 168), radius=28, fill=(60, 44, 20, 240) if hot else (28, 34, 48, 240),
                                 outline=ORG if hot else (80, 90, 110), width=4)
            d2.text((80 + x_off, y0 + 34), str(j + 1), font=F(ANTON, 96), fill=ORG)
            fn = F(ANTON, 60 if len(p["name"]) < 20 else 50)
            d2.text((170 + x_off, y0 + 22), p["name"], font=fn, fill=WHITE)
            d2.text((170 + x_off + d2.textlength(p["name"], font=fn) + 18, y0 + 40), p["position"], font=F(INTER, 36), fill=ORG)
            if p.get("_info"):
                info = p["_info"]
            elif kind == "qbs":
                info = f"{p['college']} · goes around pick {p['adp']['avg']:.0f}"
            else:
                info = f"Experts: pick {p['expert']['avg']:.0f}  ·  Our sims: pick {p['adp']['avg']:.0f}"
            d2.text((170 + x_off, y0 + 104), info, font=F(INTER_B, 34), fill=MUTED)
        fr = over(bg, Lh, 1)
        vw.put(over(fr, lay_np(im2), 1))
    im, dr = layer()
    y = headline(dr, 600, "AGREE OR NAH?", size=150, width=980, hl={"NAH"})
    dr.rounded_rectangle((110, 1000, 970, 1140), radius=70, fill=ORG)
    ctext(dr, 1022, "TELL ME IN THE COMMENTS", F(ANTON, 70), (17, 17, 17))
    ctext(dr, 1190, "Run your own mock at " + SITE, F(INTER_B, 44))
    Le = lay_np(im)
    for i in range(int(3.0 * FPS)):
        vw.put(over(bg, Le, min(1, i / 4)))
    total = vw.close()
    mx = Mix(total)
    music_bed(mx, total, "career_hs" if kind != "qbs" else "kickoff", 0.5)
    mx.add("whoosh", 0, 0.5)
    for k in range(len(rows)):
        mx.add("hit", hook_t + k * each, 0.5 if k < len(rows) - 1 else 0.8)
    mx.save(base + ".a.m4a")
    mux(base + ".v.mp4", base + ".a.m4a", base + ".mp4")
    nice = title_txt.title().replace("Qbs", "QBs")
    title = f"{nice} | 2027 NFL Draft #shorts"
    cap = f"{title_txt.capitalize()}, by 1,000 simulated drafts. Agree or nah? 👇 {TAGS} #hottake"
    return base, title, cap


# ------------------------------------------------------------------ rotation + publishing
NFL_WEEK = {0: "who", 1: "money", 2: "roast", 3: "who", 4: "money", 5: "cup", 6: "roast"}   # the four NFL shows, every day once Story Mode is over (Topher, Dec 29)
ROTATION = {0: "story", 1: "team", 2: "story", 3: "team", 4: "story", 5: "take", 6: "team"}   # Mon..Sun (guess the NFL player has its own daily slot)
TAKES = ["sleepers", "overrated", "qbs"]


def load_log():
    if os.path.exists(LOG):
        return json.load(open(LOG, encoding="utf-8"))
    return {"story_next": 1, "team_next": 0, "guess_used": [], "take_next": 0, "posted": []}


def team_order():
    S = sims()
    seen = []
    for s in S["slots"]:
        if s["team"] not in seen:
            seen.append(s["team"])
    return seen


def can_call(team):
    """is there a team that can make three real offers for this team's first pick?"""
    try:
        from talk import formats
        return bool(formats.offers(team))
    except RuntimeError:
        return False


def choose(log, day):
    if log["story_next"] > max(EPISODES):
        kind = NFL_WEEK[day.weekday()]
        if kind == "cup" and log.get("cup_next", 1) > 9:                  # the tournament is over
            kind = "roast"
        if kind == "roast":
            from talk.nfl import RIVALS
            return "roast", "-".join(RIVALS[log.get("roast_next", 0) % len(RIVALS)])
        return kind, (log.get("cup_next", 1) if kind == "cup" else day.isoformat())
    kind = ROTATION[day.weekday()]
    if kind == "story" and log["story_next"] > max(EPISODES):
        kind = "team"
    if kind == "story":
        return "story", log["story_next"]
    if kind == "team":
        teams = team_order()
        while not can_call(teams[log["team_next"] % len(teams)]):
            log["team_next"] += 1
        return "team", teams[log["team_next"] % len(teams)]
    if kind == "guess":
        p = guess_pick(set(log["guess_used"]))
        return ("guess", p["name"]) if p else ("take", TAKES[log["take_next"] % len(TAKES)])   # pool used up: a hot take
    return "take", TAKES[log["take_next"] % len(TAKES)]


def build(kind, arg, date):
    os.makedirs(OUT, exist_ok=True)
    if kind == "story":
        return make_story(int(arg), date)
    if kind == "team":
        return talk_gm(arg, date)
    if kind in ("money", "roast", "who", "cup"):
        return talk_nfl((kind, arg), date)
    if kind == "guess":
        return talk_guess(arg, date)
    return talk_take(arg, date)


def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    publish = "--publish" in sys.argv
    date = next((x.split("=", 1)[1] for x in sys.argv if x.startswith("--date=")), datetime.date.today().isoformat())
    if not a:
        print(__doc__)
        return
    log = load_log()
    if a[0] == "auto":
        kind, arg = choose(log, datetime.date.fromisoformat(date))
    elif a[0] == "guess" and len(a) == 1:
        kind, arg = "guess", guess_pick(set(log["guess_used"]))["name"]
    else:
        kind, arg = a[0], (a[1] if len(a) > 1 else None)
    base, title, cap = build(kind, arg, date)
    xtext = cap if len(cap) <= 280 else cap[:cap.rfind(" ", 0, 270)] + "…"
    open(base + "-caption.txt", "w", encoding="utf-8").write(cap + "\n")
    open(base + "-title.txt", "w", encoding="utf-8").write(title[:100] + "\n")
    print(f"Made {os.path.relpath(base + '.mp4', ROOT)} ({kind}: {arg})")
    if publish:
        dst = os.path.join(DOCS, "x", os.path.basename(base) + ".mp4")
        shutil.copy(base + ".mp4", dst)
        if kind == "story":
            log["story_next"] = int(arg) + 1
        elif kind == "team":
            log["team_next"] += 1
        elif kind in ("roast", "cup"):
            log[kind + "_next"] = log.get(kind + "_next", 1 if kind == "cup" else 0) + 1
        elif kind == "who":
            log["who_used"] = log.get("who_used", []) + WHO_KEYS
        elif kind == "money":
            pass
        elif kind == "guess":
            log["guess_used"].append(arg)
        else:
            log["take_next"] += 1
        log["posted"].append({"date": date, "kind": kind, "key": str(arg)})
        json.dump(log, open(LOG, "w", encoding="utf-8"), indent=1)
        print("URL: https://bigheadgm.com/x/" + os.path.basename(dst))
    print("TITLE: " + title[:100])
    print("CAPTION: " + cap)
    print("XTEXT: " + xtext)


if __name__ == "__main__":
    main()
