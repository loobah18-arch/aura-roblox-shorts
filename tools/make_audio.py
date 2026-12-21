#!/usr/bin/env python3
"""
Builds the shared soundtrack + lip-sync envelope + exact shot timings JSON
from a story JSON using FREE Kokoro CPU voices + Drive Ep4 Roblox voice trick.

Both Engine A (Three.js + Remotion) and Engine B (Blender Cycles CPU) read the
exact same outputs so the side-by-side comparison is 100% fair.
"""
import argparse
import json
import os
import subprocess
import tempfile
import numpy as np
import soundfile as sf

SR = 44100


def apply_voice_trick(in_wav: str, out_wav: str, pitch: float, speed: float, is_giant: bool = False):
    """Drive Ep4 kit voice_roblox.sh formula: asetrate shifts pitch+speed, atempo restores final speed."""
    tempo = max(0.5, min(2.0, speed / pitch))
    chain = [
        f"aresample={SR}",
        f"asetrate={int(round(SR * pitch))}",
        f"aresample={SR}",
    ]
    # chain atempo if outside [0.5, 2.0]
    rem = tempo
    while rem < 0.5:
        chain.append("atempo=0.5")
        rem /= 0.5
    while rem > 2.0:
        chain.append("atempo=2.0")
        rem /= 2.0
    chain.append(f"atempo={rem:.4f}")
    if is_giant:
        # subtle low-end weight so Storm King feels colossal (without mud)
        chain.append("equalizer=f=110:width_type=o:width=1.2:g=5")
        chain.append("aecho=0.8:0.5:38:0.18")
    else:
        # crisp presence so high-pitched kid voices stay clear
        chain.append("highpass=f=90")
    chain.append("loudnorm=I=-16:TP=-1.5:LRA=11")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", in_wav, "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", out_wav]
    subprocess.run(cmd, check=True)


def fit_to_slot(wav: np.ndarray, max_samples: int) -> np.ndarray:
    """Gentle trim or speed-fit if a generated line runs slightly past its shot window."""
    if len(wav) <= max_samples:
        return wav
    ratio = len(wav) / max_samples
    if ratio <= 1.38:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f1, tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f2:
            p1, p2 = f1.name, f2.name
        try:
            sf.write(p1, wav, SR)
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-i", p1, "-af", f"atempo={min(ratio, 1.38):.4f}", "-ar", str(SR), "-ac", "1", p2],
                check=True,
            )
            out, _ = sf.read(p2, dtype="float32")
            return out[:max_samples]
        finally:
            for p in (p1, p2):
                if os.path.exists(p):
                    os.unlink(p)
    # hard safety fade-out
    out = wav[:max_samples].copy()
    fade = min(int(0.06 * SR), len(out))
    out[-fade:] *= np.linspace(1.0, 0.0, fade)
    return out


