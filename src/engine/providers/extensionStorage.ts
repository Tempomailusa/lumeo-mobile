import {appStorage, cacheStorage} from '../storage/mmkv';
import type {
  ProviderExtension,
  ProviderModule,
  ProviderSource,
} from './types';

const KEYS = {
  sources: 'lumeo.providerSources',
  installed: 'lumeo.installedProviders',
  availablePrefix: 'lumeo.availableProviders:',
  manifestTimePrefix: 'lumeo.manifestTime:',
  modulePrefix: 'lumeo.providerModule:',
  tokens: 'lumeo.sourceTokens',
};

const MANIFEST_TTL_MS = 30 * 60 * 1000;

const providerScopeKey = (author: string | undefined, value: string) =>
  `${author || 'default'}:${value}`;

export const extensionStorage = {
  getSources(): ProviderSource[] {
    return appStorage.getJson<ProviderSource[]>(KEYS.sources) || [];
  },
  saveSources(sources: ProviderSource[]): void {
    appStorage.setJson(KEYS.sources, sources);
  },
  getDefaultSource(): ProviderSource | undefined {
    const sources = this.getSources();
    return sources.find(s => s.isDefault) || sources[0];
  },
  addSource(source: ProviderSource): ProviderSource[] {
    const list = this.getSources();
    const exists = list.some(s => s.author === source.author);
    const updated = exists
      ? list.map(s => (s.author === source.author ? {...s, ...source} : s))
      : [...list, {...source, isDefault: list.length === 0, addedAt: Date.now()}];
    this.saveSources(updated);
    return updated;
  },
  setDefaultSource(author: string): ProviderSource[] {
    const updated = this.getSources().map(s => ({
      ...s,
      isDefault: s.author === author,
    }));
    this.saveSources(updated);
    return updated;
  },
  removeSource(author: string): ProviderSource[] {
    const filtered = this.getSources().filter(s => s.author !== author);
    if (filtered.length > 0 && !filtered.some(s => s.isDefault)) {
      filtered[0].isDefault = true;
    }
    this.saveSources(filtered);
    // Remove providers belonging exclusively to this source
    const installed = this.getInstalledProviders().filter(
      p => p.source?.author !== author,
    );
    this.setInstalledProviders(installed);
    return filtered;
  },

  getInstalledProviders(): ProviderExtension[] {
    return appStorage.getJson<ProviderExtension[]>(KEYS.installed) || [];
  },
  setInstalledProviders(list: ProviderExtension[]): void {
    appStorage.setJson(KEYS.installed, list);
  },
  isInstalled(value: string, author?: string): boolean {
    return this.getInstalledProviders().some(
      p => p.value === value && (!author || p.source?.author === author),
    );
  },
  installProvider(provider: ProviderExtension): void {
    const list = this.getInstalledProviders();
    const record: ProviderExtension = {
      ...provider,
      installed: true,
      installedVersion: provider.version,
    };
    const idx = list.findIndex(
      p => p.value === provider.value && p.source?.author === provider.source?.author,
    );
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    this.setInstalledProviders(list);
  },
  uninstallProvider(value: string, author?: string): void {
    const filtered = this.getInstalledProviders().filter(
      p => !(p.value === value && (!author || p.source?.author === author)),
    );
    this.setInstalledProviders(filtered);
    cacheStorage.delete(`${KEYS.modulePrefix}${providerScopeKey(author, value)}`);
  },

  getAvailableProviders(author: string): ProviderExtension[] {
    return cacheStorage.getJson<ProviderExtension[]>(`${KEYS.availablePrefix}${author}`) || [];
  },
  setAvailableProviders(author: string, list: ProviderExtension[]): void {
    cacheStorage.setJson(`${KEYS.availablePrefix}${author}`, list);
    cacheStorage.setNumber(`${KEYS.manifestTimePrefix}${author}`, Date.now());
  },
  isManifestExpired(author: string): boolean {
    const ts = cacheStorage.getNumber(`${KEYS.manifestTimePrefix}${author}`, 0);
    return !ts || Date.now() - ts > MANIFEST_TTL_MS;
  },

  cacheModule(mod: ProviderModule): void {
    cacheStorage.setJson(
      `${KEYS.modulePrefix}${providerScopeKey(mod.sourceAuthor, mod.value)}`,
      mod,
    );
  },
  getModule(value: string, author?: string): ProviderModule | undefined {
    if (author) {
      const exact = cacheStorage.getJson<ProviderModule>(
        `${KEYS.modulePrefix}${providerScopeKey(author, value)}`,
      );
      if (exact) return exact;
    }
    const match = this.getInstalledProviders().find(p => p.value === value);
    return cacheStorage.getJson<ProviderModule>(
      `${KEYS.modulePrefix}${providerScopeKey(match?.source?.author, value)}`,
    );
  },

  getSourceToken(author: string): string | undefined {
    const map = appStorage.getJson<Record<string, string>>(KEYS.tokens) || {};
    return map[author];
  },
  setSourceToken(author: string, token?: string): void {
    const map = appStorage.getJson<Record<string, string>>(KEYS.tokens) || {};
    if (token?.trim()) map[author] = token.trim();
    else delete map[author];
    appStorage.setJson(KEYS.tokens, map);
  },
};
