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

VOICES = json.loads(Path(r"C:\Users\91958\.gemini\antigravity\brain\553c2514-4935-4117-8c80-5d2111582814\scratch\indian_voices.json").read_text())

STUDIO_BASE = Path(r"C:\Users\91958\Downloads\seo-youtube-studio")
AUDIO_OUT = STUDIO_BASE / "public" / "lumeo" / "ae_audio"
MANIFEST_OUT = STUDIO_BASE / "assets" / "audio"
SFX_LIB = STUDIO_BASE / "public" / "sfx" / "lib"
AUDIO_OUT.mkdir(parents=True, exist_ok=True)
MANIFEST_OUT.mkdir(parents=True, exist_ok=True)

REELS = [
    {
        "id": "ae01_pushpa_south",
        "voice_key": "cinephile_delhi",
        "style": "energetic, punchy native Indian Delhi creator tone in Hinglish, excited hook delivery",
        "text": (
            "भाई, अगर तुम्हें भी पुष्पा टू या कोई भी नई साउथ हिंदी डब्ड मूवी सबसे पहले फ़ोर के में देखनी है, "
            "तो अब चार जगह लिंक ढूंढना बंद करो! मैंने खुद ये Lumeo ऐप डेवलप किया है — "
            "बस नाम सर्च करो, प्ले करो, या डाउनलोड मारो। "
            "ऐप चाहिए? तो कमेंट में 'LINK' लिख दो — अभी डीएम भेजता हूं!"
        ),
        "display_words": [
            "Bhai,", "agar", "Pushpa 2", "ya", "koi bhi", "nayi", "South Hindi", "movie", "sabse", "pehle",
            "4K me", "dekhni hai,", "toh", "fake links", "dhoondhna", "band", "karo!",
            "Maine", "khud", "ye", "Lumeo", "app", "develop", "kiya hai—",
            "naam", "search", "karo,", "play", "karo,", "ya", "download!",
            "App", "chahiye?", "Comment", "me", "LINK", "likho—", "DM", "aa", "jayega!"
        ],
        "bgm": "epic_action_drums",
    },
    {
        "id": "ae02_founder_story",
        "voice_key": "founder_mumbai",
        "style": "confident, authentic young Indian tech founder from Mumbai sharing his own built app in natural Hinglish",
        "text": (
            "सच बताऊं? जब भी कोई नई हॉलीवुड मूवी आती है, तो लोग दस फेक वेबसाइट्स पर क्लिक करके थक जाते हैं! "
            "इसीलिए मैंने खुद Lumeo बिल्ड किया है — एक सिंगल ग्लास ऐप जहां तुम बयालीस से ज़्यादा सोर्स जोड़कर "
            "अपनी मनचाही मूवी, फ़ोर के क्वालिटी और डुअल ऑडियो में तुरंत चला सकते हो! "
            "ट्राई करना है? कमेंट में 'LINK' डाल दो!"
        ),
        "display_words": [
            "Sach", "bataun?", "Jab bhi", "nayi", "Hollywood", "movie", "aati hai,", "log", "10", "fake", "sites", "pe",
            "thak", "jaate", "hain!", "Isiliye", "maine", "khud", "Lumeo", "build", "kiya hai—",
            "42+", "sources", "jodo,", "aur", "koi bhi", "movie", "4K", "Dual Audio", "me", "chalao!",
            "Try", "karna", "hai?", "Comment", "me", "LINK", "daal", "do!"
        ],
        "bgm": "trailer_bass_pulse",
    },
    {
        "id": "ae03_webseries_binge",
        "voice_key": "creator_female_in",
        "style": "smart, upbeat modern Indian female tech & OTT creator speaking crisp Hinglish with clear Indian intonation",
        "text": (
            "कोई भी नई वेब सीरीज़ आते ही सबका यही सवाल होता है — भाई, एक ही जगह सारे एपिसोड एचडी में कहां मिलेंगे? "
            "सिंपल है! हमने जो Lumeo ऐप बनाया है, वहां बस सीरीज़ का नाम लिखो, पूरा सीज़न डुअल ऑडियो में रेडी मिलेगा, "
            "वो भी डायरेक्ट स्मार्ट टीवी कास्ट के साथ! लिंक के लिए कमेंट में 'LINK' लिखो!"
        ),
        "display_words": [
            "Koi bhi", "nayi", "Web Series", "aate hi", "sab", "poochte", "hain—",
            "saare", "episodes", "HD me", "kaha", "milenge?", "Simple", "hai!",
            "Hamne", "jo", "Lumeo", "app", "banaya hai,", "bas", "title", "likho—",
            "poora", "season", "Dual Audio", "+ Smart TV", "Cast", "ke saath", "ready!",
            "Comment", "me", "LINK", "likho!"
        ],
        "bgm": "thriller_synth_tension",
    },
    {
        "id": "ae04_anime_hollywood",
        "voice_key": "anime_buff_in",
        "style": "hyped, fast-paced young Indian anime & cinema creator speaking natural Indian Hinglish",
        "text": (
            "सुनो! अगर तुमको फ़ोर के एनीमे और हॉलीवुड ब्लॉकबस्टर एक ही ऐप में बिना बफ़रिंग के देखने हैं — "
            "तो मेरे बनाए हुए Lumeo ऐप को एक बार ट्राई करके देखो! "
            "इनबिल्ट एंटी डीपीआई और फ़ास्ट सर्वर्स के साथ स्मूद प्लेबैक मिलता है! "
            "डाउनलोड लिंक चाहिए? नीचे कमेंट में 'LINK' टाइप करो!"
        ),
        "display_words": [
            "Suno!", "Agar", "tumko", "4K Anime", "aur", "Hollywood", "ek hi", "app me",
            "bina", "buffering", "ke", "dekhne", "hain—",
            "toh", "mere", "banaye", "hue", "Lumeo", "app ko", "try", "karo!",
            "Inbuilt", "Anti-DPI", "+", "Fast Servers!",
            "Download", "link", "chahiye?", "Comment", "LINK!"
        ],
        "bgm": "phonk_amv_drive",
    },
    {
        "id": "ae05_kalki_offline_tv",
        "voice_key": "reviewer_deep_in",
        "style": "deep, authoritative Indian cinema & tech reviewer voice with crisp native Indian cadence",
        "text": (
            "चाहे ट्रैवल के टाइम फ़ोन में मूवी डाउनलोड रखनी हो, या घर आकर बड़ी स्मार्ट टीवी स्क्रीन पर सिनेमा देखना हो — "
            "मैंने Lumeo को इसी काम के लिए डिज़ाइन किया है! हर नई मूवी और सीरीज़ एक क्लिक में। "
            "ऐप का ऑफिशियल लिंक चाहिए? रील सेव करो और कमेंट में 'LINK' लिखो!"
        ),
        "display_words": [
            "Chahe", "travel me", "offline", "movie", "download", "rakhni ho,",
            "ya", "ghar pe", "Smart TV", "screen pe", "cinema—",
            "maine", "Lumeo", "isi", "liye", "design", "kiya hai!",
            "Har", "nayi", "movie &", "series", "1 click", "me!",
            "Official", "link", "chahiye?", "Reel", "save", "karo,", "comment", "LINK!"
        ],
        "bgm": "scifi_sub_orchestra",
    },
]


