# Zelva — The Never-Blink Gate

Branch `feat/zelva-never-blink`. A 38.12 s vertical short (1080×1920, 30 fps, 16 shots, 1144 frames) in the Zelva
style: flat 2D cartoon cards (ink outlines, canvas-drawn characters) standing in a painted 3D Three.js world, rendered
with Remotion.

**Story:** in a town where blinking loses your shadow, Kai is made to face the Storm King across the chain bridge.
The King tries wind, lightning and a stomp to make him blink. Kai closes his eyes on purpose — because his shadow
is already walking past the King.

**Look pipeline:** `InkPass` (world ink lines) → `LensBlur` (depth of field) → `Bloom` → neutral tone mapping →
`GradeEffect` (fitted colour grade), plus Playfair Display title card, gold/pale captions, and a black-and-white
manga speed-line beat on the "BLINK?!" flash (s12).

## Layout

- `story/zelva/never_blink.json` — story, cast, shots, captions (drives both picture and audio).
- `zelva/src/bridge/` — Three.js/Remotion renderer (entry `zelva/src/index.ts`, composition `ZelvaNeverBlink`).
- `zelva/audio/build_never_blink.py` — builds the 48 kHz soundtrack, `timings.json`, `shots_qa.json`, `cues.md`
  from the story JSON using free Kokoro CPU voices + the reused Python synth modules.
- `zelva/scripts/` — QA and review helpers (`short_qa.py`, `sbs_sheet.py`, etc.).
- `zelva/references/` — study notes (style bible, reports, skill).
- `zelva/public/` — Playfair Display woff2 fonts (SIL OFL 1.1, see `assets/fonts/OFL.txt`).
- `.github/workflows/render_zelva.yml` — the cloud render workflow.

## Reused from `mromidev/claude-animated-shorts` (MIT — `zelva/LICENSE_MIT_MROMIDEV`)

- `zelva/src/bridge/*` — the Zelva renderer: `Bridge.tsx`, `world.ts`, `build.ts`, `paint.ts`, `toon.ts`, `cast.ts`,
  `shade.ts`, `cardshade.ts`, `lights.ts`, `ink.ts`, `lensblur.ts`, `grade.ts`, `story.ts`. Modified for this short:
  new shot list/timings/cameras/captions, new cast outfits and expressions (`KAI`, `MIRA`, `STORM_KING`), the
  shadow-reveal and wind/aura effect sprites, and the Bridge/Town scenery repurposed as the Never-Blink gate.
- `zelva/audio/dsp.py`, `instruments.py`, `sfx_gen.py` — synthesis/DSP modules used by `build_never_blink.py`.
  (`mix.py`, `music.py`, `sfx.py`, `timeline.py` are also copies from the old bridge short, kept for reference but
  **not used** by this render.)
- `zelva/scripts/short_qa.py`, `sbs_sheet.py`, `bridge_merge.py`, `bridge_shots.py`, `bridge-stills.mjs` — QA/review
  helpers from that repo (adapted only where noted in-file).
- `zelva/references/SKILL.md`, `STYLE_BIBLE.md`, `reports/*.md` — the style study notes and measurements.
- Fonts (`zelva/public/playfair-display*.woff2`) are Playfair Display under SIL OFL 1.1, not part of the MIT code.

## Honestly not included

- **Kenney GLB prop packs are not shipped in `mromidev/claude-animated-shorts`.** No `.glb` files exist in this
  repo either. `world.ts`'s `loadKit()` is stubbed to return an empty kit, so Kenney model props (trees, lanterns,
  stalls, hedges, banners, windmill, canoe) are skipped; trees/vegetation and banners are drawn procedurally instead
  (`build.ts`). Anything else from the Kenney packs is simply absent.
- **Copyrighted study material is intentionally excluded.** The reference channel's videos, study JPG frames and
  contact sheets (the `references/vids/`, `measure/`, `frames/` material described in the reports) are not in this
  repo and must not be added, uploaded or published. Only the text measurements/notes are kept.
- No `node_modules`, rendered MP4s, shards or preview packs are committed — they are build outputs.

## GitHub Actions rendering (free, uploads OFF)

Workflow: `.github/workflows/render_zelva.yml`, triggered automatically on `push` to `feat/zelva-never-blink` (and `workflow_dispatch`). It runs on free
`ubuntu-latest` runners and costs $0 (public repo; CPU-only, no paid services, Kokoro voices run locally in the job).

1. **`audio` job** — installs ffmpeg, espeak-ng, CPU torch, `kokoro`, scipy/numpy/soundfile; runs
   `zelva/audio/build_never_blink.py` to produce `work/audio.wav`, `work/audio.mp3`, `timings.json`,
   `shots_qa.json`, `cues.md`; uploads them as artifact `zelva-audio-pack`.
2. **`render_shard` job (10 shards, 0–9)** — installs Node 22 and `zelva` npm deps, runs `tsc --noEmit` on shard 0,
   downloads the audio pack, then renders its ~115-frame slice with Remotion (`--gl=swangle`, `--concurrency=2`,
   h264 crf 18, muted) and uploads `zelva-shard-N`.
3. **`stitch` job** — concatenates the shards, muxes the 48 kHz WAV as AAC 192 kbps (`out_mp4/zelva_never_blink.mp4`),
   runs `tools/measure_video.py` and `zelva/scripts/short_qa.py`, builds a 4×4 contact sheet and key stills, and
   uploads artifacts `zelva-never-blink-mp4` (14 days) and `zelva-preview-pack` (14 days).

**YouTube uploads are OFF.** The workflow has `permissions: contents: read`, no YouTube secrets, no upload step and
no call to `tools/youtube_upload.py`; it only stores render outputs as GitHub Actions artifacts.
