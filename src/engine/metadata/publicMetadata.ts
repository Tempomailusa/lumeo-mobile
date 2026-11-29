import axios from 'axios';
import Constants from 'expo-constants';
import {useI18nStore} from '../i18n/i18nStore';
import {getLanguageMeta} from '../i18n/languages';
import {cacheStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';

export interface PublicMetaItem {
  id: string;
  imdbId?: string;
  title: string;
  year?: string;
  rating?: string;
  poster?: string;
  backdrop?: string;
  type: 'movie' | 'series' | 'anime';
  genres?: string[];
  description?: string;
  trailerYoutubeId?: string;
  airStamp?: string;
  episodeLabel?: string;
  network?: string;
  runtimeMinutes?: number;
}

const CACHE_TTL = 30 * 60 * 1000;

const readCache = <T>(key: string): T | undefined => {
  const ts = cacheStorage.getNumber(`${key}:ts`, 0);
  if (!ts || Date.now() - ts > CACHE_TTL) return undefined;
  return cacheStorage.getJson<T>(key);
};

const writeCache = (key: string, val: unknown) => {
  cacheStorage.setJson(key, val);
  cacheStorage.setNumber(`${key}:ts`, Date.now());
};

/** Free keyless Top-10 Trending Movies & Series via Stremio Cinemeta (with runtime/genre metadata for mood filters) */
export const fetchTrendingTop10 = async (
  kind: 'movie' | 'series' = 'movie',
): Promise<PublicMetaItem[]> => {
  const cacheKey = `lumeo.meta.top10.v2.${kind}`;
  const cached = readCache<PublicMetaItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.get(
      `https://v3-cinemeta.strem.io/catalog/${kind}/top.json`,
      {timeout: 10000},
    );
    const metas = Array.isArray(res.data?.metas) ? res.data.metas : [];
    const items: PublicMetaItem[] = metas.slice(0, 20).map((m: any) => {
      const rawRun = String(m.runtime || '');
      const runMatch = rawRun.match(/(\d+)/);
      return {
        id: String(m.imdb_id || m.id),
        imdbId: m.imdb_id || m.id,
        title: String(m.name || ''),
        year: m.releaseInfo ? String(m.releaseInfo).slice(0, 4) : undefined,
        rating: m.imdbRating ? String(m.imdbRating) : undefined,
        poster: m.poster,
        backdrop: m.background,
        type: kind,
        genres: Array.isArray(m.genres) ? m.genres : [],
        description: m.description,
        runtimeMinutes: runMatch ? Number(runMatch[1]) : undefined,
      };
    });
    writeCache(cacheKey, items);
    return items;
  } catch {
    return [];
  }
};

/** Free keyless Cinemeta detail + localized TMDB detail/title/synopsis when TMDB key exists */
export const fetchTitleExtras = async (
  imdbId: string,
  type: 'movie' | 'series' = 'movie',
): Promise<{
  title?: string;
  trailerYoutubeId?: string;
  rating?: string;
  cast?: string[];
  genres?: string[];
  backdrop?: string;
  description?: string;
  videos?: Array<{
    season?: number;
    episode?: number;
    title?: string;
    overview?: string;
    thumbnail?: string;
  }>;
}> => {
  const langCode = useI18nStore.getState().lang || 'en';
  const langMeta = getLanguageMeta(langCode);
  const cacheKey = `lumeo.meta.extra.v3.${langMeta.tmdbLocale}.${type}.${imdbId}`;
  const cached = readCache<any>(cacheKey);
  if (cached) return cached;

  let baseOut: any = {};
  try {
    const res = await axios.get(
      `https://v3-cinemeta.strem.io/meta/${type}/${encodeURIComponent(imdbId)}.json`,
      {timeout: 10000},
    );
    const m = res.data?.meta;
    if (m) {
      const trailerYoutubeId =
        m.trailers?.[0]?.source || m.trailerStreams?.[0]?.ytId || undefined;
      const videos = Array.isArray(m.videos)
        ? m.videos.map((v: any) => ({
            season: typeof v.season === 'number' ? v.season : Number(v.season) || undefined,
            episode:
              typeof v.episode === 'number'
                ? v.episode
                : Number(v.episode ?? v.number) || undefined,
            title: v.name || v.title || undefined,
            overview: v.overview || v.description || undefined,
            thumbnail: v.thumbnail || undefined,
          }))
        : undefined;
      baseOut = {
        trailerYoutubeId,
        rating: m.imdbRating ? String(m.imdbRating) : undefined,
        cast: Array.isArray(m.cast) ? m.cast.slice(0, 12) : undefined,
        genres: Array.isArray(m.genres) ? m.genres : undefined,
        backdrop: m.background,
        description: m.description,
        videos,
      };
    }
  } catch {}

  const tmdbKey =
    settingsStorage.getTmdbApiKey() ||
    String(Constants.expoConfig?.extra?.tmdbApiKey || '').trim();
  if (tmdbKey && imdbId.startsWith('tt')) {
    try {
      const find = await axios.get(
        `https://api.themoviedb.org/3/find/${imdbId}?api_key=${tmdbKey}&external_source=imdb_id&language=${encodeURIComponent(langMeta.tmdbLocale)}`,
        {timeout: 8000},
      );
      const hit = find.data?.movie_results?.[0] || find.data?.tv_results?.[0];
      if (hit?.id) {
        const media = type === 'series' ? 'tv' : 'movie';
        const [detailRes, vids] = await Promise.all([
          axios
            .get(
              `https://api.themoviedb.org/3/${media}/${hit.id}?api_key=${tmdbKey}&language=${encodeURIComponent(langMeta.tmdbLocale)}`,
              {timeout: 8000},
            )
            .catch(() => null),
          axios
            .get(
              `https://api.themoviedb.org/3/${media}/${hit.id}/videos?api_key=${tmdbKey}`,
              {timeout: 8000},
            )
            .catch(() => null),
        ]);
        const d = detailRes?.data;
        const yt = vids?.data?.results?.find(
          (v: any) => v.site === 'YouTube' && v.type === 'Trailer',
        );
        baseOut = {
          ...baseOut,
          ...(d?.title || d?.name ? {title: d.title || d.name} : {}),
          ...(d?.overview ? {description: d.overview} : {}),
          ...(Array.isArray(d?.genres) && d.genres.length > 0
            ? {genres: d.genres.map((g: any) => g.name).filter(Boolean)}
            : {}),
          trailerYoutubeId: baseOut.trailerYoutubeId || yt?.key,
        };
      }
    } catch {}
  }

  if (Object.keys(baseOut).length > 0) {
    writeCache(cacheKey, baseOut);
  }
  return baseOut;
};

