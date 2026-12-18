import {create} from 'zustand';
import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as RNFS from '@dr.pogodin/react-native-fs';
import NetInfo from '@react-native-community/netinfo';
import {appAnalytics} from '../analytics/appAnalytics';
import {notificationCenter} from '../notifications/notificationCenter';
import {providerManager} from '../providers/providerManager';
import type {Stream} from '../providers/types';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';
import {buildCleanVideoFilename, saveVideoToDeviceGallery} from '../utils/mediaPermissions';
import {
  cancelHlsDownload,
  DownloadPausedError,
  downloadHlsStream,
  pauseHlsDownload,
} from './hlsDownloader';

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
  candidateStreams?: Stream[];
  attemptedUrls?: string[];
  priority: number;
  createdAt: number;
  error?: string;
  galleryUri?: string;
  galleryFileName?: string;
  galleryFolder?: string;
}

const DOWNLOADS_KEY = 'lumeo.downloads.v1';
const {HttpDownloadModule, SafCopyModule, TorrentModule} = NativeModules;
const activeRnfsJobIds = new Map<string, number>();
const activeNativeJobs = new Set<string>();
const lastProgressTickAt = new Map<string, number>();
let nativeListenersRegistered = false;

const DEFAULT_DL_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const normalizeDownloadHeaders = (raw?: Record<string, string>): Record<string, string> => {
  const clean: Record<string, string> = {};
  let hasUa = false;
  for (const [k, v] of Object.entries(raw || {})) {
    if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
      clean[k.trim()] = v.trim();
      if (k.trim().toLowerCase() === 'user-agent') hasUa = true;
    }
  }
  if (!hasUa) clean['User-Agent'] = DEFAULT_DL_USER_AGENT;
  return clean;
};

