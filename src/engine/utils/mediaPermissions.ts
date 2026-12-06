import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

export interface GallerySaveResult {
  uri: string;
  fileName: string;
  folder: string;
}

interface MediaStoreNativeModule {
  saveVideoToGallery?: (
    sourceUriOrPath: string,
    displayFileName: string,
    albumName: string,
  ) => Promise<GallerySaveResult>;
}

export async function ensureGalleryDownloadPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const sdk = typeof Platform.Version === 'number' ? Platform.Version : Number(Platform.Version) || 33;
  try {
    if (sdk >= 33) {
      const perm = PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO;
      if (!perm) return true;
      const already = await PermissionsAndroid.check(perm);
      if (already) return true;
      const res = await PermissionsAndroid.request(perm, {
        title: 'Save Videos to Gallery',
        message: 'Lumeo needs media access so downloaded movies save cleanly into your Gallery and File Manager.',
        buttonPositive: 'Allow',
        buttonNegative: 'Skip',
      });
      return res === PermissionsAndroid.RESULTS.GRANTED;
    }

    const writePerm = PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE;
    if (!writePerm) return true;
    const alreadyWrite = await PermissionsAndroid.check(writePerm);
    if (alreadyWrite) return true;
    const res = await PermissionsAndroid.request(writePerm, {
      title: 'Storage Permission Required',
      message: 'Allow storage access so Lumeo can save downloaded movies directly into Movies/Lumeo in your Gallery.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    });
    return res === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return sdk >= 29;
  }
}

export function buildCleanVideoFilename(
  title: string,
  seriesTitle?: string,
  quality?: string,
  streamType?: string,
): string {
  const baseRaw = (seriesTitle && !title.toLowerCase().includes(seriesTitle.toLowerCase())
    ? `${seriesTitle} - ${title}`
    : title
  )
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (baseRaw || 'Lumeo_Movie').slice(0, 96).trim();
  const qual =
    quality && !/^hd$/i.test(quality.trim()) && !base.toLowerCase().includes(quality.trim().toLowerCase())
      ? ` (${quality.trim().replace(/[\\/:*?"<>|]+/g, '')})`
      : '';
  const lowerType = (streamType || '').toLowerCase();
  const ext = lowerType === 'mkv' ? 'mkv' : lowerType === 'webm' ? 'webm' : 'mp4';
  return `${base}${qual}.${ext}`;
}

export async function saveVideoToDeviceGallery(
  sourcePathOrUri: string,
  displayFileName: string,
  albumName = 'Lumeo',
): Promise<GallerySaveResult | null> {
  if (Platform.OS !== 'android') return null;
  const mod = (NativeModules as {MediaStoreModule?: MediaStoreNativeModule}).MediaStoreModule;
  if (!mod?.saveVideoToGallery) return null;
  return mod.saveVideoToGallery(sourcePathOrUri, displayFileName, albumName);
}
