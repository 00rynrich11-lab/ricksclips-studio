#!/usr/bin/env bash
# One-command RicksClips-style 3D Short builder (100% free: Edge-TTS + procedural SFX + Three.js + FFmpeg)
# Usage:
#   bash build_short.sh shorts/01-marching-bridge                # Full 1080x1920 30fps final.mp4
#   bash build_short.sh shorts/01-marching-bridge --preview      # Fast 540x960 24fps preview.mp4
#   bash build_short.sh shorts/01-marching-bridge --stills 1 5 18 28 36
#   bash build_short.sh shorts/01-marching-bridge --audio-only
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: bash build_short.sh <short_dir> [--preview | --audio-only | --stills t1 t2 ...]"
  exit 1
fi

ROOT="$(cd "$(dirname "$0")" && pwd)"
SHORT_REL="${1%/}"
SHORT_DIR="$ROOT/$SHORT_REL"
shift

MODE="full"
STILLS=()
if [ $# -gt 0 ]; then
  case "$1" in
    --preview) MODE="preview" ;;
    --audio-only) MODE="audio" ;;
    --stills) MODE="stills"; shift; STILLS=("$@") ;;
    *) echo "Unknown flag: $1"; exit 1 ;;
  esac
fi

if [ ! -f "$SHORT_DIR/script.json" ]; then
  echo "Missing $SHORT_DIR/script.json"
  exit 1
fi

mkdir -p "$SHORT_DIR/out"

echo "==> [1/4] Generating free Edge-TTS voiceover + word timings..."
cd "$SHORT_DIR"
python3 "$ROOT/tools/tts_free.py"

echo "==> [2/4] Tempo fitting + cliffhanger pause..."
python3 "$ROOT/tools/fit.py" --target 40 --max 1.25 --gap 1.1

echo "==> [3/4] Generating procedural SFX + tension bed..."
python3 "$ROOT/tools/sfx.py"

if [ "$MODE" = "audio" ]; then
  echo "Audio ready: $SHORT_DIR/voice.wav + $SHORT_DIR/sfx.wav + $SHORT_DIR/timing.json"
  exit 0
fi

cd "$ROOT/engine"
export PAGE="${PAGE:-story.html}"
export XQ="&short=${SHORT_REL}"

if [ "$MODE" = "stills" ]; then
  echo "==> [4/4] Rendering stills (${STILLS[*]})..."
  node render.cjs "$SHORT_DIR/out/still.mp4" 1080 1920 30 "${STILLS[@]}"
  python3 "$ROOT/tools/sheet.py" "$SHORT_DIR/out" "$SHORT_DIR/out/contact-sheet.jpg" 3 || true
  echo "Stills saved in $SHORT_DIR/out/"
  exit 0
fi

if [ "$MODE" = "preview" ]; then
  W=540; H=960; FPS=24; RAW_VID="$SHORT_DIR/out/raw_preview.mp4"; FINAL_VID="$SHORT_DIR/out/preview.mp4"
else
  W=1080; H=1920; FPS=30; RAW_VID="$SHORT_DIR/out/raw_1080.mp4"; FINAL_VID="$SHORT_DIR/out/final.mp4"
fi

echo "==> [4/4] Rendering 3D scene (${W}x${H} @ ${FPS}fps)..."
node render.cjs "$RAW_VID" "$W" "$H" "$FPS"

echo "==> Mixing voice + SFX with -14 LUFS broadcast loudness..."
ffmpeg -v error -y \
  -i "$RAW_VID" \
  -i "$SHORT_DIR/voice.wav" \
  -i "$SHORT_DIR/sfx.wav" \
  -filter_complex "[1:a]volume=1.0[v];[2:a]volume=0.55[s];[v][s]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[a]" \
  -map 0:v -map "[a]" \
  -c:v copy -c:a aac -b:a 192k -shortest \
  "$FINAL_VID"

echo ""
echo "DONE! Final RicksClips-style 3D Short:"
echo "  $FINAL_VID"