const isHlsTarget = (url: string, streamType?: string) =>
  (streamType || '').toLowerCase() === 'm3u8' || /\.m3u8(\?|$)/i.test(url);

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
    if (existing) {
      if (existing.status === 'failed' || existing.status === 'paused') {
        get().resumeItem(existing.id);
      }
      return;
    }
    const ext = (payload.streamType || '').toLowerCase() === 'mkv' ? 'mkv' : 'mp4';
    const cleanFileName = buildCleanVideoFilename(
      payload.title,
      payload.seriesTitle,
      payload.quality,
      payload.streamType,
    );
    const safeBase = cleanFileName.replace(/\.(mp4|mkv|webm)$/i, '').replace(/[^a-zA-Z0-9._ -]/g, '_').trim() || 'Lumeo_Movie';
    const customDir = settingsStorage.getDownloadFolderUri();
    const isSaf = customDir.startsWith('content://');
    const existingPaths = new Set(get().items.map(i => i.filePath));
    let candidate = `${defaultDir()}/${safeBase}.${ext}`;
    if (existingPaths.has(candidate)) {
      candidate = `${defaultDir()}/${safeBase}_${Date.now().toString().slice(-4)}.${ext}`;
    }
    const filePath = candidate;
    const safTreeUri = isSaf ? customDir : undefined;

    const task: DownloadTaskItem = {
      ...payload,
      attemptedUrls: payload.streamUrl ? [payload.streamUrl] : [],
      status: settingsStorage.isWifiOnlyDownloads() && !get().isWifiConnected ? 'paused' : 'queued',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBps: 0,
      filePath: safTreeUri && !filePath ? safTreeUri : filePath,
      priority: get().items.length,
      createdAt: Date.now(),
    };
    const next = [...get().items, task];
    persist(next);
    set({items: next});
    appAnalytics.track('download_start', {
      title: payload.seriesTitle || payload.title,
      provider: payload.provider,
      media_type: payload.kind,
      quality: payload.quality,
    });
    void startNextQueued(get, set);
  },

  pauseItem: id => {
    const item = get().items.find(i => i.id === id);
    if (item) {
      appAnalytics.track('download_pause', {
        title: item.seriesTitle || item.title,
        provider: item.provider,
        media_type: item.kind,
        progress_pct: Math.round(item.progress || 0),
      });
    }
    const rnfsJob = activeRnfsJobIds.get(id);
    if (rnfsJob !== undefined) {
      try {
        RNFS.stopDownload(rnfsJob);
      } catch {}
      activeRnfsJobIds.delete(id);
    }
    if (item && Platform.OS === 'android') {
      HttpDownloadModule?.pause?.(id)?.catch?.(() => {
        activeNativeJobs.delete(id);
      });
      void pauseHlsDownload(id).catch(() => {});
      TorrentModule?.pauseTorrent?.(id)?.catch?.(() => {});
    } else {
      void pauseHlsDownload(id).catch(() => {});
    }
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'paused' as const, speedBps: 0} : i,
    );
    persist(next);
    set({items: next});
    if (Platform.OS === 'android') {
      void notificationCenter.syncDownloadForeground(next);
    }
  },

  resumeItem: id => {
    if (Platform.OS === 'android' && activeNativeJobs.has(id) && HttpDownloadModule?.resume) {
      const resumed = get().items.map(i =>
        i.id === id ? {...i, status: 'downloading' as const, error: undefined} : i,
      );
      persist(resumed);
      set({items: resumed});
      HttpDownloadModule.resume(id).catch(() => {
        activeNativeJobs.delete(id);
        const queued = get().items.map(i =>
          i.id === id ? {...i, status: 'queued' as const, error: undefined} : i,
        );
        persist(queued);
        set({items: queued});
        void startNextQueued(get, set);
      });
      return;
    }
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'queued' as const, error: undefined} : i,
    );
    persist(next);
    set({items: next});
    void startNextQueued(get, set);
  },

  removeItem: async id => {
    const target = get().items.find(i => i.id === id);
    const rnfsJob = activeRnfsJobIds.get(id);
    if (rnfsJob !== undefined) {
      try {
        RNFS.stopDownload(rnfsJob);
      } catch {}
      activeRnfsJobIds.delete(id);
    }
    activeNativeJobs.delete(id);
    if (target) {
      await cancelHlsDownload(id).catch(() => {});
      await HttpDownloadModule?.cancel?.(id, true)?.catch?.(() => {});
      if (target.filePath && !target.filePath.startsWith('content://')) {
        try {
          if (await RNFS.exists(target.filePath)) await RNFS.unlink(target.filePath);
        } catch {}
      }
    }
    const next = get().items.filter(i => i.id !== id);
    persist(next);
    set({items: next});
    if (Platform.OS === 'android') {
      void notificationCenter.syncDownloadForeground(next);
    }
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
    const item = get().items.find(i => i.id === id);
    if (item && (item.status === 'paused' || item.status === 'completed')) {
      return;
    }
    const progress =
      totalBytes > 0 ? Math.min(99.9, (downloadedBytes / totalBytes) * 100) : 0;
    const now = Date.now();
    const lastTs = lastProgressTickAt.get(id) || 0;
    if (item && now - lastTs < 300 && Math.abs(progress - item.progress) < 1 && progress < 99) {
      return;
    }
    lastProgressTickAt.set(id, now);
    const next = get().items.map(i =>
      i.id === id
        ? {...i, status: 'downloading' as const, downloadedBytes, totalBytes, progress, speedBps}
        : i,
    );
    set({items: next});
    if (Platform.OS === 'android') {
      void notificationCenter.syncDownloadForeground(next);
    }
  },

  markCompleted: (id, totalBytes) => {
    activeRnfsJobIds.delete(id);
    activeNativeJobs.delete(id);
    lastProgressTickAt.delete(id);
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
    const completedItem = next.find(i => i.id === id);
    if (completedItem) {
      appAnalytics.track('download_complete', {
        title: completedItem.seriesTitle || completedItem.title,
        provider: completedItem.provider,
        media_type: completedItem.kind,
        quality: completedItem.quality,
        bytes: completedItem.totalBytes || totalBytes,
      });
    }
    persist(next);
    set({items: next});
    if (Platform.OS === 'android') {
      void notificationCenter.syncDownloadForeground(next);
      if (completedItem) {
        void notificationCenter.notifyDownloadComplete(
          completedItem.seriesTitle || completedItem.title,
        );
        if (settingsStorage.isSaveToGalleryEnabled() && completedItem.filePath) {
          const cleanGalleryName = buildCleanVideoFilename(
            completedItem.title,
            completedItem.seriesTitle,
            completedItem.quality,
            completedItem.streamType,
          );
          void saveVideoToDeviceGallery(completedItem.filePath, cleanGalleryName, 'Lumeo')
            .then(saved => {
              if (!saved?.uri) return;
              const withGallery = get().items.map(it =>
                it.id === id
                  ? {
                      ...it,
                      galleryUri: saved.uri,
                      galleryFileName: saved.fileName,
                      galleryFolder: saved.folder,
                    }
                  : it,
              );
              persist(withGallery);
              set({items: withGallery});
            })
            .catch(() => {});
        }
      }
    }
    void startNextQueued(get, set);
  },

  markFailed: (id, error) => {
    activeRnfsJobIds.delete(id);
    activeNativeJobs.delete(id);
    lastProgressTickAt.delete(id);
    const failedItem = get().items.find(i => i.id === id);
    if (failedItem) {
      appAnalytics.track('download_fail', {
        title: failedItem.seriesTitle || failedItem.title,
        provider: failedItem.provider,
        media_type: failedItem.kind,
        error,
      });
    }
    const next = get().items.map(i =>
      i.id === id ? {...i, status: 'failed' as const, error, speedBps: 0} : i,
    );
    persist(next);
    set({items: next});
    if (Platform.OS === 'android') {
      void notificationCenter.syncDownloadForeground(next);
    }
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
    if (Platform.OS === 'android' && !nativeListenersRegistered) {
      nativeListenersRegistered = true;
      DeviceEventEmitter.addListener('VegaHttpDownloadProgress', ev => {
        if (ev?.downloadId) {
          get().updateProgress(
            ev.downloadId,
            Number(ev.downloadedBytes) || 0,
            Number(ev.totalBytes) || 0,
            Number(ev.speed) || 0,
          );
        }
      });
      DeviceEventEmitter.addListener('VegaHttpDownloadState', ev => {
        if (!ev?.downloadId) return;
        if (ev.state === 'failed' && !activeNativeJobs.has(ev.downloadId)) {
          get().markFailed(ev.downloadId, ev.message || 'Download failed');
        }
      });
    }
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

  const updated = get().items.map(i =>
    i.id === nextTask.id ? {...i, status: 'downloading' as const} : i,
  );
  persist(updated);
  set({items: updated});
  if (Platform.OS === 'android') {
    void notificationCenter.syncDownloadForeground(updated);
  }

  const connections = Math.max(1, Math.min(16, settingsStorage.getDownloadConnections() || 4));

  const tryPickFallbackStream = async (task: DownloadTaskItem, failedUrl: string): Promise<Stream | undefined> => {
    const tried = new Set([...(task.attemptedUrls || []), failedUrl]);
    const pickFromList = (list: Stream[]) =>
      list.find(
        s =>
          s?.link &&
          !s.drm &&
          !/^magnet:/i.test(s.link) &&
          s.type !== 'torrent' &&
          !tried.has(s.link),
      );
    const localNext = Array.isArray(task.candidateStreams) ? pickFromList(task.candidateStreams) : undefined;
    if (localNext) return localNext;
    if (task.provider && /^https?:/i.test(task.link || '')) {
      try {
        const fresh = await providerManager.getStreams({
          providerValue: task.provider,
          link: task.link,
          type: task.kind,
          isDownload: true,
          forceRefresh: true,
        });
        const freshNext = pickFromList(fresh);
        if (freshNext) {
          const merged = get().items.map(i =>
            i.id === task.id ? {...i, candidateStreams: fresh} : i,
          );
          persist(merged);
          set({items: merged});
          return freshNext;
        }
      } catch {}
    }
    return undefined;
  };

  try {
    const activeHeaders = normalizeDownloadHeaders(nextTask.headers);
    let localDestPath = nextTask.filePath;
    if (localDestPath.startsWith('content://')) {
      const cleanName = buildCleanVideoFilename(
        nextTask.title,
        nextTask.seriesTitle,
        nextTask.quality,
        nextTask.streamType,
      );
      localDestPath = `${defaultDir()}/${cleanName.replace(/[^a-zA-Z0-9._ -]/g, '_')}`;
    }

    if (isHlsTarget(nextTask.streamUrl, nextTask.streamType)) {
      await RNFS.mkdir(defaultDir()).catch(() => {});
      const hlsRes = await downloadHlsStream({
        videoUrl: nextTask.streamUrl,
        downloadId: nextTask.id,
        outputPath: localDestPath,
        title: nextTask.seriesTitle || nextTask.title,
        headers: activeHeaders,
        connections,
        onProgress: (_done, _total, approxBytes, speedBps) => {
          get().updateProgress(nextTask.id, approxBytes, Math.max(approxBytes, 1), speedBps);
        },
      });
      if (nextTask.filePath.startsWith('content://') && SafCopyModule?.copyFileToUri) {
        const saf = (FileSystem as any).StorageAccessFramework;
        const cleanName = buildCleanVideoFilename(
          nextTask.title,
          nextTask.seriesTitle,
          nextTask.quality,
          'mp4',
        );
        const destDocUri = nextTask.filePath.includes('/document/')
          ? nextTask.filePath
          : await saf?.createFileAsync?.(nextTask.filePath, cleanName, 'video/mp4');
        if (destDocUri) {
          await SafCopyModule.copyFileToUri(localDestPath, destDocUri);
        }
      }
      get().markCompleted(nextTask.id, hlsRes.totalBytes);
      return;
    }

    if (Platform.OS === 'android' && HttpDownloadModule?.start) {
      if (activeNativeJobs.has(nextTask.id) && HttpDownloadModule?.resume) {
        await HttpDownloadModule.resume(nextTask.id);
        return;
      }
      await RNFS.mkdir(defaultDir()).catch(() => {});
      const exists = await RNFS.exists(localDestPath).catch(() => false);
      if (!exists) {
        await RNFS.writeFile(localDestPath, '', 'utf8').catch(() => {});
      }
      const targetUri = localDestPath.startsWith('file://') ? localDestPath : `file://${localDestPath}`;

      activeNativeJobs.add(nextTask.id);
      try {
        const res = await HttpDownloadModule.start(
          nextTask.id,
          nextTask.streamUrl,
          targetUri,
          activeHeaders,
          connections,
        );
        const finalSize = Number(res?.totalBytes || res?.downloadedBytes) || 0;
        if (nextTask.filePath.startsWith('content://') && SafCopyModule?.copyFileToUri) {
          const saf = (FileSystem as any).StorageAccessFramework;
          const ext = (nextTask.streamType || '').toLowerCase() === 'mkv' ? 'mkv' : 'mp4';
          const cleanName = buildCleanVideoFilename(
            nextTask.title,
            nextTask.seriesTitle,
            nextTask.quality,
            ext,
          );
          const destDocUri = nextTask.filePath.includes('/document/')
            ? nextTask.filePath
            : await saf?.createFileAsync?.(
                nextTask.filePath,
                cleanName,
                ext === 'mkv' ? 'video/x-matroska' : 'video/mp4',
              );
          if (destDocUri) {
            await SafCopyModule.copyFileToUri(localDestPath, destDocUri);
          }
        }
        get().markCompleted(nextTask.id, finalSize);
      } finally {
        activeNativeJobs.delete(nextTask.id);
      }
    } else {
      await RNFS.mkdir(defaultDir()).catch(() => {});
      const dl = RNFS.downloadFile({
        fromUrl: nextTask.streamUrl,
        toFile: localDestPath,
        headers: activeHeaders,
        progressInterval: 300,
        progressDivider: 2,
        progress: res => {
          get().updateProgress(nextTask.id, res.bytesWritten, res.contentLength);
        },
      });
      activeRnfsJobIds.set(nextTask.id, dl.jobId);
      const result = await dl.promise;
      activeRnfsJobIds.delete(nextTask.id);
      if (result.statusCode >= 200 && result.statusCode < 400 && result.bytesWritten > 0) {
        get().markCompleted(nextTask.id, result.bytesWritten);
      } else {
        throw new Error(`HTTP ${result.statusCode}`);
      }
    }
  } catch (err: any) {
    activeRnfsJobIds.delete(nextTask.id);
    if (err instanceof DownloadPausedError || String(err?.code || '') === 'DOWNLOAD_CANCELLED') return;
    if (/paused/i.test(String(err?.message || ''))) return;

    const latestItem = get().items.find(i => i.id === nextTask.id) || nextTask;
    const isBelowOnePct =
      latestItem.downloadedBytes === 0 ||
      (latestItem.totalBytes > 0 && latestItem.downloadedBytes * 100 < latestItem.totalBytes);
    const errMsg = String(err?.message || 'Download failed');
    const isPermissionOrDisk = /ENOSPC|no space|EACCES|EPERM|permission|cancelled|canceled/i.test(errMsg);

    if (isBelowOnePct && !isPermissionOrDisk) {
      const nextFallback = await tryPickFallbackStream(latestItem, nextTask.streamUrl);
      if (nextFallback) {
        if (!latestItem.filePath.startsWith('content://')) {
          await RNFS.unlink(latestItem.filePath.replace(/^file:\/\//, '')).catch(() => {});
        }
        const requeued = get().items.map(i =>
          i.id === nextTask.id
            ? {
                ...i,
                streamUrl: nextFallback.link,
                streamType: nextFallback.type || 'mp4',
                quality: nextFallback.quality || i.quality,
                headers: nextFallback.headers,
                attemptedUrls: [...new Set([...(i.attemptedUrls || []), nextTask.streamUrl, nextFallback.link])],
                status: 'queued' as const,
                downloadedBytes: 0,
                totalBytes: 0,
                progress: 0,
                speedBps: 0,
                error: undefined,
              }
            : i,
        );
        persist(requeued);
        set({items: requeued});
        void startNextQueued(get, set);
        return;
      }
    }

    get().markFailed(nextTask.id, errMsg);
  }
}
