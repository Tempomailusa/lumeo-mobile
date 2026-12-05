import axios from 'axios';
import type {Stream} from '../providers/types';
import {cacheStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';

export const IPTV_API_BASE = 'https://iptv-org.github.io/api';
export const IPTV_M3U_BASE = 'https://iptv-org.github.io/iptv';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface LiveTvCategory {
  id: string;
  name: string;
}

export interface LiveTvCountry {
  name: string;
  code: string;
  flag?: string;
}

export interface LiveChannel {
  id: string;
  name: string;
  logo?: string;
  category: string;
  country?: string;
  quality?: string;
  url: string;
  headers?: Record<string, string>;
  sourceName?: string;
  isNsfw?: boolean;
}

const DEFAULT_CATEGORIES: LiveTvCategory[] = [
  {id: 'all', name: 'All Channels'},
  {id: 'news', name: 'News'},
  {id: 'sports', name: 'Sports'},
  {id: 'movies', name: 'Movies'},
  {id: 'entertainment', name: 'Entertainment'},
  {id: 'music', name: 'Music'},
  {id: 'kids', name: 'Kids'},
  {id: 'documentary', name: 'Documentary'},
  {id: 'comedy', name: 'Comedy'},
  {id: 'science', name: 'Science'},
  {id: 'lifestyle', name: 'Lifestyle'},
];

const POPULAR_COUNTRIES: LiveTvCountry[] = [
  {code: 'in', name: 'India', flag: '🇮🇳'},
  {code: 'us', name: 'United States', flag: '🇺🇸'},
  {code: 'gb', name: 'United Kingdom', flag: '🇬🇧'},
  {code: 'ca', name: 'Canada', flag: '🇨🇦'},
  {code: 'au', name: 'Australia', flag: '🇦🇺'},
  {code: 'ae', name: 'UAE', flag: '🇦🇪'},
  {code: 'jp', name: 'Japan', flag: '🇯🇵'},
  {code: 'kr', name: 'South Korea', flag: '🇰🇷'},
  {code: 'de', name: 'Germany', flag: '🇩🇪'},
  {code: 'fr', name: 'France', flag: '🇫🇷'},
  {code: 'all', name: 'Global Featured', flag: '🌍'},
];

const extractAttr = (line: string, attr: string): string | undefined => {
  const re = new RegExp(`${attr}="([^"]*)"`, 'i');
  const m = line.match(re);
  return m?.[1]?.trim() || undefined;
};

export function parseM3uPlaylist(
  content: string,
  options?: {country?: string; sourceName?: string},
): LiveChannel[] {
  const lines = String(content || '').split(/\r?\n/);
  const channels: LiveChannel[] = [];
  const seenUrls = new Set<string>();

  let pendingName = '';
  let pendingLogo: string | undefined;
  let pendingId: string | undefined;
  let pendingCategory = 'General';
  let pendingHeaders: Record<string, string> = {};

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      pendingLogo = extractAttr(line, 'tvg-logo');
      pendingId = extractAttr(line, 'tvg-id');
      pendingCategory = extractAttr(line, 'group-title') || 'General';
      pendingHeaders = {};
      const commaIdx = line.lastIndexOf(',');
      pendingName = (commaIdx >= 0 ? line.slice(commaIdx + 1) : '').trim() || 'Live Channel';
      continue;
    }

    if (line.startsWith('#EXTVLCOPT:')) {
      const opt = line.slice('#EXTVLCOPT:'.length);
      const eq = opt.indexOf('=');
      if (eq > 0) {
        const key = opt.slice(0, eq).trim().toLowerCase();
        const val = opt.slice(eq + 1).trim();
        if (val) {
          if (key === 'http-user-agent') pendingHeaders['User-Agent'] = val;
          else if (key === 'http-referrer' || key === 'http-referer') pendingHeaders.Referer = val;
        }
      }
      continue;
    }

    if (line.startsWith('#')) continue;

    if (/^https?:\/\//i.test(line) && !seenUrls.has(line)) {
      seenUrls.add(line);
      const qualityMatch = pendingName.match(/\b(2160p|4K|1080p|720p|576p|480p|360p)\b/i);
      const cleanName = pendingName
        .replace(/\s*\((?:2160p|4K|1080p|720p|576p|480p|360p|Geo-blocked|Not 24\/7)[^)]*\)/gi, '')
        .trim();
      const lowerCat = pendingCategory.toLowerCase();
      const isNsfw =
        lowerCat.includes('xxx') ||
        lowerCat.includes('adult') ||
        lowerCat.includes('18+');

      channels.push({
        id: pendingId || `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${channels.length}`,
        name: cleanName || pendingName,
        logo: pendingLogo,
        category: pendingCategory.split(';')[0]?.trim() || 'General',
        country: options?.country,
        quality: qualityMatch ? qualityMatch[1] : undefined,
        url: line,
        headers: Object.keys(pendingHeaders).length > 0 ? pendingHeaders : undefined,
        sourceName: options?.sourceName || 'iptv-org',
        isNsfw,
      });
      pendingName = '';
      pendingLogo = undefined;
      pendingId = undefined;
      pendingCategory = 'General';
      pendingHeaders = {};
    }
  }

  return channels;
}

export async function getLiveTvCategories(): Promise<LiveTvCategory[]> {
  const cacheKey = 'lumeo.iptv.categories';
  const cached = cacheStorage.getJson<{ts: number; data: LiveTvCategory[]}>(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data.length > 0) {
    return cached.data;
  }
  try {
    const res = await axios.get<Array<{id: string; name: string}>>(`${IPTV_API_BASE}/categories.json`, {
      timeout: 12000,
    });
    if (Array.isArray(res.data)) {
      const list: LiveTvCategory[] = [
        {id: 'all', name: 'All Channels'},
        ...res.data
          .filter(c => c?.id && c?.name && c.id !== 'xxx')
          .map(c => ({id: String(c.id), name: String(c.name)})),
      ];
      cacheStorage.setJson(cacheKey, {ts: Date.now(), data: list});
      return list;
    }
  } catch {}
  return DEFAULT_CATEGORIES;
}

