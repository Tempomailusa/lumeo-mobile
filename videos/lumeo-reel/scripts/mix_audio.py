import json
import os
import subprocess
import numpy as np

ROOT = r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\lumeo-reel"
AUDIO_DIR = os.path.join(ROOT, "assets", "audio")

VO_STARTS = {
    "vo_01_hook": 0.22,
    "vo_02_intro": 7.38,
    "vo_03_plugins": 14.12,
    "vo_04_search": 20.22,
    "vo_05_speed": 26.72,
    "vo_06_cta": 33.68,
}

SCENE_BOUNDS = [
    {"id": "scene1", "vo": "vo_01_hook", "start": 0.00, "duration": 7.10},
    {"id": "scene2", "vo": "vo_02_intro", "start": 7.10, "duration": 6.75},
    {"id": "scene3", "vo": "vo_03_plugins", "start": 13.85, "duration": 6.10},
    {"id": "scene4", "vo": "vo_04_search", "start": 19.95, "duration": 6.50},
    {"id": "scene5", "vo": "vo_05_speed", "start": 26.45, "duration": 6.95},
    {"id": "scene6", "vo": "vo_06_cta", "start": 33.40, "duration": 7.70},
]
TOTAL_DURATION = 41.10

# (file, start_s, gain_linear)
SFX_EVENTS = [
    ("glitch-1.mp3", 0.05, 0.45),
    ("impact-bass-2.mp3", 1.70, 0.72),      # ₹2,797+ stamp
    ("sfx_shatter_drop.wav", 3.10, 0.85),   # OTT cards shatter -> Lumeo free reveal
    ("sparkle.mp3", 3.45, 0.55),

    ("whoosh-cinematic.mp3", 7.02, 0.65),   # Scene 2 phone glide
    ("pop.mp3", 8.95, 0.55),                # Zero Ads badge
    ("pop.mp3", 10.65, 0.55),               # Smart Picker swap
    ("chime.mp3", 11.40, 0.40),

    ("whoosh-short.mp3", 13.78, 0.65),      # Scene 3 plugin matrix
    ("sfx_tech_ticks.wav", 14.35, 0.68),    # 42+ counter roll
    ("pop.mp3", 16.05, 0.52),
    ("pop.mp3", 17.15, 0.52),
    ("sparkle.mp3", 18.20, 0.50),

    ("whoosh-cinematic.mp3", 19.88, 0.68),  # Scene 4 search
    ("typing.mp3", 20.55, 0.52),
    ("pop.mp3", 22.85, 0.60),               # Switch to Episodes phone
    ("impact-bass-1.mp3", 23.05, 0.58),

    ("riser.mp3", 25.80, 0.55),             # Scene 5 speed / 4K cinema
    ("impact-bass-1.mp3", 26.55, 0.78),
    ("pop.mp3", 28.40, 0.50),               # Anti-DPI badge
    ("pop.mp3", 29.85, 0.50),               # Offline downloads badge
    ("pop.mp3", 31.20, 0.50),               # TV Cast badge

    ("whoosh-cinematic.mp3", 33.32, 0.68),  # Scene 6 CTA
    ("notification.mp3", 35.85, 0.60),      # Save / notification cue
    ("typing.mp3", 36.95, 0.48),            # Typing "LINK"
    ("sfx_dm_send.wav", 38.25, 0.78),       # DM sent shimmer
    ("sparkle.mp3", 39.20, 0.58),
]


def build_timeline_json():
    with open(os.path.join(AUDIO_DIR, "vo_timings.json"), "r", encoding="utf-8") as f:
        beats = json.load(f)

    # Group words into punchy 2-4 word Reels captions with exact start_s/end_s in global timeline
    global_cues = []
    for b in beats:
        base = VO_STARTS[b["id"]]
        words = b["words"]
        i = 0
        while i < len(words):
            chunk = words[i:i + 3]
            start_s = round(base + chunk[0]["offset_ms"] / 1000.0, 3)
            last = chunk[-1]
            end_s = round(base + (last["offset_ms"] + last["duration_ms"]) / 1000.0 + 0.14, 3)
            if i + 3 < len(words):
                next_start = round(base + words[i + 3]["offset_ms"] / 1000.0, 3)
                end_s = min(end_s, next_start)
            global_cues.append({
                "scene": b["id"],
                "start": start_s,
                "end": max(start_s + 0.25, end_s),
                "text": " ".join(w["text"] for w in chunk),
                "words": [
                    {
                        "t": w["text"],
                        "s": round(base + w["offset_ms"] / 1000.0, 3),
                        "e": round(base + (w["offset_ms"] + w["duration_ms"]) / 1000.0, 3),
                    }
                    for w in chunk
                ],
            })
            i += 3

    out = {
        "total_duration": TOTAL_DURATION,
        "scenes": SCENE_BOUNDS,
        "vo_starts": VO_STARTS,
        "captions": global_cues,
    }
    tl_path = os.path.join(AUDIO_DIR, "timeline.json")
    with open(tl_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"Wrote timeline.json ({len(global_cues)} caption chunks, total {TOTAL_DURATION}s)")


