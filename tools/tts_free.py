#!/usr/bin/env python3
"""
Free TTS + word-level timings (edge-tts with automatic offline kokoro-onnx fallback).
Run in the short work dir: python3 ../../tools/tts_free.py
Input:  script.json  -> {"lines": [{"id": "...", "vo": "..."}]}
Output: voice_raw.mp3 + timing_raw.json -> {"duration", "lines": [{"id", "text", "start", "end", "words": [{"w", "t", "e"}]}]}
Env:
  TTS_BACKEND = auto | edge | kokoro  (default auto)
  VOICE       = en-US-AndrewNeural (edge) or am_michael (kokoro)
  RATE        = +8% (edge)
  KOKORO_SPEED = 1.08 (kokoro)
"""
import asyncio
import json
import os
import re
import subprocess
import tempfile
import urllib.request

BACKEND = os.environ.get("TTS_BACKEND", "auto").lower()
EDGE_VOICE = os.environ.get("VOICE", "en-US-AndrewNeural")
EDGE_RATE = os.environ.get("RATE", "+8%")
KOKORO_VOICE = os.environ.get("KOKORO_VOICE", "am_michael")
KOKORO_SPEED = float(os.environ.get("KOKORO_SPEED", "1.08"))
LEAD = 0.25
LINE_GAP = 0.14
TAIL = 0.55

KOKORO_MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.int8.onnx"
KOKORO_VOICES_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin"


def ffprobe_duration(path: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    ).strip()
    return float(out)


def estimate_words(text: str, dur: float):
    tokens = text.split()
    weights = []
    for w in tokens:
        clean = re.sub(r"[^A-Za-z0-9]", "", w)
        pause = 0.85 if w.endswith((",", ";", "—", "-")) else (1.35 if w.endswith((".", "!", "?")) else 0.0)
        weights.append(max(1.5, len(clean) * 0.85 + 1.1) + pause)
    total = max(1e-6, sum(weights))
    # Trim slight trailing silence inside synthesized line (~0.08s)
    active = max(0.2, dur - 0.06)
    cur = 0.0
    out = []
    for w, wt in zip(tokens, weights):
        wd = active * (wt / total)
        out.append({"w": w, "t": cur, "e": cur + max(0.08, wd * 0.9)})
        cur += wd
    return out


async def synth_line_edge(text: str, mp3_path: str):
    import edge_tts

    comm = edge_tts.Communicate(text, voice=EDGE_VOICE, rate=EDGE_RATE, boundary="WordBoundary")
    boundaries = []
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                t0 = chunk["offset"] / 1e7
                dur = chunk.get("duration", 0) / 1e7
                boundaries.append({"w": chunk["text"], "t": t0, "e": t0 + max(0.08, dur)})
    return boundaries


_kokoro_inst = None


def get_kokoro():
    global _kokoro_inst
    if _kokoro_inst is not None:
        return _kokoro_inst
    from kokoro_onnx import Kokoro

    cache_dir = os.path.join(os.path.expanduser("~"), ".cache", "kokoro-onnx")
    os.makedirs(cache_dir, exist_ok=True)
    model_path = os.path.join(cache_dir, "kokoro-v1.0.int8.onnx")
    voices_path = os.path.join(cache_dir, "voices-v1.0.bin")
    for url, dst in [(KOKORO_MODEL_URL, model_path), (KOKORO_VOICES_URL, voices_path)]:
        if not os.path.exists(dst) or os.path.getsize(dst) < 10000:
            print(f"Downloading {os.path.basename(dst)}...")
            urllib.request.urlretrieve(url, dst)
    _kokoro_inst = Kokoro(model_path, voices_path)
    return _kokoro_inst


def synth_line_kokoro(text: str, wav_path: str):
    import soundfile as sf

    kokoro = get_kokoro()
    samples, sr = kokoro.create(text, voice=KOKORO_VOICE, speed=KOKORO_SPEED, lang="en-us")
    sf.write(wav_path, samples, sr)


async def main():
    script = json.load(open("script.json", "r", encoding="utf-8"))["lines"]
    tmp_dir = tempfile.mkdtemp(prefix="tts_free_")
    parts = []
    lines_out = []
    cursor = LEAD

    lead_wav = os.path.join(tmp_dir, "lead.wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", f"{LEAD:.3f}", lead_wav],
        check=True,
    )
    parts.append(lead_wav)

    gap_wav = os.path.join(tmp_dir, "gap.wav")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", f"{LINE_GAP:.3f}", gap_wav],
        check=True,
    )

    use_backend = BACKEND
    for idx, line in enumerate(script):
        mp3 = os.path.join(tmp_dir, f"l{idx:02d}.mp3")
        raw_wav = os.path.join(tmp_dir, f"l{idx:02d}_raw.wav")
        wav = os.path.join(tmp_dir, f"l{idx:02d}.wav")
        raw_words = []

        if use_backend in ("auto", "edge"):
            try:
                raw_words = await synth_line_edge(line["vo"], mp3)
                subprocess.run(
                    ["ffmpeg", "-v", "error", "-y", "-i", mp3, "-ar", "44100", "-ac", "1", wav],
                    check=True,
                )
                use_backend = "edge"
            except Exception as e:
                if use_backend == "edge":
                    raise
                print(f"edge-tts unavailable ({type(e).__name__}), switching to offline kokoro-onnx...")
                use_backend = "kokoro"

        if use_backend == "kokoro":
            synth_line_kokoro(line["vo"], raw_wav)
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-i", raw_wav, "-ar", "44100", "-ac", "1", wav],
                check=True,
            )

        dur = ffprobe_duration(wav)
        if not raw_words:
            raw_words = estimate_words(line["vo"], dur)

        words = [
            {
                "w": w["w"],
                "t": round(cursor + w["t"], 3),
                "e": round(cursor + min(dur, w["e"]), 3),
            }
            for w in raw_words
        ]
        lines_out.append(
            {
                "id": line["id"],
                "text": line["vo"],
                "start": round(cursor, 3),
                "end": round(cursor + dur, 3),
                "words": words,
            }
        )
        parts.append(wav)
        cursor += dur
        if idx < len(script) - 1:
            parts.append(gap_wav)
            cursor += LINE_GAP

    concat_list = os.path.join(tmp_dir, "list.txt")
    with open(concat_list, "w", encoding="utf-8") as f:
        for p in parts:
            f.write(f"file '{p}'\n")

    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", concat_list, "-c:a", "libmp3lame", "-b:a", "192k", "voice_raw.mp3"],
        check=True,
    )

    total_dur = round(cursor + TAIL, 3)
    out = {"duration": total_dur, "lines": lines_out}
    with open("timing_raw.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    for l in lines_out:
        print(f"{l['id']}: {l['start']:.2f}-{l['end']:.2f} {l['text']}")
    print(f"raw duration: {total_dur:.2f}s (backend={use_backend})")


if __name__ == "__main__":
    asyncio.run(main())
