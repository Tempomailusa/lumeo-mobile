import type {PublicMetaItem} from '../metadata/publicMetadata';
import {cleanMediaTitle, extractYear} from '../providers/sourceMatcher';
import type {Post} from '../providers/types';
import {appStorage} from '../storage/mmkv';

const SMART_PICK_KEY = 'lumeo.smartPicker.v1';

interface TasteProfileState {
  updatedAt: number;
  tags: Record<string, number>;
  regions: Record<string, number>;
  mediaTypes: Record<'movie' | 'series' | 'anime', number>;
  recentSeeds: string[];
}

const DEFAULT_PROFILE: TasteProfileState = {
  updatedAt: Date.now(),
  tags: {},
  regions: {},
  mediaTypes: {movie: 1, series: 1, anime: 0.4},
  recentSeeds: [],
};

const GENRE_KEYWORDS: Array<[string, RegExp]> = [
  ['Action', /\b(action|fight|combat|warrior|assassin|mission|extraction|john wick|fast)\b/i],
  ['Thriller', /\b(thriller|suspense|mystery|detective|heist|murder|conspiracy)\b/i],
  ['Crime', /\b(crime|gangster|mafia|cartel|police|mirzapur|dexter|narc|underworld)\b/i],
  ['Comedy', /\b(comedy|funny|hilarious|romcom|sitcom|stree|hera pheri|dhamaal)\b/i],
  ['Drama', /\b(drama|family|emotional|biopic|story|life|courtroom)\b/i],
  ['Sci-Fi', /\b(sci-?fi|science fiction|space|time|alien|cyber|matrix|dune|interstellar|multiverse)\b/i],
  ['Horror', /\b(horror|ghost|haunted|conjuring|demon|curse|evil|zombie|vampire)\b/i],
  ['Romance', /\b(romance|love|heart|wedding|couple)\b/i],
  ['Fantasy', /\b(fantasy|magic|wizard|dragon|myth|olympian|witcher)\b/i],
  ['Animation', /\b(animation|animated|pixar|disney|cartoon)\b/i],
  ['Anime', /\b(anime|shonen|isekai|ninja|jutsu|manga|studio ghibli|jujutsu|naruto|one piece)\b/i],
];

const REGION_KEYWORDS: Array<[string, RegExp]> = [
  ['Hindi / Bollywood', /\b(hindi|bollywood|desi|mumbai|stree|pushpa|jawan|pathaan|mirzapur)\b/i],
  ['South Cinema', /\b(tamil|telugu|malayalam|kannada|south|tollywood|kollywood)\b/i],
  ['Korean / Asian', /\b(korean|kdrama|k-drama|seoul|squid|japanese|j-drama)\b/i],
  ['Hollywood', /\b(english|hollywood|american|netflix|prime|apple tv|hbo)\b/i],
];

function loadProfile(): TasteProfileState {
  const saved = appStorage.getJson<TasteProfileState>(SMART_PICK_KEY);
  if (!saved) return {...DEFAULT_PROFILE, tags: {}, regions: {}, mediaTypes: {...DEFAULT_PROFILE.mediaTypes}, recentSeeds: []};

  const daysPassed = Math.max(0, (Date.now() - (saved.updatedAt || Date.now())) / 86400000);
  if (daysPassed >= 1) {
    const decay = Math.pow(0.96, Math.min(30, daysPassed));
    const decayMap = (src: Record<string, number>) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(src || {})) {
        const val = v * decay;
        if (Math.abs(val) > 0.15) next[k] = Number(val.toFixed(2));
      }
      return next;
    };
    const nextState: TasteProfileState = {
      updatedAt: Date.now(),
      tags: decayMap(saved.tags),
      regions: decayMap(saved.regions),
      mediaTypes: {
        movie: Math.max(0.2, Number(((saved.mediaTypes?.movie ?? 1) * decay).toFixed(2))),
        series: Math.max(0.2, Number(((saved.mediaTypes?.series ?? 1) * decay).toFixed(2))),
        anime: Math.max(0.1, Number(((saved.mediaTypes?.anime ?? 0.4) * decay).toFixed(2))),
      },
      recentSeeds: saved.recentSeeds || [],
    };
    appStorage.setJson(SMART_PICK_KEY, nextState);
    return nextState;
  }

  return saved;
}

function saveProfile(profile: TasteProfileState) {
  profile.updatedAt = Date.now();
  appStorage.setJson(SMART_PICK_KEY, profile);
}

