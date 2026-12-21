#!/usr/bin/env python3
"""
Builds side-by-side comparison video + 3-row visual contact sheet:
  Row 1: Reference Aura reels (6 sampled frames from docs/reference_contact_sheet.jpg)
  Row 2: Engine A — Three.js + Remotion
  Row 3: Engine B — Blender 3D CPU (Cycles)
"""
import argparse
import os
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont


def load_font(size: int):
    for p in ("assets/fonts/PlayfairDisplay.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def extract_row(video: str, times: list, cell_w: int, cell_h: int, tmp_dir: str, tag: str) -> list:
    imgs = []
    for i, t in enumerate(times):
        out = os.path.join(tmp_dir, f"{tag}_{i}.jpg")
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-ss", f"{t:.2f}", "-i", video, "-frames:v", "1", "-vf", f"scale={cell_w}:{cell_h}", out],
            check=True,
        )
        imgs.append(Image.open(out).convert("RGB"))
    return imgs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--threejs", required=True)
    ap.add_argument("--blender", required=True)
    ap.add_argument("--ref-sheet", default="docs/reference_contact_sheet.jpg")
    ap.add_argument("--out-video", required=True)
    ap.add_argument("--out-sheet", required=True)
    args = ap.parse_args()

    # Side-by-side 1080x960 video with clean labels + Engine A audio (identical mix!)
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    draw_a = f"drawtext=fontfile={font_path}:text='THREE.JS + REMOTION':x=20:y=22:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=10"
    draw_b = f"drawtext=fontfile={font_path}:text='BLENDER 3D (CYCLES CPU)':x=20:y=22:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=10"
    fc = f"[0:v]scale=540:960,{draw_a}[a];[1:v]scale=540:960,{draw_b}[b];[a][b]hstack=inputs=2[v]"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", args.threejs, "-i", args.blender,
            "-filter_complex", fc,
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
            args.out_video,
        ],
        check=True,
    )

    # 3-row contact sheet (7 frames across the 7 shots!)
    times = [0.9, 2.4, 3.9, 5.0, 6.6, 8.0, 9.3]
    cw, ch = 220, 391
    pad = 8
    header_h = 38
    cols = len(times)
    W = cols * cw + (cols + 1) * pad
    H = 3 * (header_h + ch + pad) + pad
    sheet = Image.new("RGB", (W, H), (14, 16, 26))
    draw = ImageDraw.Draw(sheet)
    font = load_font(22)

    with tempfile.TemporaryDirectory(prefix="cmp_frames_") as tmp_dir:
        # Row 1: crop 7 cells from the 3x3 reference contact sheet
        ref_cells = []
        if os.path.exists(args.ref_sheet):
            rs = Image.open(args.ref_sheet).convert("RGB")
            rw, rh = rs.width // 3, rs.height // 3
            picks = [(0, 0), (1, 0), (2, 0), (2, 1), (0, 1), (1, 2), (2, 2)]
            for gx, gy in picks:
                crop = rs.crop((gx * rw, gy * rh, (gx + 1) * rw, (gy + 1) * rh)).resize((cw, ch))
                ref_cells.append(crop)

        row_a = extract_row(args.threejs, times, cw, ch, tmp_dir, "a")
        row_b = extract_row(args.blender, times, cw, ch, tmp_dir, "b")

    rows = [
        ("REFERENCE AURA REELS (Target Look)", ref_cells, (245, 195, 66)),
        ("ENGINE A: THREE.JS + REMOTION (1080x1920 @ 30fps)", row_a, (120, 210, 255)),
        ("ENGINE B: BLENDER 3D CYCLES CPU (1080x1920 @ 30fps)", row_b, (150, 240, 165)),
    ]
    for r_idx, (title, imgs, col) in enumerate(rows):
        y0 = pad + r_idx * (header_h + ch + pad)
        draw.text((pad, y0 + 6), title, fill=col, font=font)
        for c_idx, im in enumerate(imgs):
            x0 = pad + c_idx * (cw + pad)
            sheet.paste(im, (x0, y0 + header_h))

    sheet.save(args.out_sheet, quality=92)
    print(f"Saved {args.out_video} and {args.out_sheet}")


if __name__ == "__main__":
    main()
