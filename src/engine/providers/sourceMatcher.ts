export interface SearchIdentity {
  query: string;
  shortQuery: string;
  year?: string;
  tokens: string[];
  mediaHint?: 'movie' | 'series';
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'in',
  'on',
  'at',
  'to',
  'and',
  'or',
  'for',
  'by',
  'with',
  'from',
  'part',
  'pt',
  'vol',
  'volume',
]);

const JUNK_TOKENS = new Set([
  '1080p',
  '720p',
  '480p',
  '360p',
  '2160p',
  '4k',
  'uhd',
  'hd',
  'fhd',
  'webdl',
  'webrip',
  'hdrip',
  'bluray',
  'brrip',
  'dvdrip',
  'camrip',
  'hdcam',
  'x264',
  'x265',
  'hevc',
  '10bit',
  'h264',
  'aac',
  'ddp5',
  'esub',
  'esubs',
  'msub',
  'hindi',
  'english',
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
  'punjabi',
  'marathi',
  'bengali',
  'urdu',
  'korean',
  'japanese',
  'dual',
  'multi',
  'audio',
  'dubbed',
  'subbed',
  'sub',
  'org',
  'hq',
  'movie',
  'full',
  'download',
  'watch',
  'online',
  'free',
  'unrated',
  'extended',
  'directors',
  'cut',
  'series',
  'web',
  'season',
  'seasons',
  'complete',
  'episode',
  'episodes',
  'added',
  'netflix',
  'prime',
  'primevideo',
  'disney',
  'hotstar',
  'appletv',
  'paramount',
  'original',
  'originals',
  'south',
  'bollywood',
  'hollywood',
  '18',
]);

export function extractYear(raw?: string): string | undefined {
  if (!raw) return undefined;
  const m = raw.match(/\b(19[5-9]\d|20[0-3]\d)\b/);
  return m ? m[1] : undefined;
}

