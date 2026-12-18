import base64
import json
import os
import shutil
import subprocess
import time
import urllib.request
import wave
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel

API_KEY = os.environ.get("GEMINI_API_KEY") or "AQ.Ab8RN6IzINLeIMAir_9aBnXI24pSAd92OtsaKuav6uCIf1PnDw"

STUDIO_BASE = Path(r"C:\Users\91958\Downloads\seo-youtube-studio")
LUMEO_VIDEO_ROOT = Path(r"c:\Users\91958\Downloads\lumeo\lumeo-mobile\videos")
REMOTION_AUDIO_OUT = STUDIO_BASE / "public" / "lumeo" / "audio"
REMOTION_MANIFEST_OUT = STUDIO_BASE / "assets" / "audio"
REMOTION_AUDIO_OUT.mkdir(parents=True, exist_ok=True)
REMOTION_MANIFEST_OUT.mkdir(parents=True, exist_ok=True)

REELS = [
    {
        "id": "reel01_apple_light",
        "voice": "Puck",
        "style": (
            "Speak like a charismatic, high-energy 24-year-old Indian content creator talking naturally "
            "to a close friend in natural Hinglish for an Instagram Reel. Use authentic casual Indian "
            "intonation, crisp pauses for punchlines, excitement on the reveal, and zero robotic stiffness"
        ),
        "text": (
            "Bro, Netflix, Prime, Hotstar... har mahine paanch subscriptions bhar ke thak nahi gaye kya? "
            "<short pause> Ek second ruko, ye app dekho. "
            "Na koi popup ad, na login ka jhanjhat — bas movie ka naam daalo, "
            "aur seedha four-K me play! <short pause> "
            "Main khud yahi use kar raha hoon. "
            "Chahiye? Comment me L-I-N-K likho, abhi DM check karo!"
        ),
        "display_words": [
            "Bro,", "Netflix,", "Prime,", "Hotstar—", "har", "mahine", "paanch", "subscriptions",
            "bhar", "ke", "thak", "nahi", "gaye?", "Ek", "second", "ruko,", "ye", "app", "dekho.",
            "Na", "koi", "ad,", "na", "login", "jhanjhat—", "bas", "movie", "ka", "naam", "daalo,",
            "seedha", "4K", "me", "play!", "Main", "khud", "yahi", "use", "kar", "raha", "hoon.",
            "Chahiye?", "Comment", "me", "LINK", "likho,", "DM", "check", "karo!"
        ],
        "bgm_style": "apple_marimba",
    },
    {
        "id": "reel02_swiss_grid",
        "voice": "Fenrir",
        "style": (
            "Speak like a sharp, confident 26-year-old Indian tech insider revealing a secret productivity "
            "tool in fast-paced crisp Hinglish. Punchy emphasis on numbers, natural conversational flow, "
            "and decisive pacing for a tech launch Reel"
        ),
        "text": (
            "Sach bataun? Log aaj bhi Telegram aur fake link sites pe movies dhoondh ke "
            "apna time waste karte hain. <short pause> "
            "Jabki Lumeo ke andar, forty-two se zyada verified sources ek click me jud jaate hain! "
            "Bollywood, Hollywood, Hindi dubbed, aur four-K anime — ek hi unified search me! "
            "<short pause> Reel save karo, aur comment me L-I-N-K daal do!"
        ),
        "display_words": [
            "Sach", "bataun?", "Log", "ab", "bhi", "Telegram", "aur", "fake", "links", "pe",
            "time", "waste", "karte", "hain.", "Jabki", "Lumeo", "me,", "42+", "verified", "sources",
            "ek", "click", "me", "connect", "hote", "hain!", "Bollywood,", "Hollywood,", "Hindi", "Dub,",
            "4K", "Anime—", "ek", "search", "me!", "Reel", "save", "karo,", "comment", "LINK!"
        ],
        "bgm_style": "swiss_pulse",
    },
    {
        "id": "reel03_zinny_velvet",
        "voice": "Achird",
        "style": (
            "Speak like an authentic, chill yet captivated 25-year-old Indian creator telling a late-night "
            "story to viewers in natural smooth Hinglish. Warm vocal proximity, genuine curiosity, and clear "
            "pacing with subtle dramatic pauses"
        ),
        "text": (
            "Yaar kal raat ek friend ne ye app bheja, aur honestly ab doosra koi app kholne ka mann nahi karta. "
            "<short pause> Socho — koi bhi nayi web series search karo, "
            "chhabbees ke chhabbees episodes H-D me ready, bina ek bhi buffering wheel ke, "
            "aur ek tap me seedha Smart TV pe cast! <short pause> "
            "Link chahiye toh bas comment me L-I-N-K likh do!"
        ),
        "display_words": [
            "Yaar", "kal", "raat", "friend", "ne", "ye", "app", "bheja,", "ab", "koi", "aur", "app",
            "kholne", "ka", "mann", "nahi", "karta.", "Koi", "bhi", "web", "series", "search", "karo—",
            "saare", "episodes", "HD", "ready,", "zero", "buffering,", "1", "tap", "Smart", "TV", "Cast!",
            "Link", "chahiye?", "Comment", "LINK", "likh", "do!"
        ],
        "bgm_style": "zinny_velvet",
    },
    {
        "id": "reel04_bento_speed",
        "voice": "Charon",
        "style": (
            "Speak like a bold, authoritative 27-year-old Indian tech reviewer with crisp studio presence in "
            "everyday Hinglish. Strong hook energy, relatable frustration on buffering, and crisp confidence "
            "when showcasing features"
        ),
        "text": (
            "Movie ka sabse best scene chal raha ho, aur beech me gol buffering wheel ghoomne lage — "
            "sabse zyada gussa aata hai na? <short pause> "
            "Isiliye Lumeo me inbuilt Anti-D-P-I, one-dot-one-dot-one-dot-one WARP aur offline four-K download "
            "sab kuch diya hai. Koi V-P-N nahi chahiye! <short pause> "
            "App link ke liye comment me L-I-N-K likho abhi!"
        ),
        "display_words": [
            "Best", "scene", "chal", "raha", "ho", "aur", "buffering", "wheel", "ghoom", "jaye—",
            "dimag", "kharab", "hota", "hai", "na?", "Isiliye", "Lumeo", "me", "inbuilt", "Anti-DPI,",
            "1.1.1.1", "WARP", "aur", "offline", "4K", "download", "sab", "free", "hai!", "Zero", "VPN!",
            "Link", "ke", "liye", "LINK", "comment", "karo!"
        ],
        "bgm_style": "bento_drive",
    },
    {
        "id": "reel05_pop_editorial",
        "voice": "Aoede",
        "style": (
            "Speak like a super vibrant, engaging 23-year-old female Indian lifestyle & tech creator "
            "talking directly into camera in lively everyday Hinglish. Fast rhythm, infectious enthusiasm, "
            "and sharp emphasis on the CTA"
        ),
        "text": (
            "Wait — agar tum abhi bhi ads dekh-dekh ke movies dekh rahe ho, toh seriously miss out kar rahe ho! "
            "<short pause> Chahe Bollywood hits hon, Korean dramas, ya four-K anime — "
            "Lumeo pe sab ek jagah bilkul free milta hai, woh bhi zero ads ke saath! <short pause> "
            "Jaldi ye Reel save karo aur comment me L-I-N-K likho, link DM me aa jayega!"
        ),
        "display_words": [
            "Wait—", "abhi", "bhi", "ads", "dekh", "ke", "movies", "chala", "rahe", "ho?",
            "Seriously", "miss", "out", "kar", "rahe", "ho!", "Bollywood,", "K-Dramas,", "4K", "Anime—",
            "Lumeo", "pe", "sab", "bilkul", "FREE,", "Zero", "Ads!", "Reel", "save", "karo,",
            "comment", "LINK,", "DM", "aa", "jayega!"
        ],
        "bgm_style": "pop_bounce",
    },
]


