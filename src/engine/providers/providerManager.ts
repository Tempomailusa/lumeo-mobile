import {getJarCookieHeader} from '../sandbox/providerCookieJar';
import {sandboxBridge, setSandboxStateHandler} from '../sandbox/sandboxBridge';
import {extensionStorage} from './extensionStorage';
import {commonHeaders} from './headers';
import {providerAuthor, providerScopeId} from './providerScope';
import type {
  Catalog,
  EpisodeLink,
  MediaInfo,
  Post,
  SettingsField,
  Stream,
} from './types';

const STREAM_CACHE_TTL_MS = 5 * 60_000;

class ProviderManager {
  private readonly stateByProvider = new Map<string, Record<string, unknown>>();
  private readonly streamCache = new Map<string, {streams: Stream[]; ts: number}>();
  private readonly streamInFlight = new Map<string, Promise<Stream[]>>();
  private readonly metaInFlight = new Map<string, Promise<MediaInfo>>();
  private readonly episodesInFlight = new Map<string, Promise<EpisodeLink[]>>();

  constructor() {
    setSandboxStateHandler((providerValue, state, author) => {
      this.stateByProvider.set(providerScopeId(author, providerValue), state);
    });
  }

  private getModuleInfo(
    providerValue: string,
    file: 'catalog' | 'posts' | 'meta' | 'stream' | 'episodes' | 'settings',
  ): {code: string; author: string} {
    const mod = extensionStorage.getModule(providerValue);
    const code = mod?.modules?.[file];
    if (!code) {
      throw new Error(`Provider "${providerValue}" missing module "${file}.js"`);
    }
    return {code, author: providerAuthor(mod?.sourceAuthor)};
  }

  private async invoke<T>(
    providerValue: string,
    file: 'catalog' | 'posts' | 'meta' | 'stream' | 'episodes' | 'settings',
    exportName?: string,
    args?: Record<string, unknown>,
    signal?: AbortSignal,
    priority: 'high' | 'normal' = 'normal',
  ): Promise<T> {
    const info = this.getModuleInfo(providerValue, file);
    const scope = providerScopeId(info.author, providerValue);
    const state = this.stateByProvider.get(scope) || {};
    return sandboxBridge.invoke<T>({
      providerValue,
      author: info.author,
      moduleCode: info.code,
      exportName,
      args: {...args, commonHeaders},
      state,
      signal,
      priority,
    });
  }

  private withJarCookies(author: string, streams: Stream[]): Stream[] {
    return streams
      .filter(stream =>
        Boolean(stream?.link && /^(https?:\/\/|file:\/\/|content:\/\/|\/)/i.test(stream.link.trim())),
      )
      .map(stream => {
        const headers =
          stream.headers && typeof stream.headers === 'object' ? stream.headers : {};
        if (
          !/^https?:/i.test(stream.link ?? '') ||
          Object.keys(headers).some(k => k.toLowerCase() === 'cookie')
        ) {
          return stream;
        }
        const cookie = getJarCookieHeader(author, stream.link);
        return cookie ? {...stream, headers: {...headers, Cookie: cookie}} : stream;
      });
  }

  private orderStreams(streams: Stream[], isDownload?: boolean): Stream[] {
    if (isDownload || streams.length <= 1) return streams;
    const isDownloadOnly = (s: Stream) => {
      const name = (s.server || '').toLowerCase();
      return (
        name.includes('google cdn') ||
        name.includes('download only') ||
        name.includes('gdrive')
      );
    };
    const playable: Stream[] = [];
    const downloadOnly: Stream[] = [];
    for (const s of streams) {
      if (isDownloadOnly(s)) downloadOnly.push(s);
      else playable.push(s);
    }
    return playable.length > 0 ? [...playable, ...downloadOnly] : streams;
  }

  async getCatalog(providerValue: string, signal?: AbortSignal): Promise<{
    catalog: Catalog[];
    genres: Catalog[];
  }> {
    const mod = extensionStorage.getModule(providerValue);
    if (!mod?.modules?.catalog) return {catalog: [], genres: []};
    const res = await this.invoke<{catalog?: Catalog[]; genres?: Catalog[]}>(
      providerValue,
      'catalog',
      undefined,
      {},
      signal,
    );
    return {
      catalog: Array.isArray(res?.catalog) ? res.catalog : [],
      genres: Array.isArray(res?.genres) ? res.genres : [],
    };
  }