function detectFeatures(text: string, explicitTags: string[] = [], mediaType?: string) {
  const tags = new Set<string>();
  const regions = new Set<string>();

  for (const rawTag of explicitTags) {
    const clean = rawTag.trim();
    if (!clean) continue;
    const normalized = GENRE_KEYWORDS.find(([name, rx]) => name.toLowerCase() === clean.toLowerCase() || rx.test(clean));
    tags.add(normalized ? normalized[0] : clean);
  }

  for (const [label, rx] of GENRE_KEYWORDS) {
    if (rx.test(text)) tags.add(label);
  }
  for (const [reg, rx] of REGION_KEYWORDS) {
    if (rx.test(text)) regions.add(reg);
  }

  let kind: 'movie' | 'series' | 'anime' = 'movie';
  if (mediaType === 'anime' || tags.has('Anime')) kind = 'anime';
  else if (mediaType === 'series' || /\b(season|s0\d|series|episode|web series)\b/i.test(text)) kind = 'series';

  return {tags: Array.from(tags), regions: Array.from(regions), kind};
}

export type PassiveSignalKind = 'open' | 'save' | 'follow' | 'watch' | 'search' | 'bounce';

const SIGNAL_WEIGHTS: Record<PassiveSignalKind, number> = {
  open: 1.4,
  search: 1.1,
  save: 2.8,
  follow: 3.0,
  watch: 3.8,
  bounce: -0.7,
};

/**
 * Quietly updates local taste affinity weights when the user naturally browses, saves, searches, or watches.
 * Runs 100% locally in MMKV with zero popups or remote tracking.
 */
export function recordTasteSignal(input: {
  signal: PassiveSignalKind;
  title?: string;
  tags?: string[];
  mediaType?: string;
  synopsis?: string;
  progressRatio?: number;
}) {
  const title = input.title || '';
  if (!title && (!input.tags || input.tags.length === 0)) return;

  const profile = loadProfile();
  let weight = SIGNAL_WEIGHTS[input.signal] ?? 1.0;
  if (input.signal === 'watch' && typeof input.progressRatio === 'number') {
    weight = input.progressRatio >= 0.7 ? 4.4 : input.progressRatio >= 0.25 ? 2.6 : 1.1;
  }

  const combinedText = `${title} ${input.synopsis || ''}`;
  const {tags, regions, kind} = detectFeatures(combinedText, input.tags || [], input.mediaType);

  for (const tg of tags) {
    profile.tags[tg] = Math.max(-2, Math.min(40, Number(((profile.tags[tg] || 0) + weight).toFixed(2))));
  }
  for (const rg of regions) {
    profile.regions[rg] = Math.max(-2, Math.min(40, Number(((profile.regions[rg] || 0) + weight).toFixed(2))));
  }

  if (weight > 0) {
    profile.mediaTypes[kind] = Math.min(50, Number(((profile.mediaTypes[kind] || 0) + weight * 0.65).toFixed(2)));
    const clean = cleanMediaTitle(title);
    if (clean.length >= 3) {
      profile.recentSeeds = [clean, ...profile.recentSeeds.filter(s => s !== clean)].slice(0, 12);
    }
  }

  saveProfile(profile);
}

export interface SmartPickCandidate {
  id: string;
  title: string;
  cleanTitle: string;
  poster?: string;
  backdrop?: string;
  link: string;
  provider: string;
  year?: string;
  rating?: string;
  genres?: string[];
  synopsis?: string;
  mediaType: 'movie' | 'series' | 'anime';
  isDiscovery?: boolean;
  reason: string;
  score: number;
}

