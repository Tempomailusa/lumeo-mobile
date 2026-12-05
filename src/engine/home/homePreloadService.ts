import {Image} from 'react-native';
import {
  fetchAnimeTrending,
  fetchReleaseCalendar,
  fetchTrendingTop10,
  type PublicMetaItem,
} from '../metadata/publicMetadata';
import {useProviderStore} from '../providers/activeProviderStore';
import {waitForNetworkReady} from '../network/networkReady';
import {providerManager} from '../providers/providerManager';
import type {Catalog, Post} from '../providers/types';
import {cacheStorage} from '../storage/mmkv';

const PROVIDER_CACHE_PREFIX = 'lumeo.homeCache.v2.';
const DISCOVERY_CACHE_KEY = 'lumeo.discoveryCache.v2';

export interface CachedProviderHome {
  catalogs: Catalog[];
  rows: Record<string, Post[]>;
  updatedAt: number;
}

export interface CachedDiscoveryHome {
  top10Movies: PublicMetaItem[];
  animeTrending: PublicMetaItem[];
  calendarItems: PublicMetaItem[];
  updatedAt: number;
}

const inFlightProvider = new Map<string, Promise<CachedProviderHome | null>>();
let inFlightDiscovery: Promise<CachedDiscoveryHome> | null = null;
let initialPreloadPromise: Promise<void> | null = null;

export function getCachedProviderHome(providerValue?: string): CachedProviderHome | null {
  if (!providerValue) return null;
  return cacheStorage.getJson<CachedProviderHome>(`${PROVIDER_CACHE_PREFIX}${providerValue}`) || null;
}

export function getCachedDiscoveryHome(): CachedDiscoveryHome | null {
  return cacheStorage.getJson<CachedDiscoveryHome>(DISCOVERY_CACHE_KEY) || null;
}

export function saveCachedProviderHome(
  providerValue: string,
  catalogs: Catalog[],
  rows: Record<string, Post[]>,
): void {
  if (!providerValue || catalogs.length === 0) return;
  const slimRows: Record<string, Post[]> = {};
  for (const c of catalogs.slice(0, 8)) {
    const list = rows[c.filter];
    if (Array.isArray(list) && list.length > 0) {
      slimRows[c.filter] = list.slice(0, 16);
    }
  }
  cacheStorage.setJson(`${PROVIDER_CACHE_PREFIX}${providerValue}`, {
    catalogs,
    rows: slimRows,
    updatedAt: Date.now(),
  });
}

export async function prefetchDiscoveryHome(force = false): Promise<CachedDiscoveryHome> {
  if (!force && inFlightDiscovery) return inFlightDiscovery;
  const run = (async () => {
    try {
      const [top10Movies, calendarItems, animeTrending] = await Promise.all([
        fetchTrendingTop10('movie'),
        fetchReleaseCalendar('US'),
        fetchAnimeTrending(),
      ]);
      const data: CachedDiscoveryHome = {
        top10Movies,
        calendarItems,
        animeTrending,
        updatedAt: Date.now(),
      };
      if (top10Movies.length > 0 || animeTrending.length > 0 || calendarItems.length > 0) {
        cacheStorage.setJson(DISCOVERY_CACHE_KEY, data);
      }
      return data;
    } catch {
      return (
        getCachedDiscoveryHome() || {
          top10Movies: [],
          calendarItems: [],
          animeTrending: [],
          updatedAt: 0,
        }
      );
    } finally {
      inFlightDiscovery = null;
    }
  })();
  inFlightDiscovery = run;
  return run;
}

export async function prefetchProviderHome(
  providerValue: string,
  options?: {
    force?: boolean;
    onRowLoaded?: (filter: string, posts: Post[]) => void;
    onCatalogLoaded?: (catalogs: Catalog[]) => void;
  },
): Promise<CachedProviderHome | null> {
  if (!providerValue) return null;
  if (!options?.force && inFlightProvider.has(providerValue)) {
    return inFlightProvider.get(providerValue)!;
  }

  const run = (async (): Promise<CachedProviderHome | null> => {
    try {
      await waitForNetworkReady(3000);
      const {catalog} = await providerManager.getCatalog(providerValue);
      options?.onCatalogLoaded?.(catalog);
      const nextRows: Record<string, Post[]> = {};
      const slice = catalog.slice(0, 6);

      await Promise.all(
        slice.map(async (c, rowIdx) => {
          try {
            const posts = await providerManager.getPosts({
              providerValue,
              filter: c.filter,
              page: 1,
            });
            nextRows[c.filter] = posts;
            options?.onRowLoaded?.(c.filter, posts);
            // Warm first row + top posters into native image pipeline behind splash
            if (rowIdx <= 1) {
              posts.slice(0, 6).forEach(p => {
                if (p.image) void Image.prefetch(p.image).catch(() => {});
              });
            }
          } catch {
            nextRows[c.filter] = [];
            options?.onRowLoaded?.(c.filter, []);
          }
        }),
      );

      saveCachedProviderHome(providerValue, catalog, nextRows);
      // Warm top 3 hero titles metadata + Season 1 episodes & streams quietly once rows finish loading
      const firstRowPosts = catalog[0] ? nextRows[catalog[0].filter] || [] : [];
      if (firstRowPosts.length > 0) {
        setTimeout(() => {
          void import('../metadata/titleCacheService').then(m => {
            firstRowPosts.slice(0, 3).forEach((p, idx) => {
              const targetProv = p.provider || providerValue;
              if (!p.link || !targetProv) return;
              setTimeout(() => {
                void m.prefetchTitleMeta(targetProv, p.link, {
                  warmupEpisodes: idx === 0,
                  warmupStreams: idx === 0,
                });
              }, idx * 250);
            });
          });
        }, 450);
      }
      return {catalogs: catalog, rows: nextRows, updatedAt: Date.now()};
    } catch {
      return null;
    } finally {
      inFlightProvider.delete(providerValue);
    }
  })();

  inFlightProvider.set(providerValue, run);
  return run;
}

export function startInitialHomePreload(): Promise<void> {
  if (initialPreloadPromise) return initialPreloadPromise;
  const active = useProviderStore.getState().getActiveProvider();
  const providerValue = active?.value || '';

  initialPreloadPromise = Promise.all([
    prefetchDiscoveryHome(),
    providerValue ? prefetchProviderHome(providerValue) : Promise.resolve(null),
  ])
    .then(() => undefined)
    .catch(() => undefined);

  return initialPreloadPromise;
}

export async function waitForInitialHomePreload(maxWaitMs = 2100): Promise<void> {
  const active = useProviderStore.getState().getActiveProvider();
  const cachedProvider = active ? getCachedProviderHome(active.value) : null;
  const cachedDiscovery = getCachedDiscoveryHome();
  // If valid cached snapshot already exists, Home renders with zero skeletons immediately!
  const hasWarmCache =
    Boolean(cachedDiscovery?.top10Movies?.length) &&
    (!active || Boolean(cachedProvider && Object.keys(cachedProvider.rows).length > 0));

  const preload = startInitialHomePreload();
  if (hasWarmCache) return;

  await Promise.race([
    preload,
    new Promise<void>(resolve => setTimeout(resolve, maxWaitMs)),
  ]);
}
