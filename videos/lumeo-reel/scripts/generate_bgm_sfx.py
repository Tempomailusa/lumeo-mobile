import os
import shutil
import wave
import numpy as np

ROOT = r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\lumeo-reel"
AUDIO_DIR = os.path.join(ROOT, "assets", "audio")
BUNDLED_SFX_DIR = r"c:\Users\91958\Downloads\temp mail scripts\.agents\skills\media-use\audio\assets\sfx"
os.makedirs(AUDIO_DIR, exist_ok=True)

SR = 48000


def write_wav(path: str, stereo: np.ndarray):
    """stereo shape: (2, N) float in [-1, 1]"""
    stereo = np.clip(stereo, -0.99, 0.99)
    interleaved = np.empty((stereo.shape[1] * 2,), dtype=np.int16)
    interleaved[0::2] = (stereo[0] * 32767.0).astype(np.int16)
    interleaved[1::2] = (stereo[1] * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())


def one_pole_lp(sig: np.ndarray, cutoff_hz: float) -> np.ndarray:
    rc = 1.0 / (2.0 * np.pi * cutoff_hz)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = np.zeros_like(sig)
    y = 0.0
    for i in range(len(sig)):
        y += alpha * (sig[i] - y)
        out[i] = y
    return out


def gen_bgm(duration_s: float = 42.0):
    bpm = 124.0
    beat_s = 60.0 / bpm
    step_s = beat_s / 4.0  # 16th note
    n_samples = int(duration_s * SR)
    t = np.arange(n_samples) / SR

    rng = np.random.default_rng(42)
    left = np.zeros(n_samples, dtype=np.float64)
    right = np.zeros(n_samples, dtype=np.float64)

    # Chord roots in Hz (F minor: F1=43.65, Db1=34.65, Eb1=38.89, C1=32.70)
    prog_roots = [43.65, 43.65, 34.65, 38.89]
    arp_ratios = [1.0, 1.5, 2.0, 2.378, 3.0, 2.378, 2.0, 1.5]  # F minor pentatonic/natural

    total_steps = int(duration_s / step_s)

    for step in range(total_steps):
        pos = int(step * step_s * SR)
        if pos >= n_samples:
            break
        bar = step // 16
        in_bar = step % 16
        root = prog_roots[bar % len(prog_roots)]

        # Intro filter/arrangement ramp: sparse first 4 beats, full groove afterwards
        energy = 0.72 if bar == 0 else 1.0

        # 1. Punchy Kick on beats 0, 4, 8, 12 (+ syncopated ghost on step 14 every 2nd bar)
        if in_bar in (0, 4, 8, 12) or (bar % 2 == 1 and in_bar == 14):
            klen = min(int(0.28 * SR), n_samples - pos)
            kt = np.arange(klen) / SR
            f_inst = 44.0 + 115.0 * np.exp(-kt * 32.0)
            phase = 2.0 * np.pi * np.cumsum(f_inst) / SR
            env = np.exp(-kt * 10.5) * np.minimum(1.0, kt / 0.002)
            click = rng.normal(0, 0.28, klen) * np.exp(-kt * 160.0)
            kick = (np.sin(phase) * 0.9 + click) * env * 0.58 * (0.75 if in_bar == 14 else 1.0)
            left[pos:pos + klen] += kick
            right[pos:pos + klen] += kick

        # 2. Tight Trap/Electronic Clap-Snare on beats 4 & 12
        if in_bar in (4, 12) and bar >= 1:
            slen = min(int(0.22 * SR), n_samples - pos)
            st = np.arange(slen) / SR
            body = np.sin(2.0 * np.pi * 185.0 * st * np.exp(-st * 6.0)) * np.exp(-st * 24.0) * 0.35
            noise_burst = rng.normal(0, 1, slen) * np.exp(-st * 22.0)
            # Band-emphasize snare noise via simple difference
            hp_noise = np.diff(noise_burst, prepend=0.0) * 0.65 + noise_burst * 0.35
            env = np.minimum(1.0, st / 0.0015)
            s_l = (body + hp_noise * 0.42) * env * 0.42
            s_r = (body + np.roll(hp_noise, 3) * 0.42) * env * 0.42
            left[pos:pos + slen] += s_l
            right[pos:pos + slen] += s_r

        # 3. Crisp 16th Hi-Hats (stereo width + velocity swing)
        if in_bar % 2 == 0 or (bar >= 2 and in_bar in (3, 7, 11, 15)):
            hlen = min(int(0.055 * SR), n_samples - pos)
            ht = np.arange(hlen) / SR
            accent = 1.0 if in_bar % 4 == 2 else 0.52
            n = rng.normal(0, 1, hlen)
            hat = np.diff(n, n=2, prepend=[0.0, 0.0]) * np.exp(-ht * 75.0) * 0.14 * accent * energy
            pan = 0.18 if (in_bar % 4 == 0) else -0.18
            left[pos:pos + hlen] += hat * (1.0 - pan)
            right[pos:pos + hlen] += hat * (1.0 + pan)

        # 4. Warm Rolling Sub-Bass + Octave Pluck on off-beats & downbeats
        if in_bar in (0, 3, 6, 8, 10, 14):
            blen = min(int(0.26 * SR), n_samples - pos)
            bt = np.arange(blen) / SR
            b_env = np.minimum(1.0, bt / 0.008) * np.exp(-bt * 6.2)
            sub = np.sin(2.0 * np.pi * root * bt) * 0.55 + np.sin(2.0 * np.pi * (root * 2.0) * bt) * 0.25
            bass = np.tanh(sub * 1.4) * b_env * 0.42
            left[pos:pos + blen] += bass
            right[pos:pos + blen] += bass

        # 5. Soft Amber Arp Pluck (above kick, stays clean out of vocal midrange via crisp high harmonic tint)
        if bar >= 1 and in_bar % 2 == 0:
            alen = min(int(0.24 * SR), n_samples - pos)
            at = np.arange(alen) / SR
            note_hz = root * 8.0 * arp_ratios[(step // 2) % len(arp_ratios)]  # octave 4 (~350-1000Hz soft bell/pluck)
            a_env = np.minimum(1.0, at / 0.004) * np.exp(-at * 11.0)
            pluck = (
                0.60 * np.sin(2.0 * np.pi * note_hz * at)
                + 0.25 * np.sin(2.0 * np.pi * note_hz * 2.0 * at) * np.exp(-at * 18.0)
                + 0.10 * np.sin(2.0 * np.pi * note_hz * 3.0 * at) * np.exp(-at * 28.0)
            ) * a_env * 0.12 * energy
            pan = 0.28 * np.sin(step * 0.7)
            left[pos:pos + alen] += pluck * (1.0 - pan)
            right[pos:pos + alen] += pluck * (1.0 + pan)

    # 6. Lush Warm Minor Pad Bed underneath (low-level glue)
    pad_l = np.zeros(n_samples, dtype=np.float64)
    pad_r = np.zeros(n_samples, dtype=np.float64)
    for bar in range(int(duration_s / (step_s * 16)) + 1):
        b_start = int(bar * 16 * step_s * SR)
        b_end = min(n_samples, int((bar + 1) * 16 * step_s * SR))
        if b_start >= n_samples:
            break
        pt = np.arange(b_end - b_start) / SR
        root = prog_roots[bar % len(prog_roots)] * 4.0  # F3 (~174Hz)
        # Minor triad: 1, m3 (1.1892), 5 (1.4983)
        chord_l = (
            np.sin(2 * np.pi * root * pt)
            + 0.7 * np.sin(2 * np.pi * (root * 1.1892 * 1.003) * pt)
            + 0.6 * np.sin(2 * np.pi * (root * 1.4983 * 0.997) * pt)
        )
        chord_r = (
            np.sin(2 * np.pi * (root * 1.002) * pt)
            + 0.7 * np.sin(2 * np.pi * (root * 1.1892 * 0.997) * pt)
            + 0.6 * np.sin(2 * np.pi * (root * 1.4983 * 1.003) * pt)
        )
        fade = np.minimum(1.0, pt / 0.15) * np.minimum(1.0, (pt[-1] - pt + 0.001) / 0.15)
        pad_l[b_start:b_end] = chord_l * fade * 0.065
        pad_r[b_start:b_end] = chord_r * fade * 0.065

    mix_l = left + pad_l
    mix_r = right + pad_r

    # Soft mastering saturation & gentle fade-in / fade-out
    mix_l = np.tanh(mix_l * 1.1) * 0.85
    mix_r = np.tanh(mix_r * 1.1) * 0.85

    fade_in = np.minimum(1.0, t / 0.15)
    fade_out = np.minimum(1.0, np.maximum(0.0, (duration_s - t) / 1.2))
    mix_l *= fade_in * fade_out
    mix_r *= fade_in * fade_out

    write_wav(os.path.join(AUDIO_DIR, "bgm_master.wav"), np.vstack([mix_l, mix_r]))
    print("Generated bgm_master.wav")


def gen_custom_sfx():
    # 1. sfx_shatter_drop.wav (1.4s): glass/digital shatter burst + heavy sub drop
    dur = 1.4
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(7)
    sub_f = 34.0 + 75.0 * np.exp(-t * 6.5)
    sub = np.sin(2.0 * np.pi * np.cumsum(sub_f) / SR) * np.exp(-t * 3.0) * 0.72
    shatter = np.zeros(n)
    for ms in (0, 22, 48, 75, 115, 160):
        idx = int(ms / 1000.0 * SR)
        clen = min(int(0.18 * SR), n - idx)
        ct = np.arange(clen) / SR
        ping_f = rng.uniform(1900, 5200)
        shatter[idx:idx + clen] += (
            np.sin(2 * np.pi * ping_f * ct) * 0.25 + rng.normal(0, 0.25, clen)
        ) * np.exp(-ct * 28.0)
    l = np.tanh((sub + shatter) * 1.15) * 0.88
    r = np.tanh((sub + np.roll(shatter, 90)) * 1.15) * 0.88
    write_wav(os.path.join(AUDIO_DIR, "sfx_shatter_drop.wav"), np.vstack([l, r]))

    # 2. sfx_tech_ticks.wav (1.1s): 10 accelerating crisp metallic UI ticks for 42+ counter
    dur2 = 1.1
    n2 = int(dur2 * SR)
    l2 = np.zeros(n2)
    r2 = np.zeros(n2)
    for i in range(10):
        pos = int((0.02 + i * 0.088) * SR)
        tlen = min(int(0.04 * SR), n2 - pos)
        tt = np.arange(tlen) / SR
        freq = 1200.0 + i * 160.0
        tick = np.sin(2 * np.pi * freq * tt) * np.exp(-tt * 95.0) * 0.48
        pan = (i % 2 - 0.5) * 0.35
        l2[pos:pos + tlen] += tick * (1.0 - pan)
        r2[pos:pos + tlen] += tick * (1.0 + pan)
    write_wav(os.path.join(AUDIO_DIR, "sfx_tech_ticks.wav"), np.vstack([l2, r2]))

    # 3. sfx_dm_send.wav (0.65s): bright double shimmer whoosh for CTA "LINK -> DM"
    dur3 = 0.65
    n3 = int(dur3 * SR)
    t3 = np.arange(n3) / SR
    up_f = 520.0 + 1380.0 * (t3 / dur3) ** 0.7
    chime1 = np.sin(2 * np.pi * 880.0 * t3) * np.exp(-t3 * 12.0) * 0.32
    t3b = np.maximum(0.0, t3 - 0.11)
    chime2 = np.where(t3 >= 0.11, np.sin(2 * np.pi * 1318.5 * t3b) * np.exp(-t3b * 9.0) * 0.38, 0.0)
    sweep = np.sin(2 * np.pi * np.cumsum(up_f) / SR) * np.exp(-t3 * 6.0) * 0.18
    sig = chime1 + chime2 + sweep
    write_wav(os.path.join(AUDIO_DIR, "sfx_dm_send.wav"), np.vstack([sig, np.roll(sig, 45)]))
    print("Generated custom SFX WAVs")


def copy_bundled_sfx():
    wanted = [
        "impact-bass-1.mp3",
        "impact-bass-2.mp3",
        "whoosh-cinematic.mp3",
        "whoosh-short.mp3",
        "whoosh.mp3",
        "riser.mp3",
        "glitch-1.mp3",
        "glitch-2.mp3",
        "pop.mp3",
        "sparkle.mp3",
        "notification.mp3",
        "typing.mp3",
        "chime.mp3",
        "click-soft.mp3",
    ]
    for f in wanted:
        src = os.path.join(BUNDLED_SFX_DIR, f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(AUDIO_DIR, f))
    print("Copied bundled SFX library")


if __name__ == "__main__":
    gen_bgm(42.0)
    gen_custom_sfx()
    copy_bundled_sfx()
