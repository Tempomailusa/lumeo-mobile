import asyncio
import json
import os
import subprocess
import edge_tts

OUT_DIR = r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos\lumeo-reel\assets\audio"
os.makedirs(OUT_DIR, exist_ok=True)

BEATS = [
    {
        "id": "vo_01_hook",
        "text": "महंगे ओटीटी सब्सक्रिप्शन से परेशान हो? अब सारी नई मूवीज़ और वेब सीरीज़, एक ही ऐप में — बिल्कुल फ्री!",
    },
    {
        "id": "vo_02_intro",
        "text": "मिलिए लूमियो से। बिना एक भी विज्ञापन के, प्रीमियम ग्लास डिज़ाइन वाला सबसे तेज़ मीडिया प्लेयर।",
    },
    {
        "id": "vo_03_plugins",
        "text": "एक क्लिक में बयालीस से ज़्यादा सोर्स जोड़ें — बॉलीवुड, हॉलीवुड, हिंदी डब्ड और फ़ोर के एनीमे सब कुछ!",
    },
    {
        "id": "vo_04_search",
        "text": "कोई भी मूवी या सीरीज़ सर्च करें — सारे सर्वर्स, सारे एपिसोड और एचडी क्वालिटी तुरंत मिल जाएगी!",
    },
    {
        "id": "vo_05_speed",
        "text": "बफ़रिंग का नामोनिशान नहीं! इनबिल्ट एंटी डीपीआई, ऑफ़लाइन डाउनलोड और डायरेक्ट टीवी कास्ट के साथ।",
    },
    {
        "id": "vo_06_cta",
        "text": "अगर आपको भी ये सीक्रेट ऐप चाहिए, तो वीडियो सेव करें और कॉमेंट में लिंक लिखें — मैं अभी डीएम भेज दूंगा!",
    },
]

VOICE = "hi-IN-MadhurNeural"
RATE = "+20%"
PITCH = "+2Hz"


def detect_leading_silence_ms(wav_path: str, threshold_db: float = -45.0) -> float:
    import numpy as np
    import wave

    with wave.open(wav_path, "rb") as w:
        sr = w.getframerate()
        ch = w.getnchannels()
        raw = w.readframes(w.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        samples = samples.reshape(-1, ch).mean(axis=1)
    thresh = 10.0 ** (threshold_db / 20.0)
    idx = np.argmax(np.abs(samples) > thresh)
    return round(float(idx) / sr * 1000.0, 1)


async def synth_beat(beat):
    mp3_path = os.path.join(OUT_DIR, f"{beat['id']}.mp3")
    raw_wav = os.path.join(OUT_DIR, f"{beat['id']}_raw.wav")
    wav_path = os.path.join(OUT_DIR, f"{beat['id']}.wav")
    comm = edge_tts.Communicate(beat["text"], VOICE, rate=RATE, pitch=PITCH, boundary="WordBoundary")
    words = []
    with open(mp3_path, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "text": chunk["text"],
                    "offset_ms": round(chunk["offset"] / 10000.0, 1),
                    "duration_ms": round(chunk["duration"] / 10000.0, 1),
                })

    subprocess.run([
        "ffmpeg", "-y", "-i", mp3_path,
        "-ar", "48000", "-ac", "2", raw_wav
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    lead_ms = detect_leading_silence_ms(raw_wav, -45.0)
    trim_start_s = max(0.0, (lead_ms - 40.0) / 1000.0)

    # Trim ONLY leading silence (exact known offset) and trailing silence via areverse
    subprocess.run([
        "ffmpeg", "-y", "-i", raw_wav,
        "-af", f"atrim=start={trim_start_s:.4f},asetpts=PTS-STARTPTS,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse",
        "-ar", "48000", "-ac", "2", wav_path
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.remove(raw_wav)

    shift_ms = trim_start_s * 1000.0
    for w in words:
        w["offset_ms"] = round(max(0.0, w["offset_ms"] - shift_ms), 1)

    probe = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", wav_path
    ], text=True).strip()

    return {
        "id": beat["id"],
        "text": beat["text"],
        "wav": wav_path,
        "duration_s": round(float(probe), 3),
        "words": words,
    }


async def main():
    results = []
    for beat in BEATS:
        res = await synth_beat(beat)
        results.append(res)
        print(f"{res['id']}: {res['duration_s']}s ({len(res['words'])} words)")
    with open(os.path.join(OUT_DIR, "vo_timings.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print("TOTAL_SPEECH_S:", round(sum(r["duration_s"] for r in results), 3))


if __name__ == "__main__":
    asyncio.run(main())
