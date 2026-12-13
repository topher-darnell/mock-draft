"""Big Head GM's own beat for the daily YouTube Shorts: written from scratch in code (no samples, no one else's music).

    python3 make_beat.py      writes ../social_sound/bhg-beat.m4a (a 4-bar loop, played to 26 s)

90 BPM, A minor: kick, snare + clap, hi-hats with rolls, a gliding 808 bass and a plucky lead.
"""
import os
import subprocess
import wave

import numpy as np

SR = 44100
BPM = 90
BEAT = 60 / BPM
BAR = 4 * BEAT
STEP = BEAT / 4                      # 16th notes
LEN = 26.0
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "social_sound"))
rng = np.random.default_rng(27)


def t_(d):
    return np.arange(int(d * SR)) / SR


def kick():
    t = t_(0.45)
    f = 50 + 110 * np.exp(-t * 32)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 7) * 1.1 + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 400) * 0.15


def snare():
    t = t_(0.28)
    n = rng.standard_normal(len(t))
    n = np.convolve(n, [1, -0.85], "same")                              # brighter noise
    return n * np.exp(-t * 18) * 0.45 + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.5


def clap():
    t = t_(0.22)
    env = sum(np.exp(-np.clip(t - d, 0, None) * 90) * (t >= d) for d in (0, 0.011, 0.022)) + np.exp(-t * 14) * 0.5
    n = np.convolve(rng.standard_normal(len(t)), [1, -0.9], "same")
    return n * env * 0.18


def hat(open_=False):
    t = t_(0.22 if open_ else 0.05)
    n = rng.standard_normal(len(t))
    n = n - np.convolve(n, np.ones(6) / 6, "same")                      # high-pass
    return n * np.exp(-t * (14 if open_ else 90)) * (0.16 if open_ else 0.13)


def note(midi):
    return 440 * 2 ** ((midi - 69) / 12)


def bass808(f0, f1, dur):
    t = t_(dur)
    f = f1 + (f0 - f1) * np.exp(-t * 12)                                 # glide into the note
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + 0.25 * np.sin(2 * ph)
    env = np.minimum(1, t / 0.005) * np.exp(-t * 1.4)
    return np.tanh(s * env * 1.8) * 0.55


def pluck(f, dur):
    t = t_(dur)
    s = sum(np.sin(2 * np.pi * f * k * t) / k ** 1.3 * np.exp(-t * (5 + 4 * k)) for k in range(1, 7))
    vib = 1 + 0.002 * np.sin(2 * np.pi * 5 * t)
    return s * vib * np.minimum(1, t / 0.004) * 0.22


def pad(fs, dur):
    t = t_(dur)
    s = sum(np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 0.25 * t)) + 0.4 * np.sin(2 * np.pi * f * 2.003 * t) for f in fs)
    env = np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.4)
    return s * env * 0.035


def place(buf, x, at, gain=1.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    x = x[: len(buf) - i]
    buf[i:i + len(x)] += x * gain


def loop4():
    n = int(4 * BAR * SR)
    L, R = np.zeros(n), np.zeros(n)
    K, S, C = kick(), snare(), clap()
    chords = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55]), (52, [52, 56, 59])]      # Am F C E
    lead = [76, None, 72, 74, None, 76, 79, None, 77, None, 76, 74, None, 72, None, 71]          # one bar, 8ths
    for b in range(4):
        b0 = b * BAR
        root, triad = chords[b]
        for st in (0, 6, 10) if b % 2 == 0 else (0, 7, 10, 14):           # kick pattern (16ths)
            place(L, K, b0 + st * STEP); place(R, K, b0 + st * STEP)
        for st in (4, 12):                                                 # snare + clap on 2 and 4
            place(L, S, b0 + st * STEP, 0.9); place(R, S, b0 + st * STEP, 1.0)
            place(L, C, b0 + st * STEP + 0.004); place(R, C, b0 + st * STEP)
        for st in range(0, 16, 2):                                         # hats: 8ths, with a 32nd roll at the end of bars 2 and 4
            place(L, hat(), b0 + st * STEP, 0.8); place(R, hat(), b0 + st * STEP + 0.003, 1.0)
        if b % 2 == 1:
            for k in range(8):
                place(R, hat(), b0 + 12 * STEP + k * STEP / 2, 0.55 + 0.05 * k); place(L, hat(), b0 + 12 * STEP + k * STEP / 2, 0.5)
        place(L, hat(True), b0 + 14 * STEP, 0.7)
        bl = bass808(note(root - 12), note(root - 24), BAR * 0.95)
        place(L, bl, b0); place(R, bl, b0)
        p = pad([note(m) for m in triad], BAR)
        place(L, p, b0); place(R, p * 0.9, b0 + 0.012)
        for k, m in enumerate(lead):
            if m is None:
                continue
            m2 = m - (0 if b < 2 else 2) if b != 3 else m - 1                 # the melody moves with the chords
            pl = pluck(note(m2), BEAT * 0.9)
            place(L, pl, b0 + k * BEAT / 2, 0.8); place(R, pl, b0 + k * BEAT / 2 + 0.009, 1.0)
    return np.stack([L, R], 1)


def main():
    lp = loop4()
    reps = int(np.ceil(LEN / (4 * BAR)))
    full = np.concatenate([lp] * reps)[: int(LEN * SR)]
    full[:, :] *= 1.0
    full = np.tanh(full * 1.3) / np.tanh(1.3)                              # gentle glue / limiter
    full /= np.max(np.abs(full)) / 0.89
    fade = int(1.2 * SR)
    full[-fade:] *= np.linspace(1, 0, fade)[:, None]
    os.makedirs(OUT, exist_ok=True)
    wav = os.path.join(OUT, "bhg-beat.wav")
    with wave.open(wav, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((full * 32767).astype("<i2").tobytes())
    m4a = os.path.join(OUT, "bhg-beat.m4a")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR),
                    "-c:a", "aac", "-b:a", "192k", m4a], check=True)                # YouTube's loudness, safe peaks
    os.remove(wav)
    print(m4a)


if __name__ == "__main__":
    main()