export function sanitizeDisplayTitle(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ')
    .replace(/\(\s*(?:[^()]*)$/g, ' ')
    .replace(/\[\s*(?:[^[\]]*)$/g, ' ')
    .replace(/\{\s*(?:[^{}]*)$/g, ' ')
    .replace(/[:\-–|/([{]+$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanMediaTitle(raw?: string): string {
  if (!raw) return '';
  let cleaned = raw
    .replace(/^\s*(?:\[\s*18\+\s*\]|download|watch)\s+/gi, '')
    .replace(/\{[^}]*\}?/g, ' ')
    .replace(/\[[^\]]*\]?/g, ' ')
    .replace(
      /\(\s*(?:(?:19[5-9]\d|20[0-3]\d)\s*(?:[-–|/,\s]+)?\s*)?(?:hindi|english|tamil|telugu|malayalam|kannada|punjabi|bengali|marathi|dual|multi|season|complete|subbed|dubbed|1080p|720p|480p|4k|web-?dl)[^)]*(?:\)|$)/gi,
      ' ',
    )
    .replace(
      /\b(?:1080p|720p|480p|360p|2160p|4K|UHD|FHD|WEB-?DL|WEBRip|BluRay|BRRip|HDRip|DVDRip|HDCAM|CAMRip|x264|x265|HEVC|10bit|AAC|ESub|MSub|Dual\s*Audio|Multi\s*Audio|Hindi\s*Dubbed|South\s*Hindi|Full\s*Movie|Original\s*Series|WEB\s*Series|Season\s*\d+(?:\s*[-–to]+\s*\d+)?|S\d{1,2}(?:E\d{1,3}(?:[-–]\d{1,3})?)?|Episode\s*\d+(?:\s*[-–]\d+)?|Added|Complete)\b.*$/i,
      ' ',
    )
    .replace(
      /\s+(?:Hindi|English|Tamil|Telugu|Malayalam|Kannada|Punjabi|Bengali|Marathi)(?:\s*(?:Dubbed|Subbed|Audio|Movie|Full|HQ|\+|[-–/]|$)).*$/i,
      ' ',
    )
    .trim();

  cleaned = sanitizeDisplayTitle(cleaned);

  if (!cleaned) {
    cleaned = sanitizeDisplayTitle(raw.replace(/\[[^\]]*\]|\{[^}]*\}/g, ' '));
  }
  return cleaned || raw.trim();
}

export function normalizeTitleWords(raw?: string): string[] {
  const base = cleanMediaTitle(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(\s*(19[5-9]\d|20[0-3]\d)\s*\)/g, ' ')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

  return base
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length > 0 && !JUNK_TOKENS.has(w) && !/^(19[5-9]\d|20[0-3]\d)$/.test(w));
}

export function extractSearchIdentity(raw?: string, mediaHint?: 'movie' | 'series'): SearchIdentity {
  const cleaned = cleanMediaTitle(raw);
  const year = extractYear(raw);
  const withoutYear = cleaned.replace(/\(\s*(19[5-9]\d|20[0-3]\d)\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const query = withoutYear || cleaned || (raw || '').trim();
  const rawWords = normalizeTitleWords(query);
  const meaningful = rawWords.filter(w => !STOP_WORDS.has(w));
  const tokens = meaningful.length > 0 ? meaningful : rawWords;
  const shortQuery = query.split(/\s+/).slice(0, 3).join(' ').trim();

  return {
    query,
    shortQuery,
    year,
    tokens,
    mediaHint,
  };
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let matches = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const cnt = bigramsA.get(bg) || 0;
    if (cnt > 0) {
      bigramsA.set(bg, cnt - 1);
      matches++;
    }
  }
  return (2 * matches) / (a.length - 1 + (b.length - 1));
}

/**
 * Scores how closely a candidate title from another provider matches the current movie/series.
 * Returns 0..1 where >= 0.56 is a reliable cross-provider match.
 */
export function scoreSourceMatch(
  targetRawTitle: string,
  candidateRawTitle: string,
  options?: {targetYear?: string; candidateYear?: string},
): number {
  const targetWords = normalizeTitleWords(targetRawTitle);
  const candWords = normalizeTitleWords(candidateRawTitle);
  if (targetWords.length === 0 || candWords.length === 0) return 0;

  const targetFull = targetWords.join(' ');
  const candFull = candWords.join(' ');
  if (targetFull === candFull) {
    return applyYearAdjustment(1.0, targetRawTitle, candidateRawTitle, options);
  }

  const targetCore = targetWords.filter(w => !STOP_WORDS.has(w));
  const candCore = candWords.filter(w => !STOP_WORDS.has(w));
  const tSet = new Set(targetCore.length ? targetCore : targetWords);
  const cSet = new Set(candCore.length ? candCore : candWords);

  let exactOverlap = 0;
  for (const w of tSet) {
    if (cSet.has(w)) exactOverlap++;
  }

  // Require at least 1 meaningful word overlap or strong bigram match on single-word titles
  const targetCoverage = exactOverlap / tSet.size;
  const candCoverage = exactOverlap / cSet.size;
  const jaccard = exactOverlap / (tSet.size + cSet.size - exactOverlap);

  // Guard: if multi-word title has ZERO token overlap and Dice < 0.72, reject immediately
  const joinedTarget = (targetCore.length ? targetCore : targetWords).join('');
  const joinedCand = (candCore.length ? candCore : candWords).join('');
  const dice = diceSimilarity(joinedTarget, joinedCand);

  // Guard: if zero core word overlap, reject immediately unless both are near-identical spellings
  // of a single/compound title (e.g. "spiderman" vs "spider-man"). Unrelated titles like
  // "Urda", "Pun", "Uttar", or "Cult" vs "Trinity" always score 0.
  const minJoined = Math.min(joinedTarget.length, joinedCand.length);
  const maxJoined = Math.max(joinedTarget.length, joinedCand.length) || 1;
  const lengthRatio = minJoined / maxJoined;
  if (
    exactOverlap === 0 &&
    !(tSet.size <= 2 && cSet.size <= 2 && minJoined >= 5 && lengthRatio >= 0.72 && dice >= 0.8)
  ) {
    return 0;
  }

  // Guard for sequels / numbers: if target ends with a specific number ("2", "3") or subtitle, check if candidate matches or differs in number
  const tNums: string[] = targetWords.filter(w => /^\d+$/.test(w));
  const cNums: string[] = candWords.filter(w => /^\d+$/.test(w));
  let numberPenalty = 0;
  if (tNums.length > 0 && cNums.length > 0) {
    const sameNum = tNums.some(n => cNums.includes(n));
    if (!sameNum) numberPenalty = 0.25;
  } else if (tNums.length !== cNums.length && tSet.size <= 2) {
    numberPenalty = 0.14;
  }

  let baseScore = Math.max(
    jaccard * 0.65 + Math.min(targetCoverage, candCoverage) * 0.35,
    (targetCoverage + candCoverage) * 0.44 + dice * 0.2,
  );

  // Hyphen/space compound equivalence (e.g. "Spider-Man" vs "Spiderman")
  if (exactOverlap === 0 && minJoined >= 5 && lengthRatio >= 0.72 && dice >= 0.8) {
    baseScore = Math.max(baseScore, dice * 0.9);
  }

  // Single-word target guard (e.g. "Trinity" vs "Trinity Seven Days" or "The Boy" vs "Boy Kills World"):
  // require candidate not to introduce multiple unrelated extra words unless it is a close compound/year match.
  if (tSet.size === 1 && cSet.size > 1 && candCoverage < 0.55 && dice < 0.75) {
    baseScore = Math.min(baseScore, 0.48);
  }

  // Substring containment when title >= 5 chars and exact overlap covers most core words
  if (
    joinedTarget.length >= 5 &&
    joinedCand.length >= 5 &&
    (joinedCand.includes(joinedTarget) || joinedTarget.includes(joinedCand)) &&
    exactOverlap >= Math.min(tSet.size, cSet.size) &&
    lengthRatio >= 0.55
  ) {
    baseScore = Math.max(baseScore, 0.78);
  }

  // Prevent short 1-word matches from matching unrelated 4-word Hollywood titles unless it's really contained
  if (tSet.size >= 2 && exactOverlap === 1 && candCoverage < 0.45 && dice < 0.62) {
    baseScore = Math.min(baseScore, 0.42);
  }

  baseScore = Math.max(0, baseScore - numberPenalty);
  return applyYearAdjustment(baseScore, targetRawTitle, candidateRawTitle, options);
}

function applyYearAdjustment(
  score: number,
  targetRawTitle: string,
  candidateRawTitle: string,
  options?: {targetYear?: string; candidateYear?: string},
): number {
  const tYear = options?.targetYear || extractYear(targetRawTitle);
  const cYear = options?.candidateYear || extractYear(candidateRawTitle);
  if (!tYear || !cYear) return score;

  const diff = Math.abs(Number(tYear) - Number(cYear));
  if (diff === 0) return Math.min(1, score + 0.08);
  if (diff === 1) return score;
  return Math.max(0, score - 0.38);
}

export const MIN_SWITCH_SOURCE_SCORE = 0.6;