/** Free keyless IMDb autocomplete suggestions */
export const fetchImdbSuggestions = async (query: string): Promise<PublicMetaItem[]> => {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const firstChar = clean[0].replace(/[^a-z0-9]/, 'a');
  try {
    const res = await axios.get(
      `https://v2.sg.media-imdb.com/suggestion/${firstChar}/${encodeURIComponent(clean)}.json`,
      {timeout: 7000},
    );
    const list = Array.isArray(res.data?.d) ? res.data.d : [];
    return list
      .filter((d: any) => d?.id?.startsWith('tt') && d?.l)
      .slice(0, 10)
      .map((d: any) => ({
        id: d.id,
        imdbId: d.id,
        title: String(d.l),
        year: d.y ? String(d.y) : undefined,
        poster: d.i?.imageUrl,
        type: String(d.qid || '').includes('tv') ? 'series' : 'movie',
        description: d.s,
      }));
  } catch {
    return [];
  }
};

/** Free keyless Upcoming / Airing Today TV Release Calendar via TVMaze */
export const fetchReleaseCalendar = async (
  countryCode = 'US',
): Promise<PublicMetaItem[]> => {
  const today = new Date().toISOString().slice(0, 10);
  const cacheKey = `lumeo.meta.calendar.${countryCode}.${today}`;
  const cached = readCache<PublicMetaItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.get(
      `https://api.tvmaze.com/schedule?country=${countryCode}&date=${today}`,
      {timeout: 10000},
    );
    const rows = Array.isArray(res.data) ? res.data : [];
    const items: PublicMetaItem[] = rows
      .filter((r: any) => r?.show?.name && r?.show?.image?.medium)
      .slice(0, 20)
      .map((r: any) => ({
        id: `tvmaze_${r.id}`,
        imdbId: r.show?.externals?.imdb,
        title: String(r.show.name),
        poster: r.show.image?.original || r.show.image?.medium,
        rating: r.show.rating?.average ? String(r.show.rating.average) : undefined,
        type: 'series',
        genres: r.show.genres || [],
        episodeLabel: `S${r.season || 1} E${r.number || 1} · ${r.name || ''}`,
        airStamp: r.airtime || today,
        network: r.show?.network?.name || r.show?.webChannel?.name,
      }));
    writeCache(cacheKey, items);
    return items;
  } catch {
    return [];
  }
};

/** Free keyless Anime Trending via AniList GraphQL */
export const fetchAnimeTrending = async (): Promise<PublicMetaItem[]> => {
  const cacheKey = 'lumeo.meta.anime.trending';
  const cached = readCache<PublicMetaItem[]>(cacheKey);
  if (cached) return cached;

  try {
    const res = await axios.post(
      'https://graphql.anilist.co',
      {
        query: `query { Page(page: 1, perPage: 10) { media(type: ANIME, sort: TRENDING_DESC) { id title { english romaji } coverImage { large } averageScore seasonYear genres } } }`,
      },
      {timeout: 10000},
    );
    const list = res.data?.data?.Page?.media || [];
    const items: PublicMetaItem[] = list.map((m: any) => ({
      id: `al_${m.id}`,
      title: m.title?.english || m.title?.romaji || 'Anime',
      poster: m.coverImage?.large,
      year: m.seasonYear ? String(m.seasonYear) : undefined,
      rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : undefined,
      type: 'anime',
      genres: m.genres || [],
    }));
    writeCache(cacheKey, items);
    return items;
  } catch {
    return [];
  }
};
