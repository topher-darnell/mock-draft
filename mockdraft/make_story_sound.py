"""Story Mode's own score and sound effects, written from scratch in code (no samples, no one else's music).

    python3 make_story_sound.py          writes ../docs/games/story/sound/*.mp3

Music cues (loop in the player, crossfaded scene to scene):
  night      Chapter 1 walk home: soft piano arpeggios over a pad, A minor
  dread      the man in black: low drone, heartbeat, a string cluster that rises
  grief      after the shot: slow strings, sparse high piano, D minor
  home       3 years later: warm plucked guitar, light lo-fi beat, G major
  snowgame   Chapter 2 sideline: slow epic strings, soft timpani, choir pad, D minor
  flashback  14 years earlier: mellow electric piano, C major 7ths
  kickoff    the return: strings ostinato, timpani, brass, snare, builds to a hit
  summer     Chapter 3: bright guitar and piano, C major
Ambience: street (night street, crickets), stadium (snow wind + crowd murmur)
Effects: gunshot, ring, doorbell, baby, whistle, kick, cheer, tvcheer, knock, whoosh, hit
"""
import os
import subprocess
import tempfile
import wave

import numpy as np
from scipy.signal import butter, lfilter

SR = 44100
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "games", "story", "sound"))
rng = np.random.default_rng(2012)


def t_(d):
    return np.arange(int(d * SR)) / SR


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def filt(x, fc, kind="low", order=2):
    if kind == "band":
        lo, hi = fc
        b, a = butter(order, [lo / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)], "band")
    else:
        b, a = butter(order, min(fc, SR / 2 - 100) / (SR / 2), kind)
    return lfilter(b, a, x)


def noise(n):
    return rng.standard_normal(n)


def saw(f, t, det=(0.0,)):
    out = 0
    for d in det:
        out = out + 2 * ((t * f * (1 + d) + rng.random()) % 1) - 1
    return out / len(det)


def env(t, a, r, dur):
    return np.minimum(1, t / max(a, 1e-4)) * np.clip((dur - t) / max(r, 1e-4), 0, 1)


# ---------------- instruments ----------------
def piano(m, dur=2.5, vel=1.0):
    t = t_(dur)
    f = hz(m)
    y = 0
    for k, (g, dk) in enumerate(((1, 1.6), (0.45, 2.4), (0.22, 3.4), (0.12, 4.6), (0.06, 6))):
        n = k + 1
        y = y + g * np.sin(2 * np.pi * f * n * (1 + 0.0004 * n * n) * t) * np.exp(-t * dk * (0.6 + f / 900))
    hammer = filt(noise(len(t)), 2500) * np.exp(-t * 90) * 0.08
    return (y * np.minimum(1, t / 0.004) * np.clip((dur - t) / 0.08, 0, 1) + hammer) * 0.22 * vel


def epiano(m, dur=2.5, vel=1.0):                                   # mellow "Rhodes": FM bell
    t = t_(dur)
    f = hz(m)
    mod = np.sin(2 * np.pi * f * t) * 1.6 * np.exp(-t * 5)
    y = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 1.3) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 3)
    return y * np.minimum(1, t / 0.006) * np.clip((dur - t) / 0.15, 0, 1) * 0.2 * vel


def pad(ms, dur, vel=1.0, a=1.5, r=1.5, bright=1400, vib=0.003):
    t = t_(dur)
    v = 1 + vib * np.sin(2 * np.pi * 4.8 * t)
    s = sum(saw(hz(m) * v, t, (-0.007, 0.0, 0.006)) for m in ms) / len(ms) ** 0.5
    return filt(s * env(t, a, r, dur), bright) * 0.16 * vel


def choir(ms, dur, vel=1.0):                                        # "ooh": saw through vowel formants
    t = t_(dur)
    v = 1 + 0.005 * np.sin(2 * np.pi * 5.2 * t)
    s = sum(saw(hz(m) * v, t, (-0.008, 0.008)) for m in ms) / len(ms) ** 0.5
    y = filt(s, (250, 450), "band") * 1.0 + filt(s, (700, 900), "band") * 0.4
    return y * env(t, 1.2, 1.2, dur) * 0.5 * vel


def pluck(m, dur=1.5, vel=1.0, damp=0.996):                         # Karplus-Strong guitar, as one IIR filter
    f = hz(m)
    N = int(SR / f)
    n = int(dur * SR)
    x = np.zeros(n)
    x[:N] = filt(noise(N), 3500) * 0.8
    a = np.zeros(N + 2)
    a[0] = 1
    a[N] = -damp / 2
    a[N + 1] = -damp / 2
    y = lfilter([1.0], a, x)
    return filt(y, 4000) * np.clip((dur - t_(dur)) / 0.05, 0, 1) * 0.5 * vel


