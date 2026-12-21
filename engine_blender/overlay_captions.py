#!/usr/bin/env python3
"""Burns crisp Playfair Display serif white+gold outline captions, title card, vignette & flash onto Blender PNG frames."""
import argparse
import json
import os
from PIL import Image, ImageDraw, ImageFont


def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def load_font(size: int):
    for p in ("assets/fonts/PlayfairDisplay.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"):
        if os.path.exists(p):
            try:
                f = ImageFont.truetype(p, size)
                try:
                    f.set_variation_by_axes([800])
                except Exception:
                    pass
                return f
            except Exception:
                pass
    return ImageFont.load_default()


def draw_centered_text(draw, text, y, font, fill, stroke_w=6, W=1080):
    bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_w)
    tw = bbox[2] - bbox[0]
    x = (W - tw) // 2
    draw.text((x, y + 6), text, font=font, fill=(0, 0, 0, 175), stroke_width=stroke_w, stroke_fill=(0, 0, 0, 175))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=(0, 0, 0, 255))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--timings", required=True)
    ap.add_argument("--frames-dir", required=True)
    ap.add_argument("--out-dir", required=True)
    args = ap.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    with open(args.timings, "r", encoding="utf-8") as f:
        data = json.load(f)
    story = data["story"]
    shots = story["shots"]
    fps = float(data["fps"])

    f_kicker = load_font(34)
    f_title = load_font(64)
    f_pre = load_font(56)
    f_gold = load_font(82)

    files = sorted(fn for fn in os.listdir(args.frames_dir) if fn.endswith(".png"))
    for fn in files:
        fr_idx = int(fn.replace("frame_", "").replace(".png", ""))
        t = fr_idx / fps
        shot = next((s for s in shots if s["start"] <= t < s["end"]), shots[-1])

        img = Image.open(os.path.join(args.frames_dir, fn)).convert("RGBA")
        if img.size != (1080, 1920):
            img = img.resize((1080, 1920), Image.Resampling.LANCZOS)
        W, H = img.size
        overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(overlay)

        if shot.get("title_card"):
            alpha = 1.0 if t < 1.5 else clamp(1.0 - (t - 1.5) / 0.2, 0.0, 1.0)
            if alpha > 0.05:
                a = int(255 * alpha)
                draw_centered_text(d, story["kicker"], 150, f_kicker, (245, 203, 92, a), stroke_w=3, W=W)
                draw_centered_text(d, story["title"], 202, f_title, (255, 255, 255, a), stroke_w=5, W=W)

        pre = shot.get("caption_pre", "")
        gold = shot.get("caption_gold", "")
        if pre:
            draw_centered_text(d, pre, H - 430, f_pre, (255, 255, 255, 255), stroke_w=6, W=W)
        if gold:
            draw_centered_text(d, gold, H - 355, f_gold, (255, 209, 74, 255), stroke_w=8, W=W)

        fl = shot.get("flash")
        if fl is not None and fl <= t < fl + 0.14:
            fa = int(255 * (1.0 - (t - fl) / 0.14) * 0.85)
            d.rectangle((0, 0, W, H), fill=(255, 250, 235, fa))

        out = Image.alpha_composite(img, overlay).convert("RGB")
        out.save(os.path.join(args.out_dir, fn))

    print(f"Captioned {len(files)} frames into {args.out_dir}")


if __name__ == "__main__":
    main()
