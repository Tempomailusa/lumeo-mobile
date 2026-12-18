import subprocess
from pathlib import Path

RAW = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\_shared_clips\raw")
OUT = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\_shared_clips\ready")
OUT.mkdir(parents=True, exist_ok=True)

# Pick clean non-slate segments verified from contact sheets (no TVF/Netflix/Produced-by slates)
SPECS = {
    "panchayat_s5": {
        "crop": "crop=1920:1080:0:0",
        "cuts": [(31.0, 2.5), (43.5, 2.5), (56.5, 2.5), (82.0, 2.5), (96.0, 2.5), (109.0, 2.5), (120.0, 3.0)],
    },
    "drishyam_3": {
        "crop": "crop=1920:806:0:138",
        "cuts": [(30.5, 2.4), (44.0, 2.6), (57.0, 2.4), (71.0, 2.6), (84.0, 2.6), (114.0, 2.6), (128.0, 2.8)],
    },
    "avengers_doomsday": {
        "crop": "crop=1920:804:0:138",
        "cuts": [(19.0, 2.3), (44.0, 2.3), (57.0, 2.3), (71.0, 2.3), (84.0, 2.4), (108.0, 2.6), (121.0, 3.8)],
    },
    "mirzapur_movie": {
        "crop": "crop=1920:804:0:138",
        "cuts": [(21.0, 2.4), (45.0, 2.4), (58.0, 2.6), (72.0, 2.4), (96.0, 2.4), (109.0, 2.6), (122.0, 3.2)],
    },
    "o_saathi_re": {
        "crop": "crop=1920:872:0:104",
        "cuts": [(20.0, 2.4), (33.0, 2.5), (46.0, 2.5), (59.0, 2.5), (85.0, 2.5), (110.0, 2.6), (123.0, 3.0)],
    },
}

for name, spec in SPECS.items():
    src = RAW / f"{name}.mp4"
    tmp_parts = []
    # Build crisp 1280x720 landscape montage (zero black bars, fast 30fps)
    out_land = OUT / f"{name}_land.mp4"
    # Build crisp 1080x1920 vertical montage (clean center-crop, zero black bars)
    out_port = OUT / f"{name}_port.mp4"

    # Extract fast GOP cuts and concat via filter_complex directly into both variants cleanly
    inputs = []
    fl_land = []
    fl_port = []
    for i, (ss, dur) in enumerate(spec["cuts"]):
        inputs.extend(["-ss", str(ss), "-t", str(dur), "-i", str(src)])
        fl_land.append(
            f"[{i}:v]{spec['crop']},scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30,format=yuv420p[vl{i}]"
        )
        fl_port.append(
            f"[{i}:v]{spec['crop']},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vp{i}]"
        )

    n = len(spec["cuts"])
    if not out_land.exists():
        fc_l = ";".join(fl_land) + ";" + "".join(f"[vl{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vout]"
        subprocess.run(
            ["ffmpeg", "-y", *inputs, "-filter_complex", fc_l, "-map", "[vout]",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_land)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
    if not out_port.exists():
        fc_p = ";".join(fl_port) + ";" + "".join(f"[vp{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vout]"
        subprocess.run(
            ["ffmpeg", "-y", *inputs, "-filter_complex", fc_p, "-map", "[vout]",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out_port)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
    print(f"READY {name}: land={out_land.stat().st_size//1024}KB port={out_port.stat().st_size//1024}KB")