def timpani(m, dur=1.6, vel=1.0):
    t = t_(dur)
    f = hz(m) * (1 + 0.06 * np.exp(-t * 30))
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) + 0.5 * np.sin(1.5 * ph) * np.exp(-t * 4)
    thud = filt(noise(len(t)), 900) * np.exp(-t * 40) * 1.5
    return (body * np.exp(-t * 2.4) + thud) * 0.5 * vel


def brass(ms, dur, vel=1.0, attack=0.06, bright=1800):
    t = t_(dur)
    s = sum(saw(hz(m), t, (-0.004, 0.0, 0.005)) for m in ms) / len(ms) ** 0.5
    e = np.minimum(1, t / attack) * np.clip((dur - t) / 0.15, 0, 1)
    return np.tanh(filt(s * e, bright) * 1.5) * 0.3 * vel


def spic(m, dur, vel=1.0):
    t = t_(dur)
    s = sum(saw(hz(m + o), t, (-0.006, 0.006)) for o in (0, 12))
    return filt(s * np.minimum(1, t / 0.01) * np.exp(-t * 9), 3800) * 0.11 * vel


def snare(vel=1.0, dur=0.22):
    t = t_(dur)
    return (filt(noise(len(t)), 1500, "high") * np.exp(-t * 22) * 0.45 + np.sin(2 * np.pi * 210 * t) * np.exp(-t * 35) * 0.35) * vel


def kickdrum(vel=1.0):
    t = t_(0.4)
    f = 48 + 90 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * 0.8 * vel


def hat(vel=1.0):
    t = t_(0.06)
    return filt(noise(len(t)), 7000, "high") * np.exp(-t * 90) * 0.06 * vel


def cymbal(dur=3.5, vel=1.0):
    t = t_(dur)
    return filt(noise(len(t)), 4500, "high") * np.exp(-t * 1.1) * np.minimum(1, t / 0.004) * 0.16 * vel


def boom(dur=2.5, vel=1.0):
    t = t_(dur)
    f = 32 + 60 * np.exp(-t * 6)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6) * 0.9 * vel


def heartbeat():
    t = t_(0.18)
    one = np.sin(2 * np.pi * (45 + 25 * np.exp(-t * 30)) * t) * np.exp(-t * 22)
    out = np.zeros(int(0.5 * SR))
    out[:len(one)] += one
    out[int(0.22 * SR):int(0.22 * SR) + len(one)] += one * 0.7
    return filt(out, 300) * 0.9


# ---------------- mixing ----------------
def buf(sec):
    return np.zeros((int(sec * SR), 2))


