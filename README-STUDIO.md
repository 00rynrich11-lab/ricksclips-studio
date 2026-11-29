# RicksClips 3D Shorts Studio (100% Free + GitHub Codespaces Ready)

Complete programmatic 3D Shorts generator modeled after **@RicksClips3000** — built with **Three.js**, **postprocessing** (ACES, Mipmap Bloom, Bokeh DOF, SMAA, `n8ao` Ambient Occlusion), **stickrig** (flat-shaded white round heads, `4.5px` `#2a1612` ink outlines, pear bodies, noodle limbs, white mittens), **free Edge-TTS** voiceover + word-level timings, **procedural SFX**, and **FFmpeg** (`-14 LUFS` loudness).

## Quickstart in GitHub Codespaces (No PC Needed)

1. Push this folder (`ricksclips-studio`) to a GitHub repository.
2. On GitHub, click **`<> Code` → `Codespaces` → `Create codespace on main`**.
3. Wait 1–2 minutes for `.devcontainer/devcontainer.json` to auto-run `scripts/setup-codespaces.sh` (installs `ffmpeg`, `chromium`, `edge-tts`, `pillow`, 3D rigs, fonts, and npm packages).
4. Test stills or a fast preview render first:
   ```bash
   bash build_short.sh shorts/01-marching-bridge --stills 1 6 12 22 28 36
   bash build_short.sh shorts/01-marching-bridge --preview
   ```
5. Render the full **1080×1920 30fps** RicksClips-style MP4:
   ```bash
   bash build_short.sh shorts/01-marching-bridge
   ```
   Output file: `shorts/01-marching-bridge/out/final.mp4`

## Free Voice Options (`edge-tts`)
Change `VOICE` or `RATE` before running `build_short.sh`:
```bash
VOICE=en-US-AndrewNeural RATE=+8% bash build_short.sh shorts/01-marching-bridge
# Other great English voices: en-US-BrianNeural, en-US-GuyNeural, en-GB-RyanNeural
```

## Included Flagship Short: `shorts/01-marching-bridge`
**"Why Soldiers Never March Across Bridges"** (1831 Broughton Suspension Bridge Resonance):
- **8-step RicksClips story arc:** Odd act in 3s → Context → Doubter mocks → Hero stubborn → Early lockstep lead → Glowing stress bloom + bolt snap + vertigo dolly-zoom collapse → 1-line science (`2 Hz = 40× FORCE`) + swing analogy → Mid-sentence loop.
- **Zero paid API keys required.**