export async function getLiveTvCountries(): Promise<LiveTvCountry[]> {
  const cacheKey = 'lumeo.iptv.countries';
  const cached = cacheStorage.getJson<{ts: number; data: LiveTvCountry[]}>(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data.length > 0) {
    return cached.data;
  }
  try {
    const res = await axios.get<Array<{name: string; code: string; flag?: string}>>(
      `${IPTV_API_BASE}/countries.json`,
      {timeout: 12000},
    );
    if (Array.isArray(res.data)) {
      const priorityCodes = new Set(['IN', 'US', 'GB', 'CA', 'AU', 'AE', 'JP', 'KR', 'DE', 'FR']);
      const all = res.data
        .filter(c => c?.code && c?.name)
        .map(c => ({
          code: String(c.code).toLowerCase(),
          name: String(c.name),
          flag: c.flag ? String(c.flag) : '',
        }));
      const top = POPULAR_COUNTRIES.filter(c => c.code === 'all' || priorityCodes.has(c.code.toUpperCase()));
      const rest = all.filter(c => !priorityCodes.has(c.code.toUpperCase())).sort((a, b) => a.name.localeCompare(b.name));
      const merged = [...top, ...rest];
      cacheStorage.setJson(cacheKey, {ts: Date.now(), data: merged});
      return merged;
    }
  } catch {}
  return POPULAR_COUNTRIES;
}

export async function fetchLiveChannels(options?: {
  country?: string;
  category?: string;
  forceRefresh?: boolean;
}): Promise<LiveChannel[]> {
  const country = (options?.country || settingsStorage.getLiveTvCountry() || 'in').toLowerCase();
  const category = (options?.category || settingsStorage.getLiveTvCategory() || 'all').toLowerCase();
  const hideNsfw = settingsStorage.isLiveTvHideNsfw();

  const targetUrl =
    category !== 'all' && country === 'all'
      ? `${IPTV_M3U_BASE}/categories/${encodeURIComponent(category)}.m3u`
      : country === 'all'
        ? `${IPTV_M3U_BASE}/categories/entertainment.m3u`
        : `${IPTV_M3U_BASE}/countries/${encodeURIComponent(country)}.m3u`;

  const cacheKey = `lumeo.iptv.playlist.${targetUrl}`;
  let baseChannels: LiveChannel[] | null = null;
  if (!options?.forceRefresh) {
    const cached = cacheStorage.getJson<{ts: number; data: LiveChannel[]}>(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      baseChannels = cached.data;
    }
  }

  if (!baseChannels) {
    const res = await axios.get<string>(targetUrl, {
      timeout: 18000,
      responseType: 'text',
    });
    baseChannels = parseM3uPlaylist(res.data, {
      country: country === 'all' ? undefined : country.toUpperCase(),
      sourceName: 'iptv-org',
    });
    if (baseChannels.length > 0) {
      cacheStorage.setJson(cacheKey, {ts: Date.now(), data: baseChannels});
      const idx = cacheStorage.getJson<string[]>('lumeo.iptv.index') || [];
      if (!idx.includes(cacheKey)) {
        cacheStorage.setJson('lumeo.iptv.index', [...idx, cacheKey]);
      }
    }
  }

  // Merge user-configured custom M3U playlists
  const customPlaylists = settingsStorage.getLiveTvCustomPlaylists().filter(p => p.enabled && p.url);
  const customLists = await Promise.all(
    customPlaylists.map(async pl => {
      const plKey = `lumeo.iptv.custom.${pl.id}`;
      if (!options?.forceRefresh) {
        const cached = cacheStorage.getJson<{ts: number; data: LiveChannel[]}>(plKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;
      }
      try {
        const r = await axios.get<string>(pl.url, {timeout: 15000, responseType: 'text'});
        const parsed = parseM3uPlaylist(r.data, {sourceName: pl.name});
        cacheStorage.setJson(plKey, {ts: Date.now(), data: parsed});
        return parsed;
      } catch {
        return [];
      }
    }),
  );

  let merged = [...customLists.flat(), ...baseChannels];
  if (hideNsfw) {
    merged = merged.filter(ch => !ch.isNsfw);
  }
  if (category !== 'all' && country !== 'all') {
    const catLower = category.toLowerCase();
    const filtered = merged.filter(ch => ch.category.toLowerCase().includes(catLower));
    if (filtered.length > 0) merged = filtered;
  }
  return merged;
}

export function clearLiveTvCache(): void {
  cacheStorage.delete('lumeo.iptv.categories');
  cacheStorage.delete('lumeo.iptv.countries');
  const keys = cacheStorage.getJson<string[]>('lumeo.iptv.index') || [];
  for (const k of keys) {
    cacheStorage.delete(k);
  }
  cacheStorage.delete('lumeo.iptv.index');
  for (const pl of settingsStorage.getLiveTvCustomPlaylists()) {
    cacheStorage.delete(`lumeo.iptv.custom.${pl.id}`);
  }
}

export function channelToStream(channel: LiveChannel): Stream {
  return {
    server: channel.sourceName ? `${channel.name} · ${channel.sourceName}` : channel.name,
    link: channel.url,
    type: /\.mpd(\?|$)/i.test(channel.url) ? 'mpd' : 'm3u8',
    quality: channel.quality || 'Live',
    headers: channel.headers,
  };
}