def place(b, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= len(b):
        return
    x = x[: len(b) - i] * gain
    b[i:i + len(x), 0] += x * (1 - max(0, pan))
    b[i:i + len(x), 1] += x * (1 + min(0, pan))


def reverb(b, mix=0.3, size=1.0):
    """Schroeder reverb: 4 combs + 2 allpasses per side, all as IIR filters."""
    out = np.zeros_like(b)
    for ch, off in ((0, 0), (1, 23)):
        x = b[:, ch]
        y = 0
        for d, g in ((1557, 0.84), (1617, 0.83), (1491, 0.82), (1422, 0.81)):
            D = int((d + off) * size)
            a = np.zeros(D + 1)
            a[0] = 1
            a[D] = -g
            y = y + lfilter([1.0], a, x)
        y = y / 4
        for d, g in ((225, 0.5), (556, 0.5)):
            D = d + off
            bb = np.zeros(D + 1)
            bb[0] = -g
            bb[D] = 1
            aa = np.zeros(D + 1)
            aa[0] = 1
            aa[D] = -g
            y = lfilter(bb, aa, y)
        out[:, ch] = filt(y, 5000)
    return b * (1 - mix * 0.5) + out * mix


def fade_loop(b, xf=1.5):
    """Make a cue loop: its tail is folded over its head, so the end flows back into the start."""
    n = int(xf * SR)
    head, tail = b[:n].copy(), b[-n:].copy()
    w = np.linspace(0, 1, n)[:, None]
    b = b[:-n].copy()
    b[:n] = head * w + tail * (1 - w)
    return b


def write(name, b, kind="music"):
    os.makedirs(OUT, exist_ok=True)
    if b.ndim == 1:
        b = np.stack([b, b], 1)
    b = b / (np.max(np.abs(b)) + 1e-9) * 0.89
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
        tmp = f.name
    with wave.open(tmp, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((b * 32767).astype("<i2").tobytes())
    target = {"music": "-20", "amb": "-26", "sfx": "-16"}[kind]
    br = {"music": "112k", "amb": "64k", "sfx": "80k"}[kind]
    ac = "2" if kind == "music" else "1"
    out = os.path.join(OUT, name + ".mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp, "-af", f"loudnorm=I={target}:TP=-1.5:LRA=11",
                    "-ar", "44100", "-ac", ac, "-b:a", br, out], check=True)
    os.remove(tmp)
    print(f"{name}.mp3  {len(b) / SR:5.1f}s  {os.path.getsize(out) // 1024} KB")


# ---------------- music cues ----------------
def cue_night():
    bpm = 72
    beat = 60 / bpm
    bar = 4 * beat
    chords = [[57, 60, 64], [53, 57, 60], [48, 55, 60, 64], [55, 59, 62]]     # Am F C G
    b = buf(16 * bar + 2)
    for k in range(16):
        c = chords[k % 4]
        place(b, pad([c[0] - 12] + c, bar + 0.6, 0.7, a=1.0, r=1.0, bright=1100), k * bar)
        arp = [c[0], c[1], c[2], c[1] + 12 if len(c) < 4 else c[3], c[2] + 12, c[1] + 12, c[2], c[1]]
        for j, m in enumerate(arp):
            place(b, piano(m + 12, 1.6, 0.55 + 0.1 * (j == 0)), k * bar + j * beat / 2, 1, 0.3 if j % 2 else -0.3)
        if k % 4 == 3:
            place(b, piano(76, 2.2, 0.5), k * bar + 2 * beat, 1, 0.2)
    return fade_loop(reverb(b, 0.45, 1.2))


def cue_dread():
    b = buf(34)
    t = t_(34)
    drone = (np.sin(2 * np.pi * hz(26) * t) + 0.6 * np.sin(2 * np.pi * hz(38) * t) + 0.25 * np.sin(2 * np.pi * hz(44) * t)) * 0.18
    drone *= 0.7 + 0.3 * np.sin(2 * np.pi * 0.11 * t)
    place(b, drone, 0)
    place(b, filt(noise(len(t)), 220) * 0.12 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t)), 0)
    k = 0.0
    while k < 33:                                                     # heartbeat, a touch faster as it goes
        place(b, heartbeat(), k, 1.0)
        k += 0.92 - 0.12 * (k / 33)
    for i, (m, at) in enumerate(((62, 2), (63, 8), (68, 14), (69, 20), (74, 26))):   # high string cluster creeps in
        place(b, pad([m, m + 1], 12, 0.35 + 0.08 * i, a=5, r=3, bright=2600, vib=0.006), at, 1, 0.4 if i % 2 else -0.4)
    return fade_loop(reverb(b, 0.35, 1.3), 2.0)


def cue_grief():
    bar = 4.0
    chords = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]]   # Dm Bb Gm A
    b = buf(8 * bar + 3)
    melody = [(74, 0), (72, 1.5), (69, 2.5), (70, 4), (69, 6), (65, 6.5), (67, 8), (69, 10), (62, 12), (64, 14), (65, 14.5), (61, 15)]
    for k in range(8):
        c = chords[k % 4]
        place(b, pad(c, bar + 1.2, 0.9, a=1.4, r=1.4, bright=1500, vib=0.005), k * bar)
        place(b, pad([c[0] - 12], bar + 1.2, 0.8, a=1.0, r=1.0, bright=500), k * bar)
    for m, at in melody:
        place(b, piano(m, 3.5, 0.6), at * 2, 1, 0.15)
    return fade_loop(reverb(b, 0.55, 1.4), 2.0)


def cue_home():
    bpm = 90
    beat = 60 / bpm
    bar = 4 * beat
    chords = [[43, 55, 59, 62, 67], [40, 52, 55, 59, 64], [36, 52, 55, 60, 64], [38, 50, 54, 57, 62]]   # G Em C D
    b = buf(8 * bar + 1.5)
    for k in range(8):
        c = chords[k % 4]
        pat = [0, 2, 3, 4, 3, 2, 3, 4]
        for j, idx in enumerate(pat):
            place(b, pluck(c[idx], 1.2, 0.75), k * bar + j * beat / 2, 1, -0.25 if j % 2 else 0.25)
        place(b, pluck(c[0], 2.0, 0.9, 0.998), k * bar)
        for j in range(4):                                             # soft kick on 1 and 3, rim on 2 and 4, hats
            if j % 2 == 0:
                place(b, kickdrum(0.55), k * bar + j * beat)
            else:
                place(b, snare(0.25, 0.12), k * bar + j * beat, 1, 0.1)
            place(b, hat(0.6), k * bar + j * beat + beat / 2, 1, 0.3)
        if k >= 4:
            place(b, piano(c[3] + 12, 1.2, 0.4), k * bar + 3 * beat, 1, 0.2)
    return fade_loop(reverb(b, 0.2, 0.8), 1.2)