def mix_master():
    # Step 1: Build clean combined VO stem via FFmpeg adelay + amix
    vo_inputs = []
    vo_filters = []
    vo_labels = []
    idx = 0
    for vo_id, start_s in VO_STARTS.items():
        path = os.path.join(AUDIO_DIR, f"{vo_id}.wav")
        vo_inputs.extend(["-i", path])
        ms = int(round(start_s * 1000))
        lbl = f"v{idx}"
        vo_filters.append(f"[{idx}:a]adelay={ms}|{ms},apad=whole_dur={TOTAL_DURATION}[{lbl}]")
        vo_labels.append(f"[{lbl}]")
        idx += 1

    vo_stem = os.path.join(AUDIO_DIR, "_vo_stem.wav")
    fc_vo = ";".join(vo_filters) + f";{''.join(vo_labels)}amix=inputs={idx}:normalize=0,highpass=f=85,equalizer=f=3100:t=q:w=1.2:g=3.2,acompressor=threshold=-16dB:ratio=3:attack=8:release=110:makeup=2dB,volume=1.18[vout]"
    subprocess.run(
        ["ffmpeg", "-y", *vo_inputs, "-filter_complex", fc_vo, "-map", "[vout]", "-t", str(TOTAL_DURATION), "-ar", "48000", "-ac", "2", vo_stem],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    print("Built _vo_stem.wav")

    # Step 2: Build clean combined SFX stem
    sfx_inputs = []
    sfx_filters = []
    sfx_labels = []
    s_idx = 0
    for fname, start_s, gain in SFX_EVENTS:
        fpath = os.path.join(AUDIO_DIR, fname)
        if not os.path.exists(fpath):
            print("WARN missing SFX:", fname)
            continue
        sfx_inputs.extend(["-i", fpath])
        ms = int(round(start_s * 1000))
        lbl = f"s{s_idx}"
        sfx_filters.append(f"[{s_idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={gain},adelay={ms}|{ms},apad=whole_dur={TOTAL_DURATION}[{lbl}]")
        sfx_labels.append(f"[{lbl}]")
        s_idx += 1

    sfx_stem = os.path.join(AUDIO_DIR, "_sfx_stem.wav")
    fc_sfx = ";".join(sfx_filters) + f";{''.join(sfx_labels)}amix=inputs={s_idx}:normalize=0,alimiter=limit=0.92[sout]"
    subprocess.run(
        ["ffmpeg", "-y", *sfx_inputs, "-filter_complex", fc_sfx, "-map", "[sout]", "-t", str(TOTAL_DURATION), "-ar", "48000", "-ac", "2", sfx_stem],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    print("Built _sfx_stem.wav")

    # Step 3: Sidechain-duck BGM under VO + mix VO + SFX + BGM -> loudnorm -14 LUFS
    bgm_path = os.path.join(AUDIO_DIR, "bgm_master.wav")
    master_wav = os.path.join(AUDIO_DIR, "master_audio.wav")
    master_mp3 = os.path.join(AUDIO_DIR, "master_audio.mp3")

    fc_master = (
        f"[0:a]volume=0.46,equalizer=f=1800:t=q:w=1.0:g=-2.5[bgm_eq];"
        f"[1:a]asplit=2[vo_sc][vo_mix];"
        f"[bgm_eq][vo_sc]sidechaincompress=threshold=0.02:ratio=5.5:attack=15:release=220:makeup=1[bgm_ducked];"
        f"[vo_mix][bgm_ducked][2:a]amix=inputs=3:weights='1.15 0.95 0.82':normalize=0,"
        f"afade=t=out:st={TOTAL_DURATION - 0.8:.2f}:d=0.8,"
        f"loudnorm=I=-14:TP=-1.2:LRA=7[m]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", bgm_path, "-i", vo_stem, "-i", sfx_stem, "-filter_complex", fc_master, "-map", "[m]", "-t", str(TOTAL_DURATION), "-ar", "48000", "-ac", "2", master_wav],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    # Also create MP3/AAC compatible check & clean up temp stems
    os.remove(vo_stem)
    os.remove(sfx_stem)

    vol_out = subprocess.check_output(
        ["ffmpeg", "-i", master_wav, "-af", "volumedetect", "-f", "null", "NUL"],
        stderr=subprocess.STDOUT, text=True
    )
    for line in vol_out.splitlines():
        if "mean_volume" in line or "max_volume" in line:
            print("MASTER:", line.strip())


if __name__ == "__main__":
    build_timeline_json()
    mix_master()
