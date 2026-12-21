# Aura Roblox Shorts (`aura-roblox-shorts`)

Free, cloud-only automated **"In This Town / Aura" 3D Roblox-style YouTube Shorts** studio.

- **Cost:** $0 (free GitHub Actions public repo, free Kokoro CPU voices, free Groq story writer with built-in fallback).
- **Phone / PC rendering:** ZERO. Every frame is rendered in GitHub Actions CPU runners.
- **Current stage:** **10-second side-by-side engine shootout** (uploads are **OFF** until you pick the winning engine and approve the look).

## Two engines tested on the exact same 10s story ("The Storm King's Circle")

1. **Engine A — Three.js + Remotion** (`engine_threejs/`)
   - Inspired by Drive Episode 4 Roblox Kit (`R1`–`R7` rules), `playlikemen/roblox-reels-skill` (MIT), and `laSenu/roblox-in-this-town` pacing rules.
   - Procedural canvas knit/cable/denim/stone bump textures, sculpted hair chunks, glowing eyes/crown/cyan orbs/rune circle, ballistic stone debris, lightning bolt, 45° face key light + rim light, lip sync, Playfair Display serif outline captions.
2. **Engine B — Blender 3D CPU (Cycles)** (`engine_blender/`)
   - Inspired by `yuzhang-zhong/roblox-style-video` (MIT) and `CocajolaOffical/town-story-engine` (MIT).
   - True 3D beveled Roblox R15-style characters, procedural Cycles PBR knit/stone bump shaders, real soft shadows + ambient occlusion + `FOG_GLOW` bloom, sculpted hair, glowing candle crown, rune pool, lightning flash, physics-baked debris rocks, lip sync, matching Playfair Display serif captions.

Both engines share:
- The **exact same `audio.wav`** built by `tools/make_audio.py` (Kokoro CPU + Drive Kit Roblox voice trick: pitch ×1.36 / speed ×1.25 for kid/friend, booming giant voice for Storm King, synced SFX, 2-pass −14.1 LUFS master).
- The **exact same `timings.json` and `mouth_env.json`** so every cut, caption, and moving mouth matches frame-for-frame.

## Workflows (all run in GitHub Actions)

- **`engine_shootout.yml`** — Builds audio → renders 10 s on Three.js (6 parallel shards) AND 10 s on Blender Cycles CPU (6 parallel shards) → measures both → builds `side_by_side_10s.mp4` + `compare_sheet.jpg` (Refs vs Three.js vs Blender).
- **`daily_auto.yml`** — Daily scheduled automation (1 Short/day, 35–45 s standalone talking stories). **Uploads stay strictly OFF** until `UPLOAD_ENABLED` repo variable is turned ON after approval.
- **`yt_auth.yml`** — One-time YouTube login helper when you're ready to connect `@woosclips`.

## Style method (from your 57 MB tutorial)
1. 3×3 contact sheet from your 3 attached Aura reels → `docs/reference_contact_sheet.jpg`
2. Locked look targets → `STYLE_CARD.md`
3. 10-second side-by-side test first → no full automation until the look passes
4. Code-driven physics + real voice-driven timing
5. Round-by-round visual comparison against the references