def cue_snowgame():
    bar = 3.6
    chords = [[38, 50, 57, 62, 65], [34, 46, 53, 58, 62], [41, 48, 53, 57, 60], [33, 45, 52, 57, 61]]   # Dm Bb F A
    b = buf(8 * bar + 3)
    for k in range(8):
        c = chords[k % 4]
        place(b, pad(c[1:], bar + 1.2, 1.0, a=1.2, r=1.2, bright=1300, vib=0.004), k * bar, 1, -0.1)
        place(b, pad([c[0], c[0] + 12], bar + 1.2, 0.9, a=0.6, r=1.0, bright=420), k * bar)
        place(b, choir([c[2] + 12, c[3] + 12], bar + 1.0, 0.6 + 0.1 * (k >= 4)), k * bar, 1, 0.15)
        place(b, timpani(c[0] + 12, 2.0, 0.5 + 0.1 * (k % 2)), k * bar)
        if k >= 4:
            place(b, timpani(c[0] + 12, 1.0, 0.35), k * bar + bar * 0.75)
    return fade_loop(reverb(b, 0.45, 1.5), 2.0)


def cue_flashback():
    bar = 3.2
    chords = [[48, 55, 59, 64], [45, 52, 55, 60], [41, 52, 57, 60], [43, 50, 55, 59, 62]]   # Cmaj7 Am7 Fmaj7 G
    b = buf(8 * bar + 2.5)
    for k in range(8):
        c = chords[k % 4]
        place(b, epiano(c[0] - 12, bar + 0.4, 0.8), k * bar)
        for j, m in enumerate(c[1:]):
            place(b, epiano(m, bar + 0.4, 0.55), k * bar + 0.04 * j, 1, -0.2 + 0.2 * j)
        if k % 2 == 1:
            place(b, epiano(c[-1] + 12, 1.4, 0.45), k * bar + bar / 2, 1, 0.3)
    vinyl = filt(noise(len(b)), (800, 6000), "band") * 0.012
    crackle = (rng.random(len(b)) > 0.9994) * noise(len(b)) * 0.15
    place(b, vinyl + filt(crackle, 3000), 0)
    return fade_loop(reverb(filt(b.T, 3200).T, 0.3, 1.0), 1.5)


