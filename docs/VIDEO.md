# VIDEO.md — `rea-video` Forensic Breakdown of 3 Reference Aura Reels

*Generated 2026-12-21 following [`JuneYaooo/rea-video`](https://github.com/JuneYaooo/rea-video) shot-by-shot method (measured with `ffmpeg`, `ffprobe`, `numpy`/`PIL`, plus full visual & audio inspection of every reference). No heavy local ML models were installed on Termux; all 3 original files stayed read-only.*

## 1. Classification Verdict
- **Layer type (all 3 reels):** **3D Rendered Animation** (high-craft Roblox-style rigs with sculpted hair, fabric/stone bump textures, dynamic bloom/glow, particle FX, and camera moves) + **2D overlay layer** (Playfair-style serif captions, impact white/B&W manga flash frames).
- **Remake engine selected:** **Engine A — Three.js + Remotion** (Blender ditched per user decision). 100% free on public GitHub Actions CPU runners, native 1080×1920 @ 30fps (~2.5 min for 10 s / ~6–8 min for 35–45 s).

## 2. Measured Metrics (Real Outputs)
| Reel | Duration | Cuts (scene>0.28) | Cut Pace | Brightness | Saturation | Loudness | LRA | Peak |
|---|---|---|---|---|---|---|---|---|
| **V1** — Aura Part 2 (*Giants Kneel*) | 40.09 s | 19 | ~0.47/s (burst cluster 29.6–33.4 s) | 0.241 | 0.584 | **−14.1 LUFS** | 2.5 LU | −2.4 dBFS |
| **V2** — *King of the Giants (Circle)* | 33.47 s | 38 | ~1.14/s (0.1 s burst at 23.9–24.3 s) | 0.292 | 0.574 | **−14.1 LUFS** | 2.4 LU | −1.8 dBFS |
| **V3** — Aura Part 6 (*Ocean Crossing*) | 35.83 s | 19 | ~0.53/s (flash bursts 0.1, 4.3, 30.0 s) | 0.240 | 0.715 | **−14.1 LUFS** | 3.5 LU | −1.5 dBFS |

## 3. Dominant Color Palettes (Quantized Hex)
- **V1 (Night Village + Purple Giants):** `#0c0c0c` (13%), `#0c0c24` (12%), `#0c0c3c` (5%), `#24243c` (3%), `#0c0c54` (2%), `#240c24` (2%) + warm amber halos & violet rim lightning.
- **V2 (Coliseum + Storm King Circle):** `#0c0c0c` (6%), `#0c0c24` (6%), `#0c2454` (4%), `#240c24` (3%), `#3c243c` (2%), `#240c0c` (2%) + blazing gold crown/rune ring & cyan shoulder cuffs.
- **V3 (Ocean Storm + Airships):** `#0c3c84` (12%), `#0c0c3c` (7%), `#0c0c24` (7%), `#0c0c0c` (6%), `#0c2454` (5%), `#24549c` (4%) + golden lanterns & lightning.

## 4. Exact Audio Blueprint (Heard End-to-End)
1. **Voice style:** **Deep, calm, dry hero voice** + **booming monstrous giant** + **natural crisp friend/sidekick**. *(NONE of the 3 Aura reels use high-pitched chipmunk voices.)*
2. **Signature music/SFX formula (identical across all 3!):**
   - **0:00–0:03:** Instant spoken hook (*"In this town..."*, rule delivered by 3–4 s).
   - **Short, deadpan, ultra-confident badass replies:** *"You first."* / *"On my crown."* / *"My footstep."* / *"You can hang up now."* / *"I got you, bro."*
   - **Silence vacuum → heavy bass / phonk beat drop** right after the defiant punchline!
     - V1: *"Except me."* → **bass drop** (~4.0 s); *"I SAID KNEEL."* → *"You first."* → **bass drop** (~29.5 s).
     - V2: *"Go ahead."* → **whoosh + bass drop** (~23.8 s); *"My footstep."* → **boom crater** (~31.0 s).
     - V3: *"You can hang up now."* → **whoosh + bass drop** (~17.0 s).
   - **Countdown + riser energy** (`"Seven!"`, `"Three, two, one!"`) + crisp impact booms synced to stamps/thunder.
3. **Target loudness:** **−14.1 LUFS**, LRA 2.4–3.5 LU, true peak −1.5 to −2.4 dBFS.

## 5. Exact Visual Grammar & Layer-by-Layer Upgrade Checklist for Engine A
- **Character Anatomy & Hair:**
  - Replace flat rectangular hair bricks with **curved swept bang strands + parted crown volume + side temple locks**.
  - Replace simple circle eyes with **upper-eyelid crease + shaped iris + sharp catchlight + bold angled brows**.
  - Richer outfits: **cable-knit green sweater with ribbed cuffs, collar fold, stitched patch, chunky layered scarf with fluttering tail** (Kai); **ribbed teal/white turtleneck + glowing cyan shoulder gauntlets/orbs + twin pigtails** (Mira).
- **Storm King (Giant Boss):**
  - Sculpted **angular stone brow ridge & nose bridge**, **concentric glowing amber-gold-white ring eyes**, faceted crystal beard, **8-spire golden crown with blazing diamond flames**, crimson velvet shoulder mantle, gold collar & flush royal diamond chest crest.
- **Poses & Framing:**
  - Break rigid front-facing symmetry: **3/4 shoulder angles, slightly raised hands/bent elbows, weight lean, scarf drift, dynamic camera roll (`±2–4°`) on impact beats**.
  - Keep **fast burst cuts** (holds 1.2–2.2 s, impact burst flash 0.1–0.2 s).
- **Signature VFX (Pure Three.js Additive Glow — Fast on Free CPU!):**
  - Multi-layer **additive radial glow halos** around glowing eyes, crown diamond flames, rune circle, cyan orbs, and boot aura (zero slow post-processing render target!).
  - **Vertical wind/aura shockwave streaks** curving around Kai inside the circle during the stomp.
  - **Thick double-layer 3D lightning bolts** (white core + electric blue/gold glow sheath).
  - **B&W high-contrast manga/comic impact flash beat** on the climax shock (seen in V1 19.7 s & V2 32.8 s!).
- **Caption System:**
  - Playfair Display white serif + crisp black outline + **one bold gold CAPS punch word**, placed dynamically (**lower-third** default, **upper-third** on dramatic reaction/countdown beats).
