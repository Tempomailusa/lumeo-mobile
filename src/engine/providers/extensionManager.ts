import axios from 'axios';
import {AppState, type NativeEventSubscription} from 'react-native';
import {showToast} from '../../design-system/components/ToastHost';
import {notificationCenter} from '../notifications/notificationCenter';
import {settingsStorage} from '../storage/settingsStore';
import {useProviderStore} from './activeProviderStore';
import {extensionStorage} from './extensionStorage';
import {createProviderSource, getProviderFilesUrl, isValidProviderPath} from './sourceUrl';
import type {ProviderExtension, ProviderModule, ProviderSource} from './types';

const PROVIDER_CHECK_COOLDOWN_MS = 5 * 60 * 1000;

const compareVersions = (a: string, b: string): number => {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  }
  return 0;
};

const isNewerProviderVersion = (remoteVersion?: string, localVersion?: string): boolean => {
  if (!remoteVersion) return false;
  if (!localVersion) return true;
  const cmp = compareVersions(remoteVersion, localVersion);
  return cmp > 0 || (cmp === 0 && remoteVersion.trim() !== localVersion.trim());
};

const getAuthHeaders = (author: string): Record<string, string> => {
  const token = extensionStorage.getSourceToken(author);
  return token ? {Authorization: `Bearer ${token}`} : {};
};

class ExtensionManager {
  private updateTimer: ReturnType<typeof setInterval> | null = null;
  private appStateSub: NativeEventSubscription | null = null;
  private isUpdating = false;
  private lastAutoCheckAt = 0;

  async addAndSyncSource(rawInput: string, token?: string): Promise<{
    source: ProviderSource;
    providers: ProviderExtension[];
  }> {
    let source = createProviderSource(rawInput);
    if (token?.trim()) extensionStorage.setSourceToken(source.author, token);

    let providers: ProviderExtension[];
    try {
      providers = await this.fetchManifest(source, true);
    } catch (err) {
      // If plain username was entered and vega-providers wasn't found, also try lumeo-providers
      if (!rawInput.includes('/') && !rawInput.includes('http') && !rawInput.includes('@')) {
        const altUrl = `https://raw.githubusercontent.com/${source.author}/lumeo-providers/refs/heads/main`;
        const altSource: ProviderSource = {...source, url: altUrl};
        providers = await this.fetchManifest(altSource, true);
        source = altSource;
      } else {
        throw err;
      }
    }

    extensionStorage.addSource(source);
    return {source, providers};
  }

  async fetchManifest(
    source?: ProviderSource,
    force = false,
  ): Promise<ProviderExtension[]> {
    const active = source || extensionStorage.getDefaultSource();
    if (!active) throw new Error('No provider source added yet');

    if (!force && !extensionStorage.isManifestExpired(active.author)) {
      const cached = extensionStorage.getAvailableProviders(active.author);
      if (cached.length > 0) {
        const installed = extensionStorage.getInstalledProviders();
        return cached.map(item => {
          const inst = installed.find(
            p => p.value === item.value && p.source?.author === active.author,
          );
          return {
            ...item,
            installed: Boolean(inst),
            installedVersion: inst?.version,
          };
        });
      }
    }

    const base = active.manifestUrl || `${active.url.replace(/\/+$/, '')}/manifest.json`;
    const url = force ? `${base}${base.includes('?') ? '&' : '?'}t=${Date.now()}` : base;

    const response = await axios.get(url, {
      timeout: 12000,
      headers: {
        ...getAuthHeaders(active.author),
        ...(force ? {'Cache-Control': 'no-cache'} : {}),
      },
    });

    if (!Array.isArray(response.data)) {
      throw new Error('Invalid provider manifest.json format');
    }

    const installed = extensionStorage.getInstalledProviders();
    const list: ProviderExtension[] = response.data
      .filter((item: any) => !item?.path || isValidProviderPath(item.path))
      .map((item: any) => {
        const inst = installed.find(
          p => p.value === item.value && p.source?.author === active.author,
        );
        return {
          value: String(item.value),
          display_name: String(item.display_name || item.value),
          version: String(item.version || '1.0'),
          icon: item.icon ? String(item.icon) : '',
          type: item.type ? String(item.type) : 'global',
          description: item.description ? String(item.description) : undefined,
          highlights: Array.isArray(item.highlights)
            ? item.highlights.map((h: any) => String(h)).filter(Boolean)
            : undefined,
          disabled: Boolean(item.disabled),
          adult: item.adult === true,
          hasSettings: Boolean(item.hasSettings),
          ...(item.path ? {path: String(item.path)} : {}),
          source: active,
          installed: Boolean(inst),
          installedVersion: inst?.version,
        };
      });

    extensionStorage.setAvailableProviders(active.author, list);
    return list;
  }

