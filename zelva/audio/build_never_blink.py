#!/usr/bin/env python3
"""
Builds the 48 kHz stereo soundtrack, timings.json, shots_qa.json, and cues.md
for "The Never-Blink Gate" using:
  - FREE Kokoro CPU voices (zero cost)
  - Zelva repo's own dsp.py, instruments.py, and sfx_gen.py synthesis modules!
  - Smooth sidechain ducking + calibrated 2-pass ffmpeg alimiter/loudnorm (-14.1 LUFS post-AAC).
"""
import argparse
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
        chain += [
            "equalizer=f=90:width_type=o:width=1.4:g=7.5",
            "equalizer=f=240:width_type=o:width=1.2:g=2.5",
            "lowpass=f=4800",
            "aecho=0.85:0.45:65|118:0.16|0.10",
        ]
    else:
        chain += [
            "highpass=f=90",
            "equalizer=f=280:width_type=o:width=1.2:g=1.4",
            "equalizer=f=3600:width_type=o:width=1.1:g=2.8",
            "acompressor=threshold=-20dB:ratio=3:attack=4:release=55",
        ]
    chain.append("loudnorm=I=-15.0:TP=-1.5:LRA=7")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", in_wav, "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", out_wav],
        check=True,
    )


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


def build_zelva_score_and_sfx(story: dict, total_s: float) -> tuple[np.ndarray, list[str]]:
    N = dsp.ns(total_s)
    music = np.zeros((2, N), dtype=np.float64)
    sfx = np.zeros((2, N), dtype=np.float64)
    r = dsp.rng(2026)
    cues = ["# Never-Blink Gate — Zelva Audio Cue Sheet (48 kHz)\n"]

    def put_m(buf, x, t, p=0.0, g=1.0):
        dsp.place(buf, dsp.pan(np.asarray(x, dtype=np.float64), p), t, g)

    def put_s(buf, x, t, g=1.0):
        dsp.place(buf, np.asarray(x, dtype=np.float64), t, g)

    # Subtle continuous open-air bridge wind + fluttering tower flags
    put_s(sfx, sg.breeze(total_s, r, level=0.14, gust=0.22, bright=950), 0.0, 0.55)
    put_m(sfx, sg.flag_flutter(total_s, r), 0.0, p=0.35, g=0.08)

    # ---------------- SCORE (F minor: F=41, Ab=44, Bb=46, C=48, Db=49, Eb=51) ----------------
    # Hook 0.0-3.0: eerie chime + warm pad
    put_m(music, inst.glock(inst.m2f(77), vel=0.72, r=r, dur=2.2), 0.05, p=-0.15, g=0.42)
    put_m(music, inst.triangle(vel=0.45, r=r, dur=2.0, f=1396.9), 0.05, p=0.22, g=0.35)
    put_s(music, inst.pad([inst.m2f(41), inst.m2f(48), inst.m2f(53)], 2.9, vel=0.52, r=r, att=0.4, rel=0.8, warm=720.0), 0.0, 0.30)
    cues.append("- `0.05s` hook: glock F5 + triangle + F-minor pad")

    # Tension build 3.0-10.3: tuba pulse, horn motif, timpani heartbeat
    for k, m in enumerate([29, 29, 32, 34, 29, 29]):
        t0 = 3.0 + k * 1.2
        put_m(music, inst.brass(inst.m2f(m), 0.82, vel=0.68, r=r, kind="tuba"), t0, p=0.0, g=0.46)
        put_m(music, inst.timpani(inst.m2f(41 if k % 2 == 0 else 36), vel=0.55 + 0.05 * k, r=r, dur=1.4), t0, p=-0.1, g=0.38)
    put_s(music, inst.pad([inst.m2f(41), inst.m2f(44), inst.m2f(48)], 7.2, vel=0.46, r=r, att=0.5, rel=0.6, warm=820.0), 3.0, 0.28)
    put_m(music, inst.brass(inst.m2f(53), 1.8, vel=0.58, r=r, kind="horn"), 6.0, p=0.25, g=0.24)
    put_m(music, inst.brass(inst.m2f(56), 1.6, vel=0.62, r=r, kind="horn"), 8.4, p=-0.25, g=0.28)
    cues.append("- `3.00s` showdown build: tuba + timpani + French horn swells")

    # Golden storm & wind battle 10.3-22.4 (dead cut right at 22.4!)
    put_s(music, inst.pad([inst.m2f(41), inst.m2f(49), inst.m2f(53), inst.m2f(56)], 11.4, vel=0.64, r=r, att=0.15, rel=0.3, warm=1150.0), 10.55, 0.34)
    for k in range(17):
        t0 = 10.55 + k * 0.68
        if t0 >= 22.1:
            break
        beat_v = 0.68 if k % 4 == 0 else 0.44
        put_m(music, inst.snare(vel=beat_v, r=r, dur=0.28, snappy=1.15), t0, p=0.18 if k % 2 else -0.18, g=0.22)
        if k % 2 == 0:
            note = [29, 29, 32, 31, 29, 34, 32, 29][(k // 2) % 8]
            put_m(music, inst.brass(inst.m2f(note), 0.56, vel=0.72, r=r, kind="tuba"), t0, p=0.0, g=0.44)
        if k % 4 == 0:
            put_m(music, inst.timpani(inst.m2f(41), vel=0.82, r=r, dur=1.6), t0, p=-0.12, g=0.42)
            put_m(music, inst.brass(inst.m2f(53 if k % 8 == 0 else 56), 0.48, vel=0.76, r=r, kind="stab"), t0, p=0.22, g=0.28)
    # Hard envelope cut at 22.36 s so s10-s11 drops into chilling Aura silence!
    cut_i = dsp.ns(22.36)
    fade_i = dsp.ns(0.06)
    music[:, cut_i - fade_i : cut_i] *= np.linspace(1.0, 0.0, fade_i)
    music[:, cut_i : dsp.ns(27.72)] = 0.0
    cues.append("- `10.55s` golden storm: full brass stabs + snare cadence + timpani")
    cues.append("- `22.36s` hard silence cut for twist tension")

    # Signature Aura eerie silence 22.4-27.4: ONLY lone musicbox notes!
    put_m(music, inst.musicbox(inst.m2f(77), vel=0.58, r=r, dur=2.2), 22.45, p=-0.25, g=0.36)
    put_m(music, inst.musicbox(inst.m2f(76), vel=0.52, r=r, dur=2.0), 25.45, p=0.25, g=0.32)
    cues.append("- `22.45s / 25.45s` eerie musicbox ticks inside silence")

    # Reveal & heroic payoff 27.72-38.12: full brass fanfare + glock + soaring pad + triumphant resolution
    put_s(music, inst.pad([inst.m2f(41), inst.m2f(48), inst.m2f(53), inst.m2f(60)], 10.1, vel=0.74, r=r, att=0.05, rel=0.9, warm=1400.0), 27.72, 0.40)
    for m, p_pos, g in [(41, -0.35, 0.42), (48, 0.0, 0.36), (53, 0.35, 0.36), (60, 0.2, 0.24)]:
        put_m(music, inst.brass(inst.m2f(m), 0.72, vel=0.88, r=r, kind="stab"), 27.72, p=p_pos, g=g)
        put_m(music, inst.brass(inst.m2f(m), 2.4, vel=0.66, r=r, kind="horn"), 28.45, p=p_pos, g=g * 0.72)
    put_m(music, inst.cymbal(vel=0.72, r=r, dur=2.6, bright=1.05), 27.72, p=0.0, g=0.34)
    put_m(music, inst.timpani(inst.m2f(41), vel=0.95, r=r, dur=2.2), 27.72, p=-0.1, g=0.54)
    for k, m in enumerate([65, 68, 72, 77, 72, 77, 80, 77]):
        t0 = 28.1 + k * 0.68
        if t0 >= total_s - 0.8:
            break
        put_m(music, inst.glock(inst.m2f(m), vel=0.65, r=r, dur=1.5), t0, p=(0.25 if k % 2 else -0.25), g=0.28)
        put_m(music, inst.snare(vel=0.55 if k % 2 else 0.72, r=r, dur=0.26, snappy=1.1), t0, p=0.1, g=0.20)
    put_m(music, inst.brass(inst.m2f(41), 2.6, vel=0.72, r=r, kind="tuba"), 35.4, p=0.0, g=0.45)
    put_m(music, inst.triangle(vel=0.55, r=r, dur=1.8, f=1396.9), 35.6, p=0.0, g=0.34)
    cues.append("- `27.72s` twist reveal: full F-minor brass stab + cymbal + timpani + glock motif")

    # ---------------- SFX (all synthesized with Zelva's sfx_gen.py!) ----------------
    # Stomp at 10.55 s
    stomp_buf, stomp_pre = sg.column_stomp(r, intensity=1.45, foot=0, boots=16, spread=0.008, width=0.7, boom_gain=1.65)
    put_s(sfx, stomp_buf, 10.55 - stomp_pre, 0.92)
    put_s(sfx, sg.deck_flex(r, 1.05), 10.56, 0.78)
    put_m(sfx, sg.wood_crack(r), 10.57, p=-0.1, g=0.55)
    put_m(sfx, sg.chain_groan(3.2, r, i0=0.4, i1=0.95), 10.65, p=-0.38, g=0.32)
    put_s(sfx, sg.breeze(4.5, r, level=0.75, gust=0.42, bright=1400), 12.2, 0.45)
    cues.append("- `10.55s` Storm King stomp: column_stomp + deck_flex + wood_crack + chain_groan + gale")

    # Manga flash pre-whoosh (s12: 27.40-27.72)
    put_m(sfx, sg.whoosh(0.46, r, peak=0.68, f_lo=260, f_hi=2800, width=0.85, tail=0.2, air=0.22), 27.34, p=0.0, g=0.78)
    cues.append("- `27.34s` manga flash BLINK?!: whoosh sweep")

    # Shadow reveal slam + bolt snap + cheering townsfolk on near quay!
    rev_buf, rev_pre = sg.column_stomp(r, intensity=1.35, foot=1, boots=10, spread=0.005, width=0.8, boom_gain=1.8)
    put_s(sfx, rev_buf, 27.72 - rev_pre, 0.95)
    put_m(sfx, sg.bolt_snap(r), 27.74, p=0.12, g=0.45)
    put_s(sfx, sg.applause(9.6, r, people=24), 28.1, 0.16)
    put_m(sfx, sg.hurrah(r, base=235, scale=1.0, kid=False), 33.4, p=-0.45, g=0.14)
    put_m(sfx, sg.hurrah(r, base=360, scale=0.85, kid=True), 34.2, p=0.45, g=0.12)
    cues.append("- `27.72s` shadow reveal: column_stomp + bolt_snap + quay applause/hurrah")

    # Soft room reverb on music & SFX (keeps dry voices crisp in front!)
    ir = dsp.make_ir(0.62, seed=7, pre=0.014, hf=0.85)
    wet_m = dsp.convolve_st(music, ir)
    wet_s = dsp.convolve_st(sfx, ir)
    bed = (music * 0.82 + wet_m * 0.24) + (sfx * 0.88 + wet_s * 0.18)

    # Smooth fade-in / fade-out
    fi, fo = dsp.ns(0.08), dsp.ns(0.28)
    bed[:, :fi] *= np.linspace(0.0, 1.0, fi)
    bed[:, -fo:] *= np.linspace(1.0, 0.0, fo)
    return bed, cues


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
    total_samples = dsp.ns(duration)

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
                            mouth_by_char.setdefault(spk, [0.0] * total_frames)[fr] = round(min(1.0, max(0.0, rms / (peak * 0.50))), 3)

                voice_report.append({
                    "shot": shot["id"], "speaker": spk, "voice": vname,
                    "pitch": pitch, "speed": speed, "text": text,
                    "start_s": round(slot_start / SR, 3), "dur_s": round((end_i - slot_start) / SR, 3),
                })

    bed, cues = build_zelva_score_and_sfx(story, duration)

    # Smooth sidechain ducking on the stereo bed when characters speak
    win = max(1, int(0.04 * SR))
    env_raw = np.convolve(np.abs(voice_track), np.ones(win, dtype=np.float32) / win, mode="same")
    step = 64
    ctrl = np.empty((total_samples + step - 1) // step, dtype=np.float32)
    cur = 1.0
    rel_c = np.exp(-1.0 / (0.18 * SR)) ** step
    att_c = np.exp(-1.0 / (0.015 * SR)) ** step
    for ci in range(len(ctrl)):
        tgt = 0.34 if env_raw[ci * step] > 0.020 else 1.0
        coef = att_c if tgt < cur else rel_c
        cur = coef * cur + (1.0 - coef) * tgt
        ctrl[ci] = cur
    duck = np.interp(np.arange(total_samples), np.arange(len(ctrl)) * step, ctrl).astype(np.float64)

    bed_norm = dsp.norm_to(bed, -17.0, mode="integrated") if np.max(np.abs(bed)) > 1e-6 else bed
    mix_st = np.vstack([voice_track, voice_track]) * 1.04 + bed_norm * duck

    raw_path = os.path.join(args.out_dir, "audio_raw.wav")
    final_path = os.path.join(args.out_dir, "audio.wav")
    sf.write(raw_path, np.clip(mix_st.T, -0.99, 0.99).astype(np.float32), SR)

    # Calibrated 2-pass limiter + loudnorm -> hits -14.1 LUFS post-AAC cleanly
    chain = "alimiter=limit=0.95:attack=3:release=40,loudnorm=I=-12.2:TP=-1.0:LRA=5"
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", raw_path, "-af", f"{chain}:print_format=json", "-f", "null", "-"],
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
        ["ffmpeg", "-v", "error", "-y", "-i", raw_path, "-af", ln2, "-ar", str(SR), "-ac", "2", final_path],
        check=True,
    )
    os.unlink(raw_path)

    voice_cov = round(spoken_samples / max(1, total_samples) * 100.0, 1)
    with open(os.path.join(args.out_dir, "timings.json"), "w", encoding="utf-8") as f:
        json.dump({
            "story": story, "total_frames": total_frames, "fps": fps, "duration": duration,
            "voice_coverage_pct": voice_cov, "voice_report": voice_report, "mouth_env": mouth_by_char,
        }, f, indent=2)

    shots_meta = {
        "shots": [{"id": i + 1, "a": int(round(s["start"] * fps)), "b": int(round(s["end"] * fps))} for i, s in enumerate(story["shots"])],
        "flash": [822, 835],
        "xfade": [[306, 312]],
    }
    with open(os.path.join(args.out_dir, "shots_qa.json"), "w", encoding="utf-8") as f:
        json.dump(shots_meta, f, indent=2)

    with open(os.path.join(args.out_dir, "cues.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(cues) + f"\n\nVoice coverage: {voice_cov}% ({len(voice_report)} lines)\n")

    print(f"Saved {final_path} ({SR} Hz stereo), timings.json, shots_qa.json, cues.md ({len(voice_report)} lines, {voice_cov}% voice coverage)")


if __name__ == "__main__":
    main()
