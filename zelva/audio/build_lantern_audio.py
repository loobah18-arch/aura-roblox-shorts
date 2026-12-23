#!/usr/bin/env python3
"""
Builds the 48 kHz stereo soundtrack, word-level caption timings, timings.json,
shots_qa.json, and cues.md for "The Lantern Bridge" (2.5-3 min emotional short):
  - Primary voice: FREE Microsoft Edge Neural TTS (edge-tts) with exact WordBoundary timings.
  - Fallback voice: FREE Kokoro CPU (am_michael, warm natural EQ, zero harsh pitch crushing).
  - Music & SFX: 100% free & generated in code using Zelva's dsp.py, instruments.py, sfx_gen.py
    plus a custom warm felt-piano synthesizer, stereo rain, distant thunder, glass shatter chime,
    and morning sunrise birds.
  - Calibrated 2-pass limiter + loudnorm targeting -14.1 LUFS post-AAC.
"""
import argparse
import asyncio
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import dsp  # noqa: E402
import instruments as inst  # noqa: E402
import sfx_gen as sg  # noqa: E402

SR = dsp.SR  # 48000 Hz


def felt_piano(f: float, dur: float = 2.6, vel: float = 0.7, r=None) -> np.ndarray:
    """Warm wool-felt upright piano note (stereo via tiny unison spread)."""
    if r is None:
        r = dsp.rng(int(f * 100))
    n = dsp.ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    B = 0.00022
    out_l = np.zeros(n, dtype=np.float64)
    out_r = np.zeros(n, dtype=np.float64)
    for k, amp in [(1, 1.0), (2, 0.42), (3, 0.16), (4, 0.07), (5, 0.03)]:
        fk = f * k * np.sqrt(1.0 + B * k * k)
        if fk > SR * 0.42:
            continue
        tau = max(0.32, (2.2 if f < 260 else 1.5) / (0.65 + 0.45 * k))
        env = np.exp(-t / tau) * (1.0 - np.exp(-t / 0.012))
        ph = r.uniform(0, dsp.TAU)
        s_l = np.sin(dsp.TAU * (fk * 0.9992) * t + ph) * env * amp
        s_r = np.sin(dsp.TAU * (fk * 1.0008) * t + ph + 0.12) * env * amp
        out_l += s_l
        out_r += s_r
    # soft wool-felt hammer thump
    hn = min(n, dsp.ns(0.035))
    ht = np.arange(hn, dtype=np.float64) / SR
    thump = dsp.lp(r.standard_normal(hn), 580.0) * np.exp(-ht / 0.009) * 0.14
    out_l[:hn] += thump
    out_r[:hn] += thump * 0.9
    st = np.vstack([out_l, out_r])
    st = dsp.lp(st, min(2100.0, max(900.0, f * 4.5)))
    return dsp.fades(st * vel * 0.36, 0.004, 0.08)


def rain_stereo(dur: float, r, intensity: float = 0.6) -> np.ndarray:
    n = dsp.ns(dur)
    l = dsp.bp(dsp.colored(n, r, slope=0.9, lo=120.0), 420.0, 4800.0, order=2)
    rr = dsp.bp(dsp.colored(n, r, slope=0.9, lo=120.0), 420.0, 4800.0, order=2)
    # tiny gentle droplet patters
    drops = dsp.impulse_train(np.sort(r.uniform(0, dur, int(dur * 28))), dur, r.uniform(0.2, 0.8, int(dur * 28)))[:n]
    d_st = dsp.pan(dsp.bp(drops, 1600, 6200, order=2), 0.15) * 0.12
    bed = np.vstack([l, rr]) * 0.16 + d_st
    return dsp.fades(bed * intensity, 0.35, 0.65)


def distant_thunder(r, dur: float = 4.6) -> np.ndarray:
    n = dsp.ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    rumble = dsp.lp(dsp.colored(n, r, slope=1.8, lo=24.0), 160.0, order=2)
    crack = dsp.bp(dsp.colored(n, r, slope=0.6, lo=180.0), 220.0, 2200.0, order=2) * np.exp(-t / 0.18) * 0.65
    env = (1.0 - np.exp(-t / 0.08)) * np.exp(-t / 1.55) * (0.72 + 0.28 * np.sin(t * 7.2))
    l = rumble * env + crack
    rr = np.roll(rumble, dsp.ns(0.09)) * env + np.roll(crack, dsp.ns(0.03))
    return dsp.fades(np.vstack([l, rr]) * 0.62, 0.01, 0.45)


