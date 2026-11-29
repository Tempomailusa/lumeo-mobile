import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TMP_HTML = path.join(ROOT, 'scripts', '_logo_render_tmp.html');
const TMP_RAW = path.join(ROOT, 'scripts', '_logo_render_raw.png');

const STAR_PATH =
  'M50 4 C55 35 65 45 96 50 C65 55 55 65 50 96 C45 65 35 55 4 50 C35 45 45 35 50 4 Z';
const PLAY_HOLE =
  '<path d="M43 39 L43 61 L62 50 Z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>';

const WORDMARK_PATHS = [
  // L
  '<path d="M8 10 V34 H24"/>',
  // u
  '<path d="M32 16 V27 A8 8 0 0 0 48 27 V16"/>',
  // m
  '<path d="M57 34 V16 M57 22 A7 7 0 0 1 70 22 V34 M70 22 A7 7 0 0 1 83 22 V34"/>',
  // e
  '<path d="M92 25 H111 A9.5 9.5 0 1 0 108.5 31.5"/>',
  // o
  '<circle cx="129" cy="25" r="9.5"/>',
];

function renderSvgWithChrome(svgMarkup, width, height, outPng, transparent = true) {
  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
html, body { margin: 0; padding: 0; width: ${width}px; height: ${height}px; overflow: hidden; background: ${transparent ? 'transparent' : '#0b0c10'}; }
svg { display: block; width: ${width}px; height: ${height}px; }
</style></head>
<body>${svgMarkup}</body>
</html>`;
  fs.writeFileSync(TMP_HTML, html, 'utf8');
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--window-size=${width},${height}`,
      ...(transparent ? ['--default-background-color=00000000'] : []),
      `--screenshot=${outPng}`,
      `file:///${TMP_HTML.replace(/\\/g, '/')}`,
    ],
    {stdio: 'pipe'},
  );
}

// 1. Full App Icon (1024x1024)
const fullIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="am" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE45C"/>
      <stop offset="0.55" stop-color="#FFB52E"/>
      <stop offset="1" stop-color="#FF8F1F"/>
    </linearGradient>
    <radialGradient id="bg" cx="0.82" cy="0.92" r="1.0">
      <stop offset="0" stop-color="#5a2a36"/>
      <stop offset="0.55" stop-color="#14161c"/>
      <stop offset="1" stop-color="#0b0c10"/>
    </radialGradient>
    <radialGradient id="tl" cx="0.1" cy="0.08" r="0.75">
      <stop offset="0" stop-color="#17303a" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#0b0c10" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gl">
      <stop offset="0" stop-color="#FFB52E" stop-opacity="0.44"/>
      <stop offset="1" stop-color="#FFB52E" stop-opacity="0"/>
    </radialGradient>
    <mask id="mk">
      <rect width="100" height="100" fill="#fff"/>
      ${PLAY_HOLE}
    </mask>
  </defs>
  <rect width="100" height="100" fill="url(#bg)"/>
  <rect width="100" height="100" fill="url(#tl)"/>
  <circle cx="50" cy="50" r="40" fill="url(#gl)"/>
  <g transform="translate(17 17) scale(0.66)">
    <path d="${STAR_PATH}" fill="url(#am)" mask="url(#mk)"/>
  </g>
  <g transform="translate(75 18) scale(0.11)"><path d="${STAR_PATH}" fill="#FFE45C" opacity="0.88"/></g>
  <g transform="translate(16 72) scale(0.08)"><path d="${STAR_PATH}" fill="#FFD84D" opacity="0.72"/></g>
