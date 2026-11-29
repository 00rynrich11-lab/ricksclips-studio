#!/usr/bin/env python3
"""
Free TTS + exact word-level timings using edge-tts (no API key required).
Run in the short work dir: python3 ../../tools/tts_free.py
Input:  script.json  -> {"lines": [{"id": "...", "vo": "..."}]}
Output: voice_raw.mp3 + timing_raw.json -> {"duration", "lines": [{"id", "text", "start", "end", "words": [{"w", "t", "e"}]}]}
Env:    VOICE (default en-US-AndrewNeural), RATE (default +8%)
"""
import asyncio
import json
import os
import subprocess
import tempfile
import edge_tts

VOICE = os.environ.get("VOICE", "en-US-AndrewNeural")
RATE = os.environ.get("RATE", "+8%")
LEAD = 0.25
LINE_GAP = 0.14
TAIL = 0.55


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


async def synth_line(text: str, mp3_path: str):
    comm = edge_tts.Communicate(text, voice=VOICE, rate=RATE, boundary="WordBoundary")
    boundaries = []
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                t0 = chunk["offset"] / 1e7
                dur = chunk.get("duration", 0) / 1e7
                boundaries.append(
                    {
                        "w": chunk["text"],
                        "t": t0,
                        "e": t0 + max(0.08, dur),
                    }
                )
    return boundaries


def fallback_words(text: str, dur: float):
    tokens = text.split()
    total_chars = max(1, sum(len(w) for w in tokens))
    cur = 0.0
    out = []
    for w in tokens:
        wd = max(0.08, dur * (len(w) / total_chars))
        out.append({"w": w, "t": cur, "e": cur + wd})
        cur += wd
    return out


async def main():
    script = json.load(open("script.json", "r", encoding="utf-8"))["lines"]
    tmp_dir = tempfile.mkdtemp(prefix="tts_free_")
    parts = []
    lines_out = []
    cursor = LEAD

    # Leading silence
    lead_wav = os.path.join(tmp_dir, "lead.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=44100:cl=mono",
            "-t",
            f"{LEAD:.3f}",
            lead_wav,
        ],
        check=True,
    )
    parts.append(lead_wav)

    gap_wav = os.path.join(tmp_dir, "gap.wav")
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"anullsrc=r=44100:cl=mono",
            "-t",
            f"{LINE_GAP:.3f}",
            gap_wav,
        ],
        check=True,
    )

    for idx, line in enumerate(script):
        mp3 = os.path.join(tmp_dir, f"l{idx:02d}.mp3")
        wav = os.path.join(tmp_dir, f"l{idx:02d}.wav")
        raw_words = await synth_line(line["vo"], mp3)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", mp3, "-ar", "44100", "-ac", "1", wav],
            check=True,
        )
        dur = ffprobe_duration(wav)
        if not raw_words:
            raw_words = fallback_words(line["vo"], dur)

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
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            concat_list,
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            "voice_raw.mp3",
        ],
        check=True,
    )

    total_dur = round(cursor + TAIL, 3)
    out = {"duration": total_dur, "lines": lines_out}
    with open("timing_raw.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)

    for l in lines_out:
        print(f"{l['id']}: {l['start']:.2f}-{l['end']:.2f} {l['text']}")
    print(f"raw duration: {total_dur:.2f}s (voice={VOICE}, rate={RATE})")


if __name__ == "__main__":
    asyncio.run(main())
