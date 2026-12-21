#!/usr/bin/env python3
"""
Builds the shared soundtrack + lip-sync envelope + exact shot timings JSON
from a story JSON using FREE Kokoro CPU voices.

Grounded directly in real rea-video 3-stem separation (UVR MDX-Net + BandIt v2)
of all 3 reference Aura reels (docs/VIDEO.md):
- Sparse voice pacing (real refs talk 24%-39% of the time; action/beats breathe).
- Dry, close-mic deadpan hero voice (zero muddy echo) + deep clean giant roar.
- Signature 0:00 metallic bell chime + 84.7 BPM F-minor distorted phonk/reese bass.
- Hard silence cut + eerie bell before the twist line -> air whoosh -> 808 bass slam.
- Smooth sidechain ducking + 2-pass linear loudnorm calibrated for -14.1 LUFS post-AAC.
- Optional drop-in real royalty-free files: assets/music/*.{wav,mp3} or assets/sfx/*.wav.
"""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path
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
        # Deep gravelly chest weight + light dark room tail (replaces tinny boxy echo)
        chain.append("equalizer=f=90:width_type=o:width=1.4:g=7.5")
        chain.append("equalizer=f=240:width_type=o:width=1.2:g=2.5")
        chain.append("lowpass=f=4800")
        chain.append("aecho=0.85:0.45:65|118:0.16|0.10")
    else:
        # Dry, close-mic presence matching isolated vocals.wav from all 3 Aura reels
        chain.append("highpass=f=90")
        chain.append("equalizer=f=280:width_type=o:width=1.2:g=1.4")
        chain.append("equalizer=f=3600:width_type=o:width=1.1:g=2.8")
        chain.append("acompressor=threshold=-20dB:ratio=3:attack=4:release=55")
    chain.append("loudnorm=I=-15.0:TP=-1.5:LRA=7")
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


def _saw_osc(phase: np.ndarray) -> np.ndarray:
    return (2.0 * ((phase / (2.0 * np.pi)) % 1.0) - 1.0).astype(np.float32)


def _load_optional_wav(path: Path) -> np.ndarray | None:
    if not path.is_file():
        return None
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True,
    )
    if r.returncode != 0 or not r.stdout:
        return None
    return np.frombuffer(r.stdout, np.float32).copy()


