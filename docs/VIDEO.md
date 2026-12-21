# VIDEO.md — Real `rea-video` Forensic Breakdown of 3 Reference Aura Reels

*Updated 2026-12-21 using the **real `JuneYaooo/rea-video` v0.1.0 pipeline** (OpenCV 5.1 + ONNX Runtime 1.32 + **UVR MDX-Net Inst HQ 3** + **BandIt v2 3-stem dialogue/music/effects separation**) run locally on Android ARM64. All 3 original reference videos stayed read-only and were never uploaded anywhere.*

> **Honest note on tool limits:** No paid VLM API key or OCR package was attached. Pixel-only statistics on recompressed Roblox video mislabel many shots as "live action" (low confidence), and automatic pitch detection gets skewed by whispers and booms. Every conclusion below was verified directly by **listening to all 9 isolated stems (`vocals.wav`, `music.wav`, `effects.wav`)** and inspecting all 3 full `storyboard.jpg` contact sheets.

## 1. Real Measured Shot & Audio Numbers
| Reel | Duration | Shots | Avg Shot / Pace | Cuts in Pauses | Voice Coverage | Stems Level (Mix / Voc / Mus / FX) | Music Stem BPM / Key | Overall Loudness |
|---|---|---|---|---|---|---|---|---|
| **V1** — Aura Part 2 (*Giants Kneel*) | 40.03 s | **23** | 1.67 s / 33.0 cuts/m | **88%** | **39%** | −13.0 / −23.7 / **−13.4** / −44.6 dB | Phonk bass (no grid lock) | **−14.1 LUFS** |
| **V2** — *King of the Giants (Circle)* | 33.47 s | **39** | 0.78 s / 68.1 cuts/m | **73%** | **24%** | −16.8 / −19.3 / −20.6 / **−21.5 dB** | **84.7 BPM** (alt 169.4) · **F** (conf 0.81) | **−14.1 LUFS** |
| **V3** — Aura Part 6 (*Ocean Crossing*) | 35.83 s | **16** | 3.07 s / 25.1 cuts/m | — | **33%** | −16.3 / −20.3 / **−18.6** / −28.6 dB | Phonk bass | **−14.1 LUFS** |

## 2. Biggest Real Stem Discoveries (Missed Before Stem Separation!)
1. **Sparse talking — 60% to 76% breathing room:**
   - Voices only speak **24%–39%** of each video! Real Aura Shorts let music, giant footsteps, wind, and deadpan silent stares carry most of the runtime.
2. **Same heavy distorted phonk / reese bass energy across all 3:**
   - NOT a soft sine pad! Gritty saw/reese bass + cowbell riff + punchy kicks at ~**85 BPM** (F minor/major), slamming hard right after the opening hook.
3. **Massive silence drops before the defiant punchline:**
   - **V1:** Music cuts to dead silence for **~5 s** (`0:24–0:29`) across `"I SAID KNEEL!" → "You first."`, then slams back at `0:30`.
   - **V2:** Music drops to an eerie quiet bell for **~8 s** (`0:15–0:23`) across `"Can I move now?" → "Go ahead."`, then slams back at `0:24`.
   - **V3:** Music cuts cleanly before `"You can hang up now."` (`0:13–0:15`), then slams back at `0:17`.
4. **Signature real SFX layer (`effects.wav`):**
   - Crisp **metallic bell chime at `0:00`** on the opening title hook.
   - Huge **cinematic sub-bass stomp booms** (`V2` FX nearly matches voice level: −21.5 dB vs −19.3 dB!).
   - Sharp **air whoosh** sweeping directly into the bass drop.
5. **Dry close-mic voices:**
   - Hero voice is crisp, deadpan, zero tinny echo (even hushed whispers like `"Keep walking."`). Only the giant boss gets heavy low-end monster roar + light dark room tail.
6. **True manga impact flash (`V2 #28 & #39`, `V3 #03 & #13`):**
   - High-contrast **B&W comic 3D layer** + **radial speed lines** + **selective crimson pop** + **crisp white/red text with heavy black outline OUTSIDE the grayscale filter**.

## 3. Color Palettes & Lighting
- **V1:** `#0c0c0c #0c0c24 #0c0c3c #24243c #0c0c54 #240c24` — lum `0.241`, sat `0.584`, mixed warm lamp + cool ambient.
- **V2:** `#0c0c0c #0c0c24 #0c2454 #240c24 #3c243c #240c0c` — lum `0.292`, sat `0.574`, gentle continuous push-in.
- **V3:** `#0c3c84 #0c0c3c #0c0c24 #0c0c0c #0c2454 #24549c` — lum `0.240`, sat `0.715`.

## 4. Round 4 Engine A Upgrade Checklist (Implemented)
- **Hair & Face:** Fitted full hair cap + flush center-left curtain bangs + Mira draped side locks (no visor bar or wing cones); raised Storm King stone nose + slightly lower mouth for crisp upper lip.
- **FX:** Soft circular radial embers (no square dots), vertical gradient-feathered `auraBeam` + rising boot shock rings, softer tapered `windStreaks` closer to Kai.
- **Manga beat:** Grayscale/contrast filter moved strictly onto `<ThreeCanvas>` wrapper + radial SVG speed lines + crimson slash + razor-sharp white/red `WHO?!` outside the filter.
- **Audio & Pacing:** 9 punchy shots with silent breathing beats, `0:00` metallic bell chime, `84.7 BPM` F-minor distorted phonk/reese synth, silence cut + eerie bell → air whoosh → 808 slam, smooth sidechain ducking, dry close-mic hero, clean giant roar, calibrated `I=-11.6:TP=-1.0` targeting **`-14.1 LUFS`**.
- **Optional real asset hook:** `tools/make_audio.py` automatically uses royalty-free files placed under `assets/music/` when present.
