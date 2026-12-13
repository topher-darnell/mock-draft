"""Big Head GM's own music for the daily YouTube Shorts: an "NFL Films" style epic, written from scratch in code
(no samples, no one else's music).

    python3 make_beat.py      writes ../social_sound/bhg-beat.m4a (26 s, loudness -14 LUFS)

108 BPM, D minor, 12 bars: timpani + string ostinato intro (bars 1-2), the brass theme with marching snare (3-10),
a snare-roll build (11), a final orchestra hit in D major that rings out (12).
"""
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, lfilter

SR = 44100
BPM = 108
BEAT = 60 / BPM
BAR = 4 * BEAT
LEN = 26.0
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "social_sound"))
rng = np.random.default_rng(1967)


def t_(d):
    return np.arange(int(d * SR)) / SR


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def lp(x, fc, order=2):
    b, a = butter(order, min(fc, SR / 2 - 100) / (SR / 2), "low")
    return lfilter(b, a, x)


def hp(x, fc, order=2):
    b, a = butter(order, fc / (SR / 2), "high")
    return lfilter(b, a, x)


def saw(f, t, detune=(0.0,)):
    out = 0
    for d in detune:
        out = out + 2 * ((t * f * (1 + d) + rng.random()) % 1) - 1
    return out / len(detune)


# ---------------- instruments ----------------
def timpani(m, dur=1.4, vel=1.0):
    t = t_(dur)
    f = hz(m) * (1 + 0.06 * np.exp(-t * 30))
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) + 0.5 * np.sin(1.5 * ph) * np.exp(-t * 4) + 0.3 * np.sin(1.98 * ph) * np.exp(-t * 6)
    thud = lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 40) * 1.5
    return (body * np.exp(-t * 2.6) + thud) * 0.5 * vel


def brass(ms, dur, vel=1.0, attack=0.06, bright=1800):
    t = t_(dur)
    s = sum(saw(hz(m), t, (-0.004, 0.0, 0.005)) for m in ms) / len(ms) ** 0.5
    env = np.minimum(1, t / attack) * np.clip((dur - t) / 0.12, 0, 1) * (0.85 + 0.15 * np.exp(-t * 3))
    y = lp(s * env, bright, 2)
    return np.tanh(y * 1.5) * 0.32 * vel


def strings(m, dur, vel=1.0):
    t = t_(dur)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
    s = sum(saw(hz(m + o) * vib, t, (-0.006, 0.006)) for o in (0, 12))
    env = np.minimum(1, t / 0.012) * np.exp(-t * 9)                      # short and driving (spiccato)
    return lp(s * env, 3800) * 0.11 * vel


def snare(vel=1.0, dur=0.22):
    t = t_(dur)
    n = hp(rng.standard_normal(len(t)), 1500)
    return (n * np.exp(-t * 22) * 0.45 + np.sin(2 * np.pi * 210 * t) * np.exp(-t * 35) * 0.35) * vel


def cymbal(dur=3.5, vel=1.0):
    t = t_(dur)
    n = hp(rng.standard_normal(len(t)), 4500)
    return n * np.exp(-t * 1.1) * np.minimum(1, t / 0.004) * 0.16 * vel


def boom(dur=2.5):
    t = t_(dur)
    f = 32 + 60 * np.exp(-t * 6)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.6) * 0.9


# ---------------- the score ----------------
def place(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= len(buf):
        return
    x = x[: len(buf) - i] * gain
    buf[i:i + len(x), 0] += x * (1 - max(0, pan))
    buf[i:i + len(x), 1] += x * (1 + min(0, pan))


def score():
    buf = np.zeros((int(LEN * SR), 2))
    chords = [[50, 57, 62, 65], [46, 53, 58, 62], [41, 53, 57, 60], [45, 52, 57, 61]]   # Dm Bb F A
    bass = [38, 34, 41, 33]
    theme = ([(62, 1.5), (65, 0.5), (69, 1.0), (67, 1.0)], [(65, 1.5), (62, 0.5), (65, 1.0), (70, 1.0)],
             [(69, 2.0), (72, 1.0), (69, 1.0)], [(67, 1.5), (64, 0.5), (61, 2.0)])
    for b in range(12):
        b0 = b * BAR
        ci = b % 4
        if b < 11:                                                          # strings: driving 8ths
            tones = chords[ci][1:]
            for k in range(8):
                m = tones[(k // 2) % len(tones)] if k % 2 == 0 else chords[ci][0] + 12
                place(buf, strings(m, BEAT * 0.5, 0.8 + 0.2 * (b >= 2)), b0 + k * BEAT / 2, 1.0, -0.35 if k % 2 else 0.35)
            place(buf, timpani(bass[ci] + 12 if b >= 2 else 38), b0, 1.0 if b >= 2 else 0.8)            # timpani on 1 and 3
            place(buf, timpani(bass[ci] + 19, 1.0, 0.7), b0 + 2 * BEAT)
            if b % 2 == 1:                                                  # pickups into every other bar
                for k, at in enumerate((3.25, 3.5, 3.75)):
                    place(buf, timpani(bass[ci] + 12, 0.5, 0.45 + 0.15 * k), b0 + at * BEAT)
        if 2 <= b <= 9:                                                     # the brass theme + marching snare
            place(buf, brass(chords[ci], BAR * 0.98, 0.75, attack=0.15, bright=1200), b0, 1.0, -0.2)
            place(buf, brass([bass[ci]], BAR * 0.98, 0.9, attack=0.05, bright=700), b0)
            at = 0.0
            for m, d in theme[ci]:
                place(buf, brass([m + 12, m], d * BEAT * 0.95, 0.85 if b < 6 else 1.0, attack=0.03, bright=2600 if b < 6 else 3400), b0 + at * BEAT, 1.0, 0.2)
                at += d
            for k in range(8):
                place(buf, snare(0.35 if k % 2 else 0.6), b0 + k * BEAT / 2, 1.0, 0.1)
            place(buf, snare(0.4), b0 + 3 * BEAT - 0.02)
            if b in (2, 6):
                place(buf, cymbal(2.5), b0)
        if b == 10:                                                         # the build: snare roll + brass swell
            for k in range(32):
                place(buf, snare(0.25 + 0.75 * k / 32, 0.12), b0 + k * BAR / 32)
            place(buf, brass([50, 57, 62, 69], BAR, 0.9, attack=BAR * 0.9, bright=2400), b0)
            place(buf, timpani(38, BAR, 0.6), b0); place(buf, timpani(38, 1.0, 0.8), b0 + 2 * BEAT)
        if b == 11:                                                         # the final hit, D major, rings out
            place(buf, brass([38, 50, 57, 62, 66, 69, 74], 3.2, 1.3, attack=0.01, bright=4200), b0)
            place(buf, boom(), b0); place(buf, cymbal(4.0, 1.4), b0); place(buf, timpani(38, 3.0, 1.3), b0)
            place(buf, strings(74, 1.2, 1.5), b0, 1.0, 0.3); place(buf, strings(62, 1.2, 1.5), b0, 1.0, -0.3)
    wet = np.zeros_like(buf)                                                # a little hall: crossed short echoes
    for d, g in ((0.031, 0.22), (0.047, 0.18), (0.083, 0.12), (0.127, 0.08)):
        i = int(d * SR)
        wet[i:, 0] += lp(buf[:-i, 1], 5000) * g
        wet[i:, 1] += lp(buf[:-i, 0], 5000) * g
    return buf + wet


def main():
    full = score()
    full = np.tanh(full * 1.2) / np.tanh(1.2)
    full /= np.max(np.abs(full)) / 0.9
    fade = int(1.5 * SR)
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
