#!/usr/bin/env python3
"""
Renders crisp, portal-ready GameMonetize cover thumbnails directly from
public/data/world-official.json (100% official Survey of India borders!).

Outputs:
  assets/thumb-512x384.png
  assets/thumb-512x512.png
  assets/banner-1280x720.png
"""
import json, math, os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MplPoly
from PIL import Image, ImageDraw, ImageFont

ROOT = '/home/manish-singh/.gemini/antigravity/scratch/globe-rush'
OUT = f'{ROOT}/assets'
os.makedirs(OUT, exist_ok=True)

with open(f'{ROOT}/public/data/world-official.json') as f:
    world = json.load(f)['features']

PALETTE = ['#f5d7b0', '#cde8c9', '#f7c6c7', '#d8d4f2', '#fce79c', '#bfe4e4']


def project(lon, lat):
    phi = max(-84, min(84, lat)) * math.pi / 180
    ym = 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * phi))
    return lon, ym * 57.2957795


def make_bounds_matching_aspect(width, height, center_lon, center_lat, span_lon):
    cx, cy = project(center_lon, center_lat)
    aspect = width / height
    half_w = span_lon * 0.5
    half_h = half_w / aspect
    return (cx - half_w, cx + half_w), (cy - half_h, cy + half_h)


def draw_map_art(width, height, center_lon, center_lat, span_lon, focus_india=False):
    dpi = 100
    fig = plt.figure(figsize=(width / dpi, height / dpi), dpi=dpi)
    ax = fig.add_axes([0, 0, 1, 1])

    (px0, px1), (py0, py1) = make_bounds_matching_aspect(width, height, center_lon, center_lat, span_lon)

    # Rich ocean gradient
    y = np.linspace(0, 1, 256)[:, None]
    x = np.linspace(0, 1, 256)[None, :]
    glow = np.exp(-((x - 0.5) ** 2 + (y - 0.42) ** 2) * 4.5)
    r = (14 + 34 * (1 - y) + 22 * glow) / 255.0
    g = (64 + 102 * (1 - y) + 38 * glow) / 255.0
    b = (132 + 92 * (1 - y) + 28 * glow) / 255.0
    ax.imshow(np.clip(np.dstack([r, g, b]), 0, 1), extent=[px0, px1, py0, py1], aspect='auto', zorder=0)

    for lo in range(-180, 190, 30):
        ax.plot([lo, lo], [py0, py1], color='white', alpha=0.11, lw=0.8, zorder=1)
    for la in range(-60, 85, 20):
        _, yp = project(0, la)
        ax.plot([px0, px1], [yp, yp], color='white', alpha=0.11, lw=0.8, zorder=1)

    for feat in world:
        fid = feat['id']
        if fid == 'IND':
            fc = '#ff981a'
            ec = '#ffffff'
            lw = 2.4 if focus_india else 1.5
            zo = 8
        else:
            h = sum(ord(c) for c in fid) % len(PALETTE)
            fc = PALETTE[h]
            ec = '#1e3a5f'
            lw = 0.7 if focus_india else 0.55
            zo = 3
        for ring in feat['polys']:
            pts = [project(p[0], p[1]) for p in ring]
            ax.add_patch(MplPoly(pts, closed=True, facecolor=fc, edgecolor=ec, linewidth=lw, alpha=0.97, zorder=zo))

    ax.set_xlim(px0, px1)
    ax.set_ylim(py0, py1)
    ax.axis('off')

    tmp_path = f'{OUT}/_tmp_{width}x{height}.png'
    plt.savefig(tmp_path, dpi=dpi, facecolor='none')
    plt.close(fig)

    img = Image.open(tmp_path).convert('RGBA')
    os.remove(tmp_path)

    # Helper: convert lon/lat to exact pixel coordinate
    def to_px(lon, lat):
        x_w, y_w = project(lon, lat)
        return ((x_w - px0) / (px1 - px0)) * width, ((py1 - y_w) / (py1 - py0)) * height

    # Draw crisp pixel-perfect radar rings & small glowing target pins
    overlay = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    pins = [(79.0, 22.8, (239, 68, 68), True)]
    if not focus_india:
        pins += [
            (10.0, 49.0, (34, 197, 94), False),
            (-98.0, 39.0, (56, 189, 248), False),
            (138.0, 36.5, (250, 204, 21), False),
        ]
    for lon, lat, rgb, big in pins:
        sx, sy = to_px(lon, lat)
        if not (-20 <= sx <= width + 20 and -20 <= sy <= height + 20):
            continue
        base_r = max(6, int(min(width, height) * (0.022 if big else 0.017)))
        for mult, alpha, lw in [(4.8, 70, 3), (3.1, 130, 3), (1.8, 220, 2)]:
            rr = int(base_r * mult)
            od.ellipse([sx - rr, sy - rr, sx + rr, sy + rr], outline=(*rgb, alpha) if mult > 2 else (255, 255, 255, alpha), width=lw)
        od.ellipse([sx - base_r, sy - base_r, sx + base_r, sy + base_r], fill=(*rgb, 255), outline=(255, 255, 255, 255), width=max(2, base_r // 3))

    img = Image.alpha_composite(img, overlay)

    # Bottom vignette so title pops cleanly
    vignette = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vignette)
    for y_i in range(height):
        t = y_i / max(1, height - 1)
        a = int(165 * max(0, (t - 0.56) / 0.44) ** 1.45 + 65 * max(0, (0.24 - t) / 0.24) ** 1.6)
        vd.line([(0, y_i), (width, y_i)], fill=(5, 18, 42, a))
    img = Image.alpha_composite(img, vignette)

    font_path = next((p for p in [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    ] if os.path.exists(p)), None)

    draw = ImageDraw.Draw(img)
    title_size = int(min(width * 0.118, height * 0.155))
    sub_size = max(13, int(title_size * 0.31))
    badge_size = max(12, int(title_size * 0.24))

    f_title = ImageFont.truetype(font_path, title_size) if font_path else ImageFont.load_default()
    f_sub = ImageFont.truetype(font_path, sub_size) if font_path else ImageFont.load_default()
    f_badge = ImageFont.truetype(font_path, badge_size) if font_path else ImageFont.load_default()

    # Title
    title_text = 'GLOBE RUSH'
    tb = draw.textbbox((0, 0), title_text, font=f_title)
    tw, th = tb[2] - tb[0], tb[3] - tb[1]
    tx = (width - tw) // 2 - tb[0]
    ty = int(height * 0.745) - th // 2 - tb[1]
    draw.text((tx, ty + max(4, height // 100)), title_text, font=f_title, fill=(4, 15, 34, 210))
    draw.text(
        (tx, ty),
        title_text,
        font=f_title,
        fill=(255, 255, 255, 255),
        stroke_width=max(3, title_size // 11),
        stroke_fill=(15, 23, 42, 255),
    )

    # Bottom stadium pill subtitle
    sub_text = 'PIN  •  SNAP  •  LINK  •  RUSH'
    sb = draw.textbbox((0, 0), sub_text, font=f_sub)
    sw, sh = sb[2] - sb[0], sb[3] - sb[1]
    pad_x, pad_y = int(sub_size * 1.15), int(sub_size * 0.52)
    pw, ph = sw + pad_x * 2, sh + pad_y * 2
    px_box = (width - pw) // 2
    py_box = int(height * 0.855)
    draw.rounded_rectangle(
        [px_box, py_box, px_box + pw, py_box + ph],
        radius=ph // 2,
        fill=(250, 204, 21, 252),
        outline=(255, 255, 255, 255),
        width=max(2, width // 360),
    )
    draw.text(
        (px_box + pad_x - sb[0], py_box + pad_y - sb[1]),
        sub_text,
        font=f_sub,
        fill=(15, 23, 42, 255),
    )

    # Top stadium pill badge
    badge_text = 'WORLD MAP ARCADE'
    bb = draw.textbbox((0, 0), badge_text, font=f_badge)
    bw, bh = bb[2] - bb[0], bb[3] - bb[1]
    bpx, bpy = int(badge_size * 1.25), int(badge_size * 0.55)
    bpw, bph = bw + bpx * 2, bh + bpy * 2
    bx = (width - bpw) // 2
    by = int(height * 0.055)
    draw.rounded_rectangle(
        [bx, by, bx + bpw, by + bph],
        radius=bph // 2,
        fill=(15, 23, 42, 225),
        outline=(56, 189, 248, 255),
        width=max(2, width // 360),
    )
    draw.text(
        (bx + bpx - bb[0], by + bpy - bb[1]),
        badge_text,
        font=f_badge,
        fill=(255, 255, 255, 255),
    )

    # Clean outer border
    draw.rounded_rectangle([2, 2, width - 3, height - 3], radius=16 if width < 800 else 22, outline=(255, 255, 255, 110), width=4)

    out_path = f'{OUT}/{"banner-1280x720" if width == 1280 else f"thumb-{width}x{height}"}.png'
    rgb = img.convert('RGB')
    rgb.save(out_path, optimize=True)
    print(f'Saved {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)')
    if width == 512:
        jpg_path = f'{OUT}/thumb-{width}x{height}.jpg'
        rgb.save(jpg_path, format='JPEG', quality=94, optimize=True)
        print(f'Saved {jpg_path} ({os.path.getsize(jpg_path)/1024:.1f} KB)')


if __name__ == '__main__':
    draw_map_art(512, 384, center_lon=79.0, center_lat=20.0, span_lon=94, focus_india=True)
    draw_map_art(512, 512, center_lon=79.0, center_lat=18.5, span_lon=68, focus_india=True)
    draw_map_art(512, 340, center_lon=79.0, center_lat=20.5, span_lon=106, focus_india=True)
    draw_map_art(1280, 720, center_lon=16.0, center_lat=22.0, span_lon=305, focus_india=False)
