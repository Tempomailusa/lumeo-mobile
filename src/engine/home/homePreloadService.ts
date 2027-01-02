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
const providerControllers = new Map<string, AbortController>();
let inFlightDiscovery: Promise<CachedDiscoveryHome> | null = null;
let initialPreloadPromise: Promise<void> | null = null;

export function cancelProviderHomePrefetch(exceptProvider?: string): void {
  for (const [prov, ctrl] of providerControllers.entries()) {
    if (exceptProvider && prov === exceptProvider) continue;
    ctrl.abort();
    providerControllers.delete(prov);
    inFlightProvider.delete(prov);
  }
}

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
  let totalPosts = 0;
  for (const c of catalogs.slice(0, 10)) {
    const list = rows[c.filter];
    if (Array.isArray(list) && list.length > 0) {
      slimRows[c.filter] = list.slice(0, 16);
      totalPosts += list.length;
    }
  }
  if (totalPosts === 0) return;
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
    signal?: AbortSignal;
    onRowLoaded?: (filter: string, posts: Post[]) => void;
    onCatalogLoaded?: (catalogs: Catalog[]) => void;
  },
): Promise<CachedProviderHome | null> {
  if (!providerValue) return null;
  if (options?.signal?.aborted) return null;
  if (!options?.force && inFlightProvider.has(providerValue)) {
    return inFlightProvider.get(providerValue)!;
  }

  // Cancel stale background loads for previous providers immediately so HTTP/sandbox lanes stay free.
  cancelProviderHomePrefetch(providerValue);
  if (options?.force) {
    providerControllers.get(providerValue)?.abort();
    providerControllers.delete(providerValue);
  }

  const controller = new AbortController();
  providerControllers.set(providerValue, controller);
  const externalSignal = options?.signal;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener?.('abort', onExternalAbort, {once: true});

  const run = (async (): Promise<CachedProviderHome | null> => {
    try {
      await waitForNetworkReady(3000);
      if (controller.signal.aborted) return null;
      const {catalog} = await providerManager.getCatalog(providerValue, controller.signal);
      if (controller.signal.aborted) return null;
      options?.onCatalogLoaded?.(catalog);
      const nextRows: Record<string, Post[]> = {};
      const slice = catalog.slice(0, 10);
      let cursor = 0;
      let anySuccess = false;

      // Match Vega's 2-worker concurrency pool so home loading never saturates ProviderHttpModule or rate limits hosts.
      const worker = async () => {
        while (cursor < slice.length) {
          if (controller.signal.aborted) return;
          const rowIdx = cursor++;
          const c = slice[rowIdx];
          try {
            const posts = await providerManager.getPosts({
              providerValue,
              filter: c.filter,
              page: 1,
              signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (posts.length > 0) anySuccess = true;
            nextRows[c.filter] = posts;
            options?.onRowLoaded?.(c.filter, posts);
            if (rowIdx <= 1) {
              posts.slice(0, 6).forEach(p => {
                if (p.image) void Image.prefetch(p.image).catch(() => {});
              });
            }
          } catch {
            if (controller.signal.aborted) return;
            nextRows[c.filter] = [];
            options?.onRowLoaded?.(c.filter, []);
          }
        }
      };

      if (slice.length > 0) {
        await Promise.all(Array.from({length: Math.min(2, slice.length)}, worker));
      }
      if (controller.signal.aborted) return null;
      if (!anySuccess && slice.length > 0) {
        return null;
      }

      saveCachedProviderHome(providerValue, catalog, nextRows);
      return {catalogs: catalog, rows: nextRows, updatedAt: Date.now()};
    } catch {
      return null;
    } finally {
      externalSignal?.removeEventListener?.('abort', onExternalAbort);
      if (providerControllers.get(providerValue) === controller) {
        providerControllers.delete(providerValue);
      }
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