def synth_bed_and_sfx(story: dict, total_samples: int) -> np.ndarray:
    """Clean dark-fantasy tension bed + synced hit SFX (no annoying bells/beeps)."""
    t = np.arange(total_samples, dtype=np.float32) / SR
    dur = total_samples / SR

    # Dark pad chord (D2 + A2 + F3 gentle breathing)
    pad = (
        0.055 * np.sin(2 * np.pi * 73.42 * t)
        + 0.032 * np.sin(2 * np.pi * 110.00 * t)
        + 0.018 * np.sin(2 * np.pi * 174.61 * t)
    )
    lfo = 0.65 + 0.35 * np.sin(2 * np.pi * 0.22 * t)
    bed = pad * lfo

    # Soft low pulse (heartbeat under tension, gentle)
    pulse_hz = 1.6
    pulse = np.exp(-12.0 * ((t * pulse_hz) % 1.0)) * np.sin(2 * np.pi * 55.0 * t) * 0.06
    bed += pulse

    # Fade in & out cleanly
    fi = min(int(0.25 * SR), total_samples)
    fo = min(int(0.30 * SR), total_samples)
    bed[:fi] *= np.linspace(0, 1, fi)
    bed[-fo:] *= np.linspace(1, 0, fo)

    # SFX per shot cue
    rng = np.random.default_rng(42)
    sfx = np.zeros(total_samples, dtype=np.float32)

    def add_boom(at_s: float, gain: float = 0.65, length_s: float = 0.85, base_f: float = 68.0):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        freq = base_f * np.exp(-lt * 2.8) + 28.0
        phase = 2 * np.pi * np.cumsum(freq) / SR
        sub = np.sin(phase) * np.exp(-lt * 3.8)
        thump = rng.standard_normal(n).astype(np.float32) * np.exp(-lt * 24.0) * 0.35
        # rock crumble tail
        crumble = rng.standard_normal(n).astype(np.float32) * np.exp(-lt * 6.0) * 0.12
        sfx[i0 : i0 + n] += gain * (sub + thump + crumble)

    def add_crackle(at_s: float, gain: float = 0.25, length_s: float = 0.35):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        noise = rng.standard_normal(n).astype(np.float32)
        env = np.exp(-lt * 9.0) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 42 * lt)))
        sfx[i0 : i0 + n] += gain * noise * env

    def add_shimmer(at_s: float, gain: float = 0.10, length_s: float = 1.0):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        env = np.sin(np.pi * lt / length_s) ** 2
        sw = (np.sin(2 * np.pi * 293.66 * lt) + 0.6 * np.sin(2 * np.pi * 440.0 * lt)) * 0.5
        sfx[i0 : i0 + n] += gain * env * sw

    def add_riser(end_s: float, length_s: float = 0.75, gain: float = 0.20):
        i1 = min(total_samples, int(end_s * SR))
        i0 = max(0, i1 - int(length_s * SR))
        n = i1 - i0
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        u = lt / (n / SR)
        f = 90.0 + 340.0 * (u ** 2)
        phase = 2 * np.pi * np.cumsum(f) / SR
        sfx[i0:i1] += gain * (u ** 1.6) * np.sin(phase)

    for shot in story["shots"]:
        kind = shot.get("sfx")
        if kind == "shimmer":
            add_shimmer(shot["start"], 0.10, 1.1)
        elif kind == "rumble":
            add_boom(shot["start"] + 0.05, 0.25, 1.1, 48.0)
        elif kind == "stomp":
            st = float(shot.get("stomp", shot["start"] + 0.18))
            add_boom(st, 0.72, 1.05, 76.0)
            add_crackle(st, 0.30, 0.42)
        elif kind == "ignite":
            # brief duck right before hero's twist line!
            i0 = max(0, int((shot["start"] - 0.15) * SR))
            i1 = min(total_samples, int((shot["start"] + 0.25) * SR))
            bed[i0:i1] *= 0.22
            add_shimmer(shot["start"] + 0.08, 0.14, 0.85)
        elif kind == "final_boom":
            add_riser(shot["start"] + 0.18, 0.65, 0.18)
            add_boom(shot["start"] + 0.22, 0.65, 0.95, 62.0)
            if "lightning" in shot:
                add_crackle(float(shot["lightning"]), 0.26, 0.36)

    # gentle ceiling on bed+sfx
    mix = bed + sfx
    return np.clip(mix, -0.95, 0.95).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--no-voice", action="store_true", help="Bed/SFX only (for smoke tests)")
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    with open(args.story, "r", encoding="utf-8") as f:
        story = json.load(f)

    fps = int(story["fps"])
    duration = float(story["duration"])
    total_frames = int(round(duration * fps))
    total_samples = int(round(duration * SR))

    voice_track = np.zeros(total_samples, dtype=np.float32)
    mouth_by_char = {cid: [0.0] * total_frames for cid in story["cast"].keys()}
    mouth_by_char["narrator"] = [0.0] * total_frames
    voice_report = []

    if not args.no_voice:
        from kokoro import KPipeline

        pipe = KPipeline(lang_code="a")
        with tempfile.TemporaryDirectory() as tmp:
            for idx, shot in enumerate(story["shots"]):
                text = (shot.get("text") or "").strip()
                if not text:
                    continue
                spk = shot["speaker"]
                spec = story["cast"].get(spk, {})
                vname = shot.get("voice") or spec.get("voice", "am_onyx")
                pitch = float(shot.get("pitch", spec.get("pitch", 1.0)))
                speed = float(shot.get("speed", spec.get("speed", 1.0)))
                is_giant = spk == "king" or spec.get("role") == "giant"

                chunks = []
                for _, _, audio in pipe(text, voice=vname, speed=1.0):
                    if audio is not None and len(audio):
                        chunks.append(np.asarray(audio, dtype=np.float32))
                raw_audio = np.concatenate(chunks) if chunks else np.zeros(int(0.1 * SR), dtype=np.float32)

                raw_path = os.path.join(tmp, f"raw_{idx}.wav")
                fx_path = os.path.join(tmp, f"fx_{idx}.wav")
                sf.write(raw_path, raw_audio, 24000)
                apply_voice_trick(raw_path, fx_path, pitch=pitch, speed=speed, is_giant=is_giant)
                fx_audio, _ = sf.read(fx_path, dtype="float32")

                # Trim tiny head/tail silence
                amp = np.abs(fx_audio)
                nz = np.where(amp > 0.015)[0]
                if len(nz):
                    s0 = max(0, int(nz[0]) - int(0.02 * SR))
                    s1 = min(len(fx_audio), int(nz[-1]) + int(0.05 * SR))
                    fx_audio = fx_audio[s0:s1]

                shot_s = float(shot["start"])
                shot_e = float(shot["end"])
                pad_in = 0.08 if idx > 0 else 0.05
                slot_start = int((shot_s + pad_in) * SR)
                slot_max = max(int(0.2 * SR), int((shot_e - shot_s - pad_in - 0.04) * SR))
                placed = fit_to_slot(fx_audio, slot_max)
                end_i = min(total_samples, slot_start + len(placed))
                voice_track[slot_start:end_i] += placed[: end_i - slot_start]

                # Per-frame lip-sync envelope strictly during THIS speaker's words
                peak = float(np.max(np.abs(placed)) + 1e-6)
                for fr in range(total_frames):
                    ft = fr / fps
                    if shot_s <= ft < shot_e:
                        a0 = int(ft * SR) - slot_start
                        a1 = int((ft + 1.0 / fps) * SR) - slot_start
                        if a1 > 0 and a0 < len(placed):
                            seg = placed[max(0, a0) : min(len(placed), a1)]
                            rms = float(np.sqrt(np.mean(seg * seg))) if len(seg) else 0.0
                            val = min(1.0, max(0.0, (rms / (peak * 0.52))))
                            mouth_by_char.setdefault(spk, [0.0] * total_frames)[fr] = round(val, 3)

                voice_report.append({
                    "shot": shot["id"],
                    "speaker": spk,
                    "voice": vname,
                    "pitch": pitch,
                    "speed": speed,
                    "text": text,
                    "start_s": round(slot_start / SR, 3),
                    "dur_s": round((end_i - slot_start) / SR, 3),
                    "slot_s": round(slot_max / SR, 3),
                })

    # Bed + SFX, ducked slightly under active voice
    bed = synth_bed_and_sfx(story, total_samples)
    v_abs = np.convolve(np.abs(voice_track), np.ones(int(0.08 * SR), dtype=np.float32) / int(0.08 * SR), mode="same")
    duck = np.clip(1.0 - 0.55 * (v_abs > 0.025).astype(np.float32), 0.38, 1.0)
    mix = voice_track * 0.95 + bed * duck

    raw_mix_path = os.path.join(args.out_dir, "audio_raw.wav")
    final_wav_path = os.path.join(args.out_dir, "audio.wav")
    sf.write(raw_mix_path, np.clip(mix, -0.99, 0.99), SR)

    # 2-pass linear loudnorm slightly hot so final AAC MP4 lands right at -14.1 LUFS (matching Aura refs)
    chain = "alimiter=limit=0.92:attack=5:release=50,loudnorm=I=-13.3:TP=-1.2:LRA=7"
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", raw_mix_path, "-af", f"{chain}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    txt = p.stderr
    jstart = txt.rfind("{")
    jend = txt.rfind("}") + 1
    stats = json.loads(txt[jstart:jend])
    ln2 = (
        f"alimiter=limit=0.92:attack=5:release=50,"
        f"loudnorm=I=-13.3:TP=-1.2:LRA=7:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_mix_path, "-af", ln2, "-ar", str(SR), "-ac", "2", final_wav_path],
        check=True,
    )
    os.unlink(raw_mix_path)

    out_meta = {
        "story": story,
        "total_frames": total_frames,
        "fps": fps,
        "duration": duration,
        "voice_report": voice_report,
        "mouth_env": mouth_by_char,
    }
    with open(os.path.join(args.out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(out_meta, f, indent=2)

    print(f"Saved {final_wav_path} and timings.json ({len(voice_report)} voiced lines, target -14.1 LUFS)")


if __name__ == "__main__":
    main()
