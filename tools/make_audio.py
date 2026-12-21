#!/usr/bin/env python3
"""
Builds the shared soundtrack + lip-sync envelope + exact shot timings JSON
from a story JSON using FREE Kokoro CPU voices.

Updated from rea-video analysis of the 3 reference Aura reels (docs/VIDEO.md):
- Deep, calm, dry badass hero voice + booming giant + natural crisp friend (no chipmunk tone).
- Signature Aura audio formula: brief SILENCE VACUUM -> heavy Phonk/808 BASS DROP on the twist.
- 2-pass linear loudnorm targeting -14.1 LUFS after AAC encoding.
"""
import argparse
import json
import os
import subprocess
import tempfile
import numpy as np
import soundfile as sf

SR = 44100


def apply_voice_fx(in_wav: str, out_wav: str, pitch: float, speed: float, is_giant: bool = False):
    tempo = max(0.5, min(2.0, speed / pitch))
    chain = [
        f"aresample={SR}",
        f"asetrate={int(round(SR * pitch))}",
        f"aresample={SR}",
    ]
    rem = tempo
    while rem < 0.5:
        chain.append("atempo=0.5")
        rem /= 0.5
    while rem > 2.0:
        chain.append("atempo=2.0")
        rem /= 2.0
    chain.append(f"atempo={rem:.4f}")
    if is_giant:
        chain.append("equalizer=f=105:width_type=o:width=1.2:g=6")
        chain.append("aecho=0.8:0.5:42:0.22")
    else:
        # crisp, close, dry-ish presence matching the 3 Aura reference reels
        chain.append("highpass=f=85")
        chain.append("equalizer=f=3200:width_type=o:width=1.0:g=2.2")
    chain.append("loudnorm=I=-15.5:TP=-1.5:LRA=8")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", in_wav, "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", out_wav]
    subprocess.run(cmd, check=True)


def fit_to_slot(wav: np.ndarray, max_samples: int) -> np.ndarray:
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
    out = wav[:max_samples].copy()
    fade = min(int(0.06 * SR), len(out))
    out[-fade:] *= np.linspace(1.0, 0.0, fade)
    return out


