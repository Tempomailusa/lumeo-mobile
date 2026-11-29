import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOTS_DIR = path.join(ROOT, 'docs', 'assets', 'raw');
const OUT_DIR = path.join(ROOT, 'docs', 'assets');
const TMP_HTML = path.join(ROOT, 'scripts', '_showcase_tmp.html');

fs.mkdirSync(OUT_DIR, {recursive: true});

function fileUrl(p) {
  return `file:///${p.replace(/\\/g, '/')}`;
}

function renderShowcase(filename, badge, title, subtitle, cards) {
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1560px;
    height: 920px;
    overflow: hidden;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    color: #FFFFFF;
    background:
      radial-gradient(65% 55% at 15% 10%, rgba(23, 48, 58, 0.72), transparent 70%),
      radial-gradient(60% 55% at 92% 92%, rgba(90, 42, 54, 0.75), transparent 68%),
      radial-gradient(45% 45% at 50% 45%, rgba(255, 181, 46, 0.14), transparent 70%),
      #0B0C10;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 38px 64px 40px;
  }
  .header { text-align: center; max-width: 1180px; margin-bottom: 18px; }
  .pill {
    display: inline-block;
    padding: 7px 16px;
    border-radius: 999px;
    background: rgba(255, 181, 46, 0.14);
    border: 1px solid rgba(255, 181, 46, 0.4);
    color: #FFE45C;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 12px;
  }
  h1 {
    font-size: 36px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.15;
    margin-bottom: 8px;
  }
  p {
    font-size: 17px;
    color: rgba(255, 255, 255, 0.68);
    font-weight: 500;
  }
  .row {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 44px;
    width: 100%;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }
  .card.featured { transform: translateY(-10px); }
  .phone {
    width: 280px;
    height: 604px;
    border-radius: 30px;
    padding: 8px;
    background: linear-gradient(155deg, rgba(255,255,255,0.22), rgba(255,255,255,0.05) 40%, rgba(255,181,46,0.18));
    box-shadow:
      0 34px 70px -18px rgba(0, 0, 0, 0.85),
      0 0 0 1px rgba(255, 255, 255, 0.12);
    position: relative;
  }
  .phone-inner {
    width: 100%;
    height: 100%;
    border-radius: 22px;
    overflow: hidden;
    background: #0B0C10;
  }
  .phone-inner img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }
  .caption {
    font-size: 15px;
    font-weight: 700;
    color: rgba(255, 255, 255, 0.88);
    letter-spacing: -0.01em;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="pill">${badge}</div>
    <h1>${title}</h1>
    <p>${subtitle}</p>
  </div>
  <div class="row">
    ${cards
      .map(
        (c, i) => `
      <div class="card${i === 1 ? ' featured' : ''}">
        <div class="phone">
          <div class="phone-inner">
            <img src="${fileUrl(path.join(SHOTS_DIR, c.file))}" alt="${c.label}" />
          </div>
        </div>
        <div class="caption">${c.label}</div>
      </div>`,
      )
      .join('')}
  </div>
</body>
</html>`;
  fs.writeFileSync(TMP_HTML, html, 'utf8');
  const outPng = path.join(OUT_DIR, filename);
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--window-size=1560,920',
      `--screenshot=${outPng}`,
      fileUrl(TMP_HTML),
    ],
    {stdio: 'pipe'},
  );
  console.log('Rendered', outPng);
}

renderShowcase(
  'showcase-hero.png',
  'Lumeo v1.0.1 Mobile',
  'Discover, Search & Stream in Frosted Glass',
  'Sandboxed community extensions, Top 10 curation, episode search & smart metadata',
  [
    {file: 'search.png', label: 'Unified Multi-Source Search'},
    {file: 'home.png', label: 'Discover & Floating Pill Bar'},
    {file: 'details.png', label: 'Episode Cards & Quick Actions'},
  ],
);

renderShowcase(
  'showcase-experience.png',
  'Crafted Interactions',
  'Animated Launch, 35 Languages & Smart Downloads',
  'Staggered amber star splash, pre-bundled 35-language UI, byte-range pause/resume & About hub',
  [
    {file: 'splash.png', label: 'Animated Launch Screen'},
    {file: 'settings.png', label: 'Settings, Network & 35 Languages'},
    {file: 'about.png', label: 'About, Updates & UPI Support'},
  ],
);

if (fs.existsSync(TMP_HTML)) fs.unlinkSync(TMP_HTML);