  async getPosts(params: {
    providerValue: string;
    filter: string;
    page: number;
    signal?: AbortSignal;
  }): Promise<Post[]> {
    const res = await this.invoke<Post[]>(
      params.providerValue,
      'posts',
      'getPosts',
      {
        filter: params.filter,
        page: params.page,
        providerValue: params.providerValue,
      },
      params.signal,
    );
    return Array.isArray(res) ? res : [];
  }

  async getSearchPosts(params: {
    providerValue: string;
    searchQuery: string;
    page: number;
    signal?: AbortSignal;
  }): Promise<Post[]> {
    const res = await this.invoke<Post[]>(
      params.providerValue,
      'posts',
      'getSearchPosts',
      {
        searchQuery: params.searchQuery,
        page: params.page,
        providerValue: params.providerValue,
      },
      params.signal,
      'high',
    );
    return Array.isArray(res) ? res : [];
  }

  async getMetaData(params: {
    providerValue: string;
    link: string;
    signal?: AbortSignal;
    priority?: 'high' | 'normal';
  }): Promise<MediaInfo> {
    const key = `${params.providerValue}:${params.link}`;
    const existing = this.metaInFlight.get(key);
    if (existing) {
      if (!params.signal) return existing;
      return new Promise<MediaInfo>((resolve, reject) => {
        if (params.signal?.aborted) {
          reject(new Error('Provider request aborted'));
          return;
        }
        const onAbort = () => reject(new Error('Provider request aborted'));
        params.signal?.addEventListener?.('abort', onAbort, {once: true});
        existing.then(
          res => {
            params.signal?.removeEventListener?.('abort', onAbort);
            resolve(res);
          },
          err => {
            params.signal?.removeEventListener?.('abort', onAbort);
            reject(err);
          },
        );
      });
    }

    const promise = this.invoke<MediaInfo>(
      params.providerValue,
      'meta',
      'getMeta',
      {link: params.link, provider: params.providerValue},
      params.signal,
      params.priority || 'high',
    ).finally(() => {
      if (this.metaInFlight.get(key) === promise) {
        this.metaInFlight.delete(key);
      }
    });
    if (!params.signal) {
      this.metaInFlight.set(key, promise);
    }
    return promise;
  }

  async getEpisodeLinks(params: {
    providerValue: string;
    url: string;
    signal?: AbortSignal;
    priority?: 'high' | 'normal';
  }): Promise<EpisodeLink[]> {
    const mod = extensionStorage.getModule(params.providerValue);
    if (!mod?.modules?.episodes) return [];
    const key = `${params.providerValue}:${params.url}`;
    const existing = this.episodesInFlight.get(key);
    if (existing) {
      if (!params.signal) return existing;
      return new Promise<EpisodeLink[]>((resolve, reject) => {
        if (params.signal?.aborted) {
          reject(new Error('Provider request aborted'));
          return;
        }
        const onAbort = () => reject(new Error('Provider request aborted'));
        params.signal?.addEventListener?.('abort', onAbort, {once: true});
        existing.then(
          res => {
            params.signal?.removeEventListener?.('abort', onAbort);
            resolve(res);
          },
          err => {
            params.signal?.removeEventListener?.('abort', onAbort);
            reject(err);
          },
        );
      });
    }

    const promise = this.invoke<EpisodeLink[]>(
      params.providerValue,
      'episodes',
      'getEpisodes',
      {url: params.url},
      params.signal,
      params.priority || 'high',
    )
      .then(res => (Array.isArray(res) ? res : []))
      .finally(() => {
        if (this.episodesInFlight.get(key) === promise) {
          this.episodesInFlight.delete(key);
        }
      });
    if (!params.signal) {
      this.episodesInFlight.set(key, promise);
    }
    return promise;
  }