def call_gemini_tts(text: str, voice: str, style: str) -> bytes:
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent"
    payload = {
        "contents": [{"role": "user", "parts": [{"text": f"{style}:\n\n{text}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": API_KEY},
        method="POST",
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            b64 = data["candidates"][0]["content"]["parts"][0]["inlineData"]["data"]
            return base64.b64decode(b64)
        except Exception as e:
            print(f"TTS retry {attempt+1} ({voice}): {e}", flush=True)
            time.sleep(5 + attempt * 4)
    raise RuntimeError(f"Gemini TTS failed for {voice}")


def save_pcm_or_wav(raw_bytes: bytes, raw_wav: Path):
    if raw_bytes[:4] == b"RIFF":
        raw_wav.write_bytes(raw_bytes)
    else:
        if len(raw_bytes) % 2 == 1:
            raw_bytes = raw_bytes[:-1]
        with wave.open(str(raw_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(24000)
            wf.writeframes(raw_bytes)


def map_display_words_to_whisper(display_words: list, whisper_words: list, total_dur: float) -> list:
    if not whisper_words:
        step = total_dur / max(1, len(display_words))
        return [{"w": w, "s": round(i * step, 3), "e": round((i + 1) * step, 3)} for i, w in enumerate(display_words)]
    t_min = whisper_words[0]["s"]
    t_max = whisper_words[-1]["e"]
    n_disp = len(display_words)
    n_wh = len(whisper_words)
    mapped = []
    for i, dw in enumerate(display_words):
        wi = min(n_wh - 1, int(round((i / max(1, n_disp - 1)) * (n_wh - 1)))) if n_disp > 1 else 0
        s = whisper_words[wi]["s"]
        e = whisper_words[wi]["e"]
        if mapped and s < mapped[-1]["s"]:
            s = mapped[-1]["e"]
        e = max(s + 0.14, e)
        mapped.append({"w": dw, "s": round(s, 3), "e": round(min(total_dur, e), 3)})
    return mapped


def synth_genre_bgm(style: str, duration_s: float, out_wav: Path):
    sr = 48000
    n = int((duration_s + 1.5) * sr)
    t = np.arange(n) / sr
    rng = np.random.default_rng(abs(hash(style)) % 10000)
    l = np.zeros(n, dtype=np.float64)
    r = np.zeros(n, dtype=np.float64)

    if style == "apple_marimba":
        # Light, bouncy 116 BPM Apple Keynote mallet groove (C major / A minor bright)
        bpm = 116.0
        step_s = 60.0 / bpm / 4.0
        notes = [261.63, 329.63, 392.00, 493.88, 523.25, 392.00, 329.63, 293.66]
        for step in range(int(len(t) / sr / step_s)):
            pos = int(step * step_s * sr)
            if pos >= n:
                break
            if step % 2 == 0:
                f = notes[(step // 2) % len(notes)]
                mlen = min(int(0.22 * sr), n - pos)
                mt = np.arange(mlen) / sr
                env = np.minimum(1.0, mt / 0.003) * np.exp(-mt * 14.0)
                tone = (np.sin(2 * np.pi * f * mt) + 0.25 * np.sin(2 * np.pi * f * 4.0 * mt) * np.exp(-mt * 35.0)) * env * 0.22
                pan = 0.25 * np.sin(step * 0.6)
                l[pos:pos + mlen] += tone * (1 - pan)
                r[pos:pos + mlen] += tone * (1 + pan)
            if step % 4 == 0:
                klen = min(int(0.18 * sr), n - pos)
                kt = np.arange(klen) / sr
                kick = np.sin(2 * np.pi * np.cumsum(48.0 + 75.0 * np.exp(-kt * 30.0)) / sr) * np.exp(-kt * 14.0) * 0.34
                l[pos:pos + klen] += kick
                r[pos:pos + klen] += kick

    elif style == "swiss_pulse":
        # Tight 126 BPM Linear/Vercel minimal clockwork pulse + sub bass
        bpm = 126.0
        step_s = 60.0 / bpm / 4.0
        for step in range(int(len(t) / sr / step_s)):
            pos = int(step * step_s * sr)
            if pos >= n:
                break
            in_b = step % 16
            if in_b in (0, 4, 8, 12):
                klen = min(int(0.22 * sr), n - pos)
                kt = np.arange(klen) / sr
                k = np.sin(2 * np.pi * np.cumsum(42 + 110 * np.exp(-kt * 36)) / sr) * np.exp(-kt * 12) * 0.45
                l[pos:pos + klen] += k
                r[pos:pos + klen] += k
            # Precision clockwork pluck
            plen = min(int(0.08 * sr), n - pos)
            pt = np.arange(plen) / sr
            freq = 880.0 if (step % 4 == 0) else 659.25
            tick = np.sin(2 * np.pi * freq * pt) * np.exp(-pt * 48.0) * (0.14 if step % 2 == 0 else 0.06)
            l[pos:pos + plen] += tick
            r[pos:pos + plen] += tick * 0.85

    elif style == "zinny_velvet":
        # Moody warm 88 BPM lo-fi espresso synth pad + soft deep thumb sub
        bpm = 88.0
        step_s = 60.0 / bpm / 4.0
        chords = [(146.83, 174.61, 220.0), (130.81, 164.81, 196.0)]
        for bar in range(int(len(t) / sr / (step_s * 16)) + 1):
            b0 = int(bar * 16 * step_s * sr)
            b1 = min(n, int((bar + 1) * 16 * step_s * sr))
            if b0 >= n:
                break
            bt = np.arange(b1 - b0) / sr
            c = chords[bar % len(chords)]
            fade = np.minimum(1.0, bt / 0.25) * np.minimum(1.0, (bt[-1] - bt + 0.001) / 0.25)
            pad = sum(np.sin(2 * np.pi * f * bt) for f in c) * fade * 0.075
            l[b0:b1] += pad
            r[b0:b1] += np.roll(pad, 120)
        for step in range(int(len(t) / sr / step_s)):
            pos = int(step * step_s * sr)
            if pos >= n:
                break
            if step % 8 in (0, 6):
                klen = min(int(0.32 * sr), n - pos)
                kt = np.arange(klen) / sr
                sub = np.sin(2 * np.pi * np.cumsum(40 + 60 * np.exp(-kt * 20)) / sr) * np.exp(-kt * 8) * 0.36
                l[pos:pos + klen] += sub
                r[pos:pos + klen] += sub

    elif style == "bento_drive":
        # Energetic 128 BPM dark tactical drive with tight filtered hats & offbeat bass
        bpm = 128.0
        step_s = 60.0 / bpm / 4.0
        for step in range(int(len(t) / sr / step_s)):
            pos = int(step * step_s * sr)
            if pos >= n:
                break
            in_b = step % 16
            if in_b in (0, 4, 8, 12):
                klen = min(int(0.22 * sr), n - pos)
                kt = np.arange(klen) / sr
                k = np.sin(2 * np.pi * np.cumsum(44 + 120 * np.exp(-kt * 35)) / sr) * np.exp(-kt * 11) * 0.48
                l[pos:pos + klen] += k
                r[pos:pos + klen] += k
            elif in_b in (2, 6, 10, 14):
                blen = min(int(0.18 * sr), n - pos)
                bt = np.arange(blen) / sr
                bass = np.tanh(np.sin(2 * np.pi * 55.0 * bt) * 1.4) * np.exp(-bt * 9) * 0.32
                l[pos:pos + blen] += bass
                r[pos:pos + blen] += bass
            if step % 2 == 1:
                hlen = min(int(0.045 * sr), n - pos)
                ht = np.arange(hlen) / sr
                hat = np.diff(rng.normal(0, 1, hlen), prepend=0) * np.exp(-ht * 85) * 0.11
                l[pos:pos + hlen] += hat
                r[pos:pos + hlen] += hat

    else:  # pop_bounce
        # Bright 122 BPM pop chord stab + crisp snap groove
        bpm = 122.0
        step_s = 60.0 / bpm / 4.0
        roots = [196.0, 220.0, 261.63, 293.66]
        for step in range(int(len(t) / sr / step_s)):
            pos = int(step * step_s * sr)
            if pos >= n:
                break
            in_b = step % 16
            bar = step // 16
            if in_b in (0, 6, 10):
                slen = min(int(0.24 * sr), n - pos)
                st = np.arange(slen) / sr
                rt = roots[bar % len(roots)]
                stab = (np.sin(2 * np.pi * rt * st) + 0.7 * np.sin(2 * np.pi * rt * 1.5 * st)) * np.exp(-st * 10) * 0.22
                l[pos:pos + slen] += stab
                r[pos:pos + slen] += np.roll(stab, 60)
            if in_b in (0, 4, 8, 12):
                klen = min(int(0.20 * sr), n - pos)
                kt = np.arange(klen) / sr
                k = np.sin(2 * np.pi * np.cumsum(46 + 100 * np.exp(-kt * 32)) / sr) * np.exp(-kt * 12) * 0.44
                l[pos:pos + klen] += k
                r[pos:pos + klen] += k

    l = np.tanh(l * 1.05) * 0.55
    r = np.tanh(r * 1.05) * 0.55
    fade = np.minimum(1.0, t / 0.2) * np.minimum(1.0, np.maximum(0.0, (len(t) / sr - t) / 0.8))
    l *= fade
    r *= fade
    stereo = np.vstack([np.clip(l, -0.95, 0.95), np.clip(r, -0.95, 0.95)])
    interleaved = np.empty((n * 2,), dtype=np.int16)
    interleaved[0::2] = (stereo[0] * 32767.0).astype(np.int16)
    interleaved[1::2] = (stereo[1] * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(interleaved.tobytes())


def main():
    whisper = WhisperModel("base", device="cpu", compute_type="int8", local_files_only=True)
    for reel in REELS:
        rid = reel["id"]
        raw_wav = REMOTION_AUDIO_OUT / f"_{rid}_raw.wav"
        vo_wav = REMOTION_AUDIO_OUT / f"{rid}_vo.wav"
        bgm_wav = REMOTION_AUDIO_OUT / f"{rid}_bgm.wav"

        print(f"=== Generating {rid} ({reel['voice']}) ===", flush=True)
        audio_bytes = call_gemini_tts(reel["text"], reel["voice"], reel["style"])
        save_pcm_or_wav(audio_bytes, raw_wav)

        # Broadcast polish & loudnorm -15 LUFS
        subprocess.run([
            "ffmpeg", "-y", "-i", str(raw_wav),
            "-af", "silenceremove=start_periods=1:start_threshold=-45dB,highpass=f=85,equalizer=f=2900:t=q:w=1.2:g=2.6,acompressor=threshold=-16dB:ratio=3:attack=8:release=110,loudnorm=I=-15:TP=-1.5:LRA=7",
            "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(vo_wav),
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        raw_wav.unlink(missing_ok=True)

        dur = round(float(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(vo_wav)
        ], text=True).strip()), 3)

        segs, _ = whisper.transcribe(str(vo_wav), word_timestamps=True)
        wh_words = [
            {"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)}
            for seg in segs for w in (seg.words or [])
        ]
        mapped_words = map_display_words_to_whisper(reel["display_words"], wh_words, dur)

        synth_genre_bgm(reel["bgm_style"], dur, bgm_wav)

        manifest = {
            "id": rid,
            "voice": reel["voice"],
            "voFile": f"lumeo/audio/{rid}_vo.wav",
            "bgmFile": f"lumeo/audio/{rid}_bgm.wav",
            "durationSec": dur,
            "totalSec": round(dur + 1.0, 2),
            "frames30": int(round((dur + 1.0) * 30)),
            "words": mapped_words,
            "rawWhisperWords": wh_words,
        }
        m_path = REMOTION_MANIFEST_OUT / f"lumeo_{rid}.json"
        m_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"DONE {rid}: duration={dur}s, whisper_words={len(wh_words)}, frames30={manifest['frames30']}", flush=True)


if __name__ == "__main__":
    main()
