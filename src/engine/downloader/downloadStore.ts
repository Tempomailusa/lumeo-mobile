import {create} from 'zustand';
import {NativeModules, Platform} from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import NetInfo from '@react-native-community/netinfo';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';

export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'completed' | 'failed';

export interface DownloadTaskItem {
  id: string;
  title: string;
  seriesTitle?: string;
  poster: string;
  provider: string;
  link: string;
  streamUrl: string;
  streamType: string;
  quality: string;
  kind: 'movie' | 'series';
  status: DownloadStatus;
  progress: number; // 0..100
  downloadedBytes: number;
  totalBytes: number;
  speedBps: number;
  filePath: string;
  headers?: Record<string, string>;
  priority: number;
  createdAt: number;
  error?: string;
}

const DOWNLOADS_KEY = 'lumeo.downloads.v1';
const {HttpDownloadModule, TorrentModule} = NativeModules;

const defaultDir = () => {
  const custom = settingsStorage.getDownloadFolderUri();
  if (custom && (custom.startsWith('/') || custom.startsWith('file://'))) {
    return custom.replace(/^file:\/\//, '').replace(/\/+$/, '');
  }
  return Platform.OS === 'android'
    ? `${RNFS.ExternalDirectoryPath || RNFS.DocumentDirectoryPath}/LumeoDownloads`
    : `${RNFS.DocumentDirectoryPath}/LumeoDownloads`;
};

interface DownloadStoreState {
  items: DownloadTaskItem[];
  isWifiConnected: boolean;
  enqueue: (item: Omit<DownloadTaskItem, 'status' | 'progress' | 'downloadedBytes' | 'totalBytes' | 'speedBps' | 'filePath' | 'priority' | 'createdAt'>) => void;
  pauseItem: (id: string) => void;
  resumeItem: (id: string) => void;
  removeItem: (id: string) => Promise<void>;
  movePriority: (id: string, direction: 'up' | 'down') => void;
  updateProgress: (id: string, downloadedBytes: number, totalBytes: number, speedBps?: number) => void;
  markCompleted: (id: string, totalBytes: number) => void;
  markFailed: (id: string, error: string) => void;
  cleanWatchedDownloads: (watchedLinks: Record<string, boolean>) => Promise<number>;
  getStorageBreakdown: () => {moviesBytes: number; seriesBytes: number; totalBytes: number};
  initNetworkWatcher: () => () => void;
}

const persist = (items: DownloadTaskItem[]) => {
  appStorage.setJson(DOWNLOADS_KEY, items);
};

export const useDownloadStore = create<DownloadStoreState>((set, get) => ({
  items: appStorage.getJson<DownloadTaskItem[]>(DOWNLOADS_KEY) || [],
  isWifiConnected: true,

  enqueue: payload => {
    const existing = get().items.find(i => i.id === payload.id);
    if (existing) return;
    const safeName = payload.title.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = payload.streamType.includes('m3u8') ? 'mp4' : 'mp4';
    const filePath = `${defaultDir()}/${safeName}_${Date.now()}.${ext}`;

    const task: DownloadTaskItem = {
      ...payload,
      status: settingsStorage.isWifiOnlyDownloads() && !get().isWifiConnected ? 'paused' : 'queued',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      filePath,
      priority: get().items.length,
      createdAt: Date.now(),
    };
    const next = [...get().items, task];
    persist(next);
    set({items: next});
    void startNextQueued(get, set);
  },

  pauseItem: id => {
    const item = get().items.find(i => i.id === id);
    if (item && Platform.OS === 'android') {
      HttpDownloadModule?.pauseDownload?.(id)?.catch?.(() => {});
      TorrentModule?.pauseTorrent?.(id)?.catch?.(() => {});
    }
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'paused' as const, speedBps: 0} : i,
    );
    persist(next);
    set({items: next});
  },

  resumeItem: id => {
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'queued' as const, error: undefined} : i,
    );
    persist(next);
    set({items: next});
    void startNextQueued(get, set);
  },

  removeItem: async id => {
    const target = get().items.find(i => i.id === id);
    if (target) {
      HttpDownloadModule?.cancelDownload?.(id)?.catch?.(() => {});
      if (target.filePath) {
        try {
          if (await RNFS.exists(target.filePath)) await RNFS.unlink(target.filePath);
        } catch {}
      }
    }
    const next = get().items.filter(i => i.id !== id);
    persist(next);
    set({items: next});
  },

  movePriority: (id, direction) => {
    const list = [...get().items];
    const idx = list.findIndex(i => i.id === id);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    const normalized = list.map((item, i) => ({...item, priority: i}));
    persist(normalized);
    set({items: normalized});
  },

  updateProgress: (id, downloadedBytes, totalBytes, speedBps = 0) => {
    const progress =
      totalBytes > 0 ? Math.min(99.9, (downloadedBytes / totalBytes) * 100) : 0;
    const prevItem = get().items.find(i => i.id === id);
    if (prevItem && Math.abs(progress - prevItem.progress) < 0.8 && progress < 99) {
      return;
    }
    const next = get().items.map(i =>
      i.id === id
        ? {...i, status: 'downloading' as const, downloadedBytes, totalBytes, progress, speedBps}
        : i,
    );
    set({items: next});
  },

  markCompleted: (id, totalBytes) => {
    const next = get().items.map(i =>
      i.id === id
        ? {
            ...i,
            status: 'completed' as const,
            progress: 100,
            downloadedBytes: totalBytes || i.downloadedBytes,
            totalBytes: totalBytes || i.totalBytes,
            speedBps: 0,
          }
        : i,
    );
    persist(next);
    set({items: next});
    void startNextQueued(get, set);
  },

  markFailed: (id, error) => {
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'failed' as const, error, speedBps: 0} : i,
    );
    persist(next);
    set({items: next});
    void startNextQueued(get, set);
  },

  cleanWatchedDownloads: async watchedLinks => {
    const toRemove = get().items.filter(
      i => i.status === 'completed' && Boolean(watchedLinks[i.link]),
    );
    for (const item of toRemove) {
      await get().removeItem(item.id);
    }
    return toRemove.length;
  },

  getStorageBreakdown: () => {
    let moviesBytes = 0;
    let seriesBytes = 0;
    for (const item of get().items) {
      const size = item.totalBytes || item.downloadedBytes;
      if (item.kind === 'series') seriesBytes += size;
      else moviesBytes += size;
    }
    return {moviesBytes, seriesBytes, totalBytes: moviesBytes + seriesBytes};
  },

  initNetworkWatcher: () => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const isWifi = state.type === 'wifi' || state.type === 'ethernet';
      set({isWifiConnected: isWifi});
      if (settingsStorage.isWifiOnlyDownloads()) {
        if (!isWifi) {
          get()
            .items.filter(i => i.status === 'downloading')
            .forEach(i => get().pauseItem(i.id));
        } else {
          void startNextQueued(get, set);
        }
      }
    });
    return unsubscribe;
  },
}));

