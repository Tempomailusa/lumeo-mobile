import base64
import json
import subprocess
import time
import wave
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel
from google import genai

API_KEY = "AQ.Ab8RN6IzINLeIMAir_9aBnXI24pSAd92OtsaKuav6uCIf1PnDw"
client = genai.Client(api_key=API_KEY, http_options={"api_version": "v1beta"})

VOICES = json.loads(
    Path(r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\indian_voices.json").read_text()
)

SFX_LIB = Path(r"C:\Users\91958\Downloads\seo-youtube-studio\public\sfx\lib")
AUDIO_ROOT = Path(r"C:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\_shared_audio")
AUDIO_ROOT.mkdir(parents=True, exist_ok=True)

REELS = [
    {
        "id": "new01_scam_shatter",
        "voice_key": "cinephile_delhi",
        "style": (
            "Speak like an expressive, relatable 23-year-old Delhi Indian creator starting frustrated "
            "about fake links and then sounding hyped and relieved in crisp everyday Hinglish"
        ),
        "text": (
            "कल पंचायत सीज़न फाइव देखते टाइम दस फेक टेलीग्राम लिंक और पॉपअप ऐड्स ने दिमाग़ ख़राब कर दिया? "
            "<short pause> बस एक सेकंड! ये Lumeo ऐप खोलो — नाम सर्च किया, और पूरा सीज़न एचडी में रेडी! "
            "न कोई लॉगिन, न एक भी ऐड। लिंक चाहिए? कमेंट में 'LINK' लिख दो!"
        ),
        "display_words": [
            "Kal", "Panchayat S5", "dekhte time", "10 fake", "Telegram", "links", "aur", "popups",
            "ne dimaag", "kharab", "kiya?", "Bas", "1 sec!", "Ye Lumeo", "app", "kholo—",
            "search", "kiya,", "poora", "season", "HD ready!", "No", "login,", "zero", "ads.",
            "Comment", "LINK", "for", "app!"
        ],
        "bgm": "trap_glitch_relief",
        "sfx": [
            ("custom_negative_tap", 0.35, 0.72),
            ("custom_negative_tap", 2.15, 0.65),
            ("heavy_object_hit_and_body_thud", 4.60, 0.80),
            ("custom_fast_whoosh", 4.75, 0.82),
            ("custom_ui_click_1", 7.80, 0.70),
            ("custom_page_chime", 10.60, 0.72),
            ("custom_positive_win", 13.40, 0.75),
        ],
    },
    {
        "id": "new02_bill_shredder",
        "voice_key": "founder_mumbai",
        "style": (
            "Speak like a smart, sharp 26-year-old Mumbai tech creator giving an eye-opening money-saving "
            "tip in clean, fast-paced Indian Hinglish with confident emphasis on numbers"
        ),
        "text": (
            "एक सेकंड! नेटफ्लिक्स, प्राइम, हॉटस्टार — साल के अट्ठाईस हज़ार रुपये सिर्फ़ सब्सक्रिप्शन में जा रहे हैं? "
            "<short pause> रुक जाओ! दृश्यम थ्री हो या कोई भी नई मूवी, "
            "Lumeo पर बयालीस से ज़्यादा सोर्स जोड़कर सब कुछ एक सिंगल ऐप में फ़्री में देखो! "
            "लिंक चाहिए? कमेंट में 'LUMEO' लिखो!"
        ),
        "display_words": [
            "1 Sec!", "Netflix,", "Prime,", "Hotstar—", "saal ke", "₹28,800", "sirf", "subscriptions",
            "me jaa rahe?", "Ruk jao!", "Drishyam 3", "ho ya", "koi bhi", "nayi", "movie,",
            "Lumeo pe", "42+", "sources", "jodo,", "ek app", "me", "FREE", "dekho!",
            "Comment", "LUMEO!"
        ],
        "bgm": "apple_marimba_groove",
        "sfx": [
            ("cash_register_kaching", 0.90, 0.72),
            ("cash_register_kaching", 2.30, 0.65),
            ("custom_wood_impact", 4.95, 0.85),
            ("custom_air_whoosh", 5.20, 0.80),
            ("custom_ui_click_1", 8.90, 0.68),
            ("custom_positive_win", 12.60, 0.75),
        ],
    },
    {
        "id": "new03_3sec_speedrun",
        "voice_key": "creator_female_in",
        "style": (
            "Speak like an energetic, razor-sharp Indian female tech reviewer doing a live 3-second speed challenge "
            "in fast natural Hinglish with exciting momentum"
        ),
        "text": (
            "तीन सेकंड का चैलेंज! देखो कितनी तेज़ नई मूवी चलती है। "
            "ऐप खोला, अवेंजर्स डूम्सडे टाइप किया, फ़ोर के डुअल ऑडियो सेलेक्ट किया — "
            "और सीधा प्ले, वो भी ज़ीरो बफ़रिंग के साथ! ऑफ़लाइन डाउनलोड भी यहीं है। "
            "ऐप चाहिए? कमेंट में 'APP' लिखो!"
        ),
        "display_words": [
            "3 Sec", "Challenge!", "Dekho", "kitni", "tez", "nayi", "movie", "chalti hai.",
            "App khola,", "Avengers", "Doomsday", "type kiya,", "4K", "Dual Audio—",
            "seedha", "PLAY,", "ZERO", "buffer!", "Offline", "download", "bhi", "yahin!",
            "Comment", "APP!"
        ],
        "bgm": "speedrun_electronic_pulse",
        "sfx": [
            ("ding", 0.20, 0.72),
            ("custom_laptop_type", 2.90, 0.78),
            ("custom_ui_select", 5.30, 0.75),
            ("custom_deep_impact", 7.10, 0.84),
            ("custom_fast_whoosh", 7.20, 0.82),
            ("custom_positive_win", 12.10, 0.75),
        ],
    },
    {
        "id": "new04_tv_cast_cinema",
        "voice_key": "reviewer_deep_in",
        "style": (
            "Speak like a charismatic, relaxed Indian cinema lover with a rich warm voice comparing "
            "expensive theater tickets to chilling on the bed casting 4K movies to Smart TV"
        ),
        "text": (
            "दोस्त पाँच-पाँच सौ की टिकट लेके थियेटर जा रहे हैं... "
            "और मैंने घर के स्मार्ट टीवी पे बिस्तर में लेटे-लेटे मिर्ज़ापुर मूवी फ़ोर के में कास्ट कर ली! "
            "बस एक टैप में टीवी पे चलाओ या ऑफ़लाइन सेव करो। "
            "लिंक चाहिए? कमेंट में 'TV' लिख दो!"
        ),
        "display_words": [
            "Dost", "₹500", "ticket", "leke", "theatre", "jaa rahe...", "Aur", "maine",
            "ghar ke", "Smart TV", "pe", "Mirzapur", "Movie", "4K me", "CAST", "kar li!",
            "1 tap", "TV cast", "ya", "offline", "save.",
            "Comment", "TV!"
        ],
        "bgm": "cinema_brass_room",
        "sfx": [
            ("custom_deep_impact", 0.25, 0.78),
            ("custom_air_whoosh", 4.10, 0.80),
            ("custom_page_chime", 5.40, 0.76),
            ("custom_ui_click_1", 9.60, 0.72),
            ("custom_positive_win", 13.00, 0.75),
        ],
    },
    {
        "id": "new05_viral_dm_carousel",
        "voice_key": "anime_buff_in",
        "style": (
            "Speak like a super-hyped young Indian friend sharing an insider secret app in fast, punchy "
            "conversational Hinglish that drives curiosity and comments"
        ),
        "text": (
            "यार कल से दस दोस्त मैसेज करके पूछ रहे हैं कि ये आज आई नई सीरीज़ बिना सब्सक्रिप्शन कहाँ देख रहे हो? "
            "<short pause> सच बताऊं — ये ऐप प्ले स्टोर पे नहीं, सिर्फ़ डायरेक्ट लिंक से मिलता है! "
            "सारी नई सीरीज़ और मूवीज़ एक क्लिक में। लिंक के लिए कमेंट में 'DEKHO' लिखो!"
        ),
        "display_words": [
            "Kal se", "10 dost", "DM me", "pooch", "rahe—", "nayi", "series", "free", "kaha",
            "chal rahi?", "Sach", "bataun—", "ye app", "Play Store", "pe nahi,", "sirf",
            "DIRECT", "LINK", "se milta!", "All new", "series", "1 click", "me!",
            "Comment", "DEKHO!"
        ],
        "bgm": "modern_viral_bounce",
        "sfx": [
            ("custom_msg_pop", 0.35, 0.78),
            ("custom_msg_pop", 1.55, 0.76),
            ("custom_msg_pop", 2.95, 0.76),
            ("custom_fast_whoosh", 5.80, 0.84),
            ("custom_ui_click_1", 8.90, 0.72),
            ("custom_positive_win", 12.80, 0.76),
        ],
    },
]


def synth_voice(text: str, voice_id: str, style: str, out_raw: Path):
    for attempt in range(4):
        try:
            inter = client.interactions.create(
                model="gemini-3.8-flash-tts",
                input=[{
                    "type": "user_input",
                    "content": [{
                        "type": "text",
                        "text": text,
                        "annotations": [{
                            "type": "speech_metadata",
                            "style": style,
                        }],
                    }],
                }],
                response_format={"type": "audio"},
                generation_config={
                    "speech_config": [{"voice": voice_id}],
                },
            )
            raw = base64.b64decode(inter.output_audio.data)
            if raw[:4] == b"RIFF":
                out_raw.write_bytes(raw)
            else:
                if len(raw) % 2 == 1:
                    raw = raw[:-1]
                with wave.open(str(out_raw), "wb") as wf:
                    wf.setnchannels(1)
                    wf.setsampwidth(2)
                    wf.setframerate(24000)
                    wf.writeframes(raw)
            return
        except Exception as e:
            print(f"  TTS retry {attempt+1}: {e}", flush=True)
            time.sleep(4 + attempt * 4)
    raise RuntimeError("TTS failed")


def synth_bgm(kind: str, dur_s: float, out_wav: Path):
    sr = 48000
    n = int((dur_s + 1.0) * sr)
    t = np.arange(n) / sr
    rng = np.random.default_rng(abs(hash(kind)) % 99991)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    bpm_map = {
        "trap_glitch_relief": 124.0,
        "apple_marimba_groove": 116.0,
        "speedrun_electronic_pulse": 134.0,
        "cinema_brass_room": 108.0,
        "modern_viral_bounce": 128.0,
    }
    bpm = bpm_map.get(kind, 122.0)
    step_s = 60.0 / bpm / 4.0

    for step in range(int((dur_s + 0.6) / step_s)):
        pos = int(step * step_s * sr)
        if pos >= n:
            break
        b = step % 16

        if kind == "apple_marimba_groove":
            # Crisp marimba plucks + tight kick + shaker (clean daylight vibe!)
            notes = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33]
            if b in (0, 3, 6, 8, 11, 14):
                freq = notes[(step // 2) % len(notes)]
                mlen = min(int(0.18 * sr), n - pos)
                mt = np.arange(mlen) / sr
                m = (np.sin(2 * np.pi * freq * mt) + 0.25 * np.sin(2 * np.pi * freq * 2 * mt)) * np.exp(-mt * 18.0) * 0.28
                pan = 0.22 if step % 2 == 0 else -0.22
                l[pos:pos + mlen] += m * (1 - pan)
                r[pos:pos + mlen] += m * (1 + pan)
            if b in (0, 8):
                klen = min(int(0.18 * sr), n - pos)
                kt = np.arange(klen) / sr
                kf = 45.0 + 115.0 * np.exp(-kt * 36.0)
                k = np.sin(2 * np.pi * np.cumsum(kf) / sr) * np.exp(-kt * 12.0) * 0.42
                l[pos:pos + klen] += k
                r[pos:pos + klen] += k
        else:
            # Modern crisp punchy kick + perc + harmonic bass
            if b in (0, 6, 8, 12) or (kind == "speedrun_electronic_pulse" and b in (2, 10)):
                klen = min(int(0.24 * sr), n - pos)
                kt = np.arange(klen) / sr
                kf = 38.0 + 135.0 * np.exp(-kt * 34.0)
                k = np.tanh(np.sin(2 * np.pi * np.cumsum(kf) / sr) * 1.35) * np.exp(-kt * 10.0) * 0.50
                l[pos:pos + klen] += k
                r[pos:pos + klen] += k

            if step % 2 == 1:
                hlen = min(int(0.045 * sr), n - pos)
                ht = np.arange(hlen) / sr
                hat = np.diff(rng.normal(0, 1, hlen), prepend=0) * np.exp(-ht * 74.0) * 0.13
                pan = 0.25 if step % 4 == 1 else -0.25
                l[pos:pos + hlen] += hat * (1 - pan)
                r[pos:pos + hlen] += hat * (1 + pan)

            if b in (0, 4, 8, 12):
                blen = min(int(0.19 * sr), n - pos)
                bt = np.arange(blen) / sr
                roots = [41.20, 46.25, 49.00, 43.65]
                root = roots[(step // 16) % len(roots)]
                bs = np.tanh(np.sin(2 * np.pi * root * bt) * 1.45 + 0.35 * np.sin(2 * np.pi * root * 2 * bt)) * np.exp(-bt * 8.5) * 0.32
                l[pos:pos + blen] += bs
                r[pos:pos + blen] += bs

    pad_f = 110.0 if kind == "cinema_brass_room" else 130.81
    pad = (np.sin(2 * np.pi * pad_f * t) * 0.08 + np.sin(2 * np.pi * pad_f * 1.5 * t) * 0.06)
    l += pad
    r += np.roll(pad, 75)

    fade = np.minimum(1.0, t / 0.12) * np.minimum(1.0, np.maximum(0.0, (len(t) / sr - t) / 0.75))
    stereo = np.vstack([np.clip(np.tanh(l * 1.05) * 0.65 * fade, -0.95, 0.95), np.clip(np.tanh(r * 1.05) * 0.65 * fade, -0.95, 0.95)])
    interleaved = np.empty((n * 2,), dtype=np.int16)
    interleaved[0::2] = (stereo[0] * 32767.0).astype(np.int16)
    interleaved[1::2] = (stereo[1] * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(interleaved.tobytes())


def map_words(disp: list, wh: list, dur: float):
    if not wh:
        step = dur / max(1, len(disp))
        return [{"w": w, "s": round(i * step, 3), "e": round((i + 1) * step, 3)} for i, w in enumerate(disp)]
    n_d, n_w = len(disp), len(wh)
    res = []
    for i, dw in enumerate(disp):
        wi = min(n_w - 1, int(round((i / max(1, n_d - 1)) * (n_w - 1)))) if n_d > 1 else 0
        s = wh[wi]["s"]
        e = wh[wi]["e"]
        if res and s < res[-1]["s"]:
            s = res[-1]["e"]
        res.append({"w": dw, "s": round(s, 3), "e": round(max(s + 0.14, min(dur, e)), 3)})
    return res


def mix_master(vo_wav: Path, bgm_wav: Path, sfx_events: list, dur: float, out_master: Path):
    ducked = out_master.with_name(f"_{out_master.stem}_ducked.wav")
    fc_duck = (
        f"[0:a]volume=0.25[b];"
        f"[1:a]apad=whole_dur={dur}[vsc];"
        f"[b][vsc]sidechaincompress=threshold=0.015:ratio=6:attack=12:release=200:makeup=1[bd];"
        f"[bd]afade=t=out:st={max(0.2, dur - 0.8):.2f}:d=0.8[bout]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(bgm_wav), "-i", str(vo_wav), "-filter_complex", fc_duck,
         "-map", "[bout]", "-t", str(dur), "-ar", "48000", "-ac", "2", str(ducked)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    sfx_inputs, sfx_filters, sfx_labels = [], [], []
    idx = 0
    for sname, sec, gain in sfx_events:
        fp = SFX_LIB / f"{sname}.wav"
        if not fp.exists():
            continue
        sfx_inputs.extend(["-i", str(fp)])
        ms = int(round(sec * 1000))
        sfx_filters.append(f"[{idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={gain},adelay={ms}|{ms},apad=whole_dur={dur}[s{idx}]")
        sfx_labels.append(f"[s{idx}]")
        idx += 1

    sfx_tmp = out_master.with_name(f"_{out_master.stem}_sfx.wav")
    fc_s = ";".join(sfx_filters) + f";{''.join(sfx_labels)}amix=inputs={idx}:normalize=0,alimiter=limit=0.92[sout]"
    subprocess.run(
        ["ffmpeg", "-y", *sfx_inputs, "-filter_complex", fc_s, "-map", "[sout]",
         "-t", str(dur), "-ar", "48000", "-ac", "2", str(sfx_tmp)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )

    fc_m = (
        f"[0:a]apad=whole_dur={dur}[v];"
        f"[1:a]apad=whole_dur={dur}[b];"
        f"[v][b][2:a]amix=inputs=3:weights='1.14 0.90 0.82':normalize=0,"
        f"loudnorm=I=-14:TP=-1.2:LRA=7[out]"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(vo_wav), "-i", str(ducked), "-i", str(sfx_tmp),
         "-filter_complex", fc_m, "-map", "[out]", "-t", str(dur), "-ar", "48000", "-ac", "2", str(out_master)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    ducked.unlink(missing_ok=True)
    sfx_tmp.unlink(missing_ok=True)


def main():
    whisper = WhisperModel("base", device="cpu", compute_type="int8", local_files_only=True)
    for r in REELS:
        rid = r["id"]
        vid = VOICES[r["voice_key"]]
        raw = AUDIO_ROOT / f"_{rid}_raw.wav"
        vo = AUDIO_ROOT / f"{rid}_vo.wav"
        bgm = AUDIO_ROOT / f"{rid}_bgm.wav"
        master = AUDIO_ROOT / f"{rid}_master.wav"
        manifest_path = AUDIO_ROOT / f"{rid}_manifest.json"

        print(f"=== Synth {rid} ({r['voice_key']}: {vid}) ===", flush=True)
        synth_voice(r["text"], vid, r["style"], raw)

        subprocess.run([
            "ffmpeg", "-y", "-i", str(raw),
            "-af", "silenceremove=start_periods=1:start_threshold=-45dB,highpass=f=85,equalizer=f=2800:t=q:w=1.2:g=2.5,acompressor=threshold=-16dB:ratio=3:attack=8:release=110,loudnorm=I=-15:TP=-1.5:LRA=7",
            "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(vo)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        raw.unlink(missing_ok=True)

        dur = round(float(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(vo)
        ], text=True).strip()), 3)
        total_sec = round(max(dur + 1.2, 15.0), 2)

        segs, _ = whisper.transcribe(str(vo), word_timestamps=True)
        wh = [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in (s.words or [])]
        mapped = map_words(r["display_words"], wh, dur)

        synth_bgm(r["bgm"], total_sec, bgm)
        mix_master(vo, bgm, r["sfx"], total_sec, master)

        manifest = {
            "id": rid,
            "voiceId": vid,
            "durationSec": dur,
            "totalSec": total_sec,
            "frames30": int(round(total_sec * 30)),
            "words": mapped,
        }
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"READY {rid}: vo={dur}s total={total_sec}s words={len(mapped)}", flush=True)


if __name__ == "__main__":
    main()
