import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAW_DIR = path.join(ROOT, 'docs', 'assets', 'play_raw');
const UPLOADS_DIR = 'C:\\Users\\91958\\Downloads\\Lumeo-PlayStore-Assets';
const TMP_HTML = path.join(ROOT, 'scripts', '_play_tmp.html');

fs.mkdirSync(UPLOADS_DIR, {recursive: true});

const STAR_PATH =
  'M50 4 C55 35 65 45 96 50 C65 55 55 65 50 96 C45 65 35 55 4 50 C35 45 45 35 50 4 Z';

function fileUrl(p) {
  return `file:///${p.replace(/\\/g, '/')}`;
}

function renderHtmlToPng(html, width, height, outPath) {
  fs.writeFileSync(TMP_HTML, html, 'utf8');
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      `--screenshot=${outPath}`,
      fileUrl(TMP_HTML),
    ],
    {stdio: 'pipe'},
  );
  console.log(`Rendered ${width}x${height} -> ${outPath}`);
}

// 1. 512x512 Play Store App Icon
const iconHtml = `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { margin:0; padding:0; box-sizing:border-box; }
body {
  width: 512px; height: 512px; overflow: hidden;
  background:
    radial-gradient(65% 65% at 20% 18%, rgba(28, 60, 72, 0.7), transparent 72%),
    radial-gradient(70% 70% at 86% 86%, rgba(102, 42, 54, 0.72), transparent 74%),
    radial-gradient(55% 55% at 50% 50%, rgba(255, 181, 46, 0.24), transparent 68%),
    #0B0C10;
  display:flex; align-items:center; justify-content:center;
}
</style></head><body>
  <svg width="360" height="360" viewBox="0 0 100 100">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#FFE45C"/>
        <stop offset="0.52" stop-color="#FFB52E"/>
        <stop offset="1" stop-color="#FF8F1F"/>
      </linearGradient>
      <mask id="m">
        <rect width="100" height="100" fill="#fff"/>
        <path d="M43 39 L43 61 L62 50 Z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/>
      </mask>
    </defs>
    <path d="${STAR_PATH}" fill="url(#g)" mask="url(#m)"/>
  </svg>
</body></html>`;
renderHtmlToPng(iconHtml, 512, 512, path.join(UPLOADS_DIR, 'play-icon-512.png'));

// 2. 1024x500 Feature Graphic
const homeShot = fileUrl(path.join(RAW_DIR, 'home_clean.png'));
const detailsShot = fileUrl(path.join(RAW_DIR, 'details_clean.png'));
const pluginsShot = fileUrl(path.join(RAW_DIR, 'plugins_mgr.png'));
const settingsShot = fileUrl(path.join(RAW_DIR, 'settings_clean.png'));

const featureHtml = `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { margin:0; padding:0; box-sizing:border-box; }
body {
  width: 1024px; height: 500px; overflow: hidden;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: #fff;
  background:
    radial-gradient(62% 72% at 14% 16%, rgba(23, 52, 62, 0.85), transparent 70%),
    radial-gradient(62% 72% at 88% 88%, rgba(104, 42, 56, 0.82), transparent 68%),
    radial-gradient(45% 55% at 48% 50%, rgba(255, 181, 46, 0.16), transparent 65%),
    #0B0C10;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 56px; position: relative;
}
.left { width: 510px; z-index: 2; display: flex; flex-direction: column; gap: 16px; }
.brand-row { display: flex; align-items: center; gap: 16px; }
.logo-box {
  width: 68px; height: 68px; border-radius: 20px;
  background: linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.04));
  border: 1px solid rgba(255,255,255,0.2);
  box-shadow: 0 12px 28px rgba(255,181,46,0.18);
  display:flex; align-items:center; justify-content:center;
}
.title { font-size: 58px; font-weight: 900; letter-spacing: -0.04em; line-height: 1; }
.tagline { font-size: 23px; font-weight: 700; color: rgba(255,255,255,0.92); line-height: 1.3; letter-spacing: -0.015em; }
.sub { font-size: 15px; color: rgba(255,255,255,0.68); line-height: 1.45; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.chip {
  padding: 7px 13px; border-radius: 999px; font-size: 12px; font-weight: 700;
  background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14);
  color: #FFE45C;
}
.right { position: relative; width: 410px; height: 500px; }
.phone {
  position: absolute; width: 224px; height: 484px; border-radius: 28px; padding: 7px;
  background: linear-gradient(155deg, rgba(255,255,255,0.28), rgba(255,255,255,0.06));
  box-shadow: 0 30px 60px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.14);
}
.phone-inner { width: 100%; height: 100%; border-radius: 22px; overflow: hidden; background: #0B0C10; }
.phone-inner img { width: 100%; height: 100%; object-fit: cover; object-position: top center; }
.p1 { right: 168px; top: 52px; transform: rotate(-6deg); z-index: 2; }
.p2 { right: -6px; top: 82px; transform: rotate(5deg); z-index: 1; opacity: 0.96; }
</style></head><body>
  <div class="left">
    <div class="brand-row">
      <div class="logo-box">
        <svg width="46" height="46" viewBox="0 0 100 100">
          <defs>
            <linearGradient id="fg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#FFE45C"/><stop offset="0.55" stop-color="#FFB52E"/><stop offset="1" stop-color="#FF8F1F"/>
            </linearGradient>
            <mask id="fm"><rect width="100" height="100" fill="#fff"/><path d="M43 39 L43 61 L62 50 Z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/></mask>
          </defs>
          <path d="${STAR_PATH}" fill="url(#fg)" mask="url(#fm)"/>
        </svg>
      </div>
      <div class="title">Lumeo</div>
    </div>
    <div class="tagline">Smart Frosted-Glass Media Player &amp; Open Plugin Hub</div>
    <div class="sub">Play local videos, connect self-hosted media servers &amp; open catalogs, download offline, and stream in 35 languages.</div>
    <div class="chips">
      <span class="chip">Adaptive Player</span>
      <span class="chip">Open Plugins</span>
      <span class="chip">Offline Downloads</span>
      <span class="chip">35 Languages</span>
    </div>
  </div>
  <div class="right">
    <div class="phone p1"><div class="phone-inner"><img src="${homeShot}" /></div></div>
    <div class="phone p2"><div class="phone-inner"><img src="${detailsShot}" /></div></div>
  </div>
</body></html>`;
renderHtmlToPng(featureHtml, 1024, 500, path.join(UPLOADS_DIR, 'play-feature-1024x500.png'));