async function startNextQueued(
  get: () => DownloadStoreState,
  set: (partial: Partial<DownloadStoreState>) => void,
) {
  if (settingsStorage.isWifiOnlyDownloads() && !get().isWifiConnected) return;
  const maxConcurrent = settingsStorage.getConcurrentDownloads();
  const activeCount = get().items.filter(i => i.status === 'downloading').length;
  if (activeCount >= maxConcurrent) return;

  const nextTask = get()
    .items.filter(i => i.status === 'queued')
    .sort((a, b) => a.priority - b.priority)[0];
  if (!nextTask) return;

  await RNFS.mkdir(defaultDir()).catch(() => {});
  const updated = get().items.map(i =>
    i.id === nextTask.id ? {...i, status: 'downloading' as const} : i,
  );
  persist(updated);
  set({items: updated});

  try {
    if (Platform.OS === 'android' && HttpDownloadModule?.startDownload) {
      await HttpDownloadModule.startDownload(
        nextTask.id,
        nextTask.streamUrl,
        nextTask.filePath,
        nextTask.headers || {},
        settingsStorage.getDownloadConnections(),
      );
    } else {
      const dl = RNFS.downloadFile({
        fromUrl: nextTask.streamUrl,
        toFile: nextTask.filePath,
        headers: nextTask.headers || {},
        progressDivider: 4,
        progress: res => {
          get().updateProgress(nextTask.id, res.bytesWritten, res.contentLength);
        },
      });
      const result = await dl.promise;
      if (result.statusCode >= 200 && result.statusCode < 400) {
        get().markCompleted(nextTask.id, result.bytesWritten);
      } else {
        get().markFailed(nextTask.id, `HTTP ${result.statusCode}`);
      }
    }
  } catch (err: any) {
    get().markFailed(nextTask.id, err?.message || 'Download failed');
  }
}
