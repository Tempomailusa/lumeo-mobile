import {AppState, Linking, NativeModules, Platform} from 'react-native';
import {create} from 'zustand';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {
  APP_VERSION,
  GITHUB_RELEASES_API,
  IS_PLAY_STORE_BUILD,
} from '../../config/appInfo';
import {appStorage} from '../storage/mmkv';

const DISMISSED_UPDATE_TAG_KEY = 'lumeo.updater.dismissedTag';
const LAST_CHECK_AT_KEY = 'lumeo.updater.lastCheckAt';
const CHECK_COOLDOWN_MS = 30 * 60 * 1000;

const {AppUpdateModule} = NativeModules;

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface AvailableAppUpdate {
  version: string;
  tagName: string;
  title: string;
  notes: string;
  htmlUrl: string;
  apkUrl: string | null;
  apkName: string | null;
  apkSizeBytes: number;
  publishedAt?: string;
}

export type UpdateDownloadState =
  | 'idle'
  | 'checking'
  | 'needs_permission'
  | 'downloading'
  | 'ready_to_install'
  | 'error';

interface AppUpdateStoreState {
  currentVersion: string;
  isPlayStore: boolean;
  updateInfo: AvailableAppUpdate | null;
  dismissedTag: string;
  status: UpdateDownloadState;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  downloadedApkPath: string | null;
  errorMessage: string | null;
  lastCheckedTag: string | null;
  checkForUpdates: (options?: {manual?: boolean}) => Promise<'update' | 'up_to_date' | 'error'>;
  dismissUpdate: () => void;
  startUpdateFlow: () => Promise<void>;
  resumeAfterPermissionCheck: () => Promise<void>;
  cancelDownload: () => void;
}

let activeApkJobId: number | null = null;
let waitingForInstallPermission = false;
let appStateSubAttached = false;