</svg>`;

// 2. Transparent Adaptive Foreground (1024x1024) & BootSplash mark
const markOnlySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="am" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE45C"/>
      <stop offset="0.55" stop-color="#FFB52E"/>
      <stop offset="1" stop-color="#FF8F1F"/>
    </linearGradient>
    <radialGradient id="gl">
      <stop offset="0" stop-color="#FFB52E" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#FFB52E" stop-opacity="0"/>
    </radialGradient>
    <mask id="mk">
      <rect width="100" height="100" fill="#fff"/>
      ${PLAY_HOLE}
    </mask>
  </defs>
  <circle cx="50" cy="50" r="42" fill="url(#gl)"/>
  <g transform="translate(19 19) scale(0.62)">
    <path d="${STAR_PATH}" fill="url(#am)" mask="url(#mk)"/>
  </g>
  <g transform="translate(76 20) scale(0.095)"><path d="${STAR_PATH}" fill="#FFE45C" opacity="0.85"/></g>
  <g transform="translate(18 72) scale(0.07)"><path d="${STAR_PATH}" fill="#FFD84D" opacity="0.65"/></g>
</svg>`;

// 3. TV Banner (1280x720 -> 640x360)
const tvBannerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="am" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE45C"/><stop offset="1" stop-color="#FF8F1F"/>
    </linearGradient>
    <radialGradient id="bg" cx="0.85" cy="0.9" r="1.1">
      <stop offset="0" stop-color="#5a2a36"/><stop offset="0.55" stop-color="#14161c"/><stop offset="1" stop-color="#0b0c10"/>
    </radialGradient>
    <radialGradient id="tl" cx="0.1" cy="0.1" r="0.8">
      <stop offset="0" stop-color="#17303a" stop-opacity="0.9"/><stop offset="1" stop-color="#0b0c10" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gl"><stop offset="0" stop-color="#FFB52E" stop-opacity="0.35"/><stop offset="1" stop-color="#FFB52E" stop-opacity="0"/></radialGradient>
    <mask id="mk"><rect width="100" height="100" fill="#fff"/>${PLAY_HOLE}</mask>
  </defs>
  <rect width="640" height="360" fill="url(#bg)"/>
  <rect width="640" height="360" fill="url(#tl)"/>
  <circle cx="205" cy="180" r="145" fill="url(#gl)"/>
  <g transform="translate(120 95) scale(1.7)"><path d="${STAR_PATH}" fill="url(#am)" mask="url(#mk)"/></g>
  <g transform="translate(310 135) scale(2.1)" fill="none" stroke="#fff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round">${WORDMARK_PATHS.join('')}</g>
</svg>`;

// 4. GitHub Header Logo Lockup SVG + PNG (1200x320)
const ghHeaderSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320">
  <defs>
    <linearGradient id="am" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FFE45C"/><stop offset="0.55" stop-color="#FFB52E"/><stop offset="1" stop-color="#FF8F1F"/>
    </linearGradient>
    <radialGradient id="bg" cx="0.86" cy="0.92" r="1.05">
      <stop offset="0" stop-color="#5a2a36"/><stop offset="0.52" stop-color="#13151b"/><stop offset="1" stop-color="#0b0c10"/>
    </radialGradient>
    <radialGradient id="tl" cx="0.08" cy="0.1" r="0.75">
      <stop offset="0" stop-color="#17303a" stop-opacity="0.95"/><stop offset="1" stop-color="#0b0c10" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="gl"><stop offset="0" stop-color="#FFB52E" stop-opacity="0.34"/><stop offset="1" stop-color="#FFB52E" stop-opacity="0"/></radialGradient>
    <mask id="mk"><rect width="100" height="100" fill="#fff"/>${PLAY_HOLE}</mask>
  </defs>
  <rect width="1200" height="320" rx="28" fill="url(#bg)"/>
  <rect width="1200" height="320" rx="28" fill="url(#tl)"/>
  <rect x="1.5" y="1.5" width="1197" height="317" rx="27" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="3"/>
  <circle cx="340" cy="160" r="160" fill="url(#gl)"/>
  <g transform="translate(260 80) scale(1.6)"><path d="${STAR_PATH}" fill="url(#am)" mask="url(#mk)"/></g>
  <g transform="translate(396 58) scale(0.22)"><path d="${STAR_PATH}" fill="#FFE45C" opacity="0.9"/></g>
  <g transform="translate(240 222) scale(0.16)"><path d="${STAR_PATH}" fill="#FFD84D" opacity="0.7"/></g>
  <g transform="translate(465 96) scale(2.6)" fill="none" stroke="#fff" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round">${WORDMARK_PATHS.join('')}</g>
  <text x="468" y="226" fill="#9CA3AF" font-family="'Segoe UI', system-ui, sans-serif" font-size="22" font-weight="600" letter-spacing="0.4">Glassmorphism Media Player · Casting · Extensions · 35 Languages</text>
</svg>`;