def cue_kickoff():
    bpm = 116
    beat = 60 / bpm
    bar = 4 * beat
    chords = [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]]   # Dm Bb C A
    bass = [38, 34, 36, 33]
    theme = ([(62, 1.5), (65, 0.5), (69, 2.0)], [(70, 1.5), (69, 0.5), (65, 2.0)], [(67, 1.5), (69, 0.5), (72, 2.0)], [(69, 3.0), (61, 1.0)])
    nb = 16
    b = buf(nb * bar + 3.5)
    for k in range(nb):
        b0 = k * bar
        ci = k % 4
        c = chords[ci]
        lvl = min(1.0, 0.45 + k / 10)
        for j in range(8):
            m = c[1 + (j // 2) % 3] if j % 2 == 0 else c[0] + 12
            place(b, spic(m, beat * 0.5, lvl), b0 + j * beat / 2, 1, 0.35 if j % 2 else -0.35)
        place(b, timpani(bass[ci] + 12, 1.4, lvl), b0)
        place(b, timpani(bass[ci] + 19, 1.0, 0.7 * lvl), b0 + 2 * beat)
        if k >= 4:
            place(b, brass(c, bar * 0.98, 0.7, attack=0.2, bright=1300), b0, 1, -0.2)
            place(b, brass([bass[ci]], bar * 0.98, 0.9, attack=0.05, bright=700), b0)
            at = 0.0
            for m, d in theme[ci]:
                place(b, brass([m + 12, m], d * beat * 0.95, 0.9 if k < 10 else 1.05, attack=0.03, bright=2800 if k < 10 else 3600), b0 + at * beat, 1, 0.2)
                at += d
            for j in range(8):
                place(b, snare(0.35 if j % 2 else 0.6), b0 + j * beat / 2, 1, 0.1)
            if k in (4, 8, 12):
                place(b, cymbal(2.5), b0)
    end = nb * bar - 0.05
    place(b, brass([38, 50, 57, 62, 66, 69, 74], 3.2, 1.3, attack=0.01, bright=4200), end - 0.1)
    place(b, boom(), end - 0.1)
    return fade_loop(reverb(b, 0.25, 1.1), 2.5)


def cue_summer():
    bpm = 100
    beat = 60 / bpm
    bar = 4 * beat
    chords = [[48, 60, 64, 67, 72], [43, 59, 62, 67, 71], [45, 57, 60, 64, 69], [41, 57, 60, 65, 69]]   # C G Am F
    mel = [(76, 0), (79, 1), (77, 2), (76, 3), (74, 4.5), (72, 5), (74, 6), (76, 7), (79, 8), (81, 9.5), (79, 10), (77, 11), (76, 12), (74, 13), (72, 14)]
    b = buf(8 * bar + 1.5)
    for k in range(8):
        c = chords[k % 4]
        for j, idx in enumerate([0, 2, 3, 4, 2, 3, 4, 3]):
            place(b, pluck(c[idx], 1.1, 0.75), k * bar + j * beat / 2, 1, -0.25 if j % 2 else 0.25)
        for j in range(4):
            place(b, kickdrum(0.5) if j % 2 == 0 else snare(0.22, 0.1), k * bar + j * beat)
            place(b, hat(0.7), k * bar + j * beat + beat / 2, 1, 0.3)
    for rep in (0, 16):
        for m, at in mel:
            place(b, piano(m, 1.4, 0.55), (rep + at) * beat, 1, 0.15)
    return fade_loop(reverb(b, 0.22, 0.9), 1.2)


# ---------------- ambience ----------------
def amb_street():
    d = 24
    t = t_(d)
    base = filt(noise(len(t)), 300) * 0.25 + filt(noise(len(t)), (200, 900), "band") * 0.05 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.05 * t))
    b = buf(d)
    place(b, base, 0)
    k = 0.3
    while k < d - 1:                                                   # crickets: chirp trains at ~4.6 kHz
        f = 4400 + rng.random() * 500
        tt = t_(0.18)
        chirp = np.sin(2 * np.pi * f * tt) * (np.sin(2 * np.pi * 40 * tt) > 0) * np.sin(np.pi * tt / 0.18)
        place(b, chirp * 0.05, k, 1, rng.uniform(-0.8, 0.8))
        k += rng.uniform(0.35, 0.9)
    return fade_loop(b, 2.0)


def amb_stadium():
    d = 24
    t = t_(d)
    wind = filt(noise(len(t)), (150, 900), "band") * (0.5 + 0.5 * np.sin(2 * np.pi * 0.09 * t + 1) * np.sin(2 * np.pi * 0.023 * t)) * 0.5
    crowd = 0
    for f0 in (350, 600, 950, 1500):                                   # crowd murmur: bands that swell on their own
        lfo = 0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(0.05, 0.3) * t + rng.random() * 6)
        crowd = crowd + filt(noise(len(t)), (f0 * 0.8, f0 * 1.25), "band") * lfo
    b = buf(d)
    place(b, wind, 0, 1, -0.2)
    place(b, crowd * 0.35, 0, 1, 0.2)
    return fade_loop(reverb(b, 0.3, 1.6), 2.0)


# ---------------- sound effects ----------------
def sfx_gunshot():
    t = t_(2.6)
    crack = filt(noise(len(t)), 800, "high") * np.exp(-t * 45)
    body = filt(noise(len(t)), 600) * np.exp(-t * 14) * 1.4
    low = np.sin(2 * np.pi * (55 + 40 * np.exp(-t * 20)) * t) * np.exp(-t * 7) * 1.2
    x = np.tanh((crack + body + low) * 2.5)
    b = buf(2.6)
    place(b, x, 0)
    for d, g in ((0.33, 0.35), (0.71, 0.18), (1.2, 0.08)):           # echo off the buildings
        place(b, filt(x, 1500) * g, d, 1, 0.4 if d < 0.5 else -0.4)
    return reverb(b, 0.4, 1.8)


def sfx_ring():
    b = buf(3.2)
    for burst in (0.0, 1.6):                                           # a generic electronic ring, twice
        for j in range(10):
            t = t_(0.06)
            f = 1320 if j % 2 == 0 else 1760
            place(b, (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)) * np.sin(np.pi * t / 0.06) * 0.4, burst + j * 0.065)
    return filt(b.T, (400, 5000), "band").T


