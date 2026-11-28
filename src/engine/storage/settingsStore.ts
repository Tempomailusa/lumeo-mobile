import {appStorage} from './mmkv';

export type DohPreset = 'off' | 'cloudflare' | 'google' | 'quad9' | 'adguard';

export const settingsStorage = {
  // Onboarding
  hasCompletedOnboarding: () => appStorage.getBool('lumeo.onboarded', false),
  setCompletedOnboarding: (v: boolean) => appStorage.setBool('lumeo.onboarded', v),

  // Providers
  isHideAdultProviders: () => appStorage.getBool('lumeo.hideAdult', true),
  setHideAdultProviders: (v: boolean) => appStorage.setBool('lumeo.hideAdult', v),
  isAutoUpdateProviders: () => appStorage.getBool('lumeo.autoUpdateProviders', true),
  setAutoUpdateProviders: (v: boolean) => appStorage.setBool('lumeo.autoUpdateProviders', v),

  // Network
  isWarpEnabled: () => appStorage.getBool('lumeo.warp', false),
  setWarpEnabled: (v: boolean) => appStorage.setBool('lumeo.warp', v),
  isByeDpiEnabled: () => appStorage.getBool('lumeo.byedpi', false),
  setByeDpiEnabled: (v: boolean) => appStorage.setBool('lumeo.byedpi', v),
  getByeDpiArgs: () =>
    appStorage.getString('lumeo.byedpiArgs') || '--split 1 --disorder 1 --auto=torst',
  setByeDpiArgs: (v: string) => appStorage.setString('lumeo.byedpiArgs', v),
  getDohPreset: (): DohPreset =>
    (appStorage.getString('lumeo.doh') as DohPreset) || 'cloudflare',
  setDohPreset: (v: DohPreset) => appStorage.setString('lumeo.doh', v),

  // Experience & UI
  isHapticEnabled: () => appStorage.getBool('lumeo.haptic', true),
  setHapticEnabled: (v: boolean) => appStorage.setBool('lumeo.haptic', v),
  isHoldPreviewEnabled: () => appStorage.getBool('lumeo.holdPreview', true),
  setHoldPreviewEnabled: (v: boolean) => appStorage.setBool('lumeo.holdPreview', v),

  // Player & Language Memory (New Features #9, #10, #11, #19)
  getPreferredAudioLang: () => appStorage.getString('lumeo.prefAudio') || 'auto',
  setPreferredAudioLang: (v: string) => appStorage.setString('lumeo.prefAudio', v),
  getPreferredSubLang: () => appStorage.getString('lumeo.prefSub') || 'en',
  setPreferredSubLang: (v: string) => appStorage.setString('lumeo.prefSub', v),
  getSeekInterval: () => appStorage.getNumber('lumeo.seekInterval', 10),
  setSeekInterval: (v: number) => appStorage.setNumber('lumeo.seekInterval', v),
  isAutoNextEnabled: () => appStorage.getBool('lumeo.autoNext', true),
  setAutoNextEnabled: (v: boolean) => appStorage.setBool('lumeo.autoNext', v),
  isVolumeBoostEnabled: () => appStorage.getBool('lumeo.volumeBoost', true),
  setVolumeBoostEnabled: (v: boolean) => appStorage.setBool('lumeo.volumeBoost', v),
  isSwipeGesturesEnabled: () => appStorage.getBool('lumeo.swipeGestures', true),
  setSwipeGesturesEnabled: (v: boolean) => appStorage.setBool('lumeo.swipeGestures', v),
  isAmbientGlowEnabled: () => appStorage.getBool('lumeo.ambientGlow', false),
  setAmbientGlowEnabled: (v: boolean) => appStorage.setBool('lumeo.ambientGlow', v),
  isExternalPlayer: () => appStorage.getBool('lumeo.externalPlayer', false),
  setExternalPlayer: (v: boolean) => appStorage.setBool('lumeo.externalPlayer', v),
  getExcludedQualities: (): string[] =>
    appStorage.getJson<string[]>('lumeo.excludedQualities') || [],
  setExcludedQualities: (q: string[]) =>
    appStorage.setJson('lumeo.excludedQualities', q),

  // Downloads (New Features #12, #14)
  getDownloadFolderUri: () => appStorage.getString('lumeo.dlFolder') || '',
  setDownloadFolderUri: (v: string) => appStorage.setString('lumeo.dlFolder', v),
  getConcurrentDownloads: () => appStorage.getNumber('lumeo.dlConcurrent', 2),
  setConcurrentDownloads: (v: number) => appStorage.setNumber('lumeo.dlConcurrent', v),
  getDownloadConnections: () => appStorage.getNumber('lumeo.dlConnections', 4),
  setDownloadConnections: (v: number) => appStorage.setNumber('lumeo.dlConnections', v),
  isWifiOnlyDownloads: () => appStorage.getBool('lumeo.dlWifiOnly', false),
  setWifiOnlyDownloads: (v: boolean) => appStorage.setBool('lumeo.dlWifiOnly', v),
  isAutoCleanWatchedDownloads: () => appStorage.getBool('lumeo.dlAutoClean', false),
  setAutoCleanWatchedDownloads: (v: boolean) => appStorage.setBool('lumeo.dlAutoClean', v),

  // Optional TMDB key
  getTmdbApiKey: () => appStorage.getString('lumeo.tmdbKey') || '',
  setTmdbApiKey: (v: string) => appStorage.setString('lumeo.tmdbKey', v),

  // Ads Rewarded Pass
  getAdFreeUntil: () => Number(appStorage.getString('lumeo.adFreeUntil') || '0'),
  setAdFreeUntil: (ts: number) => appStorage.setString('lumeo.adFreeUntil', String(ts)),
};