def synth_indian_voice(text: str, voice_id: str, style: str, out_raw: Path):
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
            print(f"  retry {attempt+1}: {e}", flush=True)
            time.sleep(5 + attempt * 5)
    raise RuntimeError("Voice synth failed")


def synth_trailer_bgm(kind: str, dur_s: float, out_wav: Path):
    sr = 48000
    n = int((dur_s + 1.5) * sr)
    t = np.arange(n) / sr
    rng = np.random.default_rng(abs(hash(kind)) % 9999)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    bpm = 132.0 if kind in ("phonk_amv_drive", "epic_action_drums") else 120.0
    step_s = 60.0 / bpm / 4.0

    for step in range(int((dur_s + 1.2) / step_s)):
        pos = int(step * step_s * sr)
        if pos >= n:
            break
        in_b = step % 16
        # Heavy cinema Taiko / trailer kick + sub impact
        if in_b in (0, 6, 8, 12) or (kind == "epic_action_drums" and in_b in (3, 10)):
            klen = min(int(0.28 * sr), n - pos)
            kt = np.arange(klen) / sr
            f = 38.0 + 135.0 * np.exp(-kt * 32.0)
            kick = np.tanh(np.sin(2 * np.pi * np.cumsum(f) / sr) * 1.4) * np.exp(-kt * 9.5) * 0.55
            l[pos:pos + klen] += kick
            r[pos:pos + klen] += kick
        # Crisp cinematic percussion tick / rim / hat
        if step % 2 == 1:
            hlen = min(int(0.05 * sr), n - pos)
            ht = np.arange(hlen) / sr
            hat = np.diff(rng.normal(0, 1, hlen), prepend=0) * np.exp(-ht * 72.0) * 0.14
            pan = 0.25 if step % 4 == 1 else -0.25
            l[pos:pos + hlen] += hat * (1 - pan)
            r[pos:pos + hlen] += hat * (1 + pan)
        # Tense dark bass pulse (D minor / F minor)
        if in_b in (0, 2, 4, 8, 10, 14):
            blen = min(int(0.20 * sr), n - pos)
            bt = np.arange(blen) / sr
            root = 41.20 if (step // 16) % 2 == 0 else 49.00
            bass = np.tanh(np.sin(2 * np.pi * root * bt) * 1.5 + 0.4 * np.sin(2 * np.pi * root * 2 * bt)) * np.exp(-bt * 8.0) * 0.34
            l[pos:pos + blen] += bass
            r[pos:pos + blen] += bass

    # Deep cinema brass/string drone underneath
    drone = (
        np.sin(2 * np.pi * 82.41 * t) * 0.10
        + np.sin(2 * np.pi * 123.47 * t) * 0.08
        + np.sin(2 * np.pi * 164.81 * t) * 0.05
    )
    l += drone
    r += np.roll(drone, 90)
    l = np.tanh(l * 1.1) * 0.65
    r = np.tanh(r * 1.1) * 0.65
    fade = np.minimum(1.0, t / 0.15) * np.minimum(1.0, np.maximum(0.0, (len(t) / sr - t) / 0.8))
    stereo = np.vstack([np.clip(l * fade, -0.95, 0.95), np.clip(r * fade, -0.95, 0.95)])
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


def main():
    whisper = WhisperModel("base", device="cpu", compute_type="int8", local_files_only=True)
    for r in REELS:
        rid = r["id"]
        vid = VOICES[r["voice_key"]]
        raw = AUDIO_OUT / f"_{rid}_raw.wav"
        vo = AUDIO_OUT / f"{rid}_vo.wav"
        bgm = AUDIO_OUT / f"{rid}_bgm.wav"
        ducked = AUDIO_OUT / f"{rid}_bgm_ducked.wav"

        print(f"=== Synth {rid} using {r['voice_key']} ({vid}) ===", flush=True)
        synth_indian_voice(r["text"], vid, r["style"], raw)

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
        total_sec = round(dur + 1.0, 2)

        segs, _ = whisper.transcribe(str(vo), word_timestamps=True)
        wh = [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)} for s in segs for w in (s.words or [])]
        mapped = map_words(r["display_words"], wh, dur)

        synth_trailer_bgm(r["bgm"], total_sec, bgm)
        fc = (
            f"[0:a]volume=0.25[b];"
            f"[1:a]apad=whole_dur={total_sec}[vsc];"
            f"[b][vsc]sidechaincompress=threshold=0.015:ratio=6:attack=12:release=200:makeup=1[bd];"
            f"[bd]afade=t=out:st={max(0.2, total_sec - 0.8):.2f}:d=0.8[bout]"
        )
        subprocess.run([
            "ffmpeg", "-y", "-i", str(bgm), "-i", str(vo), "-filter_complex", fc,
            "-map", "[bout]", "-t", str(total_sec), "-ar", "48000", "-ac", "2", str(ducked)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        manifest = {
            "id": rid,
            "voiceId": vid,
            "voFile": f"lumeo/ae_audio/{rid}_vo.wav",
            "bgmFile": f"lumeo/ae_audio/{rid}_bgm_ducked.wav",
            "durationSec": dur,
            "totalSec": total_sec,
            "frames30": int(round(total_sec * 30)),
            "words": mapped,
        }
        (MANIFEST_OUT / f"lumeo_{rid}.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"READY {rid}: {dur}s -> {manifest['frames30']} frames | {len(wh)} whisper tokens", flush=True)


if __name__ == "__main__":
    main()
