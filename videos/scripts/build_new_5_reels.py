import json
import shutil
import subprocess
from pathlib import Path

AUDIO_ROOT = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\_shared_audio")
CLIPS_ROOT = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\_shared_clips\ready")
IMG_SRC = Path(r"C:\Users\91958\Downloads\seo-youtube-studio\public\lumeo\images")
VIDEO_ROOT = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos")
RENDER_OUT = Path(r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets")
RENDER_OUT.mkdir(parents=True, exist_ok=True)

FONT_FILES = {
    "PlusJakarta800.woff2": Path(r"C:\Users\91958\Downloads\seo-youtube-studio\node_modules\@fontsource\plus-jakarta-sans\files\plus-jakarta-sans-latin-800-normal.woff2"),
    "InstrumentItalic.woff2": Path(r"C:\Users\91958\Downloads\seo-youtube-studio\node_modules\@fontsource\instrument-serif\files\instrument-serif-latin-400-italic.woff2"),
    "RobotoBlack.ttf": VIDEO_ROOT / "lumeo-reel" / "assets" / "fonts" / "Roboto-Black.ttf",
}

ALL_IMAGES = [
    "home_clean.png",
    "phone_discover.png",
    "phone_search.png",
    "phone_episodes.png",
    "downloads_tab.png",
    "prov_list.png",
    "play-icon-512.png",
]


def setup_project(dir_name: str, manifest_id: str, clip_files: list[str]):
    proj = VIDEO_ROOT / dir_name
    for sub in ("assets/fonts", "assets/images", "assets/clips", "assets/audio"):
        (proj / sub).mkdir(parents=True, exist_ok=True)

    for dest_name, src in FONT_FILES.items():
        if src.exists():
            shutil.copy2(src, proj / "assets/fonts" / dest_name)

    for img in ALL_IMAGES:
        s = IMG_SRC / img
        if s.exists():
            shutil.copy2(s, proj / "assets/images" / img)

    for cf in clip_files:
        shutil.copy2(CLIPS_ROOT / cf, proj / "assets/clips" / cf)

    shutil.copy2(AUDIO_ROOT / f"{manifest_id}_master.wav", proj / "assets/audio/master.wav")
    manifest = json.loads((AUDIO_ROOT / f"{manifest_id}_manifest.json").read_text(encoding="utf-8"))

    (proj / "hyperframes.json").write_text(json.dumps({
        "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
        "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
        "media": {"autoProxy": True},
        "authoringSkill": "product-launch-video",
    }, indent=2), encoding="utf-8")
    (proj / "package.json").write_text(json.dumps({
        "name": dir_name, "version": "1.0.0", "private": True
    }, indent=2), encoding="utf-8")
    return proj, manifest


COMMON_FONTS_CSS = """
@font-face {
  font-family: 'Jakarta';
  src: url('assets/fonts/PlusJakarta800.woff2') format('woff2');
  font-weight: 800;
  font-style: normal;
}
@font-face {
  font-family: 'InstrumentSerif';
  src: url('assets/fonts/InstrumentItalic.woff2') format('woff2');
  font-weight: 400;
  font-style: italic;
}
@font-face {
  font-family: 'RobotoBlack';
  src: url('assets/fonts/RobotoBlack.ttf') format('truetype');
  font-weight: 900;
  font-style: normal;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; font-family: 'Jakarta', 'RobotoBlack', sans-serif; }
#root { position: relative; width: 100%; height: 100%; overflow: hidden; perspective: 1400px; }
"""

CAPTIONS_SCRIPT = """
function buildKineticCaptions(tl, words, highlightBg, highlightFg, idleBg, idleFg, zoneId) {
  const subZone = document.getElementById(zoneId || "sub-zone");
  for (let i = 0; i < words.length; i += 3) {
    const chunk = words.slice(i, i + 3);
    const s0 = chunk[0].s;
    const e0 = chunk[chunk.length - 1].e + 0.14;
    const row = document.createElement("div");
    row.className = "sub-row";
    const wels = chunk.map((w) => {
      const sp = document.createElement("span");
      sp.className = "sub-w";
      sp.textContent = w.w;
      sp.style.backgroundColor = idleBg;
      sp.style.color = idleFg;
      row.appendChild(sp);
      return { el: sp, s: w.s, e: w.e };
    });
    subZone.appendChild(row);
    tl.fromTo(row, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.08 }, s0);
    tl.to(row, { opacity: 0, duration: 0.08 }, Math.max(s0 + 0.12, e0));
    wels.forEach((wo) => {
      tl.to(wo.el, { backgroundColor: highlightBg, color: highlightFg, scale: 1.07, duration: 0.05 }, wo.s);
      tl.to(wo.el, { backgroundColor: idleBg, color: idleFg, scale: 1.0, duration: 0.05 }, wo.e);
    });
  }
}
"""


def build_reel_1():
    proj, m = setup_project("lumeo-new-01-scam-shatter", "new01_scam_shatter", ["panchayat_s5_land.mp4"])
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>lumeo-new-01-scam-shatter</title>
  <style>
    {COMMON_FONTS_CSS}
    body, #root {{ background: #070B0A; color: #FFFFFF; }}
    #scam-stage {{
      position: absolute; inset: 0; z-index: 15;
      background: radial-gradient(circle at 50% 35%, #2D0B12 0%, #090608 70%);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
      padding: 160px 80px 360px 80px;
    }}
    .tg-card {{
      width: 820px; border-radius: 26px; background: rgba(25, 16, 20, 0.94);
      border: 2px solid rgba(244, 63, 94, 0.55); padding: 26px 30px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.65);
    }}
    .tg-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }}
    .tg-name {{ font-size: 28px; color: #FDA4AF; letter-spacing: -0.02em; }}
    .err-pill {{ background: #E11D48; color: #FFF; font-size: 20px; padding: 8px 18px; border-radius: 999px; }}
    .tg-link {{ font-size: 26px; color: rgba(255,255,255,0.72); }}
    .popup-alert {{
      width: 780px; padding: 28px 32px; border-radius: 24px;
      background: #BE123C; border: 3px solid #FDA4AF;
      text-align: center; font-size: 38px; color: #FFFFFF; letter-spacing: -0.02em;
      box-shadow: 0 28px 70px rgba(225, 29, 72, 0.55);
    }}

    /* Glass Shatter Shards overlay - hidden until fracture beat at 4.60s so Beat 1 is 100% visible! */
    .shard {{ position: absolute; inset: 0; background: linear-gradient(135deg, rgba(244,63,94,0.42), rgba(20,5,9,0.92)); border: 2px solid rgba(255,255,255,0.45); z-index: 26; pointer-events: none; opacity: 0; }}
    #s1 {{ clip-path: polygon(0 0, 58% 0, 38% 52%, 0 42%); }}
    #s2 {{ clip-path: polygon(58% 0, 100% 0, 100% 48%, 38% 52%); }}
    #s3 {{ clip-path: polygon(0 42%, 38% 52%, 52% 100%, 0 100%); }}
    #s4 {{ clip-path: polygon(38% 52%, 100% 48%, 100% 100%, 52% 100%); }}

    #real-stage {{
      position: absolute; inset: 0; z-index: 10;
      background: radial-gradient(circle at 50% 28%, #06382B 0%, #050809 68%);
      display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      padding: 150px 70px 360px 70px; gap: 26px;
    }}
    .live-badge {{
      display: inline-flex; align-items: center; gap: 12px;
      padding: 12px 26px; border-radius: 999px;
      background: rgba(16, 185, 129, 0.16); border: 1.5px solid #34D399;
      color: #6EE7B7; font-size: 24px; letter-spacing: 0.06em;
    }}
    .vid-frame {{
      width: 890px; height: 500px; border-radius: 28px; overflow: hidden;
      border: 2px solid rgba(52, 211, 153, 0.45);
      box-shadow: 0 32px 80px rgba(0, 0, 0, 0.72), 0 0 60px rgba(16, 185, 129, 0.18);
      position: relative; background: #000;
    }}
    .vid-frame video {{ width: 100%; height: 100%; object-fit: cover; }}
    .vid-tag {{
      position: absolute; top: 18px; left: 18px;
      background: rgba(5, 10, 8, 0.78); border: 1px solid rgba(255,255,255,0.2);
      padding: 8px 18px; border-radius: 12px; font-size: 22px; color: #34D399;
    }}
    .ui-pair {{
      display: flex; gap: 28px; align-items: center; justify-content: center; margin-top: 6px;
    }}
    .mini-phone {{
      width: 300px; height: 610px; border-radius: 38px; overflow: hidden;
      border: 3px solid rgba(255,255,255,0.22); background: #0B0C10;
      box-shadow: 0 34px 70px rgba(0,0,0,0.8);
    }}
    .mini-phone img {{ width: 100%; height: 100%; object-fit: cover; }}

    #cta-stage {{
      position: absolute; inset: 0; z-index: 30;
      background: radial-gradient(circle at 50% 45%, rgba(6, 48, 36, 0.96) 0%, #050809 82%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 160px 90px 380px 90px; gap: 28px; opacity: 0;
    }}
    .dm-toast {{
      width: 790px; padding: 24px 30px; border-radius: 26px;
      background: rgba(255, 255, 255, 0.08); border: 1.5px solid rgba(255,255,255,0.2);
      display: flex; align-items: center; gap: 20px;
    }}
    .dm-toast img {{ width: 76px; height: 76px; border-radius: 20px; }}
    .cta-big {{
      font-size: 86px; text-align: center; line-height: 1.02; letter-spacing: -0.03em;
    }}
    .cta-serif {{
      font-family: 'InstrumentSerif', serif; font-style: italic; font-weight: 400;
      font-size: 98px; color: #34D399; display: block;
    }}
    .cta-btn {{
      padding: 22px 54px; border-radius: 999px; background: #34D399; color: #052016;
      font-size: 38px; letter-spacing: 0.03em; box-shadow: 0 18px 50px rgba(52, 211, 153, 0.45);
    }}

    .sub-zone {{
      position: absolute; bottom: 250px; left: 70px; right: 115px; height: 110px;
      display: flex; justify-content: center; align-items: center; z-index: 90; pointer-events: none;
    }}
    .sub-row {{ position: absolute; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; opacity: 0; }}
    .sub-w {{ font-size: 42px; padding: 5px 14px; border-radius: 12px; }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <!-- Stage 2 Live App & Panchayat Trailer -->
    <div id="real-stage">
      <div class="live-badge" id="r1-badge">PANCHAYAT S5 · ZERO ADS HD</div>
      <div class="vid-frame" id="r1-vid-card">
        <video id="bg-video" src="assets/clips/panchayat_s5_land.mp4" data-start="0" data-duration="{dur}" muted playsinline></video>
        <div class="vid-tag">PLAYING ON LUMEO · 1080P</div>
      </div>
      <div class="ui-pair">
        <div class="mini-phone" id="r1-p1"><img src="assets/images/phone_search.png" alt="Search" /></div>
        <div class="mini-phone" id="r1-p2"><img src="assets/images/phone_episodes.png" alt="Episodes" /></div>
      </div>
    </div>

    <!-- Stage 1 Telegram Fake Link Scam -->
    <div id="scam-stage">
      <div class="tg-card" id="tg1">
        <div class="tg-top"><span class="tg-name">@Panchayat_S5_Leak_Free</span><span class="err-pill">EXPIRED</span></div>
        <div class="tg-link">bit.ly/watch-ep1-popup-ad-404</div>
      </div>
      <div class="tg-card" id="tg2">
        <div class="tg-top"><span class="tg-name">@Serial_Hub_Mirror9</span><span class="err-pill">AD SPAM</span></div>
        <div class="tg-link">Redirecting to 12 unknown tabs...</div>
      </div>
      <div class="popup-alert" id="tg-alert">FAKE LINKS BAND KARO!</div>
    </div>

    <!-- Glass Shatter Wipe -->
    <div class="shard" id="s1"></div>
    <div class="shard" id="s2"></div>
    <div class="shard" id="s3"></div>
    <div class="shard" id="s4"></div>

    <!-- Stage 3 CTA -->
    <div id="cta-stage">
      <div class="dm-toast" id="r1-dm">
        <img src="assets/images/play-icon-512.png" alt="Lumeo" />
        <div>
          <div style="font-size:28px;color:#34D399;">Lumeo Official</div>
          <div style="font-size:24px;color:rgba(255,255,255,0.82);margin-top:4px;">Direct APK Link Sent in DM</div>
        </div>
      </div>
      <div class="cta-big" id="r1-cta-t">NO FAKE LINKS<span class="cta-serif">Comment "LINK"</span></div>
      <div class="cta-btn" id="r1-cta-b">DM MEIN ABHI AAYEGA</div>
    </div>

    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    {CAPTIONS_SCRIPT}
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});

      // Beat 1: Scam cards shaking
      tl.fromTo("#tg1", {{ y: -40, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.35, ease: "back.out(1.4)" }}, 0.15);
      tl.fromTo("#tg2", {{ y: 40, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.35, ease: "back.out(1.4)" }}, 1.15);
      tl.fromTo("#tg-alert", {{ scale: 0.75, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.3, ease: "back.out(1.7)" }}, 2.15);
      tl.to("#tg-alert", {{ x: -12, duration: 0.06, repeat: 9, yoyo: true }}, 2.55);

      // Beat 2 Trigger: Flash crack shards then shatter offscreen revealing real app
      tl.set(["#s1", "#s2", "#s3", "#s4"], {{ opacity: 0.96 }}, 4.60);
      tl.set("#scam-stage", {{ opacity: 0 }}, 4.68);
      tl.to("#s1", {{ x: -720, y: -620, rotation: -24, opacity: 0, duration: 0.52, ease: "power3.out" }}, 4.68);
      tl.to("#s2", {{ x: 740, y: -560, rotation: 26, opacity: 0, duration: 0.52, ease: "power3.out" }}, 4.68);
      tl.to("#s3", {{ x: -680, y: 680, rotation: -22, opacity: 0, duration: 0.52, ease: "power3.out" }}, 4.68);
      tl.to("#s4", {{ x: 720, y: 640, rotation: 20, opacity: 0, duration: 0.52, ease: "power3.out" }}, 4.68);

      tl.fromTo("#r1-badge", {{ y: -20, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.35 }}, 4.82);
      tl.fromTo("#r1-vid-card", {{ scale: 0.88, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.3)" }}, 4.88);
      tl.fromTo("#r1-p1", {{ y: 90, rotationZ: -5, opacity: 0 }}, {{ y: 0, rotationZ: -3, opacity: 1, duration: 0.45, ease: "back.out(1.4)" }}, 5.15);
      tl.fromTo("#r1-p2", {{ y: 90, rotationZ: 5, opacity: 0 }}, {{ y: 0, rotationZ: 3, opacity: 1, duration: 0.45, ease: "back.out(1.4)" }}, 5.32);

      // Beat 3 Finale DM CTA
      tl.fromTo("#cta-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, immediateRender: false }}, 13.35);
      tl.fromTo("#r1-dm", {{ y: -50, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.5)", immediateRender: false }}, 13.45);
      tl.fromTo("#r1-cta-t", {{ scale: 0.86, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.40, ease: "back.out(1.4)", immediateRender: false }}, 13.68);
      tl.fromTo("#r1-cta-b", {{ y: 24, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.36, ease: "back.out(1.6)", immediateRender: false }}, 14.0);

      buildKineticCaptions(tl, WORDS, "#34D399", "#052016", "rgba(0,0,0,0.68)", "#FFFFFF");

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    return proj, RENDER_OUT / "Lumeo-New-Reel-01-ScamShatter-PanchayatS5.mp4"


def build_reel_2():
    proj, m = setup_project("lumeo-new-02-bill-shredder", "new02_bill_shredder", ["drishyam_3_land.mp4"])
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>lumeo-new-02-bill-shredder</title>
  <style>
    {COMMON_FONTS_CSS}
    body, #root {{ background: #F5F3EE; color: #16161C; }}
    .paper-grid {{
      position: absolute; inset: 0; z-index: 1; pointer-events: none;
      background-image: linear-gradient(rgba(22,22,28,0.045) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(22,22,28,0.045) 1px, transparent 1px);
      background-size: 48px 48px;
    }}
    #b1-bill {{
      position: absolute; inset: 0; z-index: 10;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 150px 80px 360px 80px; gap: 22px;
    }}
    .receipt-card {{
      width: 820px; background: #FFFFFF; border-radius: 30px; padding: 36px 40px;
      border: 2px solid rgba(22,22,28,0.10); box-shadow: 0 32px 80px rgba(22,22,28,0.12);
      position: relative;
    }}
    .r-head {{ font-size: 24px; color: #71717A; letter-spacing: 0.08em; margin-bottom: 20px; }}
    .r-row {{
      display: flex; justify-content: space-between; align-items: center;
      padding: 16px 0; border-bottom: 1.5px dashed rgba(22,22,28,0.14);
      font-size: 32px; color: #18181B;
    }}
    .r-total {{
      display: flex; justify-content: space-between; align-items: center;
      padding-top: 22px; font-size: 42px; color: #DC2626;
    }}
    .void-stamp {{
      position: absolute; top: 150px; right: 40px;
      padding: 16px 44px; border: 7px solid #DC2626; border-radius: 18px;
      color: #DC2626; font-size: 58px; letter-spacing: 0.08em;
      background: rgba(255,255,255,0.92); opacity: 0;
    }}

    #b2-lumeo {{
      position: absolute; inset: 0; z-index: 20; opacity: 0;
      background: #F5F3EE;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 150px 70px 350px 70px; gap: 24px;
    }}
    .drishyam-card {{
      width: 890px; height: 500px; border-radius: 28px; overflow: hidden;
      border: 3px solid #16161C; background: #0B0C10;
      box-shadow: 0 28px 70px rgba(22,22,28,0.22); position: relative;
    }}
    .drishyam-card video {{ width: 100%; height: 100%; object-fit: cover; }}
    .price-flip {{
      display: flex; align-items: center; gap: 20px;
      background: #16161C; color: #FFFFFF; padding: 18px 34px; border-radius: 22px;
    }}
    .desk-row {{ display: flex; gap: 24px; align-items: center; justify-content: center; }}
    .desk-phone {{
      width: 280px; height: 550px; border-radius: 34px; overflow: hidden;
      border: 4px solid #16161C; box-shadow: 0 26px 60px rgba(22,22,28,0.20);
    }}
    .desk-phone img {{ width: 100%; height: 100%; object-fit: cover; }}

    #b3-light-cta {{
      position: absolute; inset: 0; z-index: 30; opacity: 0;
      background: #F5F3EE;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 160px 80px 360px 80px; gap: 26px; text-align: center;
    }}
    .app-icon-box {{
      width: 140px; height: 140px; border-radius: 34px; overflow: hidden;
      box-shadow: 0 24px 55px rgba(22,22,28,0.18);
    }}
    .app-icon-box img {{ width: 100%; height: 100%; }}
    .light-h1 {{ font-size: 84px; line-height: 1.02; letter-spacing: -0.03em; color: #16161C; }}
    .light-serif {{ font-family: 'InstrumentSerif', serif; font-style: italic; font-weight: 400; font-size: 98px; color: #D97706; display: block; }}
    .light-btn {{ padding: 22px 54px; border-radius: 999px; background: #16161C; color: #FFFFFF; font-size: 36px; }}

    .sub-zone {{
      position: absolute; bottom: 245px; left: 70px; right: 115px; height: 110px;
      display: flex; justify-content: center; align-items: center; z-index: 90; pointer-events: none;
    }}
    .sub-row {{ position: absolute; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; opacity: 0; }}
    .sub-w {{ font-size: 42px; padding: 5px 14px; border-radius: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.12); }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <div class="paper-grid"></div>

    <div id="b1-bill">
      <div style="font-size:32px;color:#52525B;letter-spacing:0.04em;">MONTHLY OTT RECEIPT</div>
      <div class="receipt-card" id="rcard">
        <div class="r-head">AUTO-DEBIT SUMMARY</div>
        <div class="r-row" id="rr1"><span>Netflix 4K</span><span>₹649/mo</span></div>
        <div class="r-row" id="rr2"><span>Prime Video</span><span>₹299/mo</span></div>
        <div class="r-row" id="rr3"><span>JioHotstar</span><span>₹499/mo</span></div>
        <div class="r-row" id="rr4"><span>SonyLIV + Zee5</span><span>₹953/mo</span></div>
        <div class="r-total" id="rrt"><span>ANNUAL LOSS</span><span>₹28,800/YR</span></div>
        <div class="void-stamp" id="vstamp">VOID · ₹0</div>
      </div>
    </div>

    <div id="b2-lumeo">
      <div class="price-flip" id="pflip">
        <span style="font-size:28px;color:#A1A1AA;text-decoration:line-through;">₹28,800</span>
        <span style="font-size:34px;color:#FBBF24;">-> ₹0 ON LUMEO</span>
      </div>
      <div class="drishyam-card" id="dcard">
        <video id="bg-video" src="assets/clips/drishyam_3_land.mp4" data-start="0" data-duration="{dur}" muted playsinline></video>
      </div>
      <div class="desk-row">
        <div class="desk-phone" id="dp1"><img src="assets/images/prov_list.png" alt="42+ Sources" /></div>
        <div class="desk-phone" id="dp2"><img src="assets/images/home_clean.png" alt="Lumeo Home" /></div>
      </div>
    </div>

    <div id="b3-light-cta">
      <div class="app-icon-box" id="licon"><img src="assets/images/play-icon-512.png" alt="Lumeo" /></div>
      <div class="light-h1" id="lcta-t">42+ SOURCES<span class="light-serif">Comment "LUMEO"</span></div>
      <div class="light-btn" id="lcta-b">DIRECT APK LINK IN DM</div>
    </div>

    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    {CAPTIONS_SCRIPT}
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});

      tl.fromTo("#rcard", {{ y: 80, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.4, ease: "power3.out" }}, 0.1);
      tl.fromTo("#rr1", {{ x: -25, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.2 }}, 0.45);
      tl.fromTo("#rr2", {{ x: -25, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.2 }}, 0.85);
      tl.fromTo("#rr3", {{ x: -25, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.2 }}, 1.25);
      tl.fromTo("#rr4", {{ x: -25, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.2 }}, 1.65);
      tl.fromTo("#rrt", {{ scale: 0.9, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.25 }}, 2.25);

      // Stamp VOID slam
      tl.fromTo("#vstamp", {{ scale: 2.2, rotation: -18, opacity: 0 }}, {{ scale: 1, rotation: -11, opacity: 1, duration: 0.24, ease: "back.out(2)" }}, 4.85);
      tl.to("#b1-bill", {{ y: -90, opacity: 0, duration: 0.28, ease: "power2.in" }}, 5.35);

      // Reveal Drishyam 3 + Lumeo sources
      tl.fromTo("#b2-lumeo", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.22, immediateRender: false }}, 5.45);
      tl.fromTo("#pflip", {{ scale: 0.85, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.35, ease: "back.out(1.4)", immediateRender: false }}, 5.5);
      tl.fromTo("#dcard", {{ y: 40, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.42, ease: "power3.out", immediateRender: false }}, 5.62);
      tl.fromTo("#dp1", {{ y: 60, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.3)", immediateRender: false }}, 5.90);
      tl.fromTo("#dp2", {{ y: 60, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.3)", immediateRender: false }}, 6.08);
      tl.to("#b2-lumeo", {{ opacity: 0, duration: 0.22 }}, 12.45);

      // Light finale
      tl.fromTo("#b3-light-cta", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, immediateRender: false }}, 12.55);
      tl.fromTo("#licon", {{ scale: 0.7, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.38, ease: "back.out(1.6)", immediateRender: false }}, 12.62);
      tl.fromTo("#lcta-t", {{ y: 24, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.38, immediateRender: false }}, 12.80);
      tl.fromTo("#lcta-b", {{ y: 20, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.5)", immediateRender: false }}, 13.05);

      buildKineticCaptions(tl, WORDS, "#16161C", "#FBBF24", "rgba(255,255,255,0.92)", "#16161C");

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    return proj, RENDER_OUT / "Lumeo-New-Reel-02-BillShredder-Drishyam3.mp4"


def build_reel_3():
    proj, m = setup_project("lumeo-new-03-3sec-speedrun", "new03_3sec_speedrun", ["avengers_doomsday_port.mp4"])
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>lumeo-new-03-3sec-speedrun</title>
  <style>
    {COMMON_FONTS_CSS}
    body, #root {{ background: #06090F; color: #FFFFFF; }}
    .tech-grid {{
      position: absolute; inset: 0; z-index: 2; pointer-events: none;
      background-image: linear-gradient(rgba(34,211,238,0.06) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(34,211,238,0.06) 1px, transparent 1px);
      background-size: 64px 64px;
    }}
    #bg-stage {{ position: absolute; inset: 0; z-index: 1; opacity: 0.25; }}
    #bg-stage video {{ width: 100%; height: 100%; object-fit: cover; }}

    .timer-pill {{
      position: absolute; top: 155px; left: 76px; z-index: 50;
      display: flex; align-items: center; gap: 14px;
      padding: 14px 28px; border-radius: 999px;
      background: rgba(6, 12, 22, 0.88); border: 2px solid #22D3EE;
      font-size: 36px; color: #22D3EE; box-shadow: 0 14px 40px rgba(34,211,238,0.25);
    }}
    .speed-dot {{ width: 16px; height: 16px; border-radius: 999px; background: #22D3EE; }}

    #step-stage {{
      position: absolute; inset: 0; z-index: 18;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 230px 70px 350px 70px; gap: 22px;
    }}
    .type-pill {{
      width: 780px; padding: 18px 28px; border-radius: 22px;
      background: rgba(15, 23, 42, 0.92); border: 2px solid rgba(34,211,238,0.5);
      font-size: 32px; color: #E2E8F0; display: flex; justify-content: space-between;
    }}
    .speed-phone {{
      width: 470px; height: 950px; border-radius: 48px; overflow: hidden;
      border: 4px solid rgba(34, 211, 238, 0.42); background: #0B0C10;
      box-shadow: 0 40px 90px rgba(0,0,0,0.85); position: relative;
    }}
    .speed-phone img {{ position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }}

    .hud-tag {{
      position: absolute; top: 162px; right: 90px; z-index: 45;
      padding: 12px 24px; border-radius: 14px;
      background: rgba(6, 12, 22, 0.82); border: 1.5px solid #34D399;
      color: #34D399; font-size: 24px; opacity: 0;
    }}
    #cta-overlay {{
      position: absolute; inset: 0; z-index: 40; opacity: 0;
      background: radial-gradient(circle at 50% 45%, rgba(6,12,24,0.72), rgba(5,7,12,0.94));
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 180px 80px 360px 80px; gap: 24px; text-align: center;
    }}
    .c3-title {{ font-size: 86px; line-height: 1.02; letter-spacing: -0.03em; }}
    .c3-serif {{ font-family: 'InstrumentSerif', serif; font-style: italic; font-weight: 400; font-size: 98px; color: #22D3EE; display: block; }}
    .c3-btn {{ padding: 22px 54px; border-radius: 999px; background: #22D3EE; color: #05131B; font-size: 36px; }}

    .sub-zone {{
      position: absolute; bottom: 250px; left: 70px; right: 115px; height: 110px;
      display: flex; justify-content: center; align-items: center; z-index: 90; pointer-events: none;
    }}
    .sub-row {{ position: absolute; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; opacity: 0; }}
    .sub-w {{ font-size: 42px; padding: 5px 14px; border-radius: 12px; }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <div id="bg-stage">
      <video id="bg-video" src="assets/clips/avengers_doomsday_port.mp4" data-start="0" data-duration="{dur}" muted playsinline></video>
    </div>
    <div class="tech-grid"></div>

    <div class="timer-pill" id="tpill">
      <div class="speed-dot"></div>
      <span id="tnum">00.00s</span>
    </div>
    <div class="hud-tag" id="hudtag">ANTI-DPI ON · 0ms BUFFER</div>

    <div id="step-stage">
      <div class="type-pill" id="tpill-bar">
        <span>Avengers Doomsday 4K</span>
        <span style="color:#22D3EE;">SEARCH</span>
      </div>
      <div class="speed-phone" id="sphone">
        <img src="assets/images/phone_search.png" id="sp1" alt="Search" />
        <img src="assets/images/phone_episodes.png" id="sp2" style="opacity:0;" alt="Detail" />
        <img src="assets/images/downloads_tab.png" id="sp3" style="opacity:0;" alt="Offline" />
      </div>
    </div>

    <div id="cta-overlay">
      <div class="c3-title" id="c3t">ZERO BUFFER<span class="c3-serif">Comment "APP"</span></div>
      <div class="c3-btn" id="c3b">4K + OFFLINE READY</div>
    </div>

    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    {CAPTIONS_SCRIPT}
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});
      const tEl = document.getElementById("tnum");
      const counter = {{ val: 0 }};

      // Stopwatch counts 0.00s -> 2.84s deterministically then freezes green!
      tl.to(counter, {{
        val: 2.84, duration: 2.84, ease: "none",
        onUpdate: () => {{ tEl.textContent = "0" + counter.val.toFixed(2) + "s"; }}
      }}, 0.4);
      tl.to("#tpill", {{ borderColor: "#34D399", color: "#34D399", duration: 0.2 }}, 3.24);

      tl.fromTo("#sphone", {{ scale: 0.85, y: 80, opacity: 0 }}, {{ scale: 1, y: 0, opacity: 1, duration: 0.45, ease: "back.out(1.4)" }}, 0.15);
      tl.to("#sp2", {{ opacity: 1, duration: 0.25 }}, 2.95);
      tl.to("#sp3", {{ opacity: 1, duration: 0.25 }}, 5.20);

      // Beat 2: Macro Zoom push into FULL-SCREEN Avengers Doomsday trailer!
      tl.to("#step-stage", {{ scale: 1.85, opacity: 0, duration: 0.45, ease: "power3.in" }}, 6.95);
      tl.to("#bg-stage", {{ opacity: 1, scale: 1.06, duration: 0.45, ease: "power2.out" }}, 7.05);
      tl.fromTo("#hudtag", {{ y: -20, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.35, immediateRender: false }}, 7.30);

      // Beat 3 CTA
      tl.fromTo("#cta-overlay", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.28, immediateRender: false }}, 12.1);
      tl.fromTo("#c3t", {{ scale: 0.88, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.38, ease: "back.out(1.5)", immediateRender: false }}, 12.22);
      tl.fromTo("#c3b", {{ y: 24, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.36, ease: "back.out(1.6)", immediateRender: false }}, 12.48);

      buildKineticCaptions(tl, WORDS, "#22D3EE", "#05131B", "rgba(6,12,22,0.78)", "#FFFFFF");

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    return proj, RENDER_OUT / "Lumeo-New-Reel-03-3SecSpeedrun-AvengersDoomsday.mp4"


def build_reel_4():
    proj, m = setup_project("lumeo-new-04-tv-cast-cinema", "new04_tv_cast_cinema", ["mirzapur_movie_land.mp4"])
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>lumeo-new-04-tv-cast-cinema</title>
  <style>
    {COMMON_FONTS_CSS}
    body, #root {{ background: radial-gradient(circle at 50% 35%, #241908 0%, #070608 75%); color: #FFFFFF; }}
    #tkt-stage {{
      position: absolute; inset: 0; z-index: 25;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 180px 80px 360px 80px; gap: 24px;
    }}
    .ticket-box {{
      width: 780px; padding: 38px 42px; border-radius: 28px;
      background: linear-gradient(135deg, #272016, #14110D);
      border: 2.5px dashed #F59E0B; text-align: center;
      box-shadow: 0 32px 80px rgba(0,0,0,0.75);
    }}
    .tkt-price {{ font-size: 92px; color: #FBBF24; letter-spacing: -0.03em; }}
    .tkt-sub {{ font-size: 32px; color: rgba(255,255,255,0.75); margin-top: 8px; }}

    #tv-stage {{
      position: absolute; inset: 0; z-index: 15; opacity: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      padding: 175px 60px 350px 60px; gap: 28px;
    }}
    .tv-glow {{
      position: absolute; top: 200px; left: 80px; right: 80px; height: 520px;
      background: radial-gradient(circle, rgba(245,158,11,0.34), transparent 70%);
      z-index: 1; pointer-events: none;
    }}
    .tv-bezel {{
      width: 930px; height: 524px; border-radius: 26px; overflow: hidden;
      border: 6px solid #27272A; background: #000; position: relative; z-index: 5;
      box-shadow: 0 40px 100px rgba(0,0,0,0.85), 0 0 80px rgba(245,158,11,0.22);
    }}
    .tv-bezel video {{ width: 100%; height: 100%; object-fit: cover; }}
    .tv-chip {{
      position: absolute; top: 18px; right: 20px; padding: 8px 18px; border-radius: 10px;
      background: rgba(0,0,0,0.75); border: 1px solid #FBBF24; color: #FBBF24; font-size: 21px;
    }}
    .bottom-cast-row {{
      display: flex; align-items: center; justify-content: center; gap: 36px; z-index: 6; margin-top: 10px;
    }}
    .ctrl-phone {{
      width: 280px; height: 560px; border-radius: 36px; overflow: hidden;
      border: 3px solid rgba(251,191,36,0.5); box-shadow: 0 30px 70px rgba(0,0,0,0.8);
    }}
    .ctrl-phone img {{ width: 100%; height: 100%; object-fit: cover; }}
    .cast-specs {{
      width: 440px; padding: 28px; border-radius: 26px;
      background: rgba(255,255,255,0.06); border: 1.5px solid rgba(251,191,36,0.35);
      display: flex; flex-direction: column; gap: 16px;
    }}
    .viz-row {{ display: flex; align-items: flex-end; gap: 8px; height: 48px; }}
    .vbar {{ width: 14px; height: 46px; border-radius: 6px; background: #FBBF24; transform-origin: bottom; }}

    #tv-cta {{
      position: absolute; inset: 0; z-index: 35; opacity: 0;
      background: radial-gradient(circle at 50% 45%, rgba(36,24,8,0.94), #070608);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 160px 80px 360px 80px; gap: 24px; text-align: center;
    }}
    .tv-h1 {{ font-size: 82px; line-height: 1.02; }}
    .tv-serif {{ font-family: 'InstrumentSerif', serif; font-style: italic; font-weight: 400; font-size: 98px; color: #FBBF24; display: block; }}
    .tv-btn {{ padding: 22px 54px; border-radius: 999px; background: #FBBF24; color: #181002; font-size: 36px; }}

    .sub-zone {{
      position: absolute; bottom: 245px; left: 70px; right: 115px; height: 110px;
      display: flex; justify-content: center; align-items: center; z-index: 90; pointer-events: none;
    }}
    .sub-row {{ position: absolute; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; opacity: 0; }}
    .sub-w {{ font-size: 42px; padding: 5px 14px; border-radius: 12px; }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <div id="tkt-stage">
      <div class="ticket-box" id="tbox">
        <div style="font-size:26px;color:#A1A1AA;letter-spacing:0.1em;margin-bottom:10px;">MULTIPLEX WEEKEND</div>
        <div class="tkt-price">₹500+</div>
        <div class="tkt-sub">Ticket + Travel + Popcorn = ₹1,000+</div>
      </div>
    </div>

    <div id="tv-stage">
      <div class="tv-glow" data-layout-allow-overflow></div>
      <div class="tv-bezel" id="tvbezel">
        <video id="bg-video" src="assets/clips/mirzapur_movie_land.mp4" data-start="0" data-duration="{dur}" muted playsinline></video>
        <div class="tv-chip">SMART TV CAST · 4K HDR</div>
      </div>
      <div class="bottom-cast-row">
        <div class="ctrl-phone" id="cphone"><img src="assets/images/phone_discover.png" alt="Lumeo Cast" /></div>
        <div class="cast-specs" id="cspecs">
          <div style="font-size:28px;color:#FBBF24;">MIRZAPUR THE MOVIE</div>
          <div style="font-size:23px;color:rgba(255,255,255,0.82);line-height:1.35;">1-Tap Smart TV Cast &amp; Offline Pocket Save</div>
          <div class="viz-row">
            <div class="vbar" id="vb1"></div><div class="vbar" id="vb2"></div><div class="vbar" id="vb3"></div>
            <div class="vbar" id="vb4"></div><div class="vbar" id="vb5"></div><div class="vbar" id="vb6"></div>
            <div class="vbar" id="vb7"></div><div class="vbar" id="vb8"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="tv-cta">
      <div class="tv-h1" id="tv-t">HOME CINEMA<span class="tv-serif">Comment "TV"</span></div>
      <div class="tv-btn" id="tv-b">CAST 4K + OFFLINE LINK</div>
    </div>

    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    {CAPTIONS_SCRIPT}
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});

      tl.fromTo("#tbox", {{ scale: 0.85, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.42, ease: "back.out(1.4)" }}, 0.12);
      tl.to("#tkt-stage", {{ scale: 0.86, opacity: 0, duration: 0.28 }}, 4.05);

      tl.fromTo("#tv-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.28, immediateRender: false }}, 4.18);
      tl.fromTo("#tvbezel", {{ y: -40, scale: 0.92, opacity: 0 }}, {{ y: 0, scale: 1, opacity: 1, duration: 0.46, ease: "back.out(1.3)", immediateRender: false }}, 4.22);
      tl.fromTo("#cphone", {{ y: 60, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.42, ease: "back.out(1.4)", immediateRender: false }}, 4.55);
      tl.fromTo("#cspecs", {{ x: 40, opacity: 0 }}, {{ x: 0, opacity: 1, duration: 0.42, ease: "power3.out", immediateRender: false }}, 4.70);

      for (let i = 1; i <= 8; i++) {{
        tl.fromTo("#vb" + i, {{ scaleY: 0.25 }}, {{ scaleY: 0.4 + (i % 3) * 0.28, duration: 0.24 + (i % 4) * 0.06, repeat: 28, yoyo: true, ease: "sine.inOut" }}, 4.75 + i * 0.04);
      }}

      tl.to("#tv-stage", {{ opacity: 0, duration: 0.24 }}, 12.75);
      tl.fromTo("#tv-cta", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, immediateRender: false }}, 12.88);
      tl.fromTo("#tv-t", {{ scale: 0.86, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.36, ease: "back.out(1.4)", immediateRender: false }}, 12.96);
      tl.fromTo("#tv-b", {{ y: 22, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.5)", immediateRender: false }}, 13.18);

      buildKineticCaptions(tl, WORDS, "#FBBF24", "#181002", "rgba(0,0,0,0.72)", "#FFFFFF");

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    return proj, RENDER_OUT / "Lumeo-New-Reel-04-SmartTVCast-Mirzapur.mp4"


def build_reel_5():
    proj, m = setup_project("lumeo-new-05-viral-dm-carousel", "new05_viral_dm_carousel", ["o_saathi_re_land.mp4"])
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>lumeo-new-05-viral-dm-carousel</title>
  <style>
    {COMMON_FONTS_CSS}
    body, #root {{ background: #07050C; color: #FFFFFF; }}
    .orb-bg {{
      position: absolute; top: -120px; left: 160px; width: 760px; height: 760px; border-radius: 9999px;
      background: radial-gradient(circle, rgba(168,85,247,0.34) 0%, rgba(251,113,133,0.16) 45%, transparent 72%);
      z-index: 2; pointer-events: none;
    }}
    #dm-chat {{
      position: absolute; inset: 0; z-index: 22;
      display: flex; flex-direction: column; justify-content: center; gap: 22px;
      padding: 170px 84px 360px 84px;
    }}
    .chat-header {{
      font-size: 26px; color: #F472B6; letter-spacing: 0.08em; margin-bottom: 6px;
    }}
    .bubble-in {{
      align-self: flex-start; max-width: 780px; padding: 24px 30px; border-radius: 26px 26px 26px 8px;
      background: rgba(255,255,255,0.11); border: 1.5px solid rgba(255,255,255,0.16);
      font-size: 32px; line-height: 1.32; color: #F8FAFC;
    }}
    .bubble-out {{
      align-self: flex-end; max-width: 760px; padding: 24px 30px; border-radius: 26px 26px 8px 26px;
      background: linear-gradient(135deg, #9333EA, #E11D48);
      font-size: 32px; line-height: 1.32; color: #FFFFFF;
      box-shadow: 0 20px 50px rgba(225,29,72,0.35);
    }}

    #carousel-stage {{
      position: absolute; inset: 0; z-index: 16; opacity: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
      padding: 160px 60px 350px 60px; gap: 26px;
    }}
    .prem-vid {{
      width: 890px; height: 500px; border-radius: 28px; overflow: hidden;
      border: 2px solid rgba(244,114,182,0.5); box-shadow: 0 30px 75px rgba(0,0,0,0.8);
      position: relative;
    }}
    .prem-vid video {{ width: 100%; height: 100%; object-fit: cover; }}
    .prem-badge {{
      position: absolute; top: 18px; left: 18px; padding: 8px 18px; border-radius: 999px;
      background: rgba(147,51,234,0.88); color: #FFF; font-size: 21px;
    }}
    .fan-wrap {{
      position: relative; width: 880px; height: 610px;
      display: flex; align-items: center; justify-content: center;
    }}
    .fan-card {{
      position: absolute; width: 290px; height: 580px; border-radius: 34px; overflow: hidden;
      border: 3px solid rgba(255,255,255,0.22); box-shadow: 0 32px 75px rgba(0,0,0,0.8);
    }}
    .fan-card img {{ width: 100%; height: 100%; object-fit: cover; }}

    #dm-cta {{
      position: absolute; inset: 0; z-index: 35; opacity: 0;
      background: radial-gradient(circle at 50% 45%, rgba(45,15,58,0.96), #07050C);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 160px 80px 360px 80px; gap: 24px; text-align: center;
    }}
    .dm-h1 {{ font-size: 82px; line-height: 1.02; }}
    .dm-serif {{ font-family: 'InstrumentSerif', serif; font-style: italic; font-weight: 400; font-size: 98px; color: #FB7185; display: block; }}
    .dm-btn {{ padding: 22px 54px; border-radius: 999px; background: linear-gradient(90deg, #A855F7, #FB7185); color: #FFFFFF; font-size: 36px; }}

    .sub-zone {{
      position: absolute; bottom: 245px; left: 70px; right: 115px; height: 110px;
      display: flex; justify-content: center; align-items: center; z-index: 90; pointer-events: none;
    }}
    .sub-row {{ position: absolute; display: flex; justify-content: center; align-items: center; gap: 12px; flex-wrap: wrap; opacity: 0; }}
    .sub-w {{ font-size: 42px; padding: 5px 14px; border-radius: 12px; }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <div class="orb-bg" data-layout-allow-overflow></div>

    <div id="dm-chat">
      <div class="chat-header">UNREAD DMS · TODAY</div>
      <div class="bubble-in" id="cb1">Bhai "O Saathi Re" aaj release hui hai, free kaha dekh raha tu?</div>
      <div class="bubble-in" id="cb2">Har site pe bas broken links mil rahe!</div>
      <div class="bubble-out" id="cb3">Play Store pe nahi milega... ye Secret App hai, 1 click me sab chalega</div>
    </div>

    <div id="carousel-stage">
      <div class="prem-vid" id="pvid">
        <video id="bg-video" src="assets/clips/o_saathi_re_land.mp4" data-start="0" data-duration="{dur}" muted playsinline></video>
        <div class="prem-badge">O SAATHI RE · PREMIERE HD</div>
      </div>
      <div class="fan-wrap">
        <div class="fan-card" id="fc1"><img src="assets/images/phone_search.png" alt="Search" /></div>
        <div class="fan-card" id="fc3"><img src="assets/images/downloads_tab.png" alt="Downloads" /></div>
        <div class="fan-card" id="fc2" style="z-index:5;"><img src="assets/images/home_clean.png" alt="Home" /></div>
      </div>
    </div>

    <div id="dm-cta">
      <div class="dm-h1" id="dmt">SECRET APP<span class="dm-serif">Comment "DEKHO"</span></div>
      <div class="dm-btn" id="dmb">DIRECT LINK IN DM NOW</div>
    </div>

    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    {CAPTIONS_SCRIPT}
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});

      tl.fromTo("#cb1", {{ y: 36, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.5)" }}, 0.25);
      tl.fromTo("#cb2", {{ y: 36, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.5)" }}, 1.45);
      tl.fromTo("#cb3", {{ y: 36, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.38, ease: "back.out(1.5)" }}, 2.90);
      tl.to("#dm-chat", {{ y: -90, opacity: 0, duration: 0.3, ease: "power2.in" }}, 5.65);

      tl.fromTo("#carousel-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, immediateRender: false }}, 5.78);
      tl.fromTo("#pvid", {{ scale: 0.88, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.42, ease: "back.out(1.3)", immediateRender: false }}, 5.82);
      tl.fromTo("#fc2", {{ y: 80, scale: 0.82, opacity: 0 }}, {{ y: 0, scale: 1.04, opacity: 1, duration: 0.45, ease: "back.out(1.4)", immediateRender: false }}, 6.02);
      tl.fromTo("#fc1", {{ x: 0, y: 80, opacity: 0 }}, {{ x: -255, y: 20, rotationZ: -10, scale: 0.92, opacity: 1, duration: 0.48, ease: "back.out(1.4)", immediateRender: false }}, 6.14);
      tl.fromTo("#fc3", {{ x: 0, y: 80, opacity: 0 }}, {{ x: 255, y: 20, rotationZ: 10, scale: 0.92, opacity: 1, duration: 0.48, ease: "back.out(1.4)", immediateRender: false }}, 6.14);

      tl.to("#carousel-stage", {{ opacity: 0, duration: 0.25 }}, 12.60);
      tl.fromTo("#dm-cta", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, immediateRender: false }}, 12.75);
      tl.fromTo("#dmt", {{ scale: 0.86, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.36, ease: "back.out(1.5)", immediateRender: false }}, 12.82);
      tl.fromTo("#dmb", {{ y: 24, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.34, ease: "back.out(1.6)", immediateRender: false }}, 13.06);

      buildKineticCaptions(tl, WORDS, "#FB7185", "#FFFFFF", "rgba(15,10,24,0.78)", "#FFFFFF");

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    return proj, RENDER_OUT / "Lumeo-New-Reel-05-SecretAppDM-OSaathiRe.mp4"


def main():
    import sys
    only = set(sys.argv[1:])
    builders = [build_reel_1, build_reel_2, build_reel_3, build_reel_4, build_reel_5]
    for idx, fn in enumerate(builders, 1):
        if only and str(idx) not in only:
            continue
        proj, out_mp4 = fn()
        print(f"=== Check {proj.name} ===", flush=True)
        chk = subprocess.run(
            ["npx", "hyperframes", "check", "--json"],
            cwd=str(proj), shell=True, capture_output=True, text=True
        )
        if chk.returncode != 0:
            print("CHECK OUTPUT:", chk.stdout, chk.stderr)
        print(f"=== Render {proj.name} -> {out_mp4.name} ===", flush=True)
        subprocess.run(
            ["npx", "hyperframes", "render", "--output", str(out_mp4)],
            cwd=str(proj), shell=True, check=True
        )
        print(f"DONE {out_mp4.name} ({round(out_mp4.stat().st_size / 1048576, 2)} MB)", flush=True)


if __name__ == "__main__":
    main()
