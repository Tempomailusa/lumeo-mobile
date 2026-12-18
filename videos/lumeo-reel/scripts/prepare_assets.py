import os
import shutil
import numpy as np
from PIL import Image, ImageDraw

ROOT = r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\lumeo-reel"
FONT_DIR = os.path.join(ROOT, "assets", "fonts")
IMG_DIR = os.path.join(ROOT, "assets", "images")
os.makedirs(FONT_DIR, exist_ok=True)
os.makedirs(IMG_DIR, exist_ok=True)

# 1. Copy local fonts so @font-face works deterministically offline
FONTS = [
    r"C:\Windows\Fonts\Nirmala.ttc",
    r"C:\Windows\Fonts\Roboto-Black.ttf",
    r"C:\Windows\Fonts\Roboto-Bold.ttf",
    r"C:\Windows\Fonts\Inter-Bold-slnt=0.ttf",
]
for fp in FONTS:
    if os.path.exists(fp):
        shutil.copy2(fp, os.path.join(FONT_DIR, os.path.basename(fp)))
        print("Copied font:", os.path.basename(fp))

# 2. Copy direct raw PNGs / SVG
RAW_ASSETS = {
    "play-icon-512.png": r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets\play-icon-512.png",
    "lumeo-banner.svg": r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\docs\assets\lumeo-banner.svg",
    "home_clean.png": r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\home_clean.png",
    "prov_list.png": r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\prov_list.png",
    "downloads_tab.png": r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\downloads_tab.png",
    "after_play.png": r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\after_play.png",
    "playing_landscape.png": r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\playing_landscape.png",
}
for name, src in RAW_ASSETS.items():
    if os.path.exists(src):
        shutil.copy2(src, os.path.join(IMG_DIR, name))
        print("Copied raw:", name)


def extract_phones(img_path: str, specs: list):
    """
    specs: list of (name, approx_x_min, approx_x_max)
    Finds tight bounding box of bright/structured phone UI within each horizontal slice,
    adds rounded bezel alpha mask so it drops cleanly over any 3D glowing stage.
    """
    im = Image.open(img_path).convert("RGBA")
    arr = np.array(im)
    # Grayscale brightness
    lum = arr[:, :, :3].mean(axis=2)

    for name, x0, x1 in specs:
        # Look only in phone vertical band (y: 220..865) to ignore header & bottom caption
        sub_lum = lum[225:860, x0:x1]
        # Background around phones in showcase-hero is ~15-35 luminance smooth dark gradient.
        # Phone bezel border & bright UI elements have sharp gradient or higher lum.
        gx = np.abs(np.diff(sub_lum, axis=1, prepend=sub_lum[:, :1]))
        gy = np.abs(np.diff(sub_lum, axis=0, prepend=sub_lum[:1, :]))
        edge_score = gx + gy + np.maximum(0, sub_lum - 36) * 0.5

        col_energy = edge_score.mean(axis=0)
        row_energy = edge_score.mean(axis=1)

        cx_mask = np.where(col_energy > 2.2)[0]
        cy_mask = np.where(row_energy > 2.0)[0]
        if len(cx_mask) == 0 or len(cy_mask) == 0:
            print("WARN: empty mask for", name)
            continue

        bx0 = x0 + int(cx_mask[0]) + 4
        bx1 = x0 + int(cx_mask[-1]) - 4
        by0 = 225 + int(cy_mask[0]) + 4
        by1 = 225 + int(cy_mask[-1]) - 4

        crop = im.crop((bx0, by0, bx1, by1)).copy()
        w, h = crop.size
        # Apply crisp rounded-rectangle mask so background halo around corners is transparent
        mask = Image.new("L", (w, h), 0)
        draw = ImageDraw.Draw(mask)
        radius = int(min(w, h) * 0.115)
        draw.rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
        crop.putalpha(mask)
        out_path = os.path.join(IMG_DIR, f"{name}.png")
        crop.save(out_path)
        print(f"Cropped {name}.png -> {w}x{h} from ({bx0},{by0})-({bx1},{by1})")


extract_phones(
    r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\docs\assets\showcase-hero.png",
    [
        ("phone_search", 280, 610),
        ("phone_discover", 615, 945),
        ("phone_episodes", 950, 1280),
    ],
)

extract_phones(
    r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\docs\assets\showcase-experience.png",
    [
        ("phone_splash", 280, 610),
        ("phone_settings", 615, 945),
    ],
)
