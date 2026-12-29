import {cleanMediaTitle} from '../providers/sourceMatcher';

/**
 * Release / rip markers ONLY. Never include common real movie words like
 * "free", "movie", "movies", "full", "english", "hindi", "tamil", "audio",
 * because queries such as "Free Guy", "Hindi Medium", "English Vinglish",
 * or "Full Metal Jacket" depend on those words.
 */
const RELEASE_TAG_RE =
  /\b(?:1080p|720p|480p|360p|2160p|4k|uhd|fhd|web-?dl|web-?rip|bluray|brrip|bdrip|dvdrip|hdrip|hdcam|camrip|x264|x265|hevc|10bit|h264|h265|aac|ddp5|atmos|esub|esubs|msub|hcsub)\b/gi;

const SEASON_YEAR_SUFFIX_RE =
  /(?:\(\s*(?:19[5-9]\d|20[0-3]\d)\s*\)|\[\s*(?:19[5-9]\d|20[0-3]\d)\s*\]|\b(?:season|s)\s*\d{1,2}\b|\b(?:part|pt|vol|volume)\s*\d{1,2}\b)/gi;

const FILLER_WORDS = new Set([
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
  'download',
  'watch',
]);

export function cleanReleaseNoise(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\{[^}]*\}?/g, ' ')
    .replace(/\[[^\]]*\]?/g, ' ')
    .replace(RELEASE_TAG_RE, ' ')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeSearch(raw: string, stripFillers = true): string[] {
  const tokens = cleanReleaseNoise(raw).split(' ').filter(Boolean);
  if (!stripFillers) return tokens;
  const meaningful = tokens.filter(w => !FILLER_WORDS.has(w));
  return meaningful.length > 0 ? meaningful : tokens;
}

/**
 * Upstream Vega base-title helper: converts "Panchayat Season 5 (2025)" -> "Panchayat"
 * when a search has trailing season/year/part qualifiers that narrow provider search too strictly.
 */
export function extractBaseSearchTitle(rawQuery: string): string {
  const base = rawQuery
    .replace(SEASON_YEAR_SUFFIX_RE, ' ')
    .replace(/[:\-–|]+$/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanOriginal = rawQuery.trim();
  if (!base || base.toLowerCase() === cleanOriginal.toLowerCase() || base.length < 2) {
    return '';
  }
  return base;
}

/**
 * Scores a candidate title against the user's search query.
 * Returns `0` when the candidate has ZERO real token overlap with the query
 * (rejecting broken provider homepage/trending fallback items).
 */
export function scoreSearchResult(rawTitle: string, rawQuery: string): number {
  const queryClean = cleanReleaseNoise(rawQuery);
  const titleNorm = cleanReleaseNoise(rawTitle);
  const displayNorm = cleanReleaseNoise(cleanMediaTitle(rawTitle));
  const candidates = displayNorm && displayNorm !== titleNorm ? [displayNorm, titleNorm] : [titleNorm];

  if (!queryClean || !titleNorm) return 0;

  let bestScore = 0;
  const qTokens = tokenizeSearch(rawQuery, true);
  if (qTokens.length === 0) return 0;

  const qCompact = qTokens.join('');

  for (const cand of candidates) {
    if (cand === queryClean) return 1000;
    const tTokens = tokenizeSearch(cand, false);
    if (tTokens.length === 0) continue;

    let score = 0;
    if (cand.startsWith(`${queryClean} `) || cand === queryClean) {
      score += 720;
    } else if (
      cand.includes(` ${queryClean} `) ||
      cand.endsWith(` ${queryClean}`) ||
      (queryClean.length >= 4 && cand.includes(queryClean))
    ) {
      score += 560;
    }

    let matched = 0;
    let exactTokenMatches = 0;
    let lastPos = -1;
    let inOrder = true;

    for (const qt of qTokens) {
      const idx = tTokens.findIndex((tt, pos) => {
        if (pos <= lastPos) return false;
        if (tt === qt) return true;
        return qt.length >= 3 && tt.startsWith(qt);
      });
      if (idx >= 0) {
        matched++;
        if (tTokens[idx] === qt) exactTokenMatches++;
        lastPos = idx;
      } else {
        const altIdx = tTokens.findIndex(
          tt => tt === qt || (qt.length >= 3 && tt.startsWith(qt)),
        );
        if (altIdx >= 0) {
          matched++;
          if (tTokens[altIdx] === qt) exactTokenMatches++;
          inOrder = false;
        }
      }
    }

    // Compound match support e.g. "spiderman" vs "spider man"
    const tCompact = tTokens.join('');
    if (
      matched === 0 &&
      qCompact.length >= 5 &&
      (tCompact === qCompact ||
        (tCompact.includes(qCompact) && qCompact.length / tCompact.length >= 0.55))
    ) {
      score = Math.max(score, 480);
    }

    if (matched === 0 && score === 0) continue;

    const coverage = matched / qTokens.length;
    // Reject single-word accidental overlaps when query has 3+ meaningful words unless phrase hit
    if (qTokens.length >= 3 && matched < 2 && score === 0) continue;
    // For short 1-word queries like "it" or "up", require exact word token match (no prefix match onto "italian"/"update")
    if (qTokens.length === 1 && qTokens[0].length < 3 && exactTokenMatches === 0 && score === 0) {
      continue;
    }

    score += Math.round(coverage * 340) + exactTokenMatches * 30;
    if (coverage === 1 && inOrder) score += 160;
    if (score > bestScore) bestScore = score;
  }

  return bestScore;
}

export function isRelevantSearchResult(rawTitle: string, rawQuery: string): boolean {
  return scoreSearchResult(rawTitle, rawQuery) > 0;
}