def synth_bed_and_sfx(story: dict, total_samples: int) -> np.ndarray:
    t = np.arange(total_samples, dtype=np.float32) / SR
    # Moody dark tension pad (D2 + A2 + F3)
    pad = (
        0.060 * np.sin(2 * np.pi * 73.42 * t)
        + 0.036 * np.sin(2 * np.pi * 110.00 * t)
        + 0.018 * np.sin(2 * np.pi * 174.61 * t)
    )
    lfo = 0.65 + 0.35 * np.sin(2 * np.pi * 0.25 * t)
    bed = pad * lfo
    # Subtle heartbeat pulse
    bed += np.exp(-12.0 * ((t * 1.75) % 1.0)) * np.sin(2 * np.pi * 55.0 * t) * 0.065

    fi = min(int(0.18 * SR), total_samples)
    fo = min(int(0.25 * SR), total_samples)
    bed[:fi] *= np.linspace(0, 1, fi)
    bed[-fo:] *= np.linspace(1, 0, fo)

    rng = np.random.default_rng(42)
    sfx = np.zeros(total_samples, dtype=np.float32)

    def add_boom(at_s: float, gain: float = 0.72, length_s: float = 0.90, base_f: float = 72.0):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        freq = base_f * np.exp(-lt * 2.9) + 27.0
        phase = 2 * np.pi * np.cumsum(freq) / SR
        sub = np.sin(phase) * np.exp(-lt * 3.4)
        punch = rng.standard_normal(n).astype(np.float32) * np.exp(-lt * 26.0) * 0.35
        crumble = rng.standard_normal(n).astype(np.float32) * np.exp(-lt * 5.5) * 0.14
        sfx[i0 : i0 + n] += gain * (sub + punch + crumble)

    def add_phonk_drop(at_s: float, length_s: float = 1.35):
        """Signature Aura bass drop: saturated 808 slide + punchy kick + crisp hi-hat ticks."""
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        # 808 bass pitch drop (D2 -> D1!)
        f808 = 110.0 * np.exp(-lt * 5.5) + 41.2
        ph = 2 * np.pi * np.cumsum(f808) / SR
        bass = np.tanh(2.4 * np.sin(ph)) * np.exp(-lt * 1.45) * 0.62
        # Driving double kick hits
        for koff in (0.0, 0.34, 0.68, 1.02):
            ki = int(koff * SR)
            kn = min(int(0.22 * SR), n - ki)
            if kn > 0:
                kt = np.arange(kn, dtype=np.float32) / SR
                kf = 150.0 * np.exp(-kt * 20.0) + 48.0
                kph = 2 * np.pi * np.cumsum(kf) / SR
                bass[ki : ki + kn] += 0.48 * np.sin(kph) * np.exp(-kt * 11.0)
        # Subtle cowbell-like metallic Aura fifth ping on beat 1 & 3 (low level, crisp)
        for coff, cf in ((0.0, 587.33), (0.34, 440.0), (0.68, 587.33), (1.02, 523.25)):
            ci = int(coff * SR)
            cn = min(int(0.14 * SR), n - ci)
            if cn > 0:
                ct = np.arange(cn, dtype=np.float32) / SR
                bell = (np.sign(np.sin(2 * np.pi * cf * ct)) * 0.5 + np.sin(2 * np.pi * cf * 1.498 * ct) * 0.5)
                bass[ci : ci + cn] += 0.08 * bell * np.exp(-ct * 18.0)
        # Whoosh crack right at drop entry
        wn = min(int(0.22 * SR), n)
        wt = np.arange(wn, dtype=np.float32) / SR
        bass[:wn] += rng.standard_normal(wn).astype(np.float32) * np.exp(-wt * 12.0) * 0.25
        sfx[i0 : i0 + n] += bass

    def add_shimmer(at_s: float, gain: float = 0.12, length_s: float = 1.0):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        env = np.sin(np.pi * lt / length_s) ** 2
        sw = (np.sin(2 * np.pi * 293.66 * lt) + 0.55 * np.sin(2 * np.pi * 440.0 * lt)) * 0.5
        sfx[i0 : i0 + n] += gain * env * sw

    def add_crackle(at_s: float, gain: float = 0.28, length_s: float = 0.36):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        noise = rng.standard_normal(n).astype(np.float32)
        env = np.exp(-lt * 8.5) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * 44 * lt)))
        sfx[i0 : i0 + n] += gain * noise * env

    for shot in story["shots"]:
        kind = shot.get("sfx")
        if kind == "shimmer":
            add_shimmer(shot["start"], 0.12, 1.1)
        elif kind == "rumble":
            add_boom(shot["start"] + 0.04, 0.28, 1.15, 48.0)
        elif kind == "stomp":
            st = float(shot.get("stomp", shot["start"] + 0.18))
            add_boom(st, 0.80, 1.05, 80.0)
            add_crackle(st, 0.32, 0.42)
        elif kind == "vacuum":
            # Signature Aura silence vacuum right before the drop!
            i0 = max(0, int((shot["end"] - 0.38) * SR))
            i1 = min(total_samples, int(shot["end"] * SR))
            bed[i0:i1] *= 0.04
            add_shimmer(shot["start"] + 0.08, 0.11, 0.55)
        elif kind == "bass_drop":
            add_phonk_drop(shot["start"], max(0.8, shot["end"] - shot["start"] + 0.1))
            if "lightning" in shot:
                add_crackle(float(shot["lightning"]), 0.28, 0.35)

    return np.clip(bed + sfx, -0.96, 0.96).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--no-voice", action="store_true")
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
                apply_voice_fx(raw_path, fx_path, pitch=pitch, speed=speed, is_giant=is_giant)
                fx_audio, _ = sf.read(fx_path, dtype="float32")

                amp = np.abs(fx_audio)
                nz = np.where(amp > 0.015)[0]
                if len(nz):
                    s0 = max(0, int(nz[0]) - int(0.02 * SR))
                    s1 = min(len(fx_audio), int(nz[-1]) + int(0.05 * SR))
                    fx_audio = fx_audio[s0:s1]

                shot_s = float(shot["start"])
                shot_e = float(shot["end"])
                pad_in = 0.08 if idx > 0 else 0.03
                slot_start = int((shot_s + pad_in) * SR)
                slot_max = max(int(0.2 * SR), int((shot_e - shot_s - pad_in - 0.04) * SR))
                placed = fit_to_slot(fx_audio, slot_max)
                end_i = min(total_samples, slot_start + len(placed))
                voice_track[slot_start:end_i] += placed[: end_i - slot_start]

                peak = float(np.max(np.abs(placed)) + 1e-6)
                for fr in range(total_frames):
                    ft = fr / fps
                    if shot_s <= ft < shot_e:
                        a0 = int(ft * SR) - slot_start
                        a1 = int((ft + 1.0 / fps) * SR) - slot_start
                        if a1 > 0 and a0 < len(placed):
                            seg = placed[max(0, a0) : min(len(placed), a1)]
                            rms = float(np.sqrt(np.mean(seg * seg))) if len(seg) else 0.0
                            val = min(1.0, max(0.0, rms / (peak * 0.50)))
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
                })

    bed = synth_bed_and_sfx(story, total_samples)
    v_abs = np.convolve(np.abs(voice_track), np.ones(int(0.08 * SR), dtype=np.float32) / int(0.08 * SR), mode="same")
    duck = np.clip(1.0 - 0.52 * (v_abs > 0.025).astype(np.float32), 0.42, 1.0)
    mix = voice_track * 0.96 + bed * duck

    raw_mix_path = os.path.join(args.out_dir, "audio_raw.wav")
    final_wav_path = os.path.join(args.out_dir, "audio.wav")
    sf.write(raw_mix_path, np.clip(mix, -0.99, 0.99), SR)

    # Calibrated slightly hot (-12.4) so post-AAC MP4 lands right on -14.1 LUFS
    chain = "alimiter=limit=0.94:attack=4:release=45,loudnorm=I=-12.4:TP=-1.2:LRA=6"
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", raw_mix_path, "-af", f"{chain}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    txt = p.stderr
    stats = json.loads(txt[txt.rfind("{") : txt.rfind("}") + 1])
    ln2 = (
        f"alimiter=limit=0.94:attack=4:release=45,"
        f"loudnorm=I=-12.4:TP=-1.2:LRA=6:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_mix_path, "-af", ln2, "-ar", str(SR), "-ac", "2", final_wav_path],
        check=True,
    )
    os.unlink(raw_mix_path)

    with open(os.path.join(args.out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "story": story,
                "total_frames": total_frames,
                "fps": fps,
                "duration": duration,
                "voice_report": voice_report,
                "mouth_env": mouth_by_char,
            },
            f,
            indent=2,
        )
    print(f"Saved {final_wav_path} and timings.json ({len(voice_report)} lines, Aura bass-drop mix)")


if __name__ == "__main__":
    main()