def cello_bass(f: float, dur: float, vel: float = 0.5) -> np.ndarray:
    """Warm sustained low bowed cello/bass drone grounding the felt piano."""
    n = dsp.ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    vib = 1.0 + 0.0025 * np.sin(dsp.TAU * 4.7 * t)
    ph = dsp.phase(np.full(n, f) * vib)
    bow = (0.55 * np.sin(ph) + 0.28 * np.sin(2 * ph + 0.3) + 0.14 * np.sin(3 * ph + 0.9))
    bow = dsp.lp(bow, min(680.0, f * 5.2), order=2)
    env = np.minimum(1.0, t / 0.45) * np.minimum(1.0, np.maximum(0.0, (dur - t) / 0.55))
    return dsp.st(bow * env * vel * 0.28)


def wet_step(r) -> np.ndarray:
    """Soft soaked-plank running footstep + light puddle splash for lb19_run."""
    n = dsp.ns(0.24)
    t = np.arange(n, dtype=np.float64) / SR
    thud = dsp.lp(dsp.colored(n, r, slope=1.2), 260.0) * np.exp(-t / 0.032) * 0.55
    splash = dsp.bp(dsp.colored(n, r, slope=0.5), 900.0, 4800.0) * np.exp(-t / 0.065) * 0.26
    return thud + splash


def glass_shatter_chime(r, dur: float = 2.8) -> np.ndarray:
    """Magical emotional glass lantern shatter: crystalline chime + radiant upward shimmer."""
    n = dsp.ns(dur)
    t = np.arange(n, dtype=np.float64) / SR
    l = np.zeros(n, dtype=np.float64)
    rr = np.zeros(n, dtype=np.float64)
    # Initial gentle glass crack + sparkling shards
    freqs = [1174.66, 1567.98, 1760.0, 2093.0, 2489.0, 2959.96, 3520.0, 4186.0]
    for i, fq in enumerate(freqs):
        t0 = 0.0 if i < 2 else float(r.uniform(0.01, 0.34))
        i0 = dsp.ns(t0)
        rem = n - i0
        if rem <= 10:
            continue
        lt = np.arange(rem, dtype=np.float64) / SR
        tau = float(r.uniform(0.45, 1.45))
        s = np.sin(dsp.TAU * fq * r.uniform(0.995, 1.005) * lt) * np.exp(-lt / tau) * (0.28 if i < 3 else 0.16)
        p = float(r.uniform(-0.7, 0.7))
        pan_s = dsp.pan(s, p)
        l[i0:] += pan_s[0]
        rr[i0:] += pan_s[1]
    # Soft warm burst underneath so it feels moving, not harsh
    burst = dsp.bp(dsp.colored(n, r, slope=0.4), 1200, 6800, order=2) * np.exp(-t / 0.11) * 0.22
    l += burst
    rr += np.roll(burst, 40)
    return dsp.fades(np.vstack([l, rr]) * 0.85, 0.002, 0.3)


def heartbeat_pair(r) -> np.ndarray:
    n = dsp.ns(0.9)
    t = np.arange(n, dtype=np.float64) / SR
    def thump(t0, g):
        lt = np.maximum(0.0, t - t0)
        m = (t >= t0).astype(np.float64)
        return m * np.sin(dsp.TAU * (52.0 * np.exp(-lt * 10.0) + 36.0) * lt) * np.exp(-lt * 14.0) * g
    x = thump(0.0, 0.65) + thump(0.26, 0.42)
    return dsp.lp(dsp.st(x), 180.0, order=2)


def warm_voice_eq(in_path: str, out_path: str):
    """Natural warm close-mic teen storyteller EQ — zero robotic pitch crushing."""
    chain = ",".join([
        "highpass=f=72",
        "equalizer=f=185:width_type=o:width=1.4:g=1.4",
        "equalizer=f=3200:width_type=o:width=1.2:g=1.6",
        "equalizer=f=6800:width_type=o:width=1.5:g=1.0",
        "acompressor=threshold=-21dB:ratio=2.4:attack=6:release=85",
        "loudnorm=I=-15.5:TP=-1.5:LRA=6",
    ])
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", in_path, "-af", chain, "-ar", str(SR), "-ac", "1", out_path],
        check=True,
    )