// 3. Play Store Vertical Phone Screenshots (1080x1920)
function renderStoreShot(filename, eyebrow, headline, subline, bodyInnerHtml, accentColor = '#FFB52E') {
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
* { margin:0; padding:0; box-sizing:border-box; }
body {
  width: 1080px; height: 1920px; overflow: hidden;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: #FFFFFF;
  background:
    radial-gradient(75% 45% at 20% 10%, rgba(25, 58, 70, 0.78), transparent 70%),
    radial-gradient(75% 48% at 88% 92%, rgba(102, 42, 56, 0.78), transparent 70%),
    radial-gradient(50% 35% at 50% 42%, rgba(255, 181, 46, 0.14), transparent 70%),
    #0B0C10;
  display: flex; flex-direction: column; align-items: center;
  padding: 72px 72px 24px;
}
.badge {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 24px; border-radius: 999px;
  background: rgba(255, 181, 46, 0.14);
  border: 1.5px solid rgba(255, 181, 46, 0.45);
  color: ${accentColor}; font-size: 20px; font-weight: 800;
  letter-spacing: 0.09em; text-transform: uppercase;
  margin-bottom: 20px;
}
h1 {
  font-size: 68px; font-weight: 900; letter-spacing: -0.035em; line-height: 1.08;
  text-align: center; margin-bottom: 18px; max-width: 900px;
}
.sub {
  font-size: 28px; line-height: 1.38; color: rgba(255,255,255,0.72);
  text-align: center; max-width: 860px; font-weight: 500;
  margin-bottom: 34px;
}
.device-stage {
  flex: 1; width: 100%; display: flex; justify-content: center; align-items: center;
}
.bezel {
  width: 650px; height: 1410px;
  border-radius: 50px; padding: 15px;
  background: linear-gradient(155deg, rgba(255,255,255,0.26), rgba(255,255,255,0.06) 45%, rgba(255,181,46,0.22));
  box-shadow: 0 24px 80px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.14);
}
.screen {
  width: 100%; height: 100%; border-radius: 36px; overflow: hidden; background: #0B0C10;
  display: flex; flex-direction: column;
}
.screen img.shot {
  width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
}
</style></head><body>
  <div class="badge">${eyebrow}</div>
  <h1>${headline}</h1>
  <div class="sub">${subline}</div>
  <div class="device-stage">
    <div class="bezel">
      <div class="screen">${bodyInnerHtml}</div>
    </div>
  </div>
