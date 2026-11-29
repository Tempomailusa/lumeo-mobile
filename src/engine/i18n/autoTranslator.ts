import axios from 'axios';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {cacheStorage} from '../storage/mmkv';

const TR_CACHE_PREFIX = 'lumeo.tr.v2.';
const SEP = '\n@@@\n';
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const memCache = new Map<string, string>();
let rateLimitedUntil = 0;
let queueTail: Promise<void> = Promise.resolve();

const hashText = (input: string): string => {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
};

export const getCachedTranslation = (
  text: string,
  targetLang: string,
): string | undefined => {
  const clean = text?.trim();
  if (!clean || !targetLang || targetLang === 'en') return clean;
  const key = `${targetLang}:${hashText(clean)}`;
  const mem = memCache.get(key);
  if (mem) return mem;
  const stored = cacheStorage.getString(`${TR_CACHE_PREFIX}${key}`);
  if (stored) {
    memCache.set(key, stored);
    return stored;
  }
  return undefined;
};

const saveTranslation = (text: string, targetLang: string, translated: string) => {
  const clean = text.trim();
  const key = `${targetLang}:${hashText(clean)}`;
  memCache.set(key, translated);
  cacheStorage.setString(`${TR_CACHE_PREFIX}${key}`, translated);
};

const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
  const run = queueTail.then(work, work);
  queueTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
};

const translateViaClients5 = async (
  q: string,
  targetLang: string,
): Promise<string | null> => {
  try {
    const res = await axios.get('https://clients5.google.com/translate_a/t', {
      params: {client: 'dict-chrome-ex', sl: 'auto', tl: targetLang, q},
      headers: {'User-Agent': MOBILE_UA},
      timeout: 8000,
    });
    if (Array.isArray(res.data)) {
      const first = res.data[0];
      if (typeof first === 'string' && first.trim()) return first.trim();
      if (Array.isArray(first) && first[0]) return String(first.join('')).trim();
    }
  } catch (err: any) {
    if (err?.response?.status === 429) {
      rateLimitedUntil = Date.now() + 10000;
    }
  }
  return null;
};

const translateViaGtx = async (
  q: string,
  targetLang: string,
): Promise<string | null> => {
  try {
    const res = await axios.get('https://translate.googleapis.com/translate_a/single', {
      params: {client: 'gtx', sl: 'auto', tl: targetLang, dt: 't', q},
      headers: {'User-Agent': MOBILE_UA},
      timeout: 8000,
    });
    if (Array.isArray(res.data?.[0])) {
      return res.data[0].map((seg: any) => seg?.[0] || '').join('').trim();
    }
  } catch (err: any) {
    if (err?.response?.status === 429) {
      rateLimitedUntil = Date.now() + 10000;
    }
  }
  return null;
};

const translateViaMyMemory = async (
  text: string,
  targetLang: string,
): Promise<string | null> => {
  try {
    const res = await axios.get('https://api.mymemory.translated.net/get', {
      params: {q: text, langpair: `en|${targetLang}`},
      headers: {'User-Agent': MOBILE_UA},
      timeout: 7000,
    });
    const out = res.data?.responseData?.translatedText;
    if (typeof out === 'string' && out.trim()) return out.trim();
  } catch {}
  return null;
};

/**
 * Free keyless batched translation with persistent MMKV caching + rate-limit resilience.
 */