async def synth_edge_segment(text: str, voice: str, rate: str, pitch: str, out_mp3: str) -> list[dict]:
    import edge_tts
    words = []
    try:
        comm = edge_tts.Communicate(text, voice=voice, rate=rate, pitch=pitch, boundary="WordBoundary")
    except TypeError:
        comm = edge_tts.Communicate(text, voice=voice, rate=rate, pitch=pitch)
    with open(out_mp3, "wb") as f:
        async for chunk in comm.stream():
            ctype = chunk.get("type")
            if ctype == "audio":
                f.write(chunk["data"])
            elif ctype == "WordBoundary":
                t0 = chunk["offset"] / 1e7
                dur = chunk["duration"] / 1e7
                words.append({"w": chunk["text"], "t0": round(t0, 3), "t1": round(t0 + dur, 3)})
    return words


def synth_kokoro_segment(pipe, text: str, voice: str, out_wav: str) -> list[dict]:
    chunks = []
    for _, _, audio in pipe(text, voice=voice, speed=0.98):
        if audio is not None and len(audio):
            chunks.append(np.asarray(audio, dtype=np.float32))
    arr = np.concatenate(chunks) if chunks else np.zeros(2400, dtype=np.float32)
    sf.write(out_wav, arr, 24000)
    dur = len(arr) / 24000.0
    toks = text.split()
    step = dur / max(1, len(toks))
    return [{"w": w, "t0": round(i * step, 3), "t1": round((i + 1) * step, 3)} for i, w in enumerate(toks)]


def trim_edges(wav: np.ndarray, pad_s: float = 0.04) -> tuple[np.ndarray, float]:
    amp = np.abs(wav)
    nz = np.where(amp > 0.008)[0]
    if not len(nz):
        return wav, 0.0
    s0 = max(0, int(nz[0]) - int(pad_s * SR))
    s1 = min(len(wav), int(nz[-1]) + int(pad_s * 1.5 * SR))
    return wav[s0:s1], s0 / SR