def bell(f, dur, vel=1.0):
    t = t_(dur)
    y = sum(g * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dk) for r, g, dk in ((1, 1, 1.6), (2.0, 0.35, 2.5), (2.76, 0.25, 3.5), (5.4, 0.1, 6)))
    return y * np.minimum(1, t / 0.002) * 0.4 * vel


def sfx_doorbell():
    b = buf(3.4)
    place(b, bell(hz(76), 2.0), 0)                                     # ding (E5)
    place(b, bell(hz(72), 2.8), 0.62)                                  # dong (C5)
    return reverb(b, 0.35, 1.0)


def resonate(x, fcs, bws, block=256):
    """Formant filter bank whose centre frequencies move over time (one 2-pole resonator per formant, block by block)."""
    out = np.zeros_like(x)
    for fc, bw in zip(fcs, bws):
        zi = np.zeros(2)
        y = np.zeros_like(x)
        for i in range(0, len(x), block):
            f = float(fc[min(i, len(fc) - 1)])
            r = np.exp(-np.pi * bw / SR)
            a = [1, -2 * r * np.cos(2 * np.pi * f / SR), r * r]
            g = (1 - r * r) * 0.5
            y[i:i + block], zi = lfilter([g, 0, -g], a, x[i:i + block], zi=zi)
        out += y
    return out