  getCachedStreams(params: {
    providerValue: string;
    link: string;
    type: string;
    isDownload?: boolean;
  }): Stream[] | undefined {
    const cacheKey = `${params.providerValue}:${params.type}:${Boolean(params.isDownload)}:${params.link}`;
    const cached = this.streamCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < STREAM_CACHE_TTL_MS) {
      return cached.streams;
    }
    return undefined;
  }

  async getStreams(params: {
    providerValue: string;
    link: string;
    type: string;
    isDownload?: boolean;
    signal?: AbortSignal;
    forceRefresh?: boolean;
  }): Promise<Stream[]> {
    const cacheKey = `${params.providerValue}:${params.type}:${Boolean(params.isDownload)}:${params.link}`;
    if (!params.forceRefresh) {
      const cached = this.streamCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < STREAM_CACHE_TTL_MS) {
        return cached.streams;
      }
      const existingFlight = this.streamInFlight.get(cacheKey);
      if (existingFlight) return existingFlight;
    }

    const author = providerAuthor(
      extensionStorage.getModule(params.providerValue)?.sourceAuthor,
    );
    const promise = (async () => {
      const res = await this.invoke<Stream[]>(
        params.providerValue,
        'stream',
        'getStream',
        {
          link: params.link,
          type: params.type,
          isDownload: Boolean(params.isDownload),
        },
        params.signal,
        'high',
      );
      const list = Array.isArray(res)
        ? this.orderStreams(this.withJarCookies(author, res), params.isDownload)
        : [];
      if (list.length > 0) {
        this.streamCache.set(cacheKey, {streams: list, ts: Date.now()});
      }
      return list;
    })().finally(() => {
      this.streamInFlight.delete(cacheKey);
    });

    this.streamInFlight.set(cacheKey, promise);
    return promise;
  }

  prefetchStreams(params: {
    providerValue: string;
    link: string;
    type: string;
  }): void {
    const cacheKey = `${params.providerValue}:${params.type}:false:${params.link}`;
    const cached = this.streamCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < STREAM_CACHE_TTL_MS) return;
    if (this.streamInFlight.has(cacheKey)) return;

    const author = providerAuthor(
      extensionStorage.getModule(params.providerValue)?.sourceAuthor,
    );
    const promise = (async () => {
      try {
        const res = await this.invoke<Stream[]>(
          params.providerValue,
          'stream',
          'getStream',
          {link: params.link, type: params.type, isDownload: false},
          undefined,
          'normal',
        );
        const list = Array.isArray(res)
          ? this.orderStreams(this.withJarCookies(author, res), false)
          : [];
        if (list.length > 0) {
          this.streamCache.set(cacheKey, {streams: list, ts: Date.now()});
        }
        return list;
      } catch {
        return [];
      }
    })().finally(() => {
      this.streamInFlight.delete(cacheKey);
    });
    this.streamInFlight.set(cacheKey, promise);
  }

  async getProviderSettings(providerValue: string): Promise<SettingsField[]> {
    const mod = extensionStorage.getModule(providerValue);
    if (!mod?.modules?.settings) return [];
    try {
      const schema = await this.invoke<SettingsField[]>(
        providerValue,
        'settings',
        'getSettingsSchema',
        {},
      );
      if (Array.isArray(schema)) return schema;
    } catch {}
    try {
      const res = await this.invoke<
        {getSettingsSchema?: SettingsField[]; getSettings?: SettingsField[]} | SettingsField[]
      >(providerValue, 'settings', undefined, {});
      if (Array.isArray(res)) return res;
      if (Array.isArray(res?.getSettingsSchema)) return res.getSettingsSchema;
      if (Array.isArray(res?.getSettings)) return res.getSettings;
    } catch {}
    return [];
  }

  async runProviderSettingAction(
    providerValue: string,
    key: string,
  ): Promise<string | void> {
    const mod = extensionStorage.getModule(providerValue);
    if (!mod?.modules?.settings) return;
    try {
      return await this.invoke<string | void>(
        providerValue,
        'settings',
        'onSettingsAction',
        {key},
      );
    } catch {
      return this.invoke<string | void>(
        providerValue,
        'settings',
        'onSettingButtonPress',
        {key},
      );
    }
  }
}

export const providerManager = new ProviderManager();
