"""Voiced short videos in Big Head GM's own look: a comic strip where big-head GMs talk to each other, each with his own voice.

A video is a list of lines: L(scene, "what is said", props, gap=, who=). scene is one of the pictures in page.html (ring, pair, offer,
think, value, vs, right, file, reveal, list, poster, news, point, cards). who is "a" (the left GM, or the only one), "b" (the right GM)
or "n" (the narrator). props "m" is the two GMs' moods. make(lines, out, cast) records the voices, films the page and mixes the sound;
cast is one team code or two. formats.py writes the lines for each kind of post.

The voices are Kokoro (free, Apache 2.0), run on this computer; the model downloads from GitHub the first time.
"""
import datetime
import importlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "..", "docs"))
CACHE = os.path.expanduser("~/.cache/bhg-voice")
MODEL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
VOICE, SPEED = "am_michael", 1.18                       # the narrator
GM_VOICES = [("am_puck", 1.0), ("am_fenrir", .94), ("am_puck", .91), ("am_fenrir", 1.05), ("bm_george", 1.0), ("am_puck", 1.07)]   # (voice, pitch): every GM always sounds the same
# how the voice should read what a fan would say (names it gets wrong, short forms)
SAY = {"Shedeur": "Shuhdoor", "Jahmyr": "Jahmeer", "Ja'Marr": "Juhmar", "Yhonzae": "Yonzay", "Amon-Ra": "Ahmon Rah", "Tua": "Too uh", "CJ": "C J", "DJ": "D J", "AJ": "A J",
       "TJ": "T J", "JJ": "J J", "KC": "K C", "QBs": "quarterbacks", "QB": "quarterback", "RBs": "running backs", "RB": "running back", "WRs": "receivers", "WR": "receiver", "TEs": "tight ends",
       "TE": "tight end", "OT": "offensive tackle", "IOL": "interior lineman", "EDGE": "edge rusher", "IDL": "defensive tackle", "DL": "defensive lineman", "CB": "cornerback",
       "LB": "linebacker", "S": "safety", "vs": "versus", "vs.": "versus", "TD": "touchdowns", "TDs": "touchdowns", "yds": "yards", "Bucs": "Bucks", "Niners": "Nyners"}
# helmet, jersey, pants, stripe, and the warm colour behind the field. Colours only: no logos.
C = {"ARI": ("#F2F2F2", "#97233F", "#F2F2F2", "#97233F"), "ATL": ("#1B1B1F", "#A71930", "#F2F2F2", "#A71930"), "BAL": ("#1C1230", "#3B2A86", "#F2F2F2", "#C9A43B"), "BUF": ("#F2F2F2", "#1546A0", "#F2F2F2", "#D3223A"),
     "CAR": ("#B9C0C6", "#0A85CA", "#D5DADE", "#16181C"), "CHI": ("#131F38", "#1B2C52", "#F2F2F2", "#E0561A"), "CIN": ("#FB6A1F", "#1B1B1F", "#F2F2F2", "#1B1B1F"), "CLE": ("#FF6A1F", "#5A3114", "#F3E9DC", "#FFFFFF"),
     "DAL": ("#C3CAD2", "#123A78", "#D5DADE", "#123A78"), "DEN": ("#14284B", "#F0561D", "#F2F2F2", "#F0561D"), "DET": ("#B4BCC4", "#0F7ABB", "#D5DADE", "#0F7ABB"), "GB": ("#FFB81C", "#24503F", "#FFB81C", "#24503F"),
     "HOU": ("#10243C", "#17324F", "#F2F2F2", "#C41230"), "IND": ("#F2F2F2", "#12489A", "#F2F2F2", "#12489A"), "JAX": ("#17181B", "#0A7A8A", "#F2F2F2", "#D7A22A"), "KC": ("#E31837", "#C8102E", "#F2F2F2", "#FFB81C"),
     "LAC": ("#F2F2F2", "#1487CF", "#FFC20E", "#FFC20E"), "LAR": ("#1240A8", "#1240A8", "#FFD100", "#FFD100"), "LV": ("#B9C0C6", "#1B1B1F", "#C3CAD2", "#1B1B1F"), "MIA": ("#F2F2F2", "#089199", "#F2F2F2", "#FC5A1B"),
     "MIN": ("#5A2E94", "#5A2E94", "#F2F2F2", "#FFC62F"), "NE": ("#C3CAD2", "#12305C", "#C3CAD2", "#C60C30"), "NO": ("#D3BC8D", "#1B1B1F", "#D3BC8D", "#1B1B1F"), "NYG": ("#17408B", "#17408B", "#DDE1E6", "#C8102E"),
     "NYJ": ("#17704F", "#17704F", "#F2F2F2", "#F2F2F2"), "PHI": ("#0B5A60", "#0B5A60", "#F2F2F2", "#C3CAD2"), "PIT": ("#1B1B1F", "#1B1B1F", "#FFB612", "#FFB612"), "SF": ("#C9A66B", "#AA0F0F", "#C9A66B", "#F2F2F2"),
     "SEA": ("#142A4D", "#142A4D", "#C3CAD2", "#69BE28"), "TB": ("#7A7570", "#C71230", "#B0A89F", "#1B1B1F"), "TEN": ("#4B92DB", "#4B92DB", "#F2F2F2", "#C8102E"), "WAS": ("#6B1A1A", "#6B1A1A", "#FFB612", "#FFB612")}
