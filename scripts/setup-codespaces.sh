#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Installing system dependencies (ffmpeg, chromium, WebGL/mesa libs)..."
sudo apt-get update -qq
sudo apt-get install -y -qq ffmpeg chromium libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64 || \
sudo apt-get install -y -qq ffmpeg chromium libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2

echo "==> Installing Python packages (edge-tts, pillow)..."
python3 -m pip install --upgrade pip -q
python3 -m pip install -q edge-tts pillow

echo "==> Preparing engine directories & fetching 3D rigs + fonts + props..."
mkdir -p "$ROOT/engine/assets/rigs" "$ROOT/engine/assets/horse" "$ROOT/engine/assets/props/polyhaven" "$ROOT/engine/film"
bash "$ROOT/scripts/fetch-assets.sh"

echo "==> Installing Node dependencies in engine/..."
cd "$ROOT/engine"
npm install --no-audit --no-fund

echo ""
echo "Setup complete! Run your first 3D RicksClips short with:"
echo "  bash build_short.sh shorts/01-marching-bridge --preview"
echo "  bash build_short.sh shorts/01-marching-bridge"