export const translateBatchFree = async (
  inputs: string[],
  targetLang: string,
): Promise<Record<string, string>> => {
  const out: Record<string, string> = {};
  if (!targetLang || targetLang === 'en') {
    inputs.forEach(s => {
      if (s?.trim()) out[s.trim()] = s.trim();
    });
    return out;
  }

  const missing: string[] = [];
  const seen = new Set<string>();
  for (const raw of inputs) {
    const clean = raw?.trim();
    if (!clean || seen.has(clean) || clean.length > 1800) continue;
    seen.add(clean);
    const cached = getCachedTranslation(clean, targetLang);
    if (cached) {
      out[clean] = cached;
    } else {
      missing.push(clean);
    }
  }

  if (missing.length === 0) return out;
  if (Date.now() < rateLimitedUntil) {
    missing.forEach(s => {
      out[s] = s;
    });
    return out;
  }

  await enqueue(async () => {
    const CHUNK_SIZE = 18;
    for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
      const chunk = missing.slice(i, i + CHUNK_SIZE);
      const joined = chunk.join(SEP);
      const translatedBlock =
        (Date.now() >= rateLimitedUntil
          ? (await translateViaClients5(joined, targetLang)) ||
            (await translateViaGtx(joined, targetLang))
          : null);

      if (translatedBlock) {
        const parts = translatedBlock.split(/\s*@@@\s*/);
        if (parts.length === chunk.length) {
          chunk.forEach((orig, idx) => {
            const val = parts[idx]?.trim() || orig;
            out[orig] = val;
            saveTranslation(orig, targetLang, val);
          });
          continue;
        }
      }

      // Per-item fallback using Chrome clients5 -> gtx -> MyMemory
      for (const item of chunk) {
        const single =
          (Date.now() >= rateLimitedUntil
            ? (await translateViaClients5(item, targetLang)) ||
              (await translateViaGtx(item, targetLang))
            : null) || (await translateViaMyMemory(item, targetLang));
        const val = single?.trim() || item;
        out[item] = val;
        if (single) saveTranslation(item, targetLang, val);
      }
    }
  });

  missing.forEach(s => {
    if (!out[s]) out[s] = s;
  });
  return out;
};

interface SrtCue {
  start: string;
  end: string;
  text: string;
}

const normalizeVttTime = (t: string) =>
  t.trim().replace(',', '.').replace(/^(\d{2}:\d{2}\.\d{3})$/, '00:$1');

const parseSubtitlesToCues = (raw: string): SrtCue[] => {
  const clean = raw.replace(/\r/g, '').replace(/^WEBVTT[^\n]*\n+/, '');
  const blocks = clean.split(/\n{2,}/);
  const cues: SrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter(Boolean);
    const timeIdx = lines.findIndex(l => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [rawStart, rawEnd] = lines[timeIdx].split('-->');
    if (!rawStart || !rawEnd) continue;
    const endClean = rawEnd.trim().split(/\s+/)[0];
    const body = lines
      .slice(timeIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!body) continue;
    cues.push({
      start: normalizeVttTime(rawStart),
      end: normalizeVttTime(endClean),
      text: body,
    });
  }
  return cues;
};

/**
 * Fetches an online/local SRT or VTT subtitle file, batch-translates cues into targetLang,
 * writes a temporary local WebVTT file, and returns its file:// URI.
 */
export const translateSubtitleFileToVtt = async (
  sourceUri: string,
  targetLang: string,
): Promise<string> => {
  let raw = '';
  if (sourceUri.startsWith('http://') || sourceUri.startsWith('https://')) {
    const res = await axios.get<string>(sourceUri, {
      responseType: 'text',
      headers: {'User-Agent': MOBILE_UA},
      timeout: 12000,
    });
    raw = typeof res.data === 'string' ? res.data : String(res.data || '');
  } else {
    const cleanPath = sourceUri.replace(/^file:\/\//, '');
    raw = await RNFS.readFile(cleanPath, 'utf8');
  }

  const cues = parseSubtitlesToCues(raw);
  if (cues.length === 0) {
    throw new Error('Could not parse subtitle cues');
  }

  const uniqueLines = Array.from(new Set(cues.map(c => c.text)));
  const dict = await translateBatchFree(uniqueLines.slice(0, 600), targetLang);

  const vttLines = ['WEBVTT', ''];
  cues.forEach((c, idx) => {
    vttLines.push(String(idx + 1));
    vttLines.push(`${c.start} --> ${c.end}`);
    vttLines.push(dict[c.text] || c.text);
    vttLines.push('');
  });

  const fileName = `lumeo_tr_${targetLang}_${hashText(sourceUri)}.vtt`;
  const outPath = `${RNFS.CachesDirectoryPath}/${fileName}`;
  await RNFS.writeFile(outPath, vttLines.join('\n'), 'utf8');
  return `file://${outPath}`;
};
