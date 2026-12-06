export interface RawAudioTrack {
  index?: number;
  id?: number;
  title?: string;
  name?: string;
  label?: string;
  language?: string;
  lang?: string;
}

const LANGUAGE_MAP: Array<{codes: string[]; label: string; short: string}> = [
  {codes: ['hi', 'hin', 'hindi', 'हिन्दी'], label: 'Hindi (हिन्दी)', short: 'Hindi'},
  {codes: ['en', 'eng', 'english'], label: 'English', short: 'English'},
  {codes: ['ta', 'tam', 'tamil', 'தமிழ்'], label: 'Tamil (தமிழ்)', short: 'Tamil'},
  {codes: ['te', 'tel', 'telugu', 'తెలుగు'], label: 'Telugu (తెలుగు)', short: 'Telugu'},
  {codes: ['ml', 'mal', 'malayalam'], label: 'Malayalam', short: 'Malayalam'},
  {codes: ['kn', 'kan', 'kannada'], label: 'Kannada', short: 'Kannada'},
  {codes: ['bn', 'ben', 'bengali', 'bangla'], label: 'Bengali', short: 'Bengali'},
  {codes: ['pa', 'pan', 'punjabi'], label: 'Punjabi', short: 'Punjabi'},
  {codes: ['mr', 'mar', 'marathi'], label: 'Marathi', short: 'Marathi'},
  {codes: ['ja', 'jpn', 'japanese'], label: 'Japanese', short: 'Japanese'},
  {codes: ['ko', 'kor', 'korean'], label: 'Korean', short: 'Korean'},
  {codes: ['es', 'spa', 'spanish', 'español'], label: 'Spanish (Español)', short: 'Spanish'},
  {codes: ['fr', 'fre', 'fra', 'french'], label: 'French', short: 'French'},
  {codes: ['de', 'ger', 'deu', 'german'], label: 'German', short: 'German'},
  {codes: ['ar', 'ara', 'arabic'], label: 'Arabic', short: 'Arabic'},
  {codes: ['zh', 'chi', 'zho', 'chinese'], label: 'Chinese', short: 'Chinese'},
  {codes: ['ru', 'rus', 'russian'], label: 'Russian', short: 'Russian'},
  {codes: ['pt', 'por', 'portuguese'], label: 'Portuguese', short: 'Portuguese'},
  {codes: ['tr', 'tur', 'turkish'], label: 'Turkish', short: 'Turkish'},
  {codes: ['id', 'ind', 'indonesian'], label: 'Indonesian', short: 'Indonesian'},
  {codes: ['dual', 'multi'], label: 'Dual Audio', short: 'Dual'},
];

export const QUICK_AUDIO_PREFS = [
  {code: 'auto', label: 'Auto'},
  {code: 'hi', label: 'Hindi'},
  {code: 'en', label: 'English'},
  {code: 'ta', label: 'Tamil'},
  {code: 'te', label: 'Telugu'},
  {code: 'ja', label: 'Japanese'},
  {code: 'es', label: 'Spanish'},
] as const;

export function normalizeLanguageInfo(raw?: string): {label: string; short: string} | null {
  const s = (raw || '').trim().toLowerCase();
  if (!s || s === 'und' || s === 'unknown') return null;
  const primary = s.split(/[-_\s/]+/)[0];
  for (const entry of LANGUAGE_MAP) {
    if (entry.codes.includes(primary) || entry.codes.some(c => s.includes(c))) {
      return {label: entry.label, short: entry.short};
    }
  }
  return {label: raw!.trim(), short: raw!.trim().slice(0, 10)};
}

export function formatAudioTrackLabel(track: RawAudioTrack, idx: number): {label: string; short: string} {
  const rawLang = track.language || track.lang || '';
  const rawTitle = (track.title || track.name || track.label || '').trim();
  const byLang = normalizeLanguageInfo(rawLang);
  const byTitle = normalizeLanguageInfo(rawTitle);

  if (byLang && rawTitle && !byLang.short.toLowerCase().includes(rawTitle.toLowerCase())) {
    return {
      label: `${byLang.label} · ${rawTitle}`,
      short: byLang.short,
    };
  }
  if (byLang) return byLang;
  if (byTitle) return {label: rawTitle || byTitle.label, short: byTitle.short};
  if (rawTitle) return {label: rawTitle, short: rawTitle.slice(0, 12)};
  return {label: `Audio Track ${idx + 1}`, short: `Track ${idx + 1}`};
}

export function matchesLanguagePref(track: RawAudioTrack, prefCode: string): boolean {
  const pref = (prefCode || '').trim().toLowerCase();
  if (!pref || pref === 'auto') return false;
  const targetEntry = LANGUAGE_MAP.find(e => e.codes.includes(pref));
  const haystack = `${track.language || ''} ${track.lang || ''} ${track.title || ''} ${track.name || ''} ${track.label || ''}`.toLowerCase();
  if (!haystack.trim()) return false;
  if (targetEntry) {
    return targetEntry.codes.some(c =>
      new RegExp(`(?:^|[^a-z])${c}(?:$|[^a-z])`, 'i').test(haystack),
    );
  }
  return haystack.includes(pref);
}

export interface StreamLanguageOption {
  streamIndex: number;
  languageLabel: string;
  shortLabel: string;
  server: string;
  quality?: string;
}

export function extractStreamLanguageOptions<
  T extends {server?: string; quality?: string; link?: string},
>(streams: T[]): StreamLanguageOption[] {
  const out: StreamLanguageOption[] = [];
  streams.forEach((s, idx) => {
    const text = `${s.server || ''} ${s.quality || ''}`.trim();
    for (const entry of LANGUAGE_MAP) {
      const hit = entry.codes.some(c =>
        c.length >= 2 && new RegExp(`(?:^|[^a-z])${c}(?:$|[^a-z])`, 'i').test(text),
      );
      if (hit) {
        out.push({
          streamIndex: idx,
          languageLabel: entry.label,
          shortLabel: entry.short,
          server: s.server || `Server ${idx + 1}`,
          quality: s.quality,
        });
        break;
      }
    }
  });
  return out;
}