export function compareSemver(remote: string, current: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split(/[-+]/)[0]
      .split('.')
      .map(n => parseInt(n, 10) || 0);
  const a = parse(remote);
  const b = parse(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

async function resolveIsPlayStore(): Promise<boolean> {
  if (IS_PLAY_STORE_BUILD) return true;
  if (Platform.OS === 'android' && AppUpdateModule?.isPlayStoreBuild) {
    try {
      return Boolean(await AppUpdateModule.isPlayStoreBuild());
    } catch {}
  }
  return false;
}

async function pickBestApkAsset(assets: GitHubReleaseAsset[]): Promise<GitHubReleaseAsset | null> {
  const apkAssets = assets.filter(a => a.name.toLowerCase().endsWith('.apk') && a.browser_download_url);
  if (apkAssets.length === 0) return null;

  let abis: string[] = [];
  if (Platform.OS === 'android' && AppUpdateModule?.getInstalledAbis) {
    try {
      const res = await AppUpdateModule.getInstalledAbis();
      if (Array.isArray(res)) abis = res.map((x: unknown) => String(x).toLowerCase());
    } catch {}
  }

  for (const abi of abis) {
    const matched = apkAssets.find(a => a.name.toLowerCase().includes(abi));
    if (matched) return matched;
  }

  const universal = apkAssets.find(a => {
    const lower = a.name.toLowerCase();
    return (
      lower.includes('universal') ||
      (!lower.includes('arm64') &&
        !lower.includes('armeabi') &&
        !lower.includes('x86'))
    );
  });
  return universal || apkAssets[0];
}

function attachAppStateWatcher(get: () => AppUpdateStoreState) {
  if (appStateSubAttached || Platform.OS !== 'android') return;
  appStateSubAttached = true;
  AppState.addEventListener('change', nextState => {
    if (nextState === 'active' && waitingForInstallPermission) {
      waitingForInstallPermission = false;
      void get().resumeAfterPermissionCheck();
    }
  });
}

export const useAppUpdateStore = create<AppUpdateStoreState>((set, get) => ({
  currentVersion: APP_VERSION,
  isPlayStore: IS_PLAY_STORE_BUILD,
  updateInfo: null,
  dismissedTag: appStorage.getString(DISMISSED_UPDATE_TAG_KEY) || '',
  status: 'idle',
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedApkPath: null,
  errorMessage: null,
  lastCheckedTag: null,

  checkForUpdates: async options => {
    const manual = Boolean(options?.manual);
    const playBuild = await resolveIsPlayStore();
    if (playBuild !== get().isPlayStore) {
      set({isPlayStore: playBuild});
    }

    if (!manual) {
      const lastCheck = appStorage.getNumber(LAST_CHECK_AT_KEY) || 0;
      if (Date.now() - lastCheck < CHECK_COOLDOWN_MS && get().lastCheckedTag) {
        return get().updateInfo ? 'update' : 'up_to_date';
      }
    }

    if (get().status === 'downloading') {
      return 'update';
    }

    set({status: 'checking', errorMessage: null});
    try {
      const res = await fetch(GITHUB_RELEASES_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Lumeo/${APP_VERSION}`,
        },
      });

      if (res.status === 404) {
        appStorage.setNumber(LAST_CHECK_AT_KEY, Date.now());
        set({
          status: 'idle',
          updateInfo: null,
          lastCheckedTag: `v${APP_VERSION}`,
        });
        return 'up_to_date';
      }

      if (!res.ok) {
        set({status: 'idle'});
        return 'error';
      }

      const json: any = await res.json();
      const rawTag = String(json?.tag_name || '').trim();
      const normalizedVersion = rawTag.replace(/^v/i, '');
      appStorage.setNumber(LAST_CHECK_AT_KEY, Date.now());

      if (!normalizedVersion || compareSemver(normalizedVersion, APP_VERSION) <= 0) {
        set({
          status: 'idle',
          updateInfo: null,
          lastCheckedTag: rawTag || `v${APP_VERSION}`,
        });
        return 'up_to_date';
      }

      const assets: GitHubReleaseAsset[] = Array.isArray(json?.assets) ? json.assets : [];
      const bestApk = playBuild ? null : await pickBestApkAsset(assets);

      // Clean concise release notes summary for card display
      const rawNotes = String(json?.body || '')
        .replace(/[#*`>]/g, '')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .slice(0, 3)
        .join(' · ');

      const info: AvailableAppUpdate = {
        version: normalizedVersion,
        tagName: rawTag || `v${normalizedVersion}`,
        title: String(json?.name || `Lumeo v${normalizedVersion}`),
        notes:
          rawNotes ||
          `Performance improvements, bug fixes, and stability updates in v${normalizedVersion}.`,
        htmlUrl: String(json?.html_url || ''),
        apkUrl: bestApk?.browser_download_url || null,
        apkName: bestApk?.name || null,
        apkSizeBytes: Number(bestApk?.size || 0),
        publishedAt: json?.published_at,
      };

      // If user clicked "Check for updates" manually, clear any previous dismissal for this tag
      if (manual && get().dismissedTag === info.tagName) {
        appStorage.setString(DISMISSED_UPDATE_TAG_KEY, '');
        set({dismissedTag: ''});
      }

      set({
        updateInfo: info,
        lastCheckedTag: info.tagName,
        status: 'idle',
      });
      return 'update';
    } catch {
      set({status: 'idle'});
      return 'error';
    }
  },

  dismissUpdate: () => {
    const tag = get().updateInfo?.tagName;
    if (tag) {
      appStorage.setString(DISMISSED_UPDATE_TAG_KEY, tag);
      set({dismissedTag: tag});
    }
  },

  resumeAfterPermissionCheck: async () => {
    if (Platform.OS !== 'android' || !AppUpdateModule?.canRequestPackageInstalls) return;
    const granted = Boolean(await AppUpdateModule.canRequestPackageInstalls());
    if (granted) {
      if (get().downloadedApkPath) {
        set({status: 'ready_to_install', errorMessage: null});
        try {
          await AppUpdateModule.installApk(get().downloadedApkPath);
        } catch (err: any) {
          set({
            status: 'error',
            errorMessage: err?.message || 'Unable to launch installer',
          });
        }
      } else {
        await get().startUpdateFlow();
      }
    }
  },

  startUpdateFlow: async () => {
    const info = get().updateInfo;
    if (!info) return;

    const playBuild = await resolveIsPlayStore();
    if (playBuild) {
      // Play Store distribution must always update through Google Play.
      if (Platform.OS === 'android' && AppUpdateModule?.openPlayStoreListing) {
        await AppUpdateModule.openPlayStoreListing().catch(() => {});
      } else if (info.htmlUrl) {
        await Linking.openURL(info.htmlUrl);
      }
      return;
    }

    if (Platform.OS !== 'android') {
      if (info.htmlUrl) await Linking.openURL(info.htmlUrl);
      return;
    }

    if (!info.apkUrl) {
      if (info.htmlUrl) await Linking.openURL(info.htmlUrl);
      return;
    }

    attachAppStateWatcher(get);

    // If APK already downloaded for this version, verify permission and install right away
    const existingPath = get().downloadedApkPath;
    if (existingPath && (await RNFS.exists(existingPath).catch(() => false))) {
      const canInstall = AppUpdateModule?.canRequestPackageInstalls
        ? Boolean(await AppUpdateModule.canRequestPackageInstalls())
        : true;
      if (!canInstall) {
        waitingForInstallPermission = true;
        set({status: 'needs_permission', errorMessage: null});
        await AppUpdateModule?.openInstallPermissionSettings?.();
        return;
      }
      await AppUpdateModule.installApk(existingPath);
      return;
    }

    // Request unknown-sources install permission before downloading if missing
    if (AppUpdateModule?.canRequestPackageInstalls) {
      const canInstall = Boolean(await AppUpdateModule.canRequestPackageInstalls());
      if (!canInstall) {
        waitingForInstallPermission = true;
        set({status: 'needs_permission', errorMessage: null});
        await AppUpdateModule.openInstallPermissionSettings();
        return;
      }
    }

    const safeTag = info.tagName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const targetPath = `${RNFS.CachesDirectoryPath}/Lumeo-${safeTag}.apk`;
    try {
      if (await RNFS.exists(targetPath)) {
        await RNFS.unlink(targetPath);
      }
    } catch {}

    set({
      status: 'downloading',
      progress: 0,
      downloadedBytes: 0,
      totalBytes: info.apkSizeBytes || 0,
      errorMessage: null,
    });

    try {
      const dl = RNFS.downloadFile({
        fromUrl: info.apkUrl,
        toFile: targetPath,
        progressInterval: 250,
        progressDivider: 2,
        progress: res => {
          const total = res.contentLength > 0 ? res.contentLength : info.apkSizeBytes || 0;
          const pct = total > 0 ? Math.min(99, (res.bytesWritten / total) * 100) : 0;
          set({
            status: 'downloading',
            progress: pct,
            downloadedBytes: res.bytesWritten,
            totalBytes: total,
          });
        },
      });
      activeApkJobId = dl.jobId;
      const result = await dl.promise;
      activeApkJobId = null;

      if (result.statusCode < 200 || result.statusCode >= 400) {
        throw new Error(`Download failed (HTTP ${result.statusCode})`);
      }

      set({
        status: 'ready_to_install',
        progress: 100,
        downloadedBytes: result.bytesWritten,
        totalBytes: result.bytesWritten || info.apkSizeBytes,
        downloadedApkPath: targetPath,
      });

      await AppUpdateModule.installApk(targetPath);
    } catch (err: any) {
      activeApkJobId = null;
      set({
        status: 'error',
        errorMessage: err?.message || 'Failed to download update package',
      });
    }
  },

  cancelDownload: () => {
    if (activeApkJobId !== null) {
      try {
        RNFS.stopDownload(activeApkJobId);
      } catch {}
      activeApkJobId = null;
    }
    set({status: 'idle', progress: 0});
  },
}));