def host(skip=""):
    """who hosts when the video isn't about one team: a different GM every day"""
    order = [t for t in sorted(C) if t not in (skip, "ARI")]            # white helmets get lost on a white card
    return order[datetime.date.today().toordinal() * 7 % len(order)]



def gm_voice(team, other=None):
    order = sorted(C)
    v = GM_VOICES[order.index(team) % len(GM_VOICES)]
    if other and gm_voice(other)[0] == v[0]:                               # two GMs on screen never share a voice
        v = GM_VOICES[1] if v[0] != "am_fenrir" else GM_VOICES[0]
    return v


def L(scene, say, p=None, gap=.12, cap=None, who="n"):
    return {"s": scene, "say": say, "p": p or {}, "gap": gap, "cap": cap or say, "who": who}


def ordinal(n):
    n = int(n)
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def spoken(t):
    t = re.sub(r"<[^>]+>|[🚨🏈👇🔥📈💤🎯🔒]", "", t).replace("·", ",").replace("–", " to ").replace("—", ", ").replace("&", " and ")
    t = re.sub(r"#(\d+)", r"number \1", t)
    t = re.sub(r"\b(\d+)-(\d+)\b(?! ?(?:yard|year|point|week|game))", r"\1 to \2" if False else r"\1 and \2", t)      # a 14-3 record
    t = re.sub(r"\$(\d[\d.,]*)\s?(million|billion|M|B)\b", lambda m: f"{m[1]} {'million' if m[2][0] in 'mM' else 'billion'} dollars", t)
    return re.sub(r"[A-Za-z][A-Za-z'’.-]*", lambda m: SAY.get(m[0].replace("’", "'"), SAY.get(m[0].rstrip("."), None) and SAY[m[0].rstrip(".")] + ("." if m[0].endswith(".") else "") or m[0]), t)


def voice():
    try:
        import kokoro_onnx, soundfile  # noqa: F401
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "--root-user-action", "ignore", "kokoro-onnx", "soundfile"], check=True)
        importlib.invalidate_caches()                      # without this, Python can't see what was just installed
    from kokoro_onnx import Kokoro
    os.makedirs(CACHE, exist_ok=True)
    for f, size in (("kokoro-v1.0.onnx", 325532387), ("voices-v1.0.bin", 28214398)):
        p = os.path.join(CACHE, f)
        if not os.path.exists(p) or os.path.getsize(p) != size:
            urllib.request.urlretrieve(MODEL + f, p + ".part")
            if os.path.getsize(p + ".part") != size:
                raise RuntimeError(f"the voice file {f} didn't download completely")
            os.replace(p + ".part", p)
    return Kokoro(os.path.join(CACHE, "kokoro-v1.0.onnx"), os.path.join(CACHE, "voices-v1.0.bin"))


BAR = 60 / 92 * 4                                         # one bar of the roast battle's beat, in seconds


