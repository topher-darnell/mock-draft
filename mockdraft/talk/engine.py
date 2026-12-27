"""Voiced short videos: big-head characters, a talking host, captions that light up word by word.

A video is a list of lines: L(scene, "what he says", props, gap=, cap=). scene is one of the pictures in page.html (hook, say, opts,
lock, ans, stamp, bust, board, kickgood, kickbad, throwgood, throwbad, rungood, runbad, clues, reveal, list, news, point, cards, end).
make(lines, out, team=) records the voice, films the page and mixes the sound. formats.py writes the lines for each kind of post.

The voice is Kokoro (free, Apache 2.0), run on this computer; the model downloads from GitHub the first time.
"""
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "..", "docs"))
CACHE = os.path.expanduser("~/.cache/bhg-voice")
MODEL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
VOICE, SPEED = "am_michael", 1.18                       # other good ones: am_puck, am_fenrir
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



def L(scene, say, p=None, gap=.12, cap=None):
    return {"s": scene, "say": say, "p": p or {}, "gap": gap, "cap": cap or say}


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
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--break-system-packages", "kokoro-onnx", "soundfile"], check=True)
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


def record(lines, wav):
    """the voice track, and when every line and word starts"""
    import numpy as np
    import soundfile as sf
    K = voice()
    t, out, T = .05, [], []
    for l in lines:
        a = np.zeros(int(24000 * .01), np.float32)
        if l["say"]:
            a, _ = K.create(spoken(l["say"]), voice=VOICE, speed=SPEED, lang="en-us")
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
        T.append(dict(s=l["s"], p=l["p"], t=round(t, 3), d=round(d, 3), e=round(e, 3), w=words))
        out.append((t, a))
        t = e
    buf = np.zeros(int((t + .3) * 24000), np.float32)
    for at, a in out:
        i = int(at * 24000)
        buf[i:i + len(a)] += a[:len(buf) - i]
    sf.write(wav, buf, 24000)
    return {"total": round(t, 2), "L": T}


FILM = r'''
import sys, json, subprocess
from playwright.sync_api import sync_playwright
page, tj, k, n, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
T = json.load(open(tj)); N = round(T["total"] * 30); a, z = N * k // n, N * (k + 1) // n; bad = []
ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "20",
                       "-preset", "veryfast", "-threads", "1", out], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={"width": 1080, "height": 1920}); g.on("pageerror", lambda e: bad.append(str(e)))
    g.goto("file://" + page); g.evaluate("t=>{TM=t;return document.fonts.ready}", T)
    for l in T["L"]: g.evaluate("t=>{draw(t)}", l["t"] + .3)
    g.wait_for_timeout(700)
    for i in range(a, z): g.evaluate("t=>{draw(t)}", i / 30); ff.stdin.write(g.screenshot(type="jpeg", quality=92))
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
    lines, a = T["L"], 0                                   # music, except under a countdown, which gets the tense one
    calm = any(l["s"] == "news" for l in lines)
    for l in lines + [{"s": "lock", "t": tot, "e": tot}]:
        if l["s"] == "lock":
            if l["t"] - a > .2:
                mx.add("kickoff", a, .35 if calm else .52, length=l["t"] - a, fin=.15, fout=.35, loop=True)
            if l["e"] > l["t"]:
                mx.add("dread", l["t"], .6, length=l["e"] - l["t"], fin=.15, fout=.35, loop=True)
            a = l["e"]
    env = np.abs(vo).max(1)
    k = int(SR * .05); env = np.convolve(env, np.ones(k) / k, "same"); duck = np.clip(env / .06, 0, 1)
    k = int(SR * .12); duck = np.convolve(duck, np.ones(k) / k, "same"); n = min(len(duck), len(mx.buf))
    mx.buf[:n] *= (1 - .62 * duck[:n])[:, None]
    for i, l in enumerate(lines):
        s, t, E = l["s"], l["t"] - .06, (lines[i + 1]["t"] if i + 1 < len(lines) else tot) - l["t"]
        if s != "stamp":
            mx.add("whoosh", max(0, t - .06), .2, length=.7)
        if s == "lock":
            for j in range(3):
                seg = (E - .85) / 3
                mx.add(V.tone(900 + j * 200, .16), t + .85 + j * seg, .8); mx.add(V.tone(700, .08), t + .85 + (j + .5) * seg, .35)
        if s == "clues" and l["p"].get("n", -1) >= 0:
            for j in range(3):
                mx.add(V.tone(1000 if j < 2 else 1400, .1), t + j * E / 3, .35)
        for at in {"hook": [.05], "stamp": [0], "bust": [E * .52], "kickbad": [.75, 1.15], "throwbad": [1.25, 1.75], "runbad": [.9, 1.35], "news": [.02]}.get(s, []) + ([l["p"].get("at", 1)] if l["p"].get("stamp") else []):
            mx.add("hit", t + at, .55)
        for at in {"kickgood": [1.5], "throwgood": [1.65], "rungood": [1.5], "ans": [0], "reveal": [0]}.get(s, []) + ([0] if l["p"].get("conf") or (s == "stamp" and l["p"].get("good")) else []):
            mx.add("cheer", t + at, .42, length=2, fout=.8)
        if s.startswith("kick"):
            mx.add("kick", t + .3, .6, length=1)
        if s == "board":
            mx.add("whistle", t, .3, length=1)
    mx.add(vo, 0, 1.0)
    mx.save(out)


def make(lines, out, team=None, nick=""):
    """lines -> out (.mp4, 1080x1920). Raises if anything on the page breaks."""
    team = team or host()
    with tempfile.TemporaryDirectory() as d:
        T = record(lines, d + "/v.wav")
        col = C[team]
        T.update(colors=col, gm=team.lower(), gms="file://" + os.path.join(DOCS, "gms"), nick=nick.upper(), bg=["#1A1412" if nick else "#141B2B", "#6B3A16" if team in ("CLE", "CIN") or not nick else shade(col[1])])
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


def shade(h):                                             # the team colour, never too dark or too bright to read white on
    r, g, b = (int(h[i:i + 2], 16) for i in (1, 3, 5))
    m = max(r, g, b, 1); k = 120 / m
    return "#%02X%02X%02X" % tuple(int(min(150, x * k + 14)) for x in (r, g, b))