function stableDailyHash(seed: string): number {
  const now = new Date();
  const dateKey = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;
  const str = `${dateKey}::${seed.toLowerCase()}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export function buildSmartPicks(params: {
  providerRows: Record<string, Post[]>;
  activeProvider: string;
  top10Movies: PublicMetaItem[];
  animeTrending: PublicMetaItem[];
  watchedMap: Record<string, boolean>;
  historyLinks: Set<string>;
  chipFilter?: string;
}): {
  movieOfTheDay: SmartPickCandidate | null;
  picks: SmartPickCandidate[];
} {
  const {
    providerRows,
    activeProvider,
    top10Movies,
    animeTrending,
    watchedMap,
    historyLinks,
    chipFilter = 'All',
  } = params;

  const profile = loadProfile();
  const seenKeys = new Set<string>();
  const rawPool: Array<{
    id: string;
    title: string;
    poster?: string;
    backdrop?: string;
    link: string;
    provider: string;
    year?: string;
    rating?: string;
    genres: string[];
    synopsis?: string;
    mediaType: 'movie' | 'series' | 'anime';
    isDiscovery?: boolean;
    catHint?: string;
  }> = [];

  for (const [catFilter, posts] of Object.entries(providerRows)) {
    for (const p of posts) {
      if (!p.title || !p.image) continue;
      if (watchedMap[p.link] || historyLinks.has(p.link)) continue;
      const clean = cleanMediaTitle(p.title);
      const normKey = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!normKey || seenKeys.has(normKey)) continue;
      seenKeys.add(normKey);

      const detected = detectFeatures(`${p.title} ${catFilter} ${p.tag || ''}`);
      rawPool.push({
        id: `${p.provider || activeProvider}_${p.link}`,
        title: p.title,
        poster: p.image,
        link: p.link,
        provider: p.provider || activeProvider,
        year: p.year || extractYear(p.title),
        rating: p.rating,
        genres: detected.tags.length > 0 ? detected.tags : p.tag ? [p.tag] : [],
        mediaType: detected.kind,
        isDiscovery: false,
        catHint: catFilter,
      });
    }
  }

  const hasProviderItems = Object.values(providerRows).some(list => list.length > 0);
  const discoveryCandidates =
    hasProviderItems && activeProvider ? [] : [...top10Movies, ...animeTrending];

  for (const item of discoveryCandidates) {
    if (!item.title || !item.poster) continue;
    const clean = cleanMediaTitle(item.title);
    const normKey = clean.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!normKey || seenKeys.has(normKey)) continue;
    seenKeys.add(normKey);

    rawPool.push({
      id: item.id,
      title: item.title,
      poster: item.poster,
      backdrop: item.backdrop,
      link: item.id,
      provider: '__discovery__',
      year: item.year,
      rating: item.rating,
      genres: item.genres || (item.type === 'anime' ? ['Anime'] : []),
      synopsis: item.description,
      mediaType: item.type,
      isDiscovery: true,
    });
  }

  if (rawPool.length === 0) {
    return {movieOfTheDay: null, picks: []};
  }

  const topUserTags = Object.entries(profile.tags)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);

  const scored: SmartPickCandidate[] = rawPool
    .filter(item => {
      if (chipFilter === 'Movies') return item.mediaType === 'movie';
      if (chipFilter === 'Series') return item.mediaType === 'series';
      if (chipFilter === 'Anime') return item.mediaType === 'anime';
      return true;
    })
    .map(item => {
      const text = `${item.title} ${item.catHint || ''} ${item.synopsis || ''}`;
      const {tags, regions, kind} = detectFeatures(text, item.genres, item.mediaType);

      let score = 0;
      let matchedTag = '';

      for (const tg of tags) {
        const w = profile.tags[tg] || 0;
        if (w > 0) {
          score += w * 1.35;
          if (!matchedTag && topUserTags.includes(tg)) matchedTag = tg;
        }
      }

      for (const rg of regions) {
        const w = profile.regions[rg] || 0;
        if (w > 0) {
          score += w * 1.1;
          if (!matchedTag) matchedTag = rg;
        }
      }

      score += (profile.mediaTypes[kind] || 0) * 0.45;

      const numRating = Number(item.rating);
      if (!Number.isNaN(numRating) && numRating > 0) {
        score += numRating >= 7.5 ? 2.8 : numRating >= 6.5 ? 1.4 : 0.4;
      }

      // Strongly prioritize the active provider's own catalog items so Bollywood/Hollywood/Anime sources stay authentic
      if (!item.isDiscovery) {
        score += 10.0;
      }

      // Deterministic daily rotation seeded per provider so each provider has its own Movie of the Day
      const dailyJitter = stableDailyHash(`${activeProvider || 'global'}::${item.title}`) * 2.2;
      score += dailyJitter;

      let reason = 'Critically praised pick';
      if (matchedTag) {
        reason = `${matchedTag} · Top match`;
      } else if (tags[0] && numRating >= 7.0) {
        reason = `${tags[0]} · ${numRating.toFixed(1)}★ rated`;
      } else if (tags[0]) {
        reason = `${tags[0]} spotlight`;
      } else if (!item.isDiscovery) {
        reason = item.year ? `Featured · ${item.year}` : 'Featured from your source';
      }

      return {
        id: item.id,
        title: item.title,
        cleanTitle: cleanMediaTitle(item.title),
        poster: item.poster,
        backdrop: item.backdrop,
        link: item.link,
        provider: item.provider,
        year: item.year,
        rating: item.rating,
        genres: tags,
        synopsis: item.synopsis,
        mediaType: item.mediaType,
        isDiscovery: item.isDiscovery,
        reason,
        score,
      };
    });

  scored.sort((a, b) => b.score - a.score);

  // Pick Movie of the Day strictly from active provider when available (never mix Hollywood into Bollywood)
  const providerPool = hasProviderItems ? scored.filter(c => !c.isDiscovery) : scored;
  const movieSpot =
    providerPool.find(c => c.mediaType === 'movie' && c.poster) ||
    providerPool.find(c => Boolean(c.poster)) ||
    scored.find(c => c.mediaType === 'movie' && c.poster) ||
    scored.find(c => Boolean(c.poster)) ||
    null;

  const railPicks = (providerPool.length >= 6 ? providerPool : scored)
    .filter(c => c.id !== movieSpot?.id)
    .slice(0, 12);

  return {
    movieOfTheDay: movieSpot,
    picks: railPicks,
  };
}