def beat(sec, sr):
    """an original drum and bass loop, made from scratch (no samples, nobody's music)"""
    import numpy as np
    n = int(sec * sr) + sr; o = np.zeros(n, np.float32); q = BAR / 4; rs = np.random.RandomState(4)
    x = lambda d: np.arange(int(d * sr)) / sr
    k = x(.32); kick = np.sin(2 * np.pi * (48 * k + 9 * (1 - np.exp(-k * 28)))) * np.exp(-k * 9) * 1.0
    s = x(.2); snare = (rs.randn(len(s)) * .5 * np.exp(-s * 22) + np.sin(2 * np.pi * 185 * s) * .5 * np.exp(-s * 26)) * .8
    h = x(.05); hat = np.diff(rs.randn(len(h) + 1)) * np.exp(-h * 90) * .13
    def put(c, at):
        i = int(at * sr)
        if 0 <= i < n:
            o[i:i + len(c)] += c[:n - i]
    note = [55.0, 55.0, 65.41, 49.0]
    for b in range(int(sec / BAR) + 1):
        t = b * BAR
        for at in (0, 1.5, 2.5) if b % 2 else (0, 1.75, 2.25):
            put(kick, t + at * q)
        put(snare, t + q); put(snare, t + 3 * q)
        for e in range(8):
            put(hat * (1 if e % 2 else .6), t + e * q / 2)
        for at, d in ((0, 1.3), (1.75, .5), (2.5, 1.2)):
            y = x(d * q); w = np.sin(2 * np.pi * note[b % 4] * y) + .35 * np.sin(4 * np.pi * note[b % 4] * y)
            put(w * np.minimum(1, y * 90) * np.minimum(1, (d * q - y) * 30) * .33, t + at * q)
    o = np.tanh(o * .9) * .8
    return np.stack([o, o], 1)


def record(lines, wav, cast):
    """the voice track, and when every line and word starts"""
    import numpy as np
    K = voice()                                              # first: this installs soundfile on a new computer
    import soundfile as sf
    def voices(c):
        return {"n": (VOICE, 1.0), "a": gm_voice(c[0]), "b": gm_voice(c[1], c[0]) if len(c) > 1 else None}
    t, out, T = .05, [], []
    for l in lines:
        a = np.zeros(int(24000 * .01), np.float32)
        if l["say"]:
            nm, pitch = voices(l["p"].get("cast") or cast)[l["who"]]
            lang = "en-gb" if nm[0] == "b" else "en-us"
            a, _ = K.create(spoken(l["say"]), voice=nm, speed=SPEED / pitch, lang=lang)
            if l["p"].get("rap"):                                           # on the beat: every line fits its bar
                sec = np.ptp(np.where(np.abs(a) > .012)[0]) / 24000 / pitch; room = BAR * .95 * (1 if sec < BAR * 1.62 else 2)
                want = max(.95, min(1.85, SPEED * sec / room))
                if want / SPEED > 1.03 or want / SPEED < .8:                 # already fits: keep the first take
                    a, _ = K.create(spoken(l["say"]), voice=nm, speed=want / pitch, lang=lang)
            if pitch != 1:                                                  # higher or lower, at the same pace
                a = np.interp(np.arange(0, len(a) - 1, pitch), np.arange(len(a)), a).astype(np.float32)
            a = a * (.7 / (np.abs(a).max() or 1))
            nz = np.where(np.abs(a) > .012)[0]
            a = a[max(0, nz[0] - 200):nz[-1] + 900]
        d = len(a) / 24000
        ws = l["cap"].split() if l["say"] else []
        w = [len(re.sub(r"\W", "", x)) + 1.6 + (len(x) * 1.2 if re.search(r"\d", x) else 0) + (3.2 if x[-1] in ".?!" else 1.4 if x[-1] == "," else 0) for x in ws]
        if w:
            w[-1] -= min(3.2, max(0, w[-1] - 1))
        c, words = 0, []
        for x, k in zip(ws, w):
            words.append([x, round(t + c / sum(w) * d, 3)])
            c += k
        e = t + max(d + l["gap"], l["p"].get("hold", 0))
        if l["p"].get("rap"):
            e = t + BAR * max(1, int(np.ceil(d / BAR - .06)))
        T.append(dict(s=l["s"], who=l["who"], p=l["p"], t=round(t, 3), d=round(d, 3), e=round(e, 3), w=words))
        out.append((t, a))
        t = e
    buf = np.zeros(int((t + .3) * 24000), np.float32)
    for at, a in out:
        i = int(at * 24000)
        buf[i:i + len(a)] += a[:len(buf) - i]
    sf.write(wav, buf, 24000)
    return {"total": round(t, 2), "L": T}