const iconOut = path.join(ROOT, 'assets', 'icon.png');
const adaptOut = path.join(ROOT, 'assets', 'adaptive_icon.png');
const tvOut = path.join(ROOT, 'assets', 'tv-banner.png');
const docsDir = path.join(ROOT, 'docs', 'assets');
fs.mkdirSync(docsDir, {recursive: true});

renderSvgWithChrome(fullIconSvg, 1024, 1024, iconOut, false);
renderSvgWithChrome(markOnlySvg, 1024, 1024, adaptOut, true);
renderSvgWithChrome(tvBannerSvg, 640, 360, tvOut, false);
renderSvgWithChrome(ghHeaderSvg, 1200, 320, path.join(docsDir, 'lumeo-banner.png'), true);
fs.writeFileSync(path.join(docsDir, 'lumeo-banner.svg'), ghHeaderSvg, 'utf8');

// Update multi-density bootsplash + Android launcher webp/png assets using Pillow
const pyScript = `
import os
from PIL import Image

root = r"${ROOT}"
full = Image.open(os.path.join(root, "assets", "icon.png")).convert("RGBA")
mark = Image.open(os.path.join(root, "assets", "adaptive_icon.png")).convert("RGBA")

# Round circular masked icon for ic_launcher_round.webp
def make_round(img, size):
    resized = img.resize((size, size), Image.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    from PIL import ImageDraw
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(resized, (0, 0), mask)
    return out

mipmap_sizes = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}

res_dir = os.path.join(root, "android", "app", "src", "main", "res")
for folder, (ic_size, fg_size) in mipmap_sizes.items():
    d = os.path.join(res_dir, folder)
    os.makedirs(d, exist_ok=True)
    full.resize((ic_size, ic_size), Image.LANCZOS).save(os.path.join(d, "ic_launcher.webp"), "WEBP", quality=95)
    make_round(full, ic_size).save(os.path.join(d, "ic_launcher_round.webp"), "WEBP", quality=95)
    mark.resize((fg_size, fg_size), Image.LANCZOS).save(os.path.join(d, "ic_launcher_foreground.webp"), "WEBP", quality=95)

# BootSplash assets
bootsplash_assets = {
    "logo.png": 512,
    "logo@1,5x.png": 240,
    "logo@2x.png": 320,
    "logo@3x.png": 480,
    "logo@4x.png": 640,
}
bs_dir = os.path.join(root, "assets", "bootsplash")
for name, sz in bootsplash_assets.items():
    mark.resize((sz, sz), Image.LANCZOS).save(os.path.join(bs_dir, name), "PNG")

drawable_sizes = {
    "drawable-mdpi": 288,
    "drawable-hdpi": 432,
    "drawable-xhdpi": 576,
    "drawable-xxhdpi": 864,
    "drawable-xxxhdpi": 1152,
}
for folder, sz in drawable_sizes.items():
    d = os.path.join(res_dir, folder)
    if os.path.isdir(d):
        mark.resize((sz, sz), Image.LANCZOS).save(os.path.join(d, "bootsplash_logo.png"), "PNG")
        mark.resize((sz, sz), Image.LANCZOS).save(os.path.join(d, "splashscreen_logo.png"), "PNG")

print("Generated all Lumeo icons & bootsplash densities successfully.")
`;

execFileSync('python', ['-c', pyScript], {stdio: 'inherit'});
if (fs.existsSync(TMP_HTML)) fs.unlinkSync(TMP_HTML);
if (fs.existsSync(TMP_RAW)) fs.unlinkSync(TMP_RAW);
