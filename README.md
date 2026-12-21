# Aura Roblox Shorts (`aura-roblox-shorts`)

Free, cloud-only automated **"In This Town / Aura" 3D Roblox-style YouTube Shorts** factory built on **Engine A (Three.js + Remotion)**.

- **Cost:** $0 (free GitHub Actions public repo, free Kokoro CPU voices, free Groq story writer with built-in fallback).
- **Phone / PC rendering:** ZERO — every frame renders in GitHub Actions CPU runners.
- **Engine decision (2026-12-21):** After the Round 2 shootout (run `50740839270`), **Engine A (Three.js + Remotion)** won (~2.5 min for 10 s at native sharp 1080×1920 vs ~13 min slowest worker at upscaled 540×960 for Blender). **Blender was ditched.**
- **Reverse engineering:** Full `rea-video` (`VIDEO.md`) breakdown of all 3 attached Aura reels lives in [`docs/VIDEO.md`](docs/VIDEO.md) and [`STYLE_CARD.md`](STYLE_CARD.md).
- **YouTube uploads:** Strictly **OFF** during visual polish; once approved, `daily_auto.yml` uploads **1 Public Short/day to `@woosclips`**.

## Structure
- `docs/VIDEO.md` — `rea-video` shot-by-shot measurements (cuts, hex palettes, audio drop formula, caption rules).
- `engine_threejs/` — Three.js + Remotion 3D engine (sculpted Aura rigs, additive glow halos, wind streaks, thick lightning, B&W manga impact flash, dynamic captions).
- `tools/make_audio.py` — Free Kokoro CPU dialogue + silence-vacuum → heavy bass/phonk drop + synced SFX + −14.1 LUFS master.
- `tools/measure_video.py` — Honest resolution/fps/LUFS/brightness/saturation checker.
- `tools/story_writer.py` — Free Groq daily 35–45 s story writer (+ built-in fallback).
- `tools/youtube_upload.py` — `@woosclips` uploader (gated OFF behind `UPLOAD_ENABLED`).
- `.github/workflows/render_threejs.yml` — Fast 6-shard native 1080×1920 cloud render + contact sheet + comparison vs Round 2.
- `.github/workflows/daily_auto.yml` — Dormant daily automation skeleton until approved.