</body></html>`;
  renderHtmlToPng(html, 1080, 1920, path.join(UPLOADS_DIR, filename));
}

renderStoreShot(
  'play-shot-1.png',
  'FROSTED GLASS DISCOVER',
  'Every Source.<br/>One Place to Watch.',
  'Organize open video catalogs, local device files, and smooth pill navigation.',
  `<img class="shot" src="${homeShot}" />`,
);

renderStoreShot(
  'play-shot-2.png',
  'MODULAR EXTENSIONS',
  'Connect Personal &amp;<br/>Open Plugins',
  'Supports NASA Archive, Internet Archive, Jellyfin, Plex, WebDAV &amp; custom plugins.',
  `<img class="shot" src="${pluginsShot}" />`,
);

renderStoreShot(
  'play-shot-3.png',
  'ADAPTIVE PLAYBACK',
  'Play, Download &amp;<br/>Cast Instantly',
  'Switch sources accurately, customize subtitles, save offline &amp; track progress.',
  `<img class="shot" src="${detailsShot}" />`,
);

renderStoreShot(
  'play-shot-4.png',
  'GLOBAL CUSTOMIZATION',
  '35 Languages &amp;<br/>Tailored Controls',
  'Full Dark &amp; Light frosted themes, smart player gestures &amp; privacy diagnostics toggle.',
  `<img class="shot" src="${settingsShot}" />`,
);

// Shot 5: Brand Splash + Core Highlights Bento inside genuine bezel
const splashScreenInner = `
<div style="width:100%;height:100%;background:radial-gradient(65% 45% at 15% 15%, rgba(23,48,58,0.85), transparent 70%), radial-gradient(60% 45% at 88% 85%, rgba(110,52,65,0.6), transparent 70%), #0B0C10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:48px;padding:60px 44px 140px;">
  <div style="position:relative;display:flex;align-items:center;justify-content:center;width:260px;height:260px;">
    <div style="position:absolute;width:440px;height:440px;border-radius:999px;background:radial-gradient(circle, rgba(255,181,46,0.34), rgba(255,181,46,0) 64%);"></div>
    <svg width="240" height="240" viewBox="0 0 100 100" style="position:relative;z-index:2;">
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#FFE45C"/><stop offset="0.55" stop-color="#FFB52E"/><stop offset="1" stop-color="#FF8F1F"/>
        </linearGradient>
        <mask id="sm"><rect width="100" height="100" fill="#fff"/><path d="M43 39 L43 61 L62 50 Z" fill="#000" stroke="#000" stroke-width="4" stroke-linejoin="round"/></mask>
      </defs>
      <path d="${STAR_PATH}" fill="url(#sg)" mask="url(#sm)"/>
    </svg>
    <svg width="42" height="42" viewBox="0 0 100 100" style="position:absolute;top:-10px;right:-14px;z-index:3;"><path d="${STAR_PATH}" fill="#FFD84D"/></svg>
    <svg width="28" height="28" viewBox="0 0 100 100" style="position:absolute;top:125px;left:-28px;z-index:3;"><path d="${STAR_PATH}" fill="#FFD84D"/></svg>
    <svg width="24" height="24" viewBox="0 0 100 100" style="position:absolute;bottom:-12px;right:12px;z-index:3;"><path d="${STAR_PATH}" fill="#FFD84D"/></svg>
  </div>
  <div style="font-size:82px;font-weight:900;letter-spacing:0.02em;color:#fff;z-index:2;">Lumeo</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;width:100%;margin-top:14px;">
    <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:26px;padding:22px;">
      <div style="color:#FFE45C;font-size:20px;font-weight:800;">Movie of the Day</div>
      <div style="color:rgba(255,255,255,0.72);font-size:17px;margin-top:6px;">Smart local picks tailored naturally to your mood</div>
    </div>
    <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:26px;padding:22px;">
      <div style="color:#FFE45C;font-size:20px;font-weight:800;">Offline Manager</div>
      <div style="color:rgba(255,255,255,0.72);font-size:17px;margin-top:6px;">Pause, resume &amp; watch downloads anywhere</div>
    </div>
    <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:26px;padding:22px;">
      <div style="color:#FFE45C;font-size:20px;font-weight:800;">WebRTC Casting</div>
      <div style="color:rgba(255,255,255,0.72);font-size:17px;margin-top:6px;">Beam videos to Google Cast or browser TV</div>
    </div>
    <div style="background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.14);border-radius:26px;padding:22px;">
      <div style="color:#FFE45C;font-size:20px;font-weight:800;">Family Profiles</div>
      <div style="color:rgba(255,255,255,0.72);font-size:17px;margin-top:6px;">Separate lists &amp; optional Kids PIN lock</div>
    </div>
  </div>
</div>`;

renderStoreShot(
  'play-shot-5.png',
  'CRAFTED FOR ANDROID & TV',
  'Fast, Private &amp;<br/>Smartly Curated',
  '60fps animations, Movie of the Day picks, TV casting &amp; multi-profile PIN lock.',
  splashScreenInner,
);

if (fs.existsSync(TMP_HTML)) fs.unlinkSync(TMP_HTML);