FILM = r'''
import sys, json, subprocess, base64
from playwright.sync_api import sync_playwright
page, tj, k, n, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
T = json.load(open(tj)); R = T.get("fps", 30); N = round(T["total"] * R); a, z = N * k // n, N * (k + 1) // n; bad = []
ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(R), "-c:v", "mjpeg", "-i", "-", "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "20",
                       "-preset", "veryfast", "-threads", "1", out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={"width": 1080, "height": 1920}); g.on("pageerror", lambda e: bad.append(str(e)))
    g.goto("file://" + page); g.evaluate("t=>{TM=t;return document.fonts.ready}", T)
    for l in T["L"]: g.evaluate("t=>{draw(t)}", l["t"] + .3)
    g.wait_for_timeout(700)
    c = g.context.new_cdp_session(g)
    for i in range(a, z): g.evaluate("t=>{draw(t)}", i / R); ff.stdin.write(base64.b64decode(c.send("Page.captureScreenshot", {"format": "jpeg", "quality": 92, "optimizeForSpeed": True})["data"]))
ff.stdin.close(); rc = ff.wait()
if bad: print(bad[:3], file=sys.stderr)
sys.exit(1 if bad else rc)
'''


def mix(T, wav, out):
    import numpy as np
    sys.path.insert(0, os.path.join(HERE, ".."))
    import viral as V
    SR, tot = V.SR, T["total"]
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", wav, "-af", "highpass=f=80,acompressor=threshold=0.1:ratio=3:attack=5:release=80,volume=2.2", "-f", "f32le", "-ac", "2",
                          "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    vo = np.frombuffer(raw, np.float32).reshape(-1, 2)
    vo = vo * (.8 / (np.abs(vo).max() or 1))
    mx = V.Mix(tot)
    lines = T["L"]
    calm = any(l["s"] == "news" for l in lines)
    if lines[0]["p"].get("rap"):
        mx.add(beat(tot, SR), .05, .27, length=tot, fout=.8)
    else:
        mx.add("kickoff", 0, .3 if calm else .42, length=tot, fin=.15, fout=.8, loop=True)
    env = np.abs(vo).max(1)
    k = int(SR * .05); env = np.convolve(env, np.ones(k) / k, "same"); duck = np.clip(env / .06, 0, 1)
    k = int(SR * .12); duck = np.convolve(duck, np.ones(k) / k, "same"); n = min(len(duck), len(mx.buf))
    mx.buf[:n] *= (1 - .62 * duck[:n])[:, None]
    ring = np.concatenate([(np.sin(2 * np.pi * 1250 * x) + np.sin(2 * np.pi * 1000 * x)) * (np.sin(2 * np.pi * 22 * x) > 0) * .16 for x in [np.arange(int(SR * .62)) / SR]] + [np.zeros(int(SR * .1))]).astype(np.float32)
    ring = np.stack([ring, ring], 1)
    prev = None
    for i, l in enumerate(lines):
        s, p, t, E = l["s"], l["p"], l["t"] - .06, (lines[i + 1]["t"] if i + 1 < len(lines) else tot) - l["t"]
        if p.get("burn"):
            mx.add("cheer", t, .6, length=2.2, fout=.8)
        if s != prev and s not in ("news", "point"):
            mx.add("whoosh", max(0, t - .06), .2, length=.7)
        prev = s
        if s == "ring" and not l["w"]:
            mx.add(ring, max(0, t), .8)
        if p.get("bar") or (s == "file" and p.get("n", -1) >= 0):         # a clock ticking down while you decide
            a, k = (l["t"] + l["d"] + .1 if l["w"] else t + .1), 0
            while a < t + E - .1:
                mx.add(V.tone(1500 if k % 2 else 1150, .05), a, .45); a += .3; k += 1
        if s in ("offer", "file") and not p.get("still") and not p.get("bar"):
            mx.add(V.tone(520, .12), t + .1, .5)
        if s == "roast" and not p.get("still"):
            mx.add("hit", t + .05, .5)
        if s == "blind" and p.get("show") and not p.get("still"):
            mx.add("hit", t + .02, .4); mx.add("hit", t + .92, .4)
        if s == "value":
            mx.add("hit", t + 1.15, .5)
        if s == "right":
            mx.add(V.tone(880, .15), t + .05, .7); mx.add(V.tone(1320, .25), t + .17, .7)
        if s == "news" and i == 0:
            mx.add("hit", t + .02, .5)
        if s == "reveal":
            mx.add("cheer", t, .35, length=2, fout=.8)
    mx.add(vo, 0, 1.0)
    mx.save(out)