def _lowpass_simple(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    """Fast 1-pole resonant-free lowpass using scipy-free exponential smoothing."""
    rc = 1.0 / (2.0 * np.pi * max(40.0, cutoff_hz))
    dt = 1.0 / SR
    a = dt / (rc + dt)
    out = np.empty_like(x)
    acc = 0.0
    # Chunked pure-numpy fallback stays blazing fast for 10s-45s clips
    for i in range(0, len(x), 4096):
        blk = x[i : i + 4096]
        for j in range(len(blk)):
            acc += a * (float(blk[j]) - acc)
            blk[j] = acc
        out[i : i + 4096] = blk
    return out


def synth_bed_and_sfx(story: dict, total_samples: int, repo_root: Path) -> np.ndarray:
    bpm = float(story.get("bpm", 84.7))  # measured directly on V2 music stem
    beat_s = 60.0 / bpm
    t = np.arange(total_samples, dtype=np.float32) / SR
    rng = np.random.default_rng(77)

    # 1. Check optional drop-in royalty-free music bed first
    music = np.zeros(total_samples, dtype=np.float32)
    ext_music_dir = repo_root / "assets" / "music"
    ext_tracks = sorted(ext_music_dir.glob("*.mp3")) + sorted(ext_music_dir.glob("*.wav")) if ext_music_dir.is_dir() else []
    if ext_tracks:
        loaded = _load_optional_wav(ext_tracks[0])
        if loaded is not None and len(loaded) > SR:
            reps = int(np.ceil(total_samples / len(loaded)))
            music = np.tile(loaded, reps)[:total_samples] * 0.42
    else:
        # Gritty F-minor drift phonk / reese bass engine (matches V1/V2/V3 real music stems!)
        # Chord root progression in F minor: F1 (43.65) -> Db1 (34.65) -> Eb1 (38.89) -> F1
        step_s = beat_s * 0.5  # 8th-note driving pulse
        f_reese = np.where((t % (beat_s * 4)) < beat_s * 2, 43.65, np.where((t % (beat_s * 4)) < beat_s * 3, 34.65, 38.89)).astype(np.float32)
        ph1 = 2 * np.pi * np.cumsum(f_reese * 0.996) / SR
        ph2 = 2 * np.pi * np.cumsum(f_reese * 1.004) / SR
        ph3 = 2 * np.pi * np.cumsum(f_reese * 2.002) / SR
        reese_raw = 0.46 * _saw_osc(ph1) + 0.46 * _saw_osc(ph2) + 0.22 * _saw_osc(ph3)
        reese = np.tanh(reese_raw * 2.8) * 0.24
        reese = _lowpass_simple(reese.copy(), 420.0)

        # Driving kick on beats + punchy sidechain dip
        bt = (t % beat_s) / beat_s
        kick_env = np.exp(-bt * 12.0).astype(np.float32)
        k_phase = 2 * np.pi * np.cumsum((155.0 * np.exp(-bt * 18.0) + 43.65) / SR)
        kick = np.sin(k_phase) * kick_env * 0.42

        # Crisp off-beat metallic hi-hat ticks
        ht = ((t + beat_s * 0.5) % step_s) / step_s
        hat = rng.standard_normal(total_samples).astype(np.float32) * np.exp(-ht * 34.0) * 0.055

        # Gritty Phonk metallic cowbell riff in F minor (F5, Ab5, G5, C5)
        mel_notes = [698.46, 830.61, 698.46, 783.99, 698.46, 523.25, 622.25, 698.46]
        bell = np.zeros(total_samples, dtype=np.float32)
        n_steps = int(np.ceil((total_samples / SR) / step_s))
        for si in range(n_steps):
            s0 = int(si * step_s * SR)
            sn = min(int(0.16 * SR), total_samples - s0)
            if sn <= 0:
                break
            cf = mel_notes[si % len(mel_notes)]
            lt = np.arange(sn, dtype=np.float32) / SR
            cb = (
                np.sign(np.sin(2 * np.pi * cf * lt)) * 0.45
                + np.sign(np.sin(2 * np.pi * cf * 1.498 * lt)) * 0.35
                + np.sin(2 * np.pi * cf * 2.0 * lt) * 0.2
            )
            bell[s0 : s0 + sn] += cb * np.exp(-lt * 19.0) * 0.085

        sidechain = np.clip(0.38 + 0.62 * np.minimum(1.0, bt * 4.5), 0.38, 1.0)
        music = (reese + bell + hat) * sidechain + kick

    # Shape music intensity per shot (hard silence cut before twist!)
    music_env = np.ones(total_samples, dtype=np.float32) * 0.58
    for shot in story["shots"]:
        i0 = max(0, int(shot["start"] * SR))
        i1 = min(total_samples, int(shot["end"] * SR))
        kind = shot.get("sfx")
        if kind == "hook_bell":
            music_env[i0:i1] = 0.20  # room for hook bell & narrator
        elif kind == "phonk_intro":
            music_env[i0:i1] = 0.72
        elif kind == "phonk_hit":
            music_env[i0:i1] = 0.88
        elif kind == "silence_bell":
            music_env[i0:i1] = 0.0  # SIGNATURE AURA DEAD SILENCE!
        elif kind == "whoosh_pre":
            music_env[i0:i1] = 0.0  # pure air whoosh builds anticipation!
        elif kind == "bass_drop":
            music_env[i0:i1] = 1.15  # full heavy slam!
        elif kind == "wind_surge":
            music_env[i0:i1] = 0.78

    # Smooth 12ms ramps at shot envelope edges so zero clicks
    win = max(1, int(0.012 * SR))
    music_env = np.convolve(music_env, np.ones(win, dtype=np.float32) / win, mode="same")
    music *= music_env

    # 2. Signature Aura SFX layer (plus optional real CC0 WAV drop-ins!)
    sfx = np.zeros(total_samples, dtype=np.float32)

    def add_bell_chime(at_s: float, freq: float = 1046.5, gain: float = 0.28, length_s: float = 1.25):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        tone = (
            np.sin(2 * np.pi * freq * lt)
            + 0.45 * np.sin(2 * np.pi * freq * 2.756 * lt) * np.exp(-lt * 4.2)
            + 0.28 * np.sin(2 * np.pi * freq * 5.404 * lt) * np.exp(-lt * 7.0)
        )
        sfx[i0 : i0 + n] += gain * tone * np.exp(-lt * 2.8)

    def add_boom(at_s: float, gain: float = 0.88, length_s: float = 1.15, base_f: float = 92.0):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        freq = base_f * np.exp(-lt * 3.1) + 29.0
        phase = 2 * np.pi * np.cumsum(freq) / SR
        sub = np.tanh(1.8 * np.sin(phase)) * np.exp(-lt * 2.9)
        crack = rng.standard_normal(n).astype(np.float32) * np.exp(-lt * 22.0) * 0.42
        rubble = _lowpass_simple(rng.standard_normal(n).astype(np.float32), 620.0) * np.exp(-lt * 4.2) * 0.34
        sfx[i0 : i0 + n] += gain * (sub + crack + rubble)

    def add_whoosh(at_s: float, length_s: float = 0.32, gain: float = 0.56):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        env = np.sin(np.pi * lt / length_s) ** 1.4
        noise = rng.standard_normal(n).astype(np.float32)
        swept = _lowpass_simple(noise, 1400.0) * 0.7 + noise * (lt / length_s) * 0.45
        sfx[i0 : i0 + n] += gain * env * swept

    def add_wind_bed(at_s: float, length_s: float = 0.9, gain: float = 0.28):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        env = np.sin(np.pi * lt / length_s) ** 0.7
        noise = _lowpass_simple(rng.standard_normal(n).astype(np.float32), 920.0)
        sfx[i0 : i0 + n] += gain * env * noise

    def add_phonk_slam(at_s: float, length_s: float = 1.25):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        f808 = 128.0 * np.exp(-lt * 6.0) + 43.65  # slams into F1!
        ph = 2 * np.pi * np.cumsum(f808) / SR
        slam = np.tanh(3.0 * np.sin(ph)) * np.exp(-lt * 1.55) * 0.78
        wn = min(int(0.18 * SR), n)
        wt = np.arange(wn, dtype=np.float32) / SR
        slam[:wn] += rng.standard_normal(wn).astype(np.float32) * np.exp(-wt * 14.0) * 0.32
        sfx[i0 : i0 + n] += slam

    def add_crackle(at_s: float, gain: float = 0.36, length_s: float = 0.38):
        i0 = max(0, int(at_s * SR))
        n = min(int(length_s * SR), total_samples - i0)
        if n <= 0:
            return
        lt = np.arange(n, dtype=np.float32) / SR
        noise = rng.standard_normal(n).astype(np.float32)
        env = np.exp(-lt * 7.8) * (0.45 + 0.55 * np.abs(np.sin(2 * np.pi * 48 * lt)))
        sfx[i0 : i0 + n] += gain * noise * env

    for shot in story["shots"]:
        kind = shot.get("sfx")
        if kind == "hook_bell":
            add_bell_chime(shot["start"] + 0.04, 1046.5, 0.28, 1.35)
        elif kind == "phonk_intro":
            add_boom(shot["start"] + 0.02, 0.48, 0.85, 68.0)
        elif kind == "phonk_hit":
            add_boom(shot["start"], 0.35, 0.55, 76.0)
        elif kind == "stomp":
            st = float(shot.get("stomp", shot["start"] + 0.25))
            # Slightly lighter boom crack when paired with a shouted line ("Kneel!") so dialogue stays crisp
            add_boom(st, 0.72, 1.15, 92.0)
            add_crackle(st, 0.28, 0.36)
        elif kind == "wind_surge":
            add_wind_bed(shot["start"], max(0.5, shot["end"] - shot["start"] + 0.15), 0.30)
        elif kind == "silence_bell":
            # Eerie bell hanging over dead silence right before the hero drops his cold line
            add_bell_chime(shot["start"] + 0.05, 523.25, 0.22, 1.25)
        elif kind == "whoosh_pre":
            add_whoosh(shot["start"], max(0.24, shot["end"] - shot["start"]), 0.62)
        elif kind == "bass_drop":
            add_phonk_slam(shot["start"], max(0.8, shot["end"] - shot["start"] + 0.1))
            if "lightning" in shot:
                add_crackle(float(shot["lightning"]), 0.26, 0.32)

    fi = min(int(0.08 * SR), total_samples)
    fo = min(int(0.20 * SR), total_samples)
    music[:fi] *= np.linspace(0, 1, fi)
    music[-fo:] *= np.linspace(1, 0, fo)
    return np.clip(music + sfx, -0.98, 0.98).astype(np.float32)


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
    spoken_samples = 0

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
                pad_in = 0.08 if idx > 0 else 0.04
                slot_start = int((shot_s + pad_in) * SR)
                slot_max = max(int(0.2 * SR), int((shot_e - shot_s - pad_in - 0.06) * SR))
                placed = fit_to_slot(fx_audio, slot_max)
                end_i = min(total_samples, slot_start + len(placed))
                voice_track[slot_start:end_i] += placed[: end_i - slot_start]
                spoken_samples += max(0, end_i - slot_start)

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

    repo_root = Path(__file__).resolve().parent.parent
    bed = synth_bed_and_sfx(story, total_samples, repo_root)

    # Smooth sidechain ducking (slow 180ms release prevents choppy volume pumping)
    win = max(1, int(0.04 * SR))
    env_raw = np.convolve(np.abs(voice_track), np.ones(win, dtype=np.float32) / win, mode="same")
    duck = np.ones(total_samples, dtype=np.float32)
    cur = 1.0
    rel = np.exp(-1.0 / (0.18 * SR))
    att = np.exp(-1.0 / (0.015 * SR))
    # Downsample control rate for ultra-fast smooth ducking
    step = 64
    ctrl = np.empty((total_samples + step - 1) // step, dtype=np.float32)
    rel_c = rel ** step
    att_c = att ** step
    # Slight extra SFX dip right while characters speak so key words ("Kneel!", "Who") cut razor-sharp
    tgt_lvl = 0.36
    for ci in range(len(ctrl)):
        tgt = tgt_lvl if env_raw[ci * step] > 0.020 else 1.0
        coef = att_c if tgt < cur else rel_c
        cur = coef * cur + (1.0 - coef) * tgt
        ctrl[ci] = cur
    duck = np.interp(np.arange(total_samples), np.arange(len(ctrl)) * step, ctrl).astype(np.float32)

    mix = voice_track * 1.02 + bed * duck

    raw_mix_path = os.path.join(args.out_dir, "audio_raw.wav")
    final_wav_path = os.path.join(args.out_dir, "audio.wav")
    sf.write(raw_mix_path, np.clip(mix, -0.99, 0.99), SR)

    # Calibrated from Round 4 (-11.6 gave -13.5 LUFS) -> -12.2 hits -14.1 LUFS dead-on post-AAC!
    chain = "alimiter=limit=0.95:attack=3:release=40,loudnorm=I=-12.2:TP=-1.0:LRA=5"
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", raw_mix_path, "-af", f"{chain}:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    )
    txt = p.stderr
    stats = json.loads(txt[txt.rfind("{") : txt.rfind("}") + 1])
    ln2 = (
        f"alimiter=limit=0.95:attack=3:release=40,"
        f"loudnorm=I=-12.2:TP=-1.0:LRA=5:"
        f"measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw_mix_path, "-af", ln2, "-ar", str(SR), "-ac", "2", final_wav_path],
        check=True,
    )
    os.unlink(raw_mix_path)

    voice_cov = round(spoken_samples / max(1, total_samples) * 100.0, 1)
    with open(os.path.join(args.out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "story": story,
                "total_frames": total_frames,
                "fps": fps,
                "duration": duration,
                "voice_coverage_pct": voice_cov,
                "voice_report": voice_report,
                "mouth_env": mouth_by_char,
            },
            f,
            indent=2,
        )
    print(f"Saved {final_wav_path} and timings.json ({len(voice_report)} lines, {voice_cov}% voice coverage, F-minor {story.get('bpm', 84.7)} BPM phonk mix)")


if __name__ == "__main__":
    main()