def build_emotional_score(segments: list[dict], total_s: float, title: str = "Bridge Town Story") -> tuple[np.ndarray, list[str]]:
    N = dsp.ns(total_s)
    music = np.zeros((2, N), dtype=np.float64)
    sfx = np.zeros((2, N), dtype=np.float64)
    r = dsp.rng(sum(ord(ch) for ch in title) % 99991 + 77)
    cues = [f"# {title} — 48 kHz Emotional Soundtrack Cue Sheet\n"]

    def put_s(buf, x, t, g=1.0):
        dsp.place(buf, np.asarray(x, dtype=np.float64), t, g)

    def put_m(buf, x, t, p=0.0, g=1.0):
        dsp.place(buf, dsp.pan(np.asarray(x, dtype=np.float64), p), t, g)

    # Subtle continuous river valley air
    put_s(sfx, sg.breeze(total_s, r, level=0.10, gust=0.18, bright=820), 0.0, 0.42)

    # Chord palettes (MIDI notes)
    D_MAJ = [
        [50, 57, 62, 66],  # D
        [43, 50, 55, 59],  # G
        [47, 54, 59, 62],  # Bm
        [45, 52, 57, 61],  # A
    ]
    B_MIN = [
        [47, 54, 59, 62],  # Bm
        [43, 50, 55, 59],  # G
        [40, 47, 52, 55],  # Em
        [42, 49, 54, 57],  # F#m
    ]

    for seg in segments:
        t0, t1 = float(seg["start"]), float(seg["end"])
        dur = max(0.5, t1 - t0)
        mood = seg.get("mood", "warm")
        light = seg.get("light", "day")
        sx = seg.get("sfx")

        # Gentle rain + thunder atmosphere during storm
        if seg.get("rain"):
            put_s(sfx, rain_stereo(dur + 0.6, r, intensity=0.85 if mood == "climax" else 0.58), max(0.0, t0 - 0.15), 0.62)
        if seg.get("thunder"):
            put_s(sfx, distant_thunder(r, dur=4.2), t0 + min(0.8, dur * 0.2), 0.55)
            cues.append(f"- `{t0:.1f}s` thunder roll ({seg['id']})")

        # Specific story SFX locked cleanly to segment start
        if sx == "lantern_chime":
            put_m(sfx, inst.glock(inst.m2f(81), vel=0.52, r=r, dur=2.0), t0 + 0.12, p=-0.15, g=0.22)
        elif sx == "bell_toll":
            for bm, dt in [(62, 0.08), (69, 0.58), (74, 1.12)]:
                put_m(sfx, inst.glock(inst.m2f(bm), vel=0.56, r=r, dur=2.8), t0 + dt, p=0.1 if bm % 2 else -0.1, g=0.26)
            put_m(sfx, inst.vibes(inst.m2f(50), vel=0.52, r=r, dur=3.2), t0 + 0.08, p=0.0, g=0.28)
            cues.append(f"- `{t0:.1f}s` bell chime ({seg['id']})")
        elif sx == "paper_boat":
            put_s(sfx, sg.water_bed(min(dur, 4.0), r, close=0.55), t0, 0.20)
        elif sx == "swing":
            put_m(sfx, sg.swing_squeak(r, a=0.7, fwd=True), t0 + 0.6, p=0.25, g=0.16)
            put_m(sfx, sg.swing_squeak(r, a=0.65, fwd=False), t0 + 2.1, p=-0.25, g=0.14)
        elif sx == "heartbeat":
            for hb in np.arange(t0, t1 - 0.5, 1.15):
                put_s(sfx, heartbeat_pair(r), float(hb), 0.48)
            for st_t in np.arange(t0 + 0.12, t1 - 0.2, 0.32):
                put_m(sfx, wet_step(r), float(st_t), p=(0.22 if int(st_t * 3) % 2 else -0.22), g=0.34)
        elif sx == "shatter":
            hit_t = t0 + min(1.1, dur * 0.35)
            put_s(sfx, glass_shatter_chime(r, dur=2.8), hit_t, 0.86)
            # Clear music right around the shatter for breathtaking hush!
            c0 = dsp.ns(max(0.0, hit_t - 0.08))
            c1 = dsp.ns(min(total_s, hit_t + 1.05))
            music[:, c0:c1] *= 0.08
            # One radiant octave piano ring after the silence
            if hit_t + 1.08 < total_s:
                put_s(music, felt_piano(inst.m2f(62), 3.6, vel=0.78, r=r), hit_t + 1.08, 0.65)
                put_s(music, felt_piano(inst.m2f(74), 3.8, vel=0.70, r=r), hit_t + 1.12, 0.50)
            cues.append(f"- `{hit_t:.1f}s` lantern shatter chime + hush + felt-piano ring")
        elif sx == "birds":
            put_m(sfx, sg.bird_chirps(min(dur + 2.0, 9.0), r, density=0.65, kind="sparrow"), t0 + 0.2, p=0.35, g=0.20)
            put_m(sfx, sg.bird_chirps(min(dur + 1.5, 8.0), r, density=0.45, kind="blackbird"), t0 + 1.0, p=-0.35, g=0.16)

        # Skip heavy music bed on shatter hush segment itself
        if sx == "shatter":
            continue

        chords = B_MIN if mood == "sad" else D_MAJ
        ci = int(seg["idx"]) % len(chords)
        ch = chords[ci]
        # Warm soft string pad + sustained low cello root grounding every chord
        pad_vel = 0.26 if mood in ("gentle", "sad") else 0.46 if mood == "hope" else 0.34
        pad_warm = 680.0 if mood == "sad" else 1200.0 if mood in ("joy", "hope") else 860.0
        put_s(music, inst.pad([inst.m2f(m) for m in ch[:3]], dur, vel=pad_vel, r=r, att=0.65, rel=0.85, warm=pad_warm), t0, 0.34)
        put_s(music, cello_bass(inst.m2f(ch[0] - 12), dur + 0.4, vel=0.58 if mood in ("sad", "climax", "hope") else 0.42), t0, 0.36)

        # Felt-piano arpeggio pacing per mood
        if mood == "joy":
            step = 0.44
            for k, tt in enumerate(np.arange(t0, t1 - 0.15, step)):
                m = ch[k % len(ch)] + (12 if k % 4 == 3 else 0)
                put_s(music, felt_piano(inst.m2f(m), 1.8, vel=0.58 + (k % 2) * 0.08, r=r), float(tt), 0.56)
            if int(seg["idx"]) % 2 == 0:
                put_m(music, inst.musicbox(inst.m2f(ch[-1] + 12), vel=0.42, r=r, dur=1.8), t0 + 0.25, p=0.28, g=0.22)
        elif mood == "sad":
            step = 1.05
            for k, tt in enumerate(np.arange(t0, t1 - 0.2, step)):
                m = ch[k % 3] + (12 if k % 2 == 1 else 0)
                put_s(music, felt_piano(inst.m2f(m), 2.8, vel=0.48, r=r), float(tt), 0.52)
        elif mood in ("tense", "climax"):
            step = 0.62
            for k, tt in enumerate(np.arange(t0, t1 - 0.2, step)):
                m = ch[0] - 12 if k % 4 == 0 else ch[k % len(ch)]
                put_s(music, felt_piano(inst.m2f(m), 1.9, vel=0.60, r=r), float(tt), 0.44)
                if k % 2 == 0:
                    put_m(music, inst.timpani(inst.m2f(38), vel=0.46 if mood == "tense" else 0.62, r=r, dur=1.3), float(tt), p=-0.1, g=0.26)
        elif mood == "hope" or light == "sunrise":
            step = 0.68
            for k, tt in enumerate(np.arange(t0, t1 - 0.2, step)):
                m = ch[k % len(ch)] + (12 if k % 3 == 2 else 0)
                put_s(music, felt_piano(inst.m2f(m), 2.6, vel=0.62, r=r), float(tt), 0.58)
            put_m(music, inst.vibes(inst.m2f(ch[-1] + 12), vel=0.40, r=r, dur=2.2), t0 + 0.3, p=-0.2, g=0.26)
            if seg.get("light") == "sunrise" and seg.get("sfx") == "birds":
                for bm in [62, 66, 74, 81]:
                    put_m(music, inst.glock(inst.m2f(bm), vel=0.34, r=r, dur=2.4), t0 + 0.1 + (bm - 62) * 0.03, p=0.1, g=0.22)
        else:
            step = 0.72
            for k, tt in enumerate(np.arange(t0, t1 - 0.2, step)):
                m = ch[k % len(ch)]
                put_s(music, felt_piano(inst.m2f(m), 2.4, vel=0.52, r=r), float(tt), 0.52)

    # Final lingering sunrise D-major chord holding gracefully through the fade-out
    tail_t = max(0.0, total_s - 3.6)
    for m in [50, 57, 62, 66, 74]:
        put_s(music, felt_piano(inst.m2f(m), 3.5, vel=0.60, r=r), tail_t + (m - 50) * 0.015, 0.48)
    put_m(sfx, sg.bird_chirps(3.4, r, density=0.6, kind="sparrow"), tail_t + 0.4, p=0.2, g=0.18)
    cues.append(f"- `{tail_t:.1f}s` sunrise final D-major chord + birds fade-out")

    # Warm concert-hall reverb on music only (voices stay ultra-crisp close-mic!)
    ir = dsp.make_ir(1.05, seed=19, pre=0.016, hf=0.72)
    wet_m = dsp.convolve_st(music, ir)
    bed = (music * 0.74 + wet_m * 0.32) + sfx * 0.85

    fi, fo = dsp.ns(0.25), dsp.ns(1.2)
    bed[:, :fi] *= np.linspace(0.0, 1.0, fi)
    bed[:, -fo:] *= np.linspace(1.0, 0.0, fo)
    return bed, cues


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--fps", type=int, default=24)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    story = json.loads(Path(args.story).read_text(encoding="utf-8"))
    fps = args.fps
    voice_name = story.get("voice", "en-US-AndrewNeural")
    voice_fallbacks = list(story.get("voice_fallbacks", ["en-US-BrianNeural", "en-US-GuyNeural"]))
    voice_candidates = [voice_name] + [v for v in voice_fallbacks if v != voice_name]
    kokoro_voice = story.get("kokoro_fallback", "am_michael")

    engine_used = "edge-tts"
    active_voice = voice_name
    kokoro_pipe = None
    seg_records = []
    voice_chunks = []
    all_words = []
    cur_t = 0.38  # crisp soft piano intro breath

    with tempfile.TemporaryDirectory() as tmp:
        for idx, seg in enumerate(story["segments"]):
            text = seg["text"].strip()
            rate = seg.get("rate", "+5%")
            pitch = seg.get("pitch", "-1Hz")
            raw_mp3 = os.path.join(tmp, f"seg_{idx}.mp3")
            raw_wav = os.path.join(tmp, f"seg_{idx}.wav")
            eq_wav = os.path.join(tmp, f"eq_{idx}.wav")
            seg_words = []

            if engine_used == "edge-tts":
                ok = False
                for vc in [active_voice] + [v for v in voice_candidates if v != active_voice]:
                    try:
                        seg_words = asyncio.run(synth_edge_segment(text, vc, rate, pitch, raw_mp3))
                        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw_mp3, "-ar", str(SR), "-ac", "1", raw_wav], check=True)
                        active_voice = vc
                        ok = True
                        break
                    except Exception as exc:
                        print(f"[WARN] edge-tts ({vc}) failed on seg {idx}: {exc}")
                if not ok:
                    print(f"[WARN] All edge-tts voices failed; switching to Kokoro CPU ({kokoro_voice})")
                    engine_used = "kokoro"
            if engine_used == "kokoro":
                if kokoro_pipe is None:
                    from kokoro import KPipeline
                    kokoro_pipe = KPipeline(lang_code="a")
                seg_words = synth_kokoro_segment(kokoro_pipe, text, kokoro_voice, raw_wav)

            warm_voice_eq(raw_wav, eq_wav)
            wav, _ = sf.read(eq_wav, dtype="float32")
            wav_trim, trim_off = trim_edges(wav)
            dur = len(wav_trim) / SR
            pause = float(seg.get("pause_after", 0.45))

            start_s = cur_t
            end_s = cur_t + dur + pause
            seg_rec = {
                "id": seg["id"],
                "idx": idx,
                "act": seg.get("act", 1),
                "light": seg.get("light", "day"),
                "scene": seg.get("scene", "bridge_wide"),
                "mood": seg.get("mood", "warm"),
                "rain": bool(seg.get("rain", False)),
                "thunder": bool(seg.get("thunder", False)),
                "weather": seg.get("weather") or ("rain" if seg.get("rain") else "clear"),
                "sfx": seg.get("sfx"),
                "actor": seg.get("actor"),
                "who": seg.get("who"),
                "hero_prop": seg.get("hero_prop"),
                "partner_prop": seg.get("partner_prop"),
                "hero_expr": seg.get("hero_expr"),
                "partner_expr": seg.get("partner_expr"),
                "third_expr": seg.get("third_expr"),
                "text": text,
                "start": round(start_s, 3),
                "spoken_end": round(start_s + dur, 3),
                "end": round(end_s, 3),
                "a": int(round((0.0 if idx == 0 else start_s) * fps)),
                "b": int(round(end_s * fps)),
            }
            seg_records.append(seg_rec)
            voice_chunks.append((start_s, wav_trim))
            for w in seg_words:
                wt0 = max(start_s, start_s + w["t0"] - trim_off)
                wt1 = max(wt0 + 0.08, start_s + w["t1"] - trim_off)
                all_words.append({"w": w["w"], "t0": round(wt0, 3), "t1": round(wt1, 3), "seg": idx})
            cur_t = end_s

    total_s = round(cur_t + 1.8, 2)  # warm sunrise fade, kept comfortably under 180s Shorts limit
    if total_s > 179.0:
        print(f"[WARN] Total duration {total_s:.2f}s exceeds YouTube Shorts 180s limit!")
    seg_records[-1]["end"] = total_s
    seg_records[-1]["b"] = int(round(total_s * fps))
    total_frames = seg_records[-1]["b"]
    total_samples = dsp.ns(total_s)

    voice_track = np.zeros(total_samples, dtype=np.float32)
    spoken_samples = 0
    for st, wav in voice_chunks:
        i0 = dsp.ns(st)
        i1 = min(total_samples, i0 + len(wav))
        if i1 > i0:
            voice_track[i0:i1] += wav[: i1 - i0]
            spoken_samples += i1 - i0

    bed, cues = build_emotional_score(seg_records, total_s, title=story.get("title", "Bridge Town Story"))

    # Gentle natural ducking (voice crisp in front, felt piano breathes up in pauses!)
    win = max(1, int(0.05 * SR))
    env_raw = np.convolve(np.abs(voice_track), np.ones(win, dtype=np.float32) / win, mode="same")
    step = 64
    ctrl = np.empty((total_samples + step - 1) // step, dtype=np.float32)
    cur = 1.0
    rel_c = np.exp(-1.0 / (0.28 * SR)) ** step
    att_c = np.exp(-1.0 / (0.025 * SR)) ** step
    for ci in range(len(ctrl)):
        tgt = 0.44 if env_raw[ci * step] > 0.016 else 1.0
        coef = att_c if tgt < cur else rel_c
        cur = coef * cur + (1.0 - coef) * tgt
        ctrl[ci] = cur
    duck = np.interp(np.arange(total_samples), np.arange(len(ctrl)) * step, ctrl).astype(np.float64)

    bed_norm = dsp.norm_to(bed, -19.5, mode="integrated") if np.max(np.abs(bed)) > 1e-6 else bed
    mix_st = np.vstack([voice_track, voice_track]) * 1.02 + bed_norm * duck

    raw_path = os.path.join(args.out_dir, "audio_raw.wav")
    final_path = os.path.join(args.out_dir, "audio.wav")
    sf.write(raw_path, np.clip(mix_st.T, -0.99, 0.99).astype(np.float32), SR)

    # Calibrated from Zelva Ep (-12.2 gave -12.6 LUFS) -> -13.8 hits -14.1 LUFS dead-on!
    chain = "alimiter=limit=0.92:attack=4:release=55,loudnorm=I=-13.8:TP=-1.2:LRA=4"
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", raw_path, "-af", f"{chain}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    txt = p.stderr
    stats = json.loads(txt[txt.rfind("{") : txt.rfind("}") + 1])
    ln2 = (
        f"alimiter=limit=0.92:attack=4:release=55,"
        f"loudnorm=I=-13.8:TP=-1.2:LRA=4:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_path, "-af", ln2, "-ar", str(SR), "-ac", "2", final_path],
        check=True,
    )
    os.unlink(raw_path)

    voice_cov = round(spoken_samples / max(1, total_samples) * 100.0, 1)
    timings = {
        "id": story["id"],
        "title": story["title"],
        "kicker": story.get("kicker", "BRIDGE TOWN"),
        "premise": story.get("premise", ""),
        "use_lanterns": bool(story.get("use_lanterns", True)),
        "cast": story.get("cast"),
        "voice_engine": engine_used,
        "voice_name": active_voice if engine_used == "edge-tts" else kokoro_voice,
        "fps": fps,
        "duration": total_s,
        "total_frames": total_frames,
        "voice_coverage_pct": voice_cov,
        "word_count": len(all_words),
        "segments": seg_records,
        "words": all_words,
    }
    Path(os.path.join(args.out_dir, "timings.json")).write_text(json.dumps(timings, indent=2), encoding="utf-8")

    # QA metadata for short_qa.py (ignore light crossfades)
    xfades = []
    for i in range(1, len(seg_records)):
        if seg_records[i]["light"] != seg_records[i - 1]["light"]:
            a = seg_records[i]["a"]
            xfades.append([max(0, a - 6), a + 6])
    shots_qa = {
        "shots": [{"id": i + 1, "a": s["a"], "b": s["b"]} for i, s in enumerate(seg_records)],
        "xfade": xfades,
    }
    Path(os.path.join(args.out_dir, "shots_qa.json")).write_text(json.dumps(shots_qa, indent=2), encoding="utf-8")
    Path(os.path.join(args.out_dir, "cues.md")).write_text(
        "\n".join(cues) + f"\n\nVoice engine: `{engine_used}` (`{timings['voice_name']}`)\n"
        f"Duration: {total_s:.2f}s ({total_frames} frames @ {fps} fps)\n"
        f"Words: {len(all_words)} | Voice coverage: {voice_cov}%\n",
        encoding="utf-8",
    )
    print(f"DONE {final_path}: {total_s:.2f}s ({total_frames}f @ {fps}fps), {len(all_words)} words, {voice_cov}% voice, engine={engine_used}")


if __name__ == "__main__":
    main()
