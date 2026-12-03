import {Image} from 'react-native';
import {providerManager} from '../providers/providerManager';
import type {EpisodeLink, LinkGroup, MediaInfo} from '../providers/types';
import {cacheStorage} from '../storage/mmkv';

const META_MEM_TTL_MS = 10 * 60 * 1000;
const META_FRESH_TTL_MS = 3 * 60 * 1000;
const META_DISK_TTL_MS = 12 * 60 * 60 * 1000;

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const metaMemCache = new Map<string, CacheEntry<MediaInfo>>();
const episodesMemCache = new Map<string, CacheEntry<EpisodeLink[]>>();
const inFlightMetaPrefetch = new Map<string, Promise<MediaInfo | null>>();
const inFlightEpPrefetch = new Map<string, Promise<EpisodeLink[]>>();

export function getTitleMetaCacheKey(provider: string, link: string): string {
  return `${provider}:${link}`;
}

export function getTitleMetaDiskKey(provider: string, link: string): string {
  return `lumeo.meta.v1.${provider}:${link}`;
}

export function getEpisodesCacheKey(provider: string, episodesLink: string): string {
  return `${provider}:${episodesLink}`;
}

export function getEpisodesDiskKey(provider: string, episodesLink: string): string {
  return `lumeo.eps.v1.${provider}:${episodesLink}`;
}

export function getWarmTitleMeta(
  provider: string,
  link: string,
): CacheEntry<MediaInfo> | undefined {
  if (!provider || !link) return undefined;
  const memKey = getTitleMetaCacheKey(provider, link);
  const mem = metaMemCache.get(memKey);
  if (mem && Date.now() - mem.ts < META_MEM_TTL_MS && Array.isArray(mem.data?.linkList)) {
    return mem;
  }
  const disk = cacheStorage.getJson<CacheEntry<MediaInfo>>(getTitleMetaDiskKey(provider, link));
  if (disk && Date.now() - disk.ts < META_DISK_TTL_MS && Array.isArray(disk.data?.linkList)) {
    metaMemCache.set(memKey, disk);
    return disk;
  }
  return undefined;
}

export function saveCachedTitleMeta(provider: string, link: string, data: MediaInfo): void {
  if (!provider || !link || !data || !Array.isArray(data.linkList)) return;
  const entry: CacheEntry<MediaInfo> = {data, ts: Date.now()};
  metaMemCache.set(getTitleMetaCacheKey(provider, link), entry);
  cacheStorage.setJson(getTitleMetaDiskKey(provider, link), entry);
}

export function getWarmGroupEpisodes(
  provider: string,
  episodesLink: string,
): CacheEntry<EpisodeLink[]> | undefined {
  if (!provider || !episodesLink) return undefined;
  const memKey = getEpisodesCacheKey(provider, episodesLink);
  const mem = episodesMemCache.get(memKey);
  if (mem && Date.now() - mem.ts < META_MEM_TTL_MS && Array.isArray(mem.data)) {
    return mem;
  }
  const disk = cacheStorage.getJson<CacheEntry<EpisodeLink[]>>(
    getEpisodesDiskKey(provider, episodesLink),
  );
  if (disk && Date.now() - disk.ts < META_DISK_TTL_MS && Array.isArray(disk.data)) {
    episodesMemCache.set(memKey, disk);
    return disk;
  }
  return undefined;
}

export function saveCachedGroupEpisodes(
  provider: string,
  episodesLink: string,
  data: EpisodeLink[],
): void {
  if (!provider || !episodesLink || !Array.isArray(data)) return;
  const entry: CacheEntry<EpisodeLink[]> = {data, ts: Date.now()};
  episodesMemCache.set(getEpisodesCacheKey(provider, episodesLink), entry);
  cacheStorage.setJson(getEpisodesDiskKey(provider, episodesLink), entry);
}

export function isEntryFresh(ts?: number): boolean {
  return Boolean(ts && Date.now() - ts < META_FRESH_TTL_MS);
}

export function resolveDirectGroupEpisodes(group?: LinkGroup): EpisodeLink[] {
  if (!group) return [];
  if (Array.isArray(group.directLinks) && group.directLinks.length > 0) {
    return group.directLinks.map(d => ({
      title: d.title,
      link: d.link,
      description: d.description,
      image: d.image,
      skip: d.skip,
    }));
  }
  const legacyLink = (group as LinkGroup & {link?: string}).link;
  if (!group.episodesLink && typeof legacyLink === 'string' && legacyLink.trim().length > 0) {
    return [
      {
        title: group.title || group.quality || 'Play',
        link: legacyLink.trim(),
      },
    ];
  }
  return [];
}

export async function prefetchGroupEpisodes(
  provider: string,
  episodesLink: string,
  options?: {warmupStreams?: boolean; mediaType?: string},
): Promise<EpisodeLink[]> {
  if (!provider || !episodesLink) return [];
  const warm = getWarmGroupEpisodes(provider, episodesLink);
  if (warm && isEntryFresh(warm.ts) && warm.data.length > 0) {
    return warm.data;
  }
  const key = getEpisodesCacheKey(provider, episodesLink);
  const existing = inFlightEpPrefetch.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const eps = await providerManager.getEpisodeLinks({
        providerValue: provider,
        url: episodesLink,
        priority: 'normal',
      });
      if (eps.length > 0) {
        saveCachedGroupEpisodes(provider, episodesLink, eps);
        if (options?.warmupStreams && eps[0]?.link) {
          providerManager.prefetchStreams({
            providerValue: provider,
            link: eps[0].link,
            type: options.mediaType || 'series',
          });
        }
      }
      return eps;
    } catch {
      return warm?.data || [];
    } finally {
      inFlightEpPrefetch.delete(key);
    }
  })();

  inFlightEpPrefetch.set(key, task);
  return task;
}

export async function prefetchTitleMeta(
  provider: string,
  link: string,
  options?: {warmupEpisodes?: boolean; warmupStreams?: boolean},
): Promise<MediaInfo | null> {
  if (!provider || !link) return null;
  const warm = getWarmTitleMeta(provider, link);
  if (warm && isEntryFresh(warm.ts)) {
    return warm.data;
  }
  const key = getTitleMetaCacheKey(provider, link);
  const existing = inFlightMetaPrefetch.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const data = await providerManager.getMetaData({
        providerValue: provider,
        link,
        priority: 'normal',
      });
      saveCachedTitleMeta(provider, link, data);
      const art = data.poster || data.image;
      if (art) {
        void Image.prefetch?.(art).catch?.(() => {});
      }
      if (options?.warmupEpisodes && Array.isArray(data.linkList) && data.linkList.length > 0) {
        const firstGroup = data.linkList[0];
        const direct = resolveDirectGroupEpisodes(firstGroup);
        if (direct.length > 0) {
          if (options.warmupStreams && direct[0]?.link) {
            providerManager.prefetchStreams({
              providerValue: provider,
              link: direct[0].link,
              type: data.type || 'movie',
            });
          }
        } else if (firstGroup?.episodesLink) {
          void prefetchGroupEpisodes(provider, firstGroup.episodesLink, {
            warmupStreams: options.warmupStreams,
            mediaType: data.type || 'series',
          });
        }
      }
      return data;
    } catch {
      return warm?.data || null;
    } finally {
      inFlightMetaPrefetch.delete(key);
    }
  })();

  inFlightMetaPrefetch.set(key, task);
  return task;
}
