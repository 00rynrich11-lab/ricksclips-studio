#!/usr/bin/env python3
"""
Procedural SFX & subtle background tension bed generator (pure Python stdlib, no paid audio needed).
Run in the short work dir: python3 ../../tools/sfx.py
Inputs:  timing.json, optional sfx_cues.json
Output:  sfx.wav (44100 Hz mono)
"""
import json
import math
import os
import random
import struct
import wave

SR = 44100


def clamp16(v: float) -> int:
    return max(-32767, min(32767, int(v * 32767.0)))


def add_sample(buf, idx: int, val: float):
    if 0 <= idx < len(buf):
        buf[idx] += val


def synth_stomp(buf, t0: float, amp: float = 0.35):
    dur = 0.16
    n = int(dur * SR)
    s0 = int(t0 * SR)
    rng = random.Random(int(t0 * 1000))
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 28.0)
        freq = 95.0 * math.exp(-t * 14.0) + 42.0
        thud = math.sin(2 * math.pi * freq * t)
        grit = (rng.random() * 2.0 - 1.0) * math.exp(-t * 55.0) * 0.25
        add_sample(buf, s0 + i, amp * env * (thud + grit))


def synth_whoosh(buf, t0: float, dur: float = 0.28, amp: float = 0.22):
    n = int(dur * SR)
    s0 = int(t0 * SR)
    rng = random.Random(int(t0 * 997))
    lp = 0.0
    for i in range(n):
        u = i / max(1, n - 1)
        env = math.sin(math.pi * u) ** 1.4
        alpha = 0.04 + 0.22 * math.sin(math.pi * u)
        wn = rng.random() * 2.0 - 1.0
        lp = lp + alpha * (wn - lp)
        add_sample(buf, s0 + i, amp * env * lp)


def synth_hum(buf, t0: float, dur: float = 2.6, amp: float = 0.24):
    n = int(dur * SR)
    s0 = int(t0 * SR)
    for i in range(n):
        u = i / max(1, n - 1)
        t = i / SR
        env = (u ** 1.5) * math.sin(min(1.0, (1.0 - u) * 6.0) * math.pi * 0.5)
        f = 180.0 + 340.0 * (u ** 1.6)
        wob = 1.0 + 0.12 * math.sin(2 * math.pi * 14.0 * t)
        val = (math.sin(2 * math.pi * f * t) + 0.45 * math.sin(2 * math.pi * f * 2.01 * t)) * wob
        add_sample(buf, s0 + i, amp * env * val)


def synth_snap(buf, t0: float, amp: float = 0.55):
    dur = 0.28
    n = int(dur * SR)
    s0 = int(t0 * SR)
    rng = random.Random(int(t0 * 1234) + 7)
    for i in range(n):
        t = i / SR
        crack = (rng.random() * 2.0 - 1.0) * math.exp(-t * 65.0)
        ping = math.sin(2 * math.pi * (1450.0 * math.exp(-t * 8.0) + 420.0) * t) * math.exp(-t * 16.0)
        add_sample(buf, s0 + i, amp * (crack * 0.9 + ping * 0.5))


def synth_boom(buf, t0: float, dur: float = 1.8, amp: float = 0.55):
    n = int(dur * SR)
    s0 = int(t0 * SR)
    rng = random.Random(int(t0 * 777) + 19)
    lp = 0.0
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 2.4)
        sub = math.sin(2 * math.pi * (68.0 * math.exp(-t * 3.5) + 28.0) * t) * math.exp(-t * 3.2)
        lp = lp + 0.06 * ((rng.random() * 2.0 - 1.0) - lp)
        add_sample(buf, s0 + i, amp * (sub * 0.85 + lp * env * 0.9))


def synth_ping(buf, t0: float, amp: float = 0.25):
    dur = 0.45
    n = int(dur * SR)
    s0 = int(t0 * SR)
    for i in range(n):
        t = i / SR
        env = math.exp(-t * 9.0)
        val = math.sin(2 * math.pi * 880.0 * t) + 0.4 * math.sin(2 * math.pi * 1320.0 * t)
        add_sample(buf, s0 + i, amp * env * val)


def synth_whistle(buf, t0: float, amp: float = 0.24):
    dur = 0.35
    n = int(dur * SR)
    s0 = int(t0 * SR)
    for i in range(n):
        u = i / max(1, n - 1)
        t = i / SR
        env = math.sin(math.pi * u) ** 0.6
        vib = 1.0 + 0.018 * math.sin(2 * math.pi * 28.0 * t)
        val = math.sin(2 * math.pi * 2450.0 * vib * t) + 0.35 * math.sin(2 * math.pi * 2620.0 * t)
        add_sample(buf, s0 + i, amp * env * val)


def resolve_time(cue: dict, at: dict, dur: float) -> float:
    ref = cue.get("at", 0.0)
    if ref == "end":
        base = dur
    elif isinstance(ref, str):
        base = at.get(ref, 0.0)
    else:
        base = float(ref)
    return base + float(cue.get("plus", 0.0))


def main():
    T = json.load(open("timing.json", "r", encoding="utf-8"))
    dur = float(T["duration"])
    lines = T["lines"]
    at = {l["id"]: l["start"] for l in lines}
    buf = [0.0] * int(math.ceil(dur * SR))

    # Subtle rhythmic storytelling tension pulse (every 0.5s, super soft)
    beat = 0.5
    t = 0.25
    while t < dur - 0.3:
        synth_stomp(buf, t, amp=0.055)
        t += beat

    cues = json.load(open("sfx_cues.json", "r", encoding="utf-8")) if os.path.exists("sfx_cues.json") else []
    for c in cues:
        kind = c["type"]
        t0 = resolve_time(c, at, dur)
        if kind == "march_burst":
            count = int(c.get("count", 8))
            step = float(c.get("step", 0.5))
            amp = float(c.get("amp", 0.28))
            for k in range(count):
                synth_stomp(buf, t0 + k * step, amp=amp)
        elif kind == "whoosh":
            synth_whoosh(buf, t0, dur=float(c.get("dur", 0.28)), amp=float(c.get("amp", 0.22)))
        elif kind == "hum":
            synth_hum(buf, t0, dur=float(c.get("dur", 2.6)), amp=float(c.get("amp", 0.24)))
        elif kind == "snap":
            synth_snap(buf, t0, amp=float(c.get("amp", 0.55)))
        elif kind == "boom":
            synth_boom(buf, t0, dur=float(c.get("dur", 1.8)), amp=float(c.get("amp", 0.55)))
        elif kind == "ping":
            synth_ping(buf, t0, amp=float(c.get("amp", 0.25)))
        elif kind == "whistle":
            synth_whistle(buf, t0, amp=float(c.get("amp", 0.24)))

    with wave.open("sfx.wav", "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for v in buf:
            # Soft limiter
            s = math.tanh(v)
            frames.extend(struct.pack("<h", clamp16(s)))
        wf.writeframes(bytes(frames))
    print(f"sfx.wav ({dur:.2f}s, {len(cues)} cues)")


if __name__ == "__main__":
    main()