  async downloadModules(provider: ProviderExtension): Promise<ProviderModule> {
    const required = ['posts', 'meta', 'stream', 'catalog'] as const;
    const optional = ['episodes', 'settings'] as const;
    const filesUrl = getProviderFilesUrl(
      provider.source.url,
      provider.value,
      provider.path,
    );
    const modules: Record<string, string> = {};
    const authHeaders = getAuthHeaders(provider.source.author);

    await Promise.all(
      [...required, ...optional].map(async name => {
        const url = `${filesUrl}/${name}.js?v=${encodeURIComponent(provider.version)}&t=${Date.now()}`;
        try {
          const res = await axios.get(url, {
            timeout: 15000,
            headers: {...authHeaders, 'Cache-Control': 'no-cache'},
            responseType: 'text',
          });
          if (typeof res.data === 'string' && res.data.trim()) {
            modules[name] = res.data;
          } else if ((required as readonly string[]).includes(name)) {
            throw new Error(`Empty module: ${name}.js`);
          }
        } catch (err: any) {
          if ((required as readonly string[]).includes(name)) {
            throw new Error(`Failed to fetch ${name}.js for ${provider.display_name}`);
          }
          if (err?.response?.status && ![404, 410].includes(err.response.status)) {
            throw err;
          }
        }
      }),
    );

    const mod: ProviderModule = {
      value: provider.value,
      sourceAuthor: provider.source.author,
      version: provider.version,
      modules: {
        posts: modules.posts,
        meta: modules.meta,
        stream: modules.stream,
        catalog: modules.catalog,
        episodes: modules.episodes,
        settings: modules.settings,
      },
      cachedAt: Date.now(),
    };
    extensionStorage.cacheModule(mod);
    return mod;
  }

  async installProvider(provider: ProviderExtension): Promise<void> {
    await this.downloadModules(provider);
    extensionStorage.installProvider(provider);
    const author = provider.source?.author;
    if (author) {
      const available = extensionStorage.getAvailableProviders(author);
      if (available.length > 0) {
        extensionStorage.setAvailableProviders(
          author,
          available.map(item =>
            item.value === provider.value
              ? {...item, installed: true, installedVersion: provider.version}
              : item,
          ),
        );
      }
    }
  }

  uninstallProvider(value: string, author?: string): void {
    extensionStorage.uninstallProvider(value, author);
  }

  async checkForUpdatesAndAutoUpdate(options?: {force?: boolean; silent?: boolean}): Promise<number> {
    if (this.isUpdating) return 0;
    this.isUpdating = true;
    this.lastAutoCheckAt = Date.now();
    let updatedCount = 0;
    const updatedNames: string[] = [];

    try {
      const defaultSource = extensionStorage.getDefaultSource();
      let installedAll = extensionStorage.getInstalledProviders();
      if (installedAll.length === 0) return 0;

      // Ensure legacy installed providers retain valid source info for auto-updating on open
      let patchedSources = false;
      installedAll = installedAll.map(inst => {
        if (inst.source?.author && inst.source?.url) return inst;
        if (!defaultSource) return inst;
        patchedSources = true;
        return {...inst, source: defaultSource};
      });
      if (patchedSources) {
        extensionStorage.setInstalledProviders(installedAll);
      }

      // Collect unique sources keyed case-insensitively by author
      const sourceMap = new Map<string, ProviderSource>();
      for (const s of extensionStorage.getSources()) {
        if (s?.author && s?.url) sourceMap.set(s.author.toLowerCase(), s);
      }
      for (const inst of installedAll) {
        const key = inst.source?.author?.toLowerCase();
        if (key && inst.source?.url && !sourceMap.has(key)) {
          sourceMap.set(key, inst.source);
        }
      }

      for (const [authorKey, source] of sourceMap.entries()) {
        try {
          const remoteList = await this.fetchManifest(source, true);
          const matchingInstalled = installedAll.filter(
            p => (p.source?.author || source.author).toLowerCase() === authorKey,
          );

          for (const inst of matchingInstalled) {
            const remote = remoteList.find(r => r.value === inst.value);
            if (remote && !remote.disabled && isNewerProviderVersion(remote.version, inst.version)) {
              if (settingsStorage.isAutoUpdateProviders()) {
                await this.installProvider(remote);
                updatedCount++;
                updatedNames.push(remote.display_name || remote.value);
              }
            }
          }
        } catch (e) {
          console.warn('[Lumeo Providers] Auto-update check failed for', source.author, e);
        }
      }

      if (updatedCount > 0) {
        useProviderStore.getState().refresh();
        if (!options?.silent) {
          const msg =
            updatedCount === 1
              ? `Updated provider: ${updatedNames[0]}`
              : `Updated ${updatedCount} providers`;
          showToast(msg);
          void notificationCenter.notifySystem('Providers Updated', msg);
        }
      }
    } finally {
      this.isUpdating = false;
    }

    return updatedCount;
  }

  getOutdatedProviders(): ProviderExtension[] {
    const installed = extensionStorage.getInstalledProviders();
    const outdated: ProviderExtension[] = [];
    for (const inst of installed) {
      const remoteList = extensionStorage.getAvailableProviders(inst.source?.author || '');
      const remote = remoteList.find(r => r.value === inst.value);
      if (remote && compareVersions(remote.version, inst.version) > 0) {
        outdated.push(remote);
      }
    }
    return outdated;
  }

  startAutoUpdateLoop(): void {
    if (this.updateTimer) return;
    void this.checkForUpdatesAndAutoUpdate({force: true});
    this.updateTimer = setInterval(() => {
      void this.checkForUpdatesAndAutoUpdate({force: true});
    }, 6 * 60 * 60 * 1000);
    this.appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - this.lastAutoCheckAt >= PROVIDER_CHECK_COOLDOWN_MS) {
        void this.checkForUpdatesAndAutoUpdate();
      }
    });
  }

  stopAutoUpdateLoop(): void {
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
    this.appStateSub?.remove();
    this.appStateSub = null;
  }
}

export const extensionManager = new ExtensionManager();
