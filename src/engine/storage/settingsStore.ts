import {appStorage} from './mmkv';

export type DohPreset = 'off' | 'cloudflare' | 'google' | 'quad9' | 'adguard';
export type BufferPreset = 'fast' | 'balanced' | 'large';

export interface SubtitleStyleConfig {
  fontSize: number;
  textColor: string;
  bgOpacity: number;
  textOpacity: number;
  edgeType: 'Outline' | 'Shadow' | 'Raised' | 'None';
  bottomOffset: number;
  fontFamily?: 'default' | 'sans-serif' | 'serif' | 'monospace' | 'sans-serif-condensed' | 'cursive';
  edgeColor?: string;
  outlineWidth?: number;
}

const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  fontSize: 20,
  textColor: '#FFFFFF',
  bgOpacity: 40,
  textOpacity: 100,
  edgeType: 'Outline',
  bottomOffset: 18,
  fontFamily: 'default',
  edgeColor: '#000000',
  outlineWidth: 2,
};

export const settingsStorage = {
  // Onboarding & Guides
  hasCompletedOnboarding: () => appStorage.getBool('lumeo.onboarded', false),
  setCompletedOnboarding: (v: boolean) => appStorage.setBool('lumeo.onboarded', v),
  hasSeenPlayerGuide: () => appStorage.getBool('lumeo.playerGuideSeen', false),
  setSeenPlayerGuide: (v: boolean) => appStorage.setBool('lumeo.playerGuideSeen', v),

  // Providers
  isHideAdultProviders: () => appStorage.getBool('lumeo.hideAdult', true),
  setHideAdultProviders: (v: boolean) => appStorage.setBool('lumeo.hideAdult', v),
  isAutoUpdateProviders: () => appStorage.getBool('lumeo.autoUpdateProviders', true),
  setAutoUpdateProviders: (v: boolean) => appStorage.setBool('lumeo.autoUpdateProviders', v),

  // Network
  isWarpEnabled: () => appStorage.getBool('lumeo.warp', false),
  setWarpEnabled: (v: boolean) => appStorage.setBool('lumeo.warp', v),
  isByeDpiEnabled: () => appStorage.getBool('lumeo.byedpi', true),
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
  isHoldOnlyWhileHolding: () => appStorage.getBool('lumeo.holdOnlyWhile', false),
  setHoldOnlyWhileHolding: (v: boolean) => appStorage.setBool('lumeo.holdOnlyWhile', v),
  isShowContinueWatching: () => appStorage.getBool('lumeo.showCw', true),
  setShowContinueWatching: (v: boolean) => appStorage.setBool('lumeo.showCw', v),
  isShowHeroBookmark: () => appStorage.getBool('lumeo.showHeroAdd', true),
  setShowHeroBookmark: (v: boolean) => appStorage.setBool('lumeo.showHeroAdd', v),
  isHideDownloadsTab: () => appStorage.getBool('lumeo.hideDownloadsTab', false),
  setHideDownloadsTab: (v: boolean) => appStorage.setBool('lumeo.hideDownloadsTab', v),
  isShowTabBarLabels: () => appStorage.getBool('lumeo.showTabBarLabels', true),
  setShowTabBarLabels: (v: boolean) => appStorage.setBool('lumeo.showTabBarLabels', v),
  isDynamicTitleAccent: () => appStorage.getBool('lumeo.dynamicTitleAccent', true),
  setDynamicTitleAccent: (v: boolean) => appStorage.setBool('lumeo.dynamicTitleAccent', v),
  isSkipWebView: () => appStorage.getBool('lumeo.skipWebView', false),
  setSkipWebView: (v: boolean) => appStorage.setBool('lumeo.skipWebView', v),
  isExternalDownloader: () => appStorage.getBool('lumeo.extDownloader', false),
  setExternalDownloader: (v: boolean) => appStorage.setBool('lumeo.extDownloader', v),
  getBufferPreset: (): 'fast' | 'balanced' | 'large' =>
    (appStorage.getString('lumeo.bufferPreset') as 'fast' | 'balanced' | 'large') || 'balanced',
  setBufferPreset: (v: 'fast' | 'balanced' | 'large') =>
    appStorage.setString('lumeo.bufferPreset', v),
  getDesktopSyncCode: () => {
    let code = appStorage.getString('lumeo.desktopSyncCode');
    if (!code) {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const rand = (n: number) =>
        Array.from({length: n}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
      code = `LUM-${rand(4)}-${rand(4)}`;
      appStorage.setString('lumeo.desktopSyncCode', code);
    }
    return code;
  },
  regenerateDesktopSyncCode: () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rand = (n: number) =>
      Array.from({length: n}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const code = `LUM-${rand(4)}-${rand(4)}`;
    appStorage.setString('lumeo.desktopSyncCode', code);
    return code;
  },

  // Player & Language Memory
  getPlaybackSpeed: () => appStorage.getNumber('lumeo.playbackSpeed', 1.0),
  setPlaybackSpeed: (v: number) => appStorage.setNumber('lumeo.playbackSpeed', v),
  isAskLocalFileFirst: () => appStorage.getBool('lumeo.askLocalFirst', false),
  setAskLocalFileFirst: (v: boolean) => appStorage.setBool('lumeo.askLocalFirst', v),
  getFollowedCheckInterval: () =>
    (appStorage.getString('lumeo.followInterval') as 'manual' | '6h' | '12h' | '24h') || '12h',
  setFollowedCheckInterval: (v: 'manual' | '6h' | '12h' | '24h') =>
    appStorage.setString('lumeo.followInterval', v),
  getLastFollowedCheckAt: () => Number(appStorage.getString('lumeo.lastFollowCheck') || '0'),
  setLastFollowedCheckAt: (ts: number) =>
    appStorage.setString('lumeo.lastFollowCheck', String(ts)),
  getPreferredAudioLang: () => appStorage.getString('lumeo.prefAudio') || 'auto',
  setPreferredAudioLang: (v: string) => appStorage.setString('lumeo.prefAudio', v),
  getPreferredSubLang: () => appStorage.getString('lumeo.prefSub') || 'off',
  setPreferredSubLang: (v: string) => appStorage.setString('lumeo.prefSub', v),
  getDefaultFitMode: () =>
    (appStorage.getString('lumeo.defaultFit') as 'contain' | 'cover' | 'stretch') || 'contain',
  setDefaultFitMode: (v: 'contain' | 'cover' | 'stretch') =>
    appStorage.setString('lumeo.defaultFit', v),
  getSeekInterval: () => appStorage.getNumber('lumeo.seekInterval', 10),
  setSeekInterval: (v: number) => appStorage.setNumber('lumeo.seekInterval', v),
  isAutoNextEnabled: () => appStorage.getBool('lumeo.autoNext', true),
  setAutoNextEnabled: (v: boolean) => appStorage.setBool('lumeo.autoNext', v),
  isAutoRotatePlayer: () => appStorage.getBool('lumeo.autoRotatePlayer', false),
  setAutoRotatePlayer: (v: boolean) => appStorage.setBool('lumeo.autoRotatePlayer', v),
  isShowRemainingTime: () => appStorage.getBool('lumeo.showRemain', true),
  setShowRemainingTime: (v: boolean) => appStorage.setBool('lumeo.showRemain', v),
  isHideSeekButtons: () => appStorage.getBool('lumeo.hideSeek', false),
  setHideSeekButtons: (v: boolean) => appStorage.setBool('lumeo.hideSeek', v),
  isVolumeBoostEnabled: () => appStorage.getBool('lumeo.volumeBoost', true),
  setVolumeBoostEnabled: (v: boolean) => appStorage.setBool('lumeo.volumeBoost', v),
  isSwipeGesturesEnabled: () => appStorage.getBool('lumeo.swipeGestures', true),
  setSwipeGesturesEnabled: (v: boolean) => appStorage.setBool('lumeo.swipeGestures', v),
  isHold2xEnabled: () => appStorage.getBool('lumeo.hold2xGesture', true),
  setHold2xEnabled: (v: boolean) => appStorage.setBool('lumeo.hold2xGesture', v),
  isAmbientGlowEnabled: () => appStorage.getBool('lumeo.ambientGlow', false),
  setAmbientGlowEnabled: (v: boolean) => appStorage.setBool('lumeo.ambientGlow', v),
  getAmbientIntensity: () => appStorage.getNumber('lumeo.ambientIntensity', 70),
  setAmbientIntensity: (v: number) => appStorage.setNumber('lumeo.ambientIntensity', v),
  getAmbientSpread: () => appStorage.getNumber('lumeo.ambientSpread', 100),
  setAmbientSpread: (v: number) => appStorage.setNumber('lumeo.ambientSpread', v),
  getHiddenPlayerControls: (): string[] =>
    appStorage.getJson<string[]>('lumeo.hiddenPlayerControls') || [],
  setHiddenPlayerControls: (ids: string[]) =>
    appStorage.setJson('lumeo.hiddenPlayerControls', ids),
  isNotificationControlsEnabled: () => appStorage.getBool('lumeo.notifControls', true),
  setNotificationControlsEnabled: (v: boolean) => appStorage.setBool('lumeo.notifControls', v),
  isAlwaysCastEnabled: () => appStorage.getBool('lumeo.alwaysCast', false),
  setAlwaysCastEnabled: (v: boolean) => appStorage.setBool('lumeo.alwaysCast', v),
  isExternalPlayer: () => appStorage.getBool('lumeo.externalPlayer', false),
  setExternalPlayer: (v: boolean) => appStorage.setBool('lumeo.externalPlayer', v),
  getExcludedQualities: (): string[] =>
    appStorage.getJson<string[]>('lumeo.excludedQualities') || [],
  setExcludedQualities: (q: string[]) =>
    appStorage.setJson('lumeo.excludedQualities', q),
  getSubtitleStyle: (): SubtitleStyleConfig =>
    appStorage.getJson<SubtitleStyleConfig>('lumeo.subtitleStyle') || DEFAULT_SUBTITLE_STYLE,
  setSubtitleStyle: (style: SubtitleStyleConfig) =>
    appStorage.setJson('lumeo.subtitleStyle', style),

  // Downloads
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
  isSaveToGalleryEnabled: () => appStorage.getBool('lumeo.dlSaveGallery', true),
  setSaveToGalleryEnabled: (v: boolean) => appStorage.setBool('lumeo.dlSaveGallery', v),
  getOnboardingGuideLang: () => appStorage.getString('lumeo.guideLang') || 'en',
  setOnboardingGuideLang: (v: string) => appStorage.setString('lumeo.guideLang', v),

  // Optional TMDB key
  getTmdbApiKey: () => appStorage.getString('lumeo.tmdbKey') || '',
  setTmdbApiKey: (v: string) => appStorage.setString('lumeo.tmdbKey', v),

  // Anonymous Usage Diagnostics / Analytics
  isAnalyticsEnabled: () => appStorage.getBool('lumeo.analyticsEnabled', true),
  setAnalyticsEnabled: (v: boolean) => appStorage.setBool('lumeo.analyticsEnabled', v),

  // Ads Rewarded Pass
  getAdFreeUntil: () => Number(appStorage.getString('lumeo.adFreeUntil') || '0'),
  setAdFreeUntil: (ts: number) => appStorage.setString('lumeo.adFreeUntil', String(ts)),

  // Live TV (iptv-org & Custom M3U)
  getLiveTvCountry: () => appStorage.getString('lumeo.liveTvCountry') || 'in',
  setLiveTvCountry: (v: string) => appStorage.setString('lumeo.liveTvCountry', v),
  getLiveTvCategory: () => appStorage.getString('lumeo.liveTvCategory') || 'all',
  setLiveTvCategory: (v: string) => appStorage.setString('lumeo.liveTvCategory', v),
  isLiveTvHideNsfw: () => appStorage.getBool('lumeo.liveTvHideNsfw', true),
  setLiveTvHideNsfw: (v: boolean) => appStorage.setBool('lumeo.liveTvHideNsfw', v),
  isLiveTvAutoFallback: () => appStorage.getBool('lumeo.liveTvAutoFallback', true),
  setLiveTvAutoFallback: (v: boolean) => appStorage.setBool('lumeo.liveTvAutoFallback', v),
  getLiveTvFavorites: (): string[] =>
    appStorage.getJson<string[]>('lumeo.liveTvFavorites') || [],
  setLiveTvFavorites: (ids: string[]) =>
    appStorage.setJson('lumeo.liveTvFavorites', ids),
  getLiveTvCustomPlaylists: (): Array<{id: string; name: string; url: string; enabled: boolean}> =>
    appStorage.getJson<Array<{id: string; name: string; url: string; enabled: boolean}>>(
      'lumeo.liveTvCustomPlaylists',
    ) || [],
  setLiveTvCustomPlaylists: (
    list: Array<{id: string; name: string; url: string; enabled: boolean}>,
  ) => appStorage.setJson('lumeo.liveTvCustomPlaylists', list),
};