def cry(dur, peak=540, start=360, end=410):
    """One infant cry ("wah-aaah"): a strained, jittery voice around 450-550 Hz, the mouth opening from "w" to "aa"."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    rise = 1 - np.exp(-t / 0.07)
    fall = np.clip((t - dur * 0.7) / (dur * 0.3), 0, 1)
    f0 = start + (peak - start) * rise - (peak - end) * fall ** 1.5
    walk = np.cumsum(rng.standard_normal(n)) / np.sqrt(SR) * 0.9
    walk -= np.linspace(walk[0], walk[-1], n)
    f0 = f0 * (1 + 0.03 * walk + 0.012 * np.sin(2 * np.pi * 6.2 * t))          # jitter + the wobble of a crying voice
    ph = 2 * np.pi * np.cumsum(f0) / SR
    src = 0
    for k in range(1, 22):                                                     # bright, buzzy voice: harmonics up to ~10 kHz
        src = src + np.sin(k * ph) / k ** 0.75 * (k * f0 < 10000)
    sub = np.sin(ph / 2) * 0.25 * (rng.random() < 0.6) * np.clip(np.sin(2 * np.pi * 1.3 * t), 0, 1)   # a rough, cracking edge
    src = src + sub + rng.standard_normal(n) * 0.06
    open_ = 1 - np.exp(-t / 0.09)                                              # w -> aa
    F1 = 450 + 700 * open_
    F2 = 1500 + 900 * open_
    F3 = np.full(n, 3900.0)
    F4 = np.full(n, 5600.0)
    y = resonate(src, [F1, F2, F3, F4], [140, 260, 420, 600])
    y = y * np.array([1.0])
    env = np.minimum(1, t / 0.05) * np.clip((dur - t) / 0.18, 0, 1) * (0.85 + 0.15 * np.sin(2 * np.pi * 4 * t + 1))
    return np.tanh(filt(y, 250, "high") * env * 3.5) * 0.55


def gasp(dur=0.28):
    """The sharp breath in between cries."""
    t = t_(dur)
    x = rng.standard_normal(len(t))
    y = resonate(x, [np.linspace(1800, 3200, len(t)), np.full(len(t), 4500.0)], [500, 800]) * 2.5
    return y * np.sin(np.pi * t / dur) ** 2 * 0.25


def sfx_baby():
    b = buf(4.8)
    at = 0.0
    for d, pk, st, en in ((1.15, 560, 380, 430), (0.75, 600, 420, 460), (1.55, 580, 390, 360)):
        place(b, cry(d, pk, st, en), at)
        at += d + 0.05
        place(b, gasp(), at)
        at += 0.3
    return reverb(b, 0.18, 0.6)


def sfx_whistle():
    t = t_(1.0)
    f = 3050 + 160 * np.sin(2 * np.pi * 32 * t)                         # the pea rolls
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.75 + 0.25 * np.sin(2 * np.pi * 32 * t))
    y = y + filt(noise(len(t)), (2500, 4000), "band") * 0.15
    return reverb(np.stack([y, y], 1) * env(t, 0.03, 0.12, 1.0)[:, None] * 0.6, 0.35, 1.6)


def sfx_kick():
    t = t_(1.2)
    thump = np.sin(2 * np.pi * (70 + 60 * np.exp(-t * 40)) * t) * np.exp(-t * 18)
    smack = filt(noise(len(t)), (900, 3500), "band") * np.exp(-t * 70) * 1.5
    b = buf(1.2)
    place(b, np.tanh((thump + smack) * 2), 0)
    return reverb(b, 0.4, 1.6)


def crowd_roar(d, peak_at, shape=1.0):
    t = t_(d)
    y = 0
    for f0 in (300, 500, 800, 1300, 2100, 3200):
        y = y + filt(noise(len(t)), (f0 * 0.8, f0 * 1.2), "band") * (1 / (1 + f0 / 2500))
    e = np.where(t < peak_at, (t / peak_at) ** shape, np.exp(-(t - peak_at) * 0.6))
    flutter = 0.85 + 0.15 * np.sin(2 * np.pi * 7 * t) * np.sin(2 * np.pi * 0.7 * t)
    return y * e * flutter


def sfx_cheer():
    b = buf(6.0)
    place(b, crowd_roar(6.0, 1.8, 1.5) * 0.6, 0, 1, -0.15)
    place(b, crowd_roar(6.0, 2.1, 1.2) * 0.5, 0.05, 1, 0.15)
    return reverb(b, 0.4, 1.8)


def sfx_tvcheer():                                                     # a crowd coming out of a TV speaker
    b = buf(3.0)
    place(b, crowd_roar(3.0, 0.5, 0.6) * 0.6, 0)
    return filt(filt(b.T, 350, "high").T.T, 3000).T * 1.0


def sfx_knock():
    b = buf(1.6)
    for at in (0.0, 0.28, 0.52):
        t = t_(0.25)
        k = np.sin(2 * np.pi * 170 * t) * np.exp(-t * 35) + filt(noise(len(t)), (250, 1200), "band") * np.exp(-t * 60) * 1.2
        place(b, k * 0.8, at)
    return reverb(b, 0.25, 0.6)


def sfx_whoosh():
    d = 1.8
    t = t_(d)
    n = noise(len(t))
    y = 0
    for i, f in enumerate(np.linspace(300, 3000, 8)):                  # a band sweeping up, then gone
        w = np.exp(-((t / d - i / 8) ** 2) / 0.01)
        y = y + filt(n, (f * 0.8, f * 1.25), "band") * w
    e = (t / d) ** 2 * np.clip((d - t) / 0.08, 0, 1)
    b = buf(d + 1.2)
    place(b, y * e, 0)
    return reverb(b, 0.5, 1.6)


def sfx_hit():
    b = buf(3.5)
    place(b, boom(3.0, 1.0), 0)
    place(b, brass([38, 45, 50, 57], 1.6, 1.0, attack=0.01, bright=2600), 0)
    place(b, timpani(38, 2.5, 1.2), 0)
    place(b, cymbal(3.0, 0.8), 0)
    return reverb(b, 0.35, 1.4)


# ---------------- career screens (Story Mode, between chapters) ----------------
def b808(m, dur, vel=1.0):
    t = t_(dur)
    f = hz(m) * (1 + 0.5 * np.exp(-t * 40))
    y = np.sin(2 * np.pi * np.cumsum(f) / SR)
    return np.tanh(y * 1.8) * np.exp(-t * 1.2) * np.clip((dur - t) / 0.05, 0, 1) * 0.55 * vel


def cue_career_hs():
    """Friday-night high school: a warm hip-hop beat in F minor, piano and bell melody, 808, two sections."""
    bpm = 86
    beat = 60 / bpm
    bar = 4 * beat
    prog = [([53, 56, 60, 63], 41), ([49, 53, 56, 60], 37), ([46, 49, 53, 56], 34), ([48, 52, 55, 58], 36)]   # Fm7 Dbmaj7 Bbm7 C7
    hook = [(72, 0), (75, 1), (77, 1.5), (75, 2.5), (72, 3), (70, 4), (68, 5), (70, 5.5), (72, 6.5)]
    nb = 24
    b = buf(nb * bar + 2)
    for k in range(nb):
        b0 = k * bar
        c, root = prog[k % 4]
        sec = 0 if k < 8 else (1 if k < 16 else 2)
        place(b, pad(c, bar + 0.4, 0.55, a=0.4, r=0.6, bright=1200), b0)
        for j, m in enumerate(c):                                         # soft piano chord, a little rolled
            place(b, piano(m, bar, 0.45), b0 + j * 0.025, 1, -0.2 + 0.13 * j)
        if sec >= 1:                                                   # 808 bass + drums come in
            place(b, b808(root - 12, beat * 1.5, 0.9), b0)
            place(b, b808(root - 12, beat * 0.9, 0.7), b0 + 2.5 * beat)
            for j in range(4):
                if j in (0,):
                    place(b, kickdrum(0.8), b0 + j * beat)
                if j in (1, 3):
                    place(b, snare(0.45, 0.18), b0 + j * beat, 1, 0.05)
            place(b, kickdrum(0.55), b0 + 2.5 * beat)
            for j in range(8 if sec == 1 else 16):
                step = beat / 2 if sec == 1 else beat / 4
                place(b, hat(0.7 if j % 2 == 0 else 0.45), b0 + j * step, 1, 0.3)
        if sec == 2 or (sec == 1 and k % 2 == 1):                      # the bell hook
            for m, at in hook:
                place(b, bell(hz(m), 1.2, 0.35), b0 + at * beat / 2 + (bar / 2 if k % 2 else 0) * 0, 1, 0.25)
    return fade_loop(reverb(b, 0.22, 0.9), 1.5)


def cue_career_col():
    """College Saturdays: a big anthem in Bb major, drums, brass stabs, strings, choir."""
    bpm = 96
    beat = 60 / bpm
    bar = 4 * beat
    prog = [([46, 53, 58, 62], 34), ([43, 50, 55, 58], 31), ([39, 46, 51, 55], 39), ([41, 48, 53, 57], 41)]   # Bb Gm Eb F
    theme = [(70, 0, 1.5), (72, 1.5, 0.5), (74, 2, 2), (77, 4, 1.5), (74, 5.5, 0.5), (72, 6, 2)]
    nb = 24
    b = buf(nb * bar + 3)
    for k in range(nb):
        b0 = k * bar
        c, root = prog[k % 4]
        sec = 0 if k < 4 else (1 if k < 16 else 2)
        place(b, pad(c, bar + 0.5, 0.6, a=0.5, r=0.7, bright=1600), b0, 1, -0.1)
        place(b, choir([c[1] + 12, c[2] + 12], bar + 0.4, 0.45), b0, 1, 0.15)
        for j in range(8):
            m = c[1 + (j // 2) % 3] + 12 if j % 2 == 0 else c[0] + 12
            place(b, spic(m, beat * 0.5, 0.55 + 0.2 * (sec > 0)), b0 + j * beat / 2, 1, 0.35 if j % 2 else -0.35)
        if sec >= 1:
            place(b, b808(root - 12, bar * 0.9, 0.6), b0)
            for j in range(4):
                place(b, kickdrum(0.75), b0 + j * beat) if j in (0, 2) else place(b, snare(0.55, 0.2), b0 + j * beat, 1, 0.05)
                place(b, hat(0.5), b0 + j * beat + beat / 2, 1, 0.3)
            place(b, brass(c, beat * 0.45, 0.55, attack=0.01, bright=2400), b0 + 3.5 * beat, 1, -0.2)
        if sec == 2 and k % 2 == 0:
            for m, at, d in theme:
                place(b, brass([m, m - 12], d * beat * 0.95, 0.75, attack=0.03, bright=3000), b0 + at * beat, 1, 0.2)
        if k in (4, 16):
            place(b, cymbal(3.0, 0.9), b0)
            place(b, timpani(root + 12, 2.0, 0.9), b0)
    return fade_loop(reverb(b, 0.28, 1.2), 2.0)


if __name__ == "__main__":
    import sys
    only = set(sys.argv[1:])
    _write = write

    def write(name, b, kind="music"):
        if not only or name in only:
            _write(name, b, kind)
    for name, fn in (("night", cue_night), ("dread", cue_dread), ("grief", cue_grief), ("home", cue_home),
                     ("snowgame", cue_snowgame), ("flashback", cue_flashback), ("kickoff", cue_kickoff), ("summer", cue_summer),
                     ("career_hs", cue_career_hs), ("career_col", cue_career_col)):
        write(name, fn(), "music")
    write("street", amb_street(), "amb")
    write("stadium", amb_stadium(), "amb")
    for name, fn in (("gunshot", sfx_gunshot), ("ring", sfx_ring), ("doorbell", sfx_doorbell), ("baby", sfx_baby),
                     ("whistle", sfx_whistle), ("kick", sfx_kick), ("cheer", sfx_cheer), ("tvcheer", sfx_tvcheer),
                     ("knock", sfx_knock), ("whoosh", sfx_whoosh), ("hit", sfx_hit)):
        write(name, fn(), "sfx")
