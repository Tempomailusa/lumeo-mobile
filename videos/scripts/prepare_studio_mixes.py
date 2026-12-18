import json
import os
import shutil
import subprocess
from pathlib import Path

STUDIO_BASE = Path(r"C:\Users\91958\Downloads\seo-youtube-studio")
AUDIO_DIR = STUDIO_BASE / "public" / "lumeo" / "audio"
SFX_LIB = STUDIO_BASE / "public" / "sfx" / "lib"
MANIFEST_DIR = STUDIO_BASE / "assets" / "audio"
SRC_IMG = STUDIO_BASE / "public" / "lumeo" / "images"
FONTS_SRC = Path(r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\lumeo-reel\assets\fonts")
VIDEO_ROOT = Path(r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos")


def duck_vo_bgm(rid: str, bgm_gain: float = 0.24):
    manifest = json.loads((MANIFEST_DIR / f"lumeo_{rid}.json").read_text(encoding="utf-8"))
    dur = manifest["totalSec"]
    vo = AUDIO_DIR / f"{rid}_vo.wav"
    bgm = AUDIO_DIR / f"{rid}_bgm.wav"
    out_ducked = AUDIO_DIR / f"{rid}_bgm_ducked.wav"

    fc = (
        f"[0:a]volume={bgm_gain}[b];"
        f"[1:a]apad=whole_dur={dur}[vsc];"
        f"[b][vsc]sidechaincompress=threshold=0.015:ratio=6:attack=12:release=200:makeup=1[bd];"
        f"[bd]afade=t=out:st={max(0.2, dur - 0.8):.2f}:d=0.8[bout]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(bgm), "-i", str(vo), "-filter_complex", fc,
         "-map", "[bout]", "-t", str(dur), "-ar", "48000", "-ac", "2", str(out_ducked)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    print(f"Ducked BGM -> {out_ducked.name}")


def mix_hyperframes_master(rid: str, proj_dir: Path, sfx_events: list, bgm_gain: float = 0.28):
    manifest = json.loads((MANIFEST_DIR / f"lumeo_{rid}.json").read_text(encoding="utf-8"))
    dur = manifest["totalSec"]
    out_audio = proj_dir / "assets" / "audio"
    out_audio.mkdir(parents=True, exist_ok=True)
    master = out_audio / "master.wav"

    vo = AUDIO_DIR / f"{rid}_vo.wav"
    bgm = AUDIO_DIR / f"{rid}_bgm.wav"

    # Build SFX bus first
    sfx_inputs = []
    sfx_filters = []
    sfx_labels = []
    idx = 0
    for sfx_name, sec, gain in sfx_events:
        fp = SFX_LIB / f"{sfx_name}.wav"
        if not fp.exists():
            print("Missing SFX:", fp)
            continue
        sfx_inputs.extend(["-i", str(fp)])
        ms = int(round(sec * 1000))
        sfx_filters.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={gain},adelay={ms}|{ms},apad=whole_dur={dur}[s{idx}]")
        sfx_labels.append(f"[s{idx}]")
        idx += 1

    sfx_tmp = out_audio / "_sfx_tmp.wav"
    fc_s = ";".join(sfx_filters) + f";{''.join(sfx_labels)}amix=inputs={idx}:normalize=0,alimiter=limit=0.9[sout]"
    subprocess.run(
        ["ffmpeg", "-y", *sfx_inputs, "-filter_complex", fc_s, "-map", "[sout]",
         "-t", str(dur), "-ar", "48000", "-ac", "2", str(sfx_tmp)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    fc_m = (
        f"[0:a]volume={bgm_gain}[b];"
        f"[1:a]apad=whole_dur={dur},asplit=2[vsc][vm];"
        f"[b][vsc]sidechaincompress=threshold=0.015:ratio=6:attack=12:release=200:makeup=1[bd];"
        f"[vm][bd][2:a]amix=inputs=3:weights='1.12 0.92 0.78':normalize=0,"
        f"afade=t=out:st={max(0.2, dur - 0.7):.2f}:d=0.7,"
        f"loudnorm=I=-14:TP=-1.2:LRA=7[m]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(bgm), "-i", str(vo), "-i", str(sfx_tmp),
         "-filter_complex", fc_m, "-map", "[m]", "-t", str(dur), "-ar", "48000", "-ac", "2", str(master)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    sfx_tmp.unlink(missing_ok=True)
    print(f"Mastered HyperFrames audio -> {master}")


def setup_hf_assets(proj_dir: Path):
    fdir = proj_dir / "assets" / "fonts"
    idir = proj_dir / "assets" / "images"
    fdir.mkdir(parents=True, exist_ok=True)
    idir.mkdir(parents=True, exist_ok=True)
    for f in FONTS_SRC.glob("*"):
        shutil.copy2(f, fdir / f.name)
    for im in SRC_IMG.glob("*"):
        shutil.copy2(im, idir / im.name)


if __name__ == "__main__":
    duck_vo_bgm("reel01_apple_light", 0.22)
    duck_vo_bgm("reel03_zinny_velvet", 0.25)
    duck_vo_bgm("reel04_bento_speed", 0.25)

    r2_dir = VIDEO_ROOT / "lumeo-reel-02-swiss"
    setup_hf_assets(r2_dir)
    mix_hyperframes_master("reel02_swiss_grid", r2_dir, [
        ("custom_negative_tap", 0.15, 0.55),
        ("custom_negative_tap", 1.25, 0.50),
        ("custom_negative_tap", 2.35, 0.55),
        ("custom_air_whoosh", 5.85, 0.75),
        ("heavy_object_hit_and_body_thud", 6.12, 0.70),
        ("custom_dry_pop", 7.60, 0.55),
        ("custom_ui_click_1", 9.45, 0.65),
        ("custom_bubble_pop", 10.25, 0.50),
        ("custom_bubble_pop", 12.60, 0.50),
        ("custom_laptop_type", 14.30, 0.60),
        ("custom_positive_win", 16.70, 0.65),
        ("custom_page_chime", 17.90, 0.55),
    ], bgm_gain=0.25)

    r5_dir = VIDEO_ROOT / "lumeo-reel-05-kinetic"
    setup_hf_assets(r5_dir)
    mix_hyperframes_master("reel05_pop_editorial", r5_dir, [
        ("heavy_object_hit_and_body_thud", 0.05, 0.70),
        ("custom_negative_tap", 1.75, 0.55),
        ("custom_air_whoosh", 4.95, 0.75),
        ("custom_dry_pop", 5.25, 0.55),
        ("custom_fast_whoosh", 8.15, 0.75),
        ("es_suction_pop_5", 8.70, 0.60),
        ("custom_dry_pop", 9.65, 0.55),
        ("custom_positive_win", 10.30, 0.70),
        ("custom_laptop_type", 13.05, 0.60),
        ("custom_page_chime", 14.35, 0.65),
    ], bgm_gain=0.27)
