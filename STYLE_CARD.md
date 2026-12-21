# Style Card — "In This Town / Aura" 3D Roblox Shorts

Locked from the 3 attached reference videos (contact sheet: `docs/reference_contact_sheet.jpg`).

## Measured Targets (from the 3 reference reels)
| Metric | Reference Reels | Target for Both Engines |
|---|---|---|
| Frame | 1080×1920 (9:16), 30 fps | 1080×1920, 30 fps |
| Length (shootout) | 33.5–40.1 s full | **10.0 s (300 frames)** test clip |
| Length (daily auto) | 33.5–40.1 s | **35–45 s** standalone stories |
| Loudness | −14.1 LUFS, TP −1.5 to −2.4 dB | **−14.1 LUFS**, TP ≤ −1.5 dB |
| Shot pace | Fast burst cuts (1–3 s, bursts 0.3–0.8 s) | **7 cuts in 10.0 s** (~1.4 s avg) |
| Dialogue | Characters talk directly in short punchy lines | 3 distinct character voices + lip sync |

## Visual Checklist (What MUST Read in Every Test Frame)
1. **Textured Roblox bodies (NOT flat plastic boxes):** cable-knit green sweater (Kai), stone/dark-slate armor plates & royal trim (Storm King), teal knit hoodie (Mira), denim/leather boots, beveled edges.
2. **Sculpted chunky hair & accessories:** layered hair clumps, red scarf with tail (Kai), glowing golden candle crown + beard + dark red cape (Storm King), pigtails + floating glowing cyan orbs (Mira).
3. **Expressive faces + lip sync:** 3D head decal with brows, eyes (amber/gold glow on Storm King!), talking mouth tied to real voice loudness (`mouth_env.json`), reaction change ~6 frames after stomp/twist.
4. **Lighting (R3/R4 Roblox rules):**
   - Deep indigo fantasy night sky + warm ember horizon glow + stars.
   - **45° face key light slightly above camera + rim/back light** on every close-up so faces have shape (never flat, never pitch-black).
   - Emissive glowing rune circle casts a warm gold light pool onto Kai's boots and Storm King's ankles.
5. **Wild camera swings (never static):**
   - Shot 1 (`s1_open`): High top-down / tilted reveal of glowing circle + towering giant shadow.
   - Shot 2 (`s2_king`): Looming low-angle giant close-up (glowing gold eyes + candle crown fill frame).
   - Shot 3 (`s3_kai`): Tight hero close-up (face + sweater + scarf + moving mouth).
   - Shot 4 (`s4_stomp`): Worm's-eye boot stomp + camera shake + lightning + ballistic flying stone slabs!
   - Shot 5 (`s5_mira`): Sidekick reaction close-up (glowing cyan orbs + shocked mouth).
   - Shot 6 (`s6_hero_rise`): Low-angle push-in on Kai smiling as amber ring ignites at his boots.
   - Shot 7 (`s7_shock`): Wide spectacle pullback + Storm King eyes blow bright gold + lightning overhead.
6. **Captions:** Playfair Display white serif, thick black stroke, bold gold uppercase emphasis word (`CIRCLE`, `TEN`, `MOVE`, `WHO?!`), positioned cleanly in the lower-mid third (never covering faces).
7. **Voice trick (Drive Episode 4 `voice_roblox.sh`):**
   - Kid & sidekick (Kai, Mira): Kokoro base → ffmpeg `pitch × 1.36`, `speed × 1.25` (playful Roblox-short tone).
   - Giant (Storm King): Kokoro `am_onyx` → `pitch × 0.72`, `speed × 0.90` + gentle low-shelf boom so he sounds gigantic.
8. **Zero slop / zero stolen IP:** 100% original characters (Kai, Storm King, Mira), original dialogue, original procedural geometry/shaders, licensed Playfair Display OFL font.
