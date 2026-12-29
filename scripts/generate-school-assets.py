#!/usr/bin/env python3
"""Generate a school's icon / adaptive / notification / splash PNGs.

Usage:
    python3 scripts/generate-school-assets.py delhi-model
    python3 scripts/generate-school-assets.py greenfield --logo path/to/logo.png

The source logo comes from the school config: `logoBase64File`
(a wrapped-base64 text file, so the logo can live in git even where
binary pushes are not possible) or `logoDataUri`. `--logo` overrides
both with a local PNG/JPEG/WEBP file.

Output paths come from `assets` in schools/<id>.config.json. The PNGs
are generated locally before a native build; app.config.ts falls back
to the shared InstiFlow artwork until they exist (docs/WHITE_LABEL.md).

Requires Pillow:  python3 -m pip install Pillow
"""

import argparse
import base64
import io
import json
import os
import sys
from collections import deque

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("Pillow is required: python3 -m pip install Pillow")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_school(school_id):
    path = os.path.join(ROOT, "schools", f"{school_id}.config.json")
    if not os.path.exists(path):
        known = sorted(
            f[: -len(".config.json")]
            for f in os.listdir(os.path.join(ROOT, "schools"))
            if f.endswith(".config.json")
        )
        sys.exit(f"Unknown school '{school_id}'. Known schools: {', '.join(known)}")
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def load_logo(school, override):
    if override:
        return Image.open(override).convert("RGBA")
    if school.get("logoBase64File"):
        with open(os.path.join(ROOT, school["logoBase64File"]), encoding="utf-8") as fh:
            raw = base64.b64decode("".join(fh.read().split()))
        return Image.open(io.BytesIO(raw)).convert("RGBA")
    data_uri = school.get("logoDataUri") or ""
    if data_uri.startswith("data:image/") and ";base64," in data_uri:
        raw = base64.b64decode(data_uri.split(";base64,", 1)[1])
        return Image.open(io.BytesIO(raw)).convert("RGBA")
    sys.exit(
        f"{school['id']} has no logoBase64File/logoDataUri in its config. "
        "Pass --logo path/to/logo.png, or add the logo to the config first."
    )


def white_to_alpha(logo, threshold=242):
    """Make the white background transparent without eating white detail.

    Only near-white pixels connected to the border are cleared (flood
    fill), so a white book/page inside the crest stays white. Edge
    pixels get a soft alpha ramp to avoid a white halo.
    """
    img = logo.copy()
    w, h = img.size
    px = img.load()

    def is_white(x, y):
        r, g, b, a = px[x, y]
        return a > 0 and r >= threshold and g >= threshold and b >= threshold

    seen = [[False] * w for _ in range(h)]
    queue = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_white(x, y) and not seen[y][x]:
                seen[y][x] = True
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if is_white(x, y) and not seen[y][x]:
                seen[y][x] = True
                queue.append((x, y))
    while queue:
        x, y = queue.popleft()
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and is_white(nx, ny):
                seen[ny][nx] = True
                queue.append((nx, ny))

    # Feather: soften the alpha edge by one pixel so upscaling does not
    # leave a hard white fringe.
    alpha = img.split()[3].filter(ImageFilter.GaussianBlur(0.6))
    img.putalpha(alpha)
    return img


def trimmed(img):
    bbox = img.split()[3].getbbox()
    return img.crop(bbox) if bbox else img


def place(canvas_size, art, fraction, background=None):
    """Centre `art` on a square canvas at `fraction` of the canvas size."""
    canvas = Image.new("RGBA", (canvas_size, canvas_size), background or (0, 0, 0, 0))
    target = int(canvas_size * fraction)
    scale = min(target / art.width, target / art.height)
    size = (max(1, round(art.width * scale)), max(1, round(art.height * scale)))
    # The source crest is small (256px); LANCZOS upscale + a whisper of
    # sharpening keeps edges clean without inventing detail.
    resized = art.resize(size, Image.LANCZOS).filter(
        ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2)
    )
    canvas.alpha_composite(
        resized, ((canvas_size - size[0]) // 2, (canvas_size - size[1]) // 2)
    )
    return canvas


def silhouette(art, canvas_size, fraction):
    """White shape on transparency, from the crest alpha (monochrome /
    notification icons are tinted by Android, so colour is discarded)."""
    placed = place(canvas_size, art, fraction)
    alpha = placed.split()[3]
    white = Image.new("RGBA", placed.size, (255, 255, 255, 255))
    white.putalpha(alpha)
    return white


def hex_rgba(value, fallback=(255, 255, 255, 255)):
    if isinstance(value, str) and len(value) == 7 and value.startswith("#"):
        try:
            return tuple(int(value[i : i + 2], 16) for i in (1, 3, 5)) + (255,)
        except ValueError:
            pass
    return fallback


def save(img, config_path):
    path = os.path.normpath(os.path.join(ROOT, config_path))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=True)
    print(f"  {os.path.relpath(path, ROOT)}  {img.width}x{img.height}  {os.path.getsize(path)} bytes")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("school_id", help="e.g. delhi-model")
    parser.add_argument("--logo", help="override source logo file (PNG/JPEG/WEBP)")
    args = parser.parse_args()

    school = load_school(args.school_id)
    logo = load_logo(school, args.logo)
    print(f"{school['name']}: source logo {logo.width}x{logo.height}")
    crest = trimmed(white_to_alpha(logo))
    print(f"  crest after white-to-alpha + trim: {crest.width}x{crest.height}")

    assets = school["assets"]
    adaptive_bg = hex_rgba(school.get("adaptiveIconBackgroundColor"))

    # iOS / store icon: full-bleed white, crest near the edges.
    save(place(1024, crest, 0.92, (255, 255, 255, 255)), assets["icon"])
    # Android adaptive: foreground inside the safe zone, solid background.
    save(place(1024, crest, 0.66), assets["adaptiveForeground"])
    save(Image.new("RGBA", (1024, 1024), adaptive_bg), assets["adaptiveBackground"])
    # Themed / monochrome + notification: silhouette only.
    save(silhouette(crest, 1024, 0.66), assets["adaptiveMonochrome"])
    save(silhouette(crest, 512, 0.8), assets["notificationIcon"])
    # Splash: transparent crest on the configured splash background.
    save(place(1024, crest, 0.9), assets["splash"])
    # Web favicon.
    save(place(96, crest, 0.94, (255, 255, 255, 255)), assets["favicon"])
    print("Done. Re-run `npx expo config` — the missing-artwork warning should be gone.")


if __name__ == "__main__":
    main()
