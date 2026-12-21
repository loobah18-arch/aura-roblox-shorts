# Style Card — Engine A: Three.js + Remotion ("In This Town / Aura")

*Updated 2026-12-21 from full [`rea-video`](https://github.com/JuneYaooo/rea-video) reverse-engineering of all 3 attached Aura reels (see `docs/VIDEO.md`). Blender engine was ditched after the Round 2 shootout.*

## Locked Targets
| Metric | Reference Reels (Measured) | Engine A Target |
|---|---|---|
| Frame | 1080×1920, 30 fps | **1080×1920 native, 30 fps** |
| Brightness / Saturation | `0.240–0.292` / `0.574–0.715` | `~0.24–0.28` / `~0.56–0.62` |
| Loudness | **−14.1 LUFS**, LRA 2.4–3.5 LU | **−14.1 LUFS** (±0.4), TP ≤ −1.5 dB |
| Audio pattern | Deep badass hero + booming giant + silence → bass/phonk drop | Same! |
| Cut pace | 19–38 cuts per 33–40 s (incl. 0.1–0.2 s impact bursts) | 7–8 beats + B&W manga impact flash in 10 s test |
| Render cost / device | — | **$0 free public GitHub Actions CPU** (zero phone rendering) |

## Key Visual Rules (From `docs/VIDEO.md`)
1. **Palette:** deep midnight `#0c0c24`, indigo `#0c2454`, crimson shadow `#240c24`, blazing gold `#ffd14a` / `#ff9911`, electric cyan `#22e3ff`.
2. **Hair & faces:** swept parted layered bangs (no flat bricks!), bold angled brows, upper eyelid crease, expressive shaped eyes with catchlights, lip-synced mouths.
3. **Outfits:** cable-knit sweater with ribbed cuffs + stitched patch + folded scarf tail (Kai); crimson mantle + carved stone brow/nose + concentric glowing gold ring eyes + diamond-flame crown (Storm King); ribbed knit + cyan shoulder gauntlets/orbs (Mira).
4. **Poses & camera:** 3/4 body angles, bent elbows/acting hands, slight roll on impact, fast push-ins, worm's-eye stomp, top-down circle reveal, **B&W manga impact beat** on the climax twist.
5. **Fast CPU glow:** layered additive glow halos & sheaths in Three.js (fast on `swangle`, no heavy post-processing slowdown).
6. **Dynamic captions:** Playfair Display white serif + crisp outline + single gold CAPS accent; lower-third default, upper-third on reaction beats.