def make(lines, out, cast=None, nick="", tries=3):
    """make(), again if something goes wrong (a download that stops, a slow browser). Raises after the last try: there is no old-style backup."""
    for n in range(1, tries + 1):
        try:
            return _make(lines, out, cast, nick)
        except Exception as e:
            print(f"try {n} of {tries} failed ({type(e).__name__}: {e})", flush=True)
            if n == tries:
                raise
            time.sleep(15 * n)


def _make(lines, out, cast=None, nick=""):
    """lines -> out (.mp4, 1080x1920). Raises if anything on the page breaks."""
    cast = [cast] if isinstance(cast, str) else list(cast or [host()])
    with tempfile.TemporaryDirectory() as d:
        T = record(lines, d + "/v.wav", cast)
        T["fps"] = 24 if lines[0]["p"].get("rap") else 30
        T.update(gms="file://" + os.path.join(DOCS, "gms"), B=None)
        T.update(look(cast))
        for l in T["L"]:
            if l["p"].get("cast"):                                        # new GMs from this line on
                l.update(look(l["p"]["cast"]))
        with open(d + "/t.json", "w") as f:
            json.dump(T, f)
        with open(d + "/film.py", "w") as f:
            f.write(FILM)
        n = max(1, min(4, os.cpu_count() or 1))
        ps = [subprocess.Popen([sys.executable, d + "/film.py", os.path.join(HERE, "page.html"), d + "/t.json", str(k), str(n), f"{d}/p{k}.mp4"]) for k in range(n)]
        if any([p.wait() for p in ps]):
            raise RuntimeError("the video page had an error")
        with open(d + "/l.txt", "w") as f:
            f.writelines(f"file '{d}/p{k}.mp4'\n" for k in range(n))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", d + "/l.txt", "-c", "copy", d + "/s.mp4"], check=True)
        mix(T, d + "/v.wav", d + "/a.m4a")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", d + "/s.mp4", "-i", d + "/a.m4a", "-map", "0:v", "-map", "1:a", "-c", "copy", "-movflags", "+faststart", out + ".tmp.mp4"], check=True)
        os.replace(out + ".tmp.mp4", out)
    return T["total"]


def look(cast):
    """what the page needs to draw each GM: his picture, his team's name and its colour"""
    o = {k: dict(gm=t.lower(), nick=NICK[t].upper(), c=panel(t)) for k, t in zip("AB", cast)}
    if len(cast) > 1 and near(o["A"]["c"], o["B"]["c"]):                  # two teams in the same colour: the right one gets its other colour
        alt = [shade(x) for x in C[cast[1]] if not near(shade(x), o["A"]["c"])]
        o["B"]["c"] = (alt or ["#C7772A"])[0]
    return o


def shade(h):                                             # the team colour, never too dark or too bright to read white on
    r, g, b = (int(h[i:i + 2], 16) for i in (1, 3, 5))
    m = max(r, g, b, 1); k = 120 / m
    return "#%02X%02X%02X" % tuple(int(min(150, x * k + 14)) for x in (r, g, b))


def panel(t):
    return shade(C[t][1])


def near(a, b):
    f = lambda h: [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    return sum(abs(x - y) for x, y in zip(f(a), f(b))) < 110


NICK = dict(ARI="Cardinals", ATL="Falcons", BAL="Ravens", BUF="Bills", CAR="Panthers", CHI="Bears", CIN="Bengals", CLE="Browns", DAL="Cowboys", DEN="Broncos", DET="Lions", GB="Packers", HOU="Texans",
            IND="Colts", JAX="Jaguars", KC="Chiefs", LAC="Chargers", LAR="Rams", LV="Raiders", MIA="Dolphins", MIN="Vikings", NE="Patriots", NO="Saints", NYG="Giants", NYJ="Jets", PHI="Eagles",
            PIT="Steelers", SF="49ers", SEA="Seahawks", TB="Buccaneers", TEN="Titans", WAS="Commanders")
