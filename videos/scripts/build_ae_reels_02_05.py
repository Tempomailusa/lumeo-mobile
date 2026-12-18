import json
import os
import shutil
import subprocess
from pathlib import Path

STUDIO_BASE = Path(r"C:\Users\91958\Downloads\seo-youtube-studio")
CLIPS_SRC = STUDIO_BASE / "public" / "lumeo" / "clips"
IMG_SRC = STUDIO_BASE / "public" / "lumeo" / "images"
AUDIO_SRC = STUDIO_BASE / "public" / "lumeo" / "ae_audio"
SFX_LIB = STUDIO_BASE / "public" / "sfx" / "lib"
MANIFEST_DIR = STUDIO_BASE / "assets" / "audio"
VIDEO_ROOT = Path(r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos")

FONT_FILES = {
    "PlusJakarta800.woff2": STUDIO_BASE / "node_modules" / "@fontsource" / "plus-jakarta-sans" / "files" / "plus-jakarta-sans-latin-800-normal.woff2",
    "InstrumentItalic.woff2": STUDIO_BASE / "node_modules" / "@fontsource" / "instrument-serif" / "files" / "instrument-serif-latin-400-italic.woff2",
    "RobotoBlack.ttf": VIDEO_ROOT / "lumeo-reel" / "assets" / "fonts" / "Roboto-Black.ttf",
}

CONFIGS = [
    {
        "dir": "lumeo-ae-02-founder",
        "manifest": "lumeo_ae02_founder_story.json",
        "clip": "avengers.mp4",
        "out_mp4": r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets\Lumeo-AE-Reel-02-FounderBuild-Avengers.mp4",
        "accent": "#38BDF8",
        "accent_text": "#09090B",
        "flash": "#BAE6FD",
        "tag": "FOUNDER BUILD · 42+ SOURCES",
        "h1_top": "FAKE SITES",
        "h1_serif": "Band Karo!",
        "t_ui": 6.78,
        "ui_top": "MAINE KHUD",
        "ui_serif": "Lumeo Banaya",
        "ui_img1": "prov_list.png",
        "ui_img2": "phone_episodes.png",
        "t_swap": 10.6,
        "t_fin": 14.3,
        "fin_top": "TRY IT NOW",
        "fin_serif": "Comment \"LINK\"",
        "badge_extra": "42+ SOURCES · 4K DUAL AUDIO",
        "sfx": [
            ("heavy_object_hit_and_body_thud", 0.12, 0.72),
            ("custom_negative_tap", 2.90, 0.55),
            ("custom_negative_tap", 4.20, 0.55),
            ("custom_air_whoosh", 6.65, 0.82),
            ("custom_deep_impact", 6.78, 0.78),
            ("custom_ui_click_1", 10.60, 0.68),
            ("custom_fast_whoosh", 14.25, 0.82),
            ("custom_positive_win", 16.80, 0.70),
        ],
    },
    {
        "dir": "lumeo-ae-03-webseries",
        "manifest": "lumeo_ae03_webseries_binge.json",
        "clip": "squidgame.mp4",
        "out_mp4": r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets\Lumeo-AE-Reel-03-WebSeries-SquidGame.mp4",
        "accent": "#F43F5E",
        "accent_text": "#FFFFFF",
        "flash": "#FDA4AF",
        "tag": "TRENDING WEB SERIES HD",
        "h1_top": "POORA SEASON",
        "h1_serif": "Kaha Milega?",
        "t_ui": 7.15,
        "ui_top": "HAMARA APP",
        "ui_serif": "Full Season HD",
        "ui_img1": "phone_episodes.png",
        "ui_img2": "phone_discover.png",
        "t_swap": 11.4,
        "t_fin": 14.2,
        "fin_top": "APP CHAHIYE?",
        "fin_serif": "Comment \"LINK\"",
        "badge_extra": "DUAL AUDIO + SMART TV CAST",
        "sfx": [
            ("heavy_object_hit_and_body_thud", 0.12, 0.72),
            ("custom_dry_pop", 3.20, 0.55),
            ("custom_air_whoosh", 7.05, 0.82),
            ("custom_deep_impact", 7.15, 0.75),
            ("custom_ui_click_1", 11.40, 0.68),
            ("custom_page_chime", 12.40, 0.65),
            ("custom_fast_whoosh", 14.15, 0.82),
        ],
    },
    {
        "dir": "lumeo-ae-04-anime",
        "manifest": "lumeo_ae04_anime_hollywood.json",
        "clip": "sololeveling.mp4",
        "out_mp4": r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets\Lumeo-AE-Reel-04-AnimeAMV-SoloLeveling.mp4",
        "accent": "#A855F7",
        "accent_text": "#FFFFFF",
        "flash": "#E9D5FF",
        "tag": "4K ANIME + HOLLYWOOD",
        "h1_top": "ZERO BUFFER",
        "h1_serif": "Ultra Smooth.",
        "t_ui": 7.0,
        "ui_top": "ANTI-DPI ENGINE",
        "ui_serif": "Built Inside.",
        "ui_img1": "phone_discover.png",
        "ui_img2": "phone_settings.png",
        "t_swap": 10.4,
        "t_fin": 12.1,
        "fin_top": "DOWNLOAD APK",
        "fin_serif": "Comment \"LINK\"",
        "badge_extra": "FAST SERVERS · 4K HDR",
        "sfx": [
            ("heavy_object_hit_and_body_thud", 0.10, 0.78),
            ("custom_air_whoosh", 1.35, 0.70),
            ("custom_deep_impact", 4.60, 0.75),
            ("custom_fast_whoosh", 6.95, 0.85),
            ("custom_ui_click_1", 10.40, 0.72),
            ("custom_air_whoosh", 12.05, 0.82),
            ("custom_positive_win", 13.20, 0.70),
        ],
    },
    {
        "dir": "lumeo-ae-05-kalki",
        "manifest": "lumeo_ae05_kalki_offline_tv.json",
        "clip": "kalki.mp4",
        "out_mp4": r"C:\Users\91958\Downloads\Lumeo-PlayStore-Assets\Lumeo-AE-Reel-05-Kalki-Offline-TV.mp4",
        "accent": "#F59E0B",
        "accent_text": "#09090B",
        "flash": "#FDE68A",
        "tag": "OFFLINE PHONE + SMART TV",
        "h1_top": "POCKET YA TV",
        "h1_serif": "Har Screen Pe.",
        "t_ui": 6.2,
        "ui_top": "1-CLICK",
        "ui_serif": "Save & Cast",
        "ui_img1": "downloads_tab.png",
        "ui_img2": "playing_landscape.png",
        "t_swap": 9.3,
        "t_fin": 12.55,
        "fin_top": "SAVE REEL &",
        "fin_serif": "Comment \"LINK\"",
        "badge_extra": "OFFICIAL LUMEO APK IN DM",
        "sfx": [
            ("custom_deep_impact", 0.12, 0.80),
            ("custom_air_whoosh", 3.50, 0.70),
            ("custom_fast_whoosh", 6.15, 0.82),
            ("custom_page_chime", 9.30, 0.70),
            ("custom_air_whoosh", 12.50, 0.82),
            ("custom_positive_win", 14.30, 0.70),
        ],
    },
]


def mix_master_audio(manifest_path: Path, sfx_list: list, out_wav: Path):
    m = json.loads(manifest_path.read_text(encoding="utf-8"))
    dur = m["totalSec"]
    vo = STUDIO_BASE / "public" / m["voFile"]
    bgm = STUDIO_BASE / "public" / m["bgmFile"]  # already sidechain ducked!

    sfx_inputs = []
    sfx_filters = []
    sfx_labels = []
    idx = 0
    for sname, sec, gain in sfx_list:
        fp = SFX_LIB / f"{sname}.wav"
        if not fp.exists():
            continue
        sfx_inputs.extend(["-i", str(fp)])
        ms = int(round(sec * 1000))
        sfx_filters.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={gain},adelay={ms}|{ms},apad=whole_dur={dur}[s{idx}]")
        sfx_labels.append(f"[s{idx}]")
        idx += 1

    sfx_tmp = out_wav.parent / "_tmp_sfx.wav"
    fc_s = ";".join(sfx_filters) + f";{''.join(sfx_labels)}amix=inputs={idx}:normalize=0,alimiter=limit=0.92[sout]"
    subprocess.run(
        ["ffmpeg", "-y", *sfx_inputs, "-filter_complex", fc_s, "-map", "[sout]", "-t", str(dur), "-ar", "48000", "-ac", "2", str(sfx_tmp)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    fc_m = (
        f"[0:a]apad=whole_dur={dur}[v];"
        f"[1:a]apad=whole_dur={dur}[b];"
        f"[v][b][2:a]amix=inputs=3:weights='1.12 0.90 0.82':normalize=0,"
        f"loudnorm=I=-14:TP=-1.2:LRA=7[out]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(vo), "-i", str(bgm), "-i", str(sfx_tmp), "-filter_complex", fc_m, "-map", "[out]",
         "-t", str(dur), "-ar", "48000", "-ac", "2", str(out_wav)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    sfx_tmp.unlink(missing_ok=True)
    return m


def build_project(cfg: dict):
    proj = VIDEO_ROOT / cfg["dir"]
    fdir = proj / "assets" / "fonts"
    idir = proj / "assets" / "images"
    cdir = proj / "assets" / "clips"
    adir = proj / "assets" / "audio"
    for d in (fdir, idir, cdir, adir):
        d.mkdir(parents=True, exist_ok=True)

    for dest_name, src in FONT_FILES.items():
        if src.exists():
            shutil.copy2(src, fdir / dest_name)

    for im in (cfg["ui_img1"], cfg["ui_img2"]):
        shutil.copy2(IMG_SRC / im, idir / im)

    shutil.copy2(CLIPS_SRC / cfg["clip"], cdir / cfg["clip"])

    m = mix_master_audio(MANIFEST_DIR / cfg["manifest"], cfg["sfx"], adir / "master.wav")
    dur = m["totalSec"]
    words_json = json.dumps(m["words"], ensure_ascii=False)

    (proj / "hyperframes.json").write_text(json.dumps({
        "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
        "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
        "media": {"autoProxy": True},
        "authoringSkill": "product-launch-video"
    }, indent=2), encoding="utf-8")

    (proj / "package.json").write_text(json.dumps({
        "name": cfg["dir"], "version": "1.0.0", "private": True
    }, indent=2), encoding="utf-8")

    t_ui = cfg["t_ui"]
    t_swap = cfg["t_swap"]
    t_fin = cfg["t_fin"]
    is_tv_wide = (cfg["dir"] == "lumeo-ae-05-kalki")

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=1080, height=1920" />
  <title>{cfg["dir"]}</title>
  <style>
    @font-face {{
      font-family: 'Jakarta';
      src: url('assets/fonts/PlusJakarta800.woff2') format('woff2');
      font-weight: 800;
      font-style: normal;
    }}
    @font-face {{
      font-family: 'InstrumentSerif';
      src: url('assets/fonts/InstrumentItalic.woff2') format('woff2');
      font-weight: 400;
      font-style: italic;
    }}
    @font-face {{
      font-family: 'Roboto';
      src: url('assets/fonts/RobotoBlack.ttf') format('truetype');
      font-weight: 900;
      font-style: normal;
    }}

    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    html, body {{
      width: 1080px;
      height: 1920px;
      overflow: hidden;
      background: #050508;
      color: #FFFFFF;
      font-family: 'Jakarta', 'Roboto', sans-serif;
    }}
    #root {{
      position: relative;
      width: 1080px;
      height: 1920px;
      overflow: hidden;
      background: #050508;
      perspective: 1400px;
    }}

    /* Full-bleed Cinema Video Backdrop */
    #cinema-wrap {{
      position: absolute;
      inset: 0;
      z-index: 1;
      overflow: hidden;
    }}
    #bg-video {{
      width: 100%;
      height: 100%;
      object-fit: cover;
    }}
    #scrim {{
      position: absolute;
      inset: 0;
      background: #050508;
      opacity: 0.14;
      z-index: 2;
    }}

    /* Optical Halation Corner Glow & Anamorphic Vignette */
    .vignette {{
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 50% 44%, transparent 44%, rgba(0,0,0,0.74) 100%);
      pointer-events: none;
      z-index: 18;
    }}
    #halation {{
      position: absolute;
      top: -90px;
      right: -110px;
      width: 560px;
      height: 560px;
      border-radius: 9999px;
      background: radial-gradient(circle, {cfg["accent"]} 0%, transparent 65%);
      opacity: 0.22;
      pointer-events: none;
      z-index: 19;
    }}

    /* Anamorphic Cinema Bars */
    .bar-top {{
      position: absolute; top: 0; left: 0; right: 0; height: 92px;
      background: #050508; border-bottom: 2px solid {cfg["accent"]}; z-index: 22;
    }}
    .bar-bot {{
      position: absolute; bottom: 0; left: 0; right: 0; height: 105px;
      background: #050508; border-top: 2px solid {cfg["accent"]}; z-index: 22;
    }}

    /* Impact Flash Overlay */
    #impact-flash {{
      position: absolute; inset: 0; background: {cfg["flash"]}; opacity: 0; pointer-events: none; z-index: 80;
    }}

    .stage {{
      position: absolute;
      top: 230px;
      left: 72px;
      right: 120px;
      height: 1020px;
      z-index: 30;
    }}

    .tag-chip {{
      display: inline-block;
      padding: 8px 18px;
      background: {cfg["accent"]};
      color: {cfg["accent_text"]};
      font-family: 'Jakarta', sans-serif;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: 0.06em;
      margin-bottom: 18px;
    }}

    /* Chromatic RGB Split Title */
    .rgb-wrap {{
      position: relative;
      display: inline-block;
    }}
    .rgb-layer {{
      font-family: 'Jakarta', 'Roboto', sans-serif;
      font-weight: 800;
      font-size: 74px;
      line-height: 1.02;
      letter-spacing: -0.015em;
      text-transform: uppercase;
      text-shadow: 0 12px 36px rgba(0,0,0,0.92);
    }}
    .rgb-red {{ position: absolute; inset: 0; color: #FF2A5F; opacity: 0; }}
    .rgb-cyan {{ position: absolute; inset: 0; color: #00E5FF; opacity: 0; }}
    .serif-accent {{
      font-family: 'InstrumentSerif', serif;
      font-style: italic;
      font-weight: 400;
      text-transform: none;
      font-size: 84px;
      color: {cfg["accent"]};
      display: block;
    }}

    /* 3D Perspective Specular Phone Rig */
    .phone-rig {{
      position: relative;
      width: 380px;
      height: 745px;
      margin: 22px auto 0 auto;
      border-radius: 50px;
      padding: 10px;
      background: linear-gradient(145deg, rgba(255,255,255,0.42), rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.22));
      box-shadow: 0 42px 96px rgba(0,0,0,0.92), 0 0 70px rgba(255,255,255,0.12);
      overflow: hidden;
      opacity: 0;
    }}
    .phone-inner {{
      position: relative;
      width: 100%;
      height: 100%;
      border-radius: 40px;
      overflow: hidden;
    }}
    .phone-inner img {{
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }}
    .tv-wide-box {{
      position: relative;
      width: 100%;
      height: 495px;
      margin-top: 40px;
      border-radius: 26px;
      padding: 8px;
      background: linear-gradient(145deg, {cfg["accent"]}, rgba(255,255,255,0.15));
      box-shadow: 0 42px 90px rgba(0,0,0,0.9);
      opacity: 0;
      overflow: hidden;
    }}
    .tv-wide-box img {{
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 20px;
    }}
    .glare {{
      position: absolute;
      inset: -40%;
      background: linear-gradient(115deg, transparent 42%, rgba(255,255,255,0.26) 50%, transparent 58%);
      pointer-events: none;
    }}

    .extra-pill {{
      margin-top: 26px;
      display: inline-block;
      padding: 14px 30px;
      border-radius: 14px;
      background: {cfg["accent"]};
      color: {cfg["accent_text"]};
      font-size: 30px;
      font-weight: 800;
      letter-spacing: 0.04em;
    }}

    /* Viral Kinetic Highlighter Captions (Zero Boxy Cards) */
    .sub-zone {{
      position: absolute;
      bottom: 360px;
      left: 68px;
      right: 118px;
      height: 120px;
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 90;
      pointer-events: none;
    }}
    .sub-row {{
      position: absolute;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      opacity: 0;
    }}
    .sub-w {{
      font-family: 'Jakarta', 'Roboto', sans-serif;
      font-size: 44px;
      font-weight: 800;
      letter-spacing: -0.025em;
      padding: 4px 12px;
      border-radius: 12px;
      background: rgba(0, 0, 0, 0.45);
      color: #FFFFFF;
      text-shadow: 0 6px 20px rgba(0,0,0,0.95);
    }}
  </style>
</head>
<body>
  <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1080" data-height="1920" data-fps="30">
    <!-- Layer 1: Full-bleed Vertical Cinema Footage -->
    <div id="cinema-wrap">
      <video id="bg-video" src="assets/clips/{cfg["clip"]}" data-start="0" data-duration="{dur}" muted playsinline></video>
    </div>
    <div id="scrim"></div>
    <div class="vignette"></div>
    <div id="halation" data-layout-allow-overflow></div>
    <div class="bar-top"></div>
    <div class="bar-bot"></div>

    <!-- Beat 1 Stage -->
    <div class="stage" id="b1-stage">
      <div class="tag-chip">{cfg["tag"]}</div>
      <div>
        <div class="rgb-wrap" id="b1-title">
          <div class="rgb-layer rgb-red" id="b1-r">{cfg["h1_top"]}<span class="serif-accent">{cfg["h1_serif"]}</span></div>
          <div class="rgb-layer rgb-cyan" id="b1-c">{cfg["h1_top"]}<span class="serif-accent">{cfg["h1_serif"]}</span></div>
          <div class="rgb-layer">{cfg["h1_top"]}<span class="serif-accent">{cfg["h1_serif"]}</span></div>
        </div>
      </div>
    </div>

    <!-- Beat 2 3D Phone Stage -->
    <div class="stage" id="b2-stage" style="opacity:0;text-align:center;">
      <div class="rgb-wrap" id="b2-title">
        <div class="rgb-layer" style="font-size:60px;">{cfg["ui_top"]}<span class="serif-accent" style="font-size:70px;">{cfg["ui_serif"]}</span></div>
      </div>
      <div class="phone-rig" id="phone-rig">
        <div class="phone-inner">
          <img src="assets/images/{cfg["ui_img1"]}" id="ui-img-1" alt="App UI 1" />
          {"" if is_tv_wide else f'<img src="assets/images/{cfg["ui_img2"]}" id="ui-img-2" alt="App UI 2" style="opacity:0;" />'}
          <div class="glare" id="glare"></div>
        </div>
      </div>
      {f'<div class="tv-wide-box" id="tv-box"><img src="assets/images/{cfg["ui_img2"]}" alt="TV Screen" /></div>' if is_tv_wide else ""}
    </div>

    <!-- Beat 3 Comment LINK Finale -->
    <div class="stage" id="b3-stage" style="opacity:0;padding-top:110px;text-align:center;">
      <div class="rgb-wrap" id="b3-title">
        <div class="rgb-layer rgb-red" id="b3-r" style="font-size:80px;">{cfg["fin_top"]}<span class="serif-accent" style="font-size:90px;">{cfg["fin_serif"]}</span></div>
        <div class="rgb-layer rgb-cyan" id="b3-c" style="font-size:80px;">{cfg["fin_top"]}<span class="serif-accent" style="font-size:90px;">{cfg["fin_serif"]}</span></div>
        <div class="rgb-layer" style="font-size:80px;">{cfg["fin_top"]}<span class="serif-accent" style="font-size:90px;">{cfg["fin_serif"]}</span></div>
      </div>
      <div><div class="extra-pill" id="b3-pill">{cfg["badge_extra"]}</div></div>
    </div>

    <div id="impact-flash"></div>
    <div class="sub-zone" id="sub-zone"></div>
    <audio id="master-audio" src="assets/audio/master.wav" data-start="0" data-duration="{dur}"></audio>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script>
    (function () {{
      const WORDS = {words_json};
      const tl = gsap.timeline({{ paused: true }});

      // Ambient halation drift
      tl.fromTo("#halation", {{ x: 0, y: 0 }}, {{ x: -45, y: 35, duration: 3.5, yoyo: true, repeat: 5, ease: "sine.inOut" }}, 0);

      // Base full-bleed cinema zoom & velocity punches past any edge crop
      tl.fromTo("#cinema-wrap", {{ scale: 1.24, rotationZ: -0.6 }}, {{ scale: 1.32, rotationZ: 0.7, duration: {dur}, ease: "sine.inOut" }}, 0);
      [0.15, {t_ui}, {t_swap}, {t_fin}].forEach((tHit) => {{
        tl.fromTo("#impact-flash", {{ opacity: 0.72 }}, {{ opacity: 0, duration: 0.24, ease: "power2.out", immediateRender: false }}, tHit);
      }});

      // Beat 1 Chromatic Title
      tl.fromTo("#b1-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.12 }}, 0);
      tl.fromTo("#b1-title", {{ scale: 1.22, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.36, ease: "expo.out" }}, 0.15);
      tl.fromTo("#b1-r", {{ x: -24, opacity: 0.75 }}, {{ x: 0, opacity: 0, duration: 0.42, ease: "power3.out" }}, 0.15);
      tl.fromTo("#b1-c", {{ x: 24, opacity: 0.75 }}, {{ x: 0, opacity: 0, duration: 0.42, ease: "power3.out" }}, 0.15);
      tl.to("#b1-stage", {{ opacity: 0, scale: 1.08, duration: 0.16 }}, {t_ui - 0.16});

      // Darken scrim smoothly for 3D Phone UI readability
      tl.to("#scrim", {{ opacity: 0.62, duration: 0.28 }}, {t_ui - 0.1});
      tl.to("#scrim", {{ opacity: 0.16, duration: 0.28 }}, {t_fin - 0.1});

      // Beat 2 3D Floating Device Rig + Specular Glare Sweep
      tl.fromTo("#b2-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.20, immediateRender: false }}, {t_ui});
      tl.fromTo("#phone-rig", {{ y: 150, rotationY: -22, scale: 0.78, opacity: 0 }}, {{ y: 0, rotationY: -9, scale: 1.0, opacity: 1, duration: 0.55, ease: "back.out(1.4)", immediateRender: false }}, {t_ui});
      tl.to("#phone-rig", {{ rotationY: 9, y: -12, duration: {max(1.5, t_fin - t_ui - 0.6):.2f}, ease: "sine.inOut" }}, {t_ui + 0.56});
      tl.fromTo("#glare", {{ xPercent: -120 }}, {{ xPercent: 120, duration: 2.2, repeat: 2, ease: "none" }}, {t_ui + 0.2});

      {"tl.to('#phone-rig', { opacity: 0, scale: 0.75, duration: 0.25 }, " + str(t_swap - 0.1) + "); tl.fromTo('#tv-box', { opacity: 0, scale: 0.80, y: 60 }, { opacity: 1, scale: 1.0, y: 0, duration: 0.48, ease: 'back.out(1.4)', immediateRender: false }, " + str(t_swap) + ");" if is_tv_wide else "tl.to('#ui-img-2', { opacity: 1, duration: 0.35, ease: 'power2.inOut' }, " + str(t_swap) + ");"}

      tl.to("#b2-stage", {{ opacity: 0, scale: 1.08, duration: 0.16 }}, {t_fin - 0.16});

      // Beat 3 Finale CTA
      tl.fromTo("#b3-stage", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.16, immediateRender: false }}, {t_fin});
      tl.fromTo("#b3-title", {{ scale: 1.24, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.38, ease: "back.out(1.5)", immediateRender: false }}, {t_fin});
      tl.fromTo("#b3-r", {{ x: -24, opacity: 0.75 }}, {{ x: 0, opacity: 0, duration: 0.45, ease: "power3.out", immediateRender: false }}, {t_fin});
      tl.fromTo("#b3-c", {{ x: 24, opacity: 0.75 }}, {{ x: 0, opacity: 0, duration: 0.45, ease: "power3.out", immediateRender: false }}, {t_fin});
      tl.fromTo("#b3-pill", {{ y: 28, opacity: 0 }}, {{ y: 0, opacity: 1, duration: 0.38, ease: "back.out(1.6)", immediateRender: false }}, {t_fin + 0.35});

      // Kinetic Viral Highlighter Captions
      const subZone = document.getElementById("sub-zone");
      for (let i = 0; i < WORDS.length; i += 3) {{
        const chunk = WORDS.slice(i, i + 3);
        const s0 = chunk[0].s;
        const e0 = chunk[chunk.length - 1].e + 0.14;
        const row = document.createElement("div");
        row.className = "sub-row";
        const wels = chunk.map((w) => {{
          const sp = document.createElement("span");
          sp.className = "sub-w";
          sp.textContent = w.w;
          row.appendChild(sp);
          return {{ el: sp, s: w.s, e: w.e }};
        }});
        subZone.appendChild(row);
        tl.fromTo(row, {{ opacity: 0, y: 12 }}, {{ opacity: 1, y: 0, duration: 0.08 }}, s0);
        tl.to(row, {{ opacity: 0, duration: 0.08 }}, Math.max(s0 + 0.12, e0));
        wels.forEach((wo) => {{
          tl.to(wo.el, {{ backgroundColor: "{cfg["accent"]}", color: "{cfg["accent_text"]}", scale: 1.08, duration: 0.05 }}, wo.s);
          tl.to(wo.el, {{ backgroundColor: "rgba(0,0,0,0.45)", color: "#FFFFFF", scale: 1.0, duration: 0.05 }}, wo.e);
        }});
      }}

      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    }})();
  </script>
</body>
</html>
"""
    (proj / "index.html").write_text(html, encoding="utf-8")
    print("BUILT_PROJECT:", cfg["dir"], "dur:", dur)


if __name__ == "__main__":
    for c in CONFIGS:
        build_project(c)
