import React, {useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import Animated, {Easing, FadeIn, FadeInDown} from 'react-native-reanimated';
import CookieManager from '@preeternal/react-native-cookie-manager';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Cloud,
  Copy,
  CreditCard,
  Crown,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  Globe,
  Heart,
  Info,
  Layers,
  Mail,
  Palette,
  Play,
  Power,
  RefreshCw,
  Search,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Subtitles,
  Trash2,
  Tv,
  UserCheck,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {RadioPickerSheet} from '../../design-system/components/RadioPickerSheet';
import {showToast} from '../../design-system/components/ToastHost';
import {useThemeStore, useLumeoTheme} from '../../design-system/ThemeProvider';
import {ACCENT_PRESETS, type AccentName} from '../../design-system/tokens';
import {APP_VERSION, IS_PLAY_STORE_BUILD} from '../../config/appInfo';
import {useBillingStore} from '../../engine/billing/billingStore';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {useAppUpdateStore} from '../../engine/updater/appUpdater';
import {checkFollowedShowsForUpdates} from '../../engine/library/followedCheckService';
import {useI18nStore, useT} from '../../engine/i18n/i18nStore';
import {getLanguageMeta, SUPPORTED_LANGUAGES} from '../../engine/i18n/languages';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {clearLiveTvCache} from '../../engine/livetv/liveTvService';
import {
  BYEDPI_PRESETS,
  DEFAULT_BYEDPI_ARGS,
  getByeDpiStatus,
  restartByeDpi,
  toggleByeDpi,
} from '../../engine/network/byeDpiService';
import {DOH_PRESETS, setDohPreset} from '../../engine/network/dohService';
import {getWarpStatus, toggleWarp} from '../../engine/network/warpService';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {appStorage, cacheStorage} from '../../engine/storage/mmkv';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {
  settingsStorage,
  type BufferPreset,
  type DohPreset,
  type SubtitleStyleConfig,
} from '../../engine/storage/settingsStore';

export type SettingsSubPage =
  | 'root'
  | 'appearance'
  | 'language'
  | 'player'
  | 'player_controls'
  | 'subtitles'
  | 'livetv'
  | 'preferences'
  | 'followed'
  | 'providers_toggle'
  | 'data'
  | 'about';

interface SettingsScreenProps {
  subPage?: SettingsSubPage;
  onNavigateSub?: (page: SettingsSubPage) => void;
  onBack?: () => void;
  onOpenProviders: () => void;
  onOpenDownloadSettings: () => void;
  onOpenProfiles: () => void;
}

const AUDIO_OPTIONS = [
  {label: 'Auto (Provider default)', value: 'auto'},
  {label: 'English', value: 'en'},
  {label: 'Hindi', value: 'hi'},
  {label: 'Tamil', value: 'ta'},
  {label: 'Telugu', value: 'te'},
  {label: 'Japanese', value: 'ja'},
  {label: 'Korean', value: 'ko'},
  {label: 'Spanish', value: 'es'},
];

const SUB_OPTIONS = [
  {label: 'Off', value: 'off'},
  {label: 'English', value: 'en'},
  {label: 'Hindi', value: 'hi'},
  {label: 'Tamil', value: 'ta'},
  {label: 'Telugu', value: 'te'},
  {label: 'Japanese', value: 'ja'},
  {label: 'Spanish', value: 'es'},
];

const LIVE_TV_COUNTRIES = [
  {label: 'India (IN)', value: 'in'},
  {label: 'United States (US)', value: 'us'},
  {label: 'United Kingdom (UK)', value: 'gb'},
  {label: 'Canada (CA)', value: 'ca'},
  {label: 'Australia (AU)', value: 'au'},
  {label: 'UAE (AE)', value: 'ae'},
  {label: 'Japan (JP)', value: 'jp'},
  {label: 'South Korea (KR)', value: 'kr'},
  {label: 'Germany (DE)', value: 'de'},
  {label: 'France (FR)', value: 'fr'},
  {label: 'Global Featured', value: 'all'},
];

const LIVE_TV_CATEGORIES = [
  {label: 'All Channels', value: 'all'},
  {label: 'News', value: 'news'},
  {label: 'Sports', value: 'sports'},
  {label: 'Movies', value: 'movies'},
  {label: 'Entertainment', value: 'entertainment'},
  {label: 'Music', value: 'music'},
  {label: 'Kids', value: 'kids'},
  {label: 'Documentary', value: 'documentary'},
  {label: 'Comedy', value: 'comedy'},
  {label: 'Science', value: 'science'},
];

const DOH_OPTIONS = (Object.keys(DOH_PRESETS) as DohPreset[]).map(k => ({
  label: DOH_PRESETS[k].label,
  value: k,
  description: DOH_PRESETS[k].url || 'Use system DNS resolver',
}));

const FIT_OPTIONS = [
  {label: 'Contain', value: 'contain', description: 'Preserve full video aspect ratio'},
  {label: 'Cover', value: 'cover', description: 'Crop edges to fill screen'},
  {label: 'Stretch', value: 'stretch', description: 'Stretch to fill screen bounds'},
];

const SEEK_OPTIONS = [
  {label: '5 seconds', value: 5},
  {label: '10 seconds', value: 10},
  {label: '15 seconds', value: 15},
  {label: '30 seconds', value: 30},
  {label: '60 seconds', value: 60},
  {label: '90 seconds', value: 90},
];

const SPEED_OPTIONS = [
  {label: '0.50x', value: 0.5},
  {label: '0.75x', value: 0.75},
  {label: '1.00x (Normal)', value: 1.0},
  {label: '1.25x', value: 1.25},
  {label: '1.50x', value: 1.5},
  {label: '2.00x', value: 2.0},
];

const FOLLOW_INTERVAL_OPTIONS = [
  {label: 'Manual only', value: 'manual'},
  {label: 'Every 6 hours', value: '6h'},
  {label: 'Every 12 hours', value: '12h'},
  {label: 'Every 24 hours', value: '24h'},
];

const BUFFER_OPTIONS: {label: string; value: BufferPreset; description: string}[] = [
  {label: 'Fast startup', value: 'fast', description: 'Minimal prebuffer for quicker video start'},
  {label: 'Balanced', value: 'balanced', description: 'Recommended smooth buffer on Wi-Fi & 4G'},
  {label: 'Large buffer', value: 'large', description: 'Heavy 60s ahead cache for unstable networks'},
];

type SubFontFamily = NonNullable<SubtitleStyleConfig['fontFamily']>;

const SUB_FONT_OPTIONS: {label: string; value: SubFontFamily; description: string}[] = [
  {label: 'Default', value: 'default', description: 'System default crisp sans'},
  {label: 'Sans Serif', value: 'sans-serif', description: 'Clean modern sans-serif'},
  {label: 'Editorial Serif', value: 'serif', description: 'Classic cinema serif typeface'},
  {label: 'Monospace', value: 'monospace', description: 'Fixed-width high contrast subtitles'},
  {label: 'Condensed', value: 'sans-serif-condensed', description: 'Compact narrow subtitles'},
];

const ACCENT_LIST = Object.values(ACCENT_PRESETS);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  subPage: controlledSubPage,
  onNavigateSub,
  onBack,
  onOpenProviders,
  onOpenDownloadSettings,
  onOpenProfiles,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const mode = useThemeStore(s => s.mode);
  const accentName = useThemeStore(s => s.accentName);
  const setMode = useThemeStore(s => s.setMode);
  const setAccentName = useThemeStore(s => s.setAccentName);
  const bumpUiRevision = useThemeStore(s => s.bumpUiRevision);
  const installed = useProviderStore(s => s.installed);
  const disabledValues = useProviderStore(s => s.disabledValues);
  const activeValue = useProviderStore(s => s.activeValue);
  const setActive = useProviderStore(s => s.setActive);
  const toggleDisabled = useProviderStore(s => s.toggleDisabled);
  const enableAll = useProviderStore(s => s.enableAll);
  const getVisibleProviders = useProviderStore(s => s.getVisibleProviders);
  const {t} = useT();
  const lang = useI18nStore(s => s.lang);
  const autoTranslateContent = useI18nStore(s => s.autoTranslateContent);
  const autoTranslateTitles = useI18nStore(s => s.autoTranslateTitles);
  const translatingUi = useI18nStore(s => s.translatingUi);
  const setLang = useI18nStore(s => s.setLang);
  const setAutoTranslateContent = useI18nStore(s => s.setAutoTranslateContent);
  const setAutoTranslateTitles = useI18nStore(s => s.setAutoTranslateTitles);
  const activeLangMeta = getLanguageMeta(lang);
  const isProAdFree = useBillingStore(s => s.isProAdFree);
  const adFreeUntil = useBillingStore(s => s.adFreeUntil);
  const openNoAdsModal = useBillingStore(s => s.openNoAdsModal);
  const hasRewardPass = Date.now() < adFreeUntil;
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [langSearch, setLangSearch] = useState('');
  const activeProfile = useProfilesStore(s =>
    s.profiles.find(p => p.id === s.activeProfileId) || s.profiles[0],
  );
  const followed = useLibraryStore(s => s.followed);
  const toggleFollow = useLibraryStore(s => s.toggleFollow);
  const clearFollowedBadge = useLibraryStore(s => s.clearFollowedBadge);
  const restoreBackup = useLibraryStore(s => s.restoreBackup);
  const clearHistory = useLibraryStore(s => s.clearHistory);
  const visibleProviders = getVisibleProviders();
  const unseenFollowCount = followed.filter(f => f.hasNewEpisode).length;
  const enabledProvidersCount = Math.max(0, installed.length - disabledValues.length);

  const [localSubPage, setLocalSubPage] = useState<SettingsSubPage>('root');
  const subPage = controlledSubPage ?? localSubPage;
  const setSubPage = (next: SettingsSubPage) => {
    if (onNavigateSub) {
      if (next === 'root' && onBack) onBack();
      else onNavigateSub(next);
    } else {
      setLocalSubPage(next);
    }
  };
  const [query, setQuery] = useState('');

  // Network states
  const [warp, setWarp] = useState(() => settingsStorage.isWarpEnabled());
  const [byedpi, setByedpi] = useState(() => settingsStorage.isByeDpiEnabled());
  const [netBusy, setNetBusy] = useState<'warp' | 'byedpi' | null>(null);
  const [warpStatusLabel, setWarpStatusLabel] = useState<string>('');
  const [byeDpiStatusLabel, setByeDpiStatusLabel] = useState<string>('');
  const [doh, setDoh] = useState<DohPreset>(() => settingsStorage.getDohPreset());

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void getWarpStatus()
        .then(s => {
          if (s.running && s.port) setWarpStatusLabel(`Connected · Port ${s.port}`);
        })
        .catch(() => {});
      void getByeDpiStatus()
        .then(s => {
          if (s.running && s.port) setByeDpiStatusLabel(`Connected · Port ${s.port}`);
        })
        .catch(() => {});
    }, 240);
    return () => clearTimeout(timer);
  }, []);

  // Appearance & UI prefs
  const [showCw, setShowCw] = useState(() => settingsStorage.isShowContinueWatching());
  const [showHeroAdd, setShowHeroAdd] = useState(() => settingsStorage.isShowHeroBookmark());
  const [showTabLabels, setShowTabLabels] = useState(() => settingsStorage.isShowTabBarLabels());
  const [hideDownloadsTab, setHideDownloadsTab] = useState(() => settingsStorage.isHideDownloadsTab());
  const [dynamicTitleAccent, setDynamicTitleAccent] = useState(() => settingsStorage.isDynamicTitleAccent());

  // Provider & experience prefs
  const [hideAdult, setHideAdult] = useState(() => settingsStorage.isHideAdultProviders());
  const [autoUpd, setAutoUpd] = useState(() => settingsStorage.isAutoUpdateProviders());
  const [haptic, setHaptic] = useState(() => settingsStorage.isHapticEnabled());
  const [holdPrev, setHoldPrev] = useState(() => settingsStorage.isHoldPreviewEnabled());
  const [holdOnlyWhile, setHoldOnlyWhile] = useState(() => settingsStorage.isHoldOnlyWhileHolding());
  const [skipWebview, setSkipWebview] = useState(() => settingsStorage.isSkipWebView());
  const [extDownloader, setExtDownloader] = useState(() => settingsStorage.isExternalDownloader());
  const [analyticsEnabled, setAnalyticsEnabled] = useState(() => settingsStorage.isAnalyticsEnabled());

  // Player states
  const [audioLang, setAudioLang] = useState(() => settingsStorage.getPreferredAudioLang());
  const [subLang, setSubLang] = useState(() => settingsStorage.getPreferredSubLang());
  const [defaultFit, setDefaultFit] = useState(() => settingsStorage.getDefaultFitMode());
  const [playbackSpeed, setPlaybackSpeed] = useState(() => settingsStorage.getPlaybackSpeed());
  const [bufferPreset, setBufferPreset] = useState<BufferPreset>(() => settingsStorage.getBufferPreset());
  const [askLocalFirst, setAskLocalFirst] = useState(() => settingsStorage.isAskLocalFileFirst());
  const [seekInt, setSeekInt] = useState(() => settingsStorage.getSeekInterval());
  const [autoNext, setAutoNext] = useState(() => settingsStorage.isAutoNextEnabled());
  const [autoRotate, setAutoRotate] = useState(() => settingsStorage.isAutoRotatePlayer());
  const [showRemain, setShowRemain] = useState(() => settingsStorage.isShowRemainingTime());
  const [hideSeek, setHideSeek] = useState(() => settingsStorage.isHideSeekButtons());
  const [volumeBoost, setVolumeBoost] = useState(() => settingsStorage.isVolumeBoostEnabled());
  const [swipeGestures, setSwipeGestures] = useState(() => settingsStorage.isSwipeGesturesEnabled());
  const [hold2x, setHold2x] = useState(() => settingsStorage.isHold2xEnabled());
  const [ambientGlow, setAmbientGlow] = useState(() => settingsStorage.isAmbientGlowEnabled());
  const [ambientIntensity, setAmbientIntensity] = useState(() => settingsStorage.getAmbientIntensity());
  const [ambientSpread, setAmbientSpread] = useState(() => settingsStorage.getAmbientSpread());
  const [hiddenControls, setHiddenControls] = useState<string[]>(() => settingsStorage.getHiddenPlayerControls());
  const {
    status: updateStatus,
    lastCheckedTag: latestReleaseTag,
    updateInfo,
    checkForUpdates,
    startUpdateFlow,
  } = useAppUpdateStore();
  const checkingUpdate = updateStatus === 'checking';
  const [notifControls, setNotifControls] = useState(() => settingsStorage.isNotificationControlsEnabled());
  const [externalPlayer, setExternalPlayer] = useState(() => settingsStorage.isExternalPlayer());
  const [alwaysCast, setAlwaysCast] = useState(() => settingsStorage.isAlwaysCastEnabled());
  const [subStyle, setSubStyle] = useState<SubtitleStyleConfig>(() => settingsStorage.getSubtitleStyle());
  const [followInterval, setFollowInterval] = useState(() => settingsStorage.getFollowedCheckInterval());
  const [checkingFollow, setCheckingFollow] = useState(false);
  const [syncCode, setSyncCode] = useState(() => settingsStorage.getDesktopSyncCode());

  // Live TV (IPTV) states
  const [liveCountry, setLiveCountry] = useState(() => settingsStorage.getLiveTvCountry());
  const [liveCategory, setLiveCategory] = useState(() => settingsStorage.getLiveTvCategory());
  const [liveHideNsfw, setLiveHideNsfw] = useState(() => settingsStorage.isLiveTvHideNsfw());
  const [liveAutoFallback, setLiveAutoFallback] = useState(() => settingsStorage.isLiveTvAutoFallback());
  const [livePlaylists, setLivePlaylists] = useState(() => settingsStorage.getLiveTvCustomPlaylists());
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistUrl, setNewPlaylistUrl] = useState('');

  // Popup pickers + dialogs
  const [picker, setPicker] = useState<'audio' | 'sub' | 'doh' | 'fit' | 'speed' | 'seek' | 'edge' | 'follow' | 'buffer' | 'subfont' | 'live_country' | 'live_category' | null>(null);
  const [showTmdbModal, setShowTmdbModal] = useState(false);
  const [tmdbInput, setTmdbInput] = useState(() => settingsStorage.getTmdbApiKey());
  const [showDpiArgsModal, setShowDpiArgsModal] = useState(false);
  const [dpiArgsInput, setDpiArgsInput] = useState(() => settingsStorage.getByeDpiArgs());
  const [showExcludedSheet, setShowExcludedSheet] = useState(false);
  const [excluded, setExcluded] = useState<string[]>(() => settingsStorage.getExcludedQualities());

  const iconBoxStyle = {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.glassStrong,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  const renderHeader = (title: string, subtitle?: string) => (
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18}}>
      <AnimatedPressable
        scaleTo={0.92}
        onPress={() => setSubPage('root')}
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          backgroundColor: theme.glass,
          borderWidth: 1,
          borderColor: theme.border,
          borderTopColor: theme.topHighlight,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ArrowLeft size={19} color={theme.text} />
      </AnimatedPressable>
      <View style={{flex: 1}}>
        <Text style={{color: theme.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6}}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{color: theme.muted, fontSize: 12.5}}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );

  const labelOf = (options: {label: string; value: any}[], val: any) =>
    options.find(o => o.value === val)?.label || String(val);

  const q = query.trim().toLowerCase();
  const matches = (label: string) => !q || label.toLowerCase().includes(q);

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 132,
        }}>
        {subPage === 'root' ? (
          <>
            <Text
              style={{
                color: theme.text,
                fontSize: 34,
                fontWeight: '800',
                letterSpacing: -0.9,
                marginBottom: 16,
              }}>
              {t('navSettings')}
            </Text>

            {/* Search Settings */}
            <GlassSurface
              radius={26}
              style={{
                height: 50,
                paddingHorizontal: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                marginBottom: 20,
              }}>
              <Search size={18} color={theme.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('searchSettings')}
                placeholderTextColor={theme.muted}
                style={{flex: 1, color: theme.text, fontSize: 16, fontWeight: '600'}}
              />
              {query ? (
                <Pressable onPress={() => setQuery('')}>
                  <X size={17} color={theme.muted} />
                </Pressable>
              ) : null}
            </GlassSurface>

            {/* Lumeo Ad-Free Pass Card */}
            {!q ? (
              <AnimatedPressable scaleTo={0.98} onPress={openNoAdsModal} style={{marginBottom: 20}}>
                <GlassSurface
                  radius={24}
                  style={{
                    padding: 15,
                    borderWidth: 1.2,
                    borderColor: isProAdFree ? theme.amberEnd : `${theme.amberEnd}66`,
                    backgroundColor: isProAdFree ? theme.accentSoft : theme.glassStrong,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 13,
                  }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: theme.amberEnd,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Crown size={21} color={theme.amberInk} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 16, fontWeight: '800'}}>
                      {isProAdFree
                        ? 'Lumeo Ad-Free Pass Active'
                        : hasRewardPass
                          ? '30 Min Ad-Free Pass Active'
                          : 'Go Ad-Free with Lumeo Pro'}
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                      {isProAdFree
                        ? 'Zero banners or popups enabled for your Google Play account'
                        : 'Monthly, Yearly & Lifetime plans — or watch 1 ad for 30 min free'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={theme.amberEnd} />
                </GlassSurface>
              </AnimatedPressable>
            ) : null}

            {/* Content Provider */}
            {!q ? (
              <View>
                <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 10, marginLeft: 4}}>
                  {t('contentProvider')}
                </Text>
                {visibleProviders.length > 0 ? (
                  <FlatList
                    horizontal
                    data={visibleProviders}
                    keyExtractor={p => p.value}
                    initialNumToRender={4}
                    maxToRenderPerBatch={4}
                    windowSize={3}
                    showsHorizontalScrollIndicator={false}
                    style={{marginHorizontal: -18, marginBottom: 12}}
                    contentContainerStyle={{paddingHorizontal: 18, gap: 10}}
                    renderItem={({item: p}) => {
                      const on = p.value === activeValue;
                      return (
                        <Pressable
                          onPress={() => {
                            setActive(p.value);
                            showToast(`Source: ${p.display_name}`);
                          }}>
                          <View
                            style={{
                              width: 98,
                              height: 76,
                              borderRadius: 20,
                              backgroundColor: on ? theme.accentSoft : theme.glass,
                              borderWidth: on ? 1.5 : 1,
                              borderColor: on ? theme.amberEnd : theme.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                            }}>
                            {p.icon ? (
                              <Image
                                source={{uri: p.icon}}
                                recyclingKey={p.icon}
                                contentFit="cover"
                                cachePolicy="memory-disk"
                                transition={0}
                                style={{width: 28, height: 28, borderRadius: 8}}
                              />
                            ) : (
                              <View style={{width: 28, height: 28, borderRadius: 8, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                                <Text style={{color: theme.text, fontWeight: '800'}}>{p.display_name[0]}</Text>
                              </View>
                            )}
                            <Text numberOfLines={1} style={{color: theme.text, fontSize: 12, fontWeight: '700', paddingHorizontal: 4}}>
                              {p.display_name}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    }}
                  />
                ) : null}

                <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                  <AnimatedPressable
                    scaleTo={0.98}
                    onPress={onOpenProviders}
                    style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                    <View style={iconBoxStyle}>
                      <Layers size={18} color={theme.text} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('providerManager')}</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>{t('providerManagerSub')}</Text>
                    </View>
                    <ChevronRight size={18} color={theme.muted} />
                  </AnimatedPressable>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                  <AnimatedPressable
                    scaleTo={0.98}
                    onPress={() => setSubPage('providers_toggle')}
                    style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                    <View style={iconBoxStyle}>
                      <Power size={18} color={theme.text} />
                    </View>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('toggleProviders')}</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>
                        {enabledProvidersCount} / {installed.length} {t('activeLower')}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={theme.muted} />
                  </AnimatedPressable>
                </GlassSurface>
              </View>
            ) : null}

            {/* Network */}
            {(matches(`${t('warpMode')} WARP Mode`) || matches(`${t('antiDpiMode')} AntiDPI Mode`) || matches(`${t('dnsOverHttps')} DNS over HTTPS`)) ? (
              <View>
                <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
                  {t('network')}
                </Text>
                <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                  {matches(`${t('warpMode')} WARP Mode`) ? (
                    <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                      <View style={iconBoxStyle}><Cloud size={18} color={theme.text} /></View>
                      <View style={{flex: 1}}>
                        <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('warpMode')}</Text>
                        <Text style={{color: theme.muted, fontSize: 12}}>
                          {netBusy === 'warp'
                            ? 'Connecting to Cloudflare WARP...'
                            : warp && warpStatusLabel
                              ? warpStatusLabel
                              : t('warpModeSub')}
                        </Text>
                      </View>
                      <GlassToggle
                        value={warp}
                        disabled={Boolean(netBusy)}
                        onValueChange={async v => {
                          if (netBusy) return;
                          setNetBusy('warp');
                          setWarp(v);
                          if (v) {
                            setByedpi(false);
                            setByeDpiStatusLabel('');
                            showToast('Connecting to Cloudflare WARP...');
                          }
                          try {
                            const res = await toggleWarp(v);
                            if (v && res.running) {
                              const modeTag = res.transport ? ` via ${res.transport}` : '';
                              setWarpStatusLabel(`Connected${modeTag} · Port ${res.port}`);
                              showToast(`WARP connected${modeTag}`);
                            } else {
                              setWarpStatusLabel('');
                              if (!v) showToast('WARP disconnected');
                            }
                          } catch (e: any) {
                            setWarp(false);
                            setWarpStatusLabel('');
                            showToast(e?.message || 'WARP failed to connect');
                          } finally {
                            setNetBusy(null);
                          }
                        }}
                      />
                    </View>
                  ) : null}
                  {matches(`${t('antiDpiMode')} AntiDPI Mode`) ? (
                    <>
                      <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                      <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                        <View style={iconBoxStyle}><Shield size={18} color={theme.text} /></View>
                        <View style={{flex: 1}}>
                          <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('antiDpiMode')}</Text>
                          <Text style={{color: theme.muted, fontSize: 12}}>
                            {netBusy === 'byedpi'
                              ? 'Starting ByeDPI...'
                              : byedpi && byeDpiStatusLabel
                                ? byeDpiStatusLabel
                                : t('antiDpiModeSub')}
                          </Text>
                        </View>
                        <GlassToggle
                          value={byedpi}
                          disabled={Boolean(netBusy)}
                          onValueChange={async v => {
                            if (netBusy) return;
                            setNetBusy('byedpi');
                            setByedpi(v);
                            if (v) {
                              setWarp(false);
                              setWarpStatusLabel('');
                            }
                            try {
                              const res = await toggleByeDpi(v);
                              if (v && res.running) {
                                setByeDpiStatusLabel(`Active · Port ${res.port}`);
                                showToast(`ByeDPI active (Port ${res.port})`);
                              } else {
                                setByeDpiStatusLabel('');
                                if (!v) showToast('ByeDPI stopped');
                              }
                            } catch (e: any) {
                              setByedpi(false);
                              setByeDpiStatusLabel('');
                              showToast(e?.message || 'ByeDPI failed to start');
                            } finally {
                              setNetBusy(null);
                            }
                          }}
                        />
                      </View>
                    </>
                  ) : null}
                  {matches(`${t('dnsOverHttps')} DNS over HTTPS`) ? (
                    <>
                      <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                      <AnimatedPressable
                        scaleTo={0.98}
                        onPress={() => setPicker('doh')}
                        style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                        <View style={iconBoxStyle}><Globe size={18} color={theme.text} /></View>
                        <View style={{flex: 1}}>
                          <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('dnsOverHttps')}</Text>
                          <Text style={{color: theme.muted, fontSize: 12}}>{DOH_PRESETS[doh].label}</Text>
                        </View>
                        <ChevronRight size={18} color={theme.muted} />
                      </AnimatedPressable>
                    </>
                  ) : null}
                </GlassSurface>
              </View>
            ) : null}

            {/* Options Hub matching movie app.html */}
            <View>
              <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
                {t('options')}
              </Text>
              <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                {[
                  {label: t('languageSettings'), sub: `${activeLangMeta.nativeName} (${activeLangMeta.name}) · ${t('languagesAvailable')}`, Icon: Globe, onPress: () => setSubPage('language')},
                  {label: t('appearance'), sub: `${mode === 'light' ? t('light') : mode === 'system' ? t('system') : t('dark')} · ${accentName}`, Icon: Palette, onPress: () => setSubPage('appearance')},
                  {label: t('playerSettings'), sub: t('playerSettingsSub'), Icon: Play, onPress: () => setSubPage('player')},
                  {label: 'Live TV (IPTV)', sub: `${liveCountry.toUpperCase()} · iptv-org & Custom M3U`, Icon: Tv, onPress: () => setSubPage('livetv')},
                  {label: t('followedShows'), sub: `${followed.length} · ${t('followedShowsSub')}`, Icon: Bell, onPress: () => setSubPage('followed')},
                  {label: t('profilesPin'), sub: `${activeProfile.name}${activeProfile.isKids ? ` · ${t('kidsMode')}` : ''}`, Icon: UserCheck, onPress: onOpenProfiles},
                  {label: t('navDownloads'), sub: t('downloadsSub'), Icon: Download, onPress: onOpenDownloadSettings},
                  {label: t('preferences'), sub: t('preferencesSub'), Icon: SlidersHorizontal, onPress: () => setSubPage('preferences')},
                  {label: t('dataManagement'), sub: t('dataManagementSub'), Icon: Database, onPress: () => setSubPage('data')},
                  {label: 'How It Works Guide', sub: 'Watch motion guide (English, Hindi, Tamil, Spanish)', Icon: Play, onPress: () => setShowGuideModal(true)},
                  {label: t('aboutLumeo'), sub: `v${APP_VERSION}`, Icon: Info, onPress: () => setSubPage('about')},
                ]
                  .filter(r => matches(`${r.label} ${r.sub}`))
                  .map((row, idx) => (
                    <React.Fragment key={row.label}>
                      {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} /> : null}
                      <AnimatedPressable
                        scaleTo={0.98}
                        onPress={row.onPress}
                        style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                        <View style={iconBoxStyle}><row.Icon size={18} color={theme.text} /></View>
                        <View style={{flex: 1}}>
                          <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{row.label}</Text>
                          <Text style={{color: theme.muted, fontSize: 12}}>{row.sub}</Text>
                        </View>
                        <ChevronRight size={18} color={theme.muted} />
                      </AnimatedPressable>
                    </React.Fragment>
                  ))}
              </GlassSurface>
            </View>

            {/* Quick Audio / Subtitle Access right here too (opens popup radio sheets, never blind cycling) */}
            {(matches(`${t('prefAudioLang')} Preferred Audio Language`) || matches(`${t('prefSubLang')} Preferred Subtitle Language`)) ? (
              <View>
                <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 24, marginBottom: 10, marginLeft: 4}}>
                  {t('languageDefaults')}
                </Text>
                <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                  {matches(`${t('prefAudioLang')} Preferred Audio Language`) ? (
                    <AnimatedPressable
                      scaleTo={0.98}
                      onPress={() => setPicker('audio')}
                      style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                      <View style={iconBoxStyle}><Play size={18} color={theme.text} /></View>
                      <View style={{flex: 1}}>
                        <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('prefAudioLang')}</Text>
                        <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(AUDIO_OPTIONS, audioLang)}</Text>
                      </View>
                      <ChevronRight size={18} color={theme.muted} />
                    </AnimatedPressable>
                  ) : null}
                  {matches(`${t('prefSubLang')} Preferred Subtitle Language`) ? (
                    <>
                      <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
                      <AnimatedPressable
                        scaleTo={0.98}
                        onPress={() => setPicker('sub')}
                        style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                        <View style={iconBoxStyle}><Subtitles size={18} color={theme.text} /></View>
                        <View style={{flex: 1}}>
                          <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('prefSubLang')}</Text>
                          <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(SUB_OPTIONS, subLang)}</Text>
                        </View>
                        <ChevronRight size={18} color={theme.muted} />
                      </AnimatedPressable>
                    </>
                  ) : null}
                </GlassSurface>
              </View>
            ) : null}
          </>
        ) : subPage === 'appearance' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('appearance'), t('appearanceSub'))}
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>{t('themeLabel')}</Text>
            <GlassSurface radius={24} style={{flexDirection: 'row', padding: 4, gap: 4}}>
              {(['dark', 'light', 'system'] as const).map(m => (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  style={{
                    flex: 1,
                    height: 38,
                    borderRadius: 20,
                    backgroundColor: mode === m ? theme.navActiveBg : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: mode === m ? theme.navActiveText : theme.muted, fontWeight: '700', fontSize: 13.5}}>
                    {t(m)}
                  </Text>
                </Pressable>
              ))}
            </GlassSurface>

            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8, marginLeft: 4}}>
              {t('accentColor')}
            </Text>
            <GlassSurface radius={24} style={{padding: 16, flexDirection: 'row', gap: 12, flexWrap: 'wrap'}}>
              {ACCENT_LIST.map(preset => {
                const selected = accentName === preset.name;
                return (
                  <AnimatedPressable
                    key={preset.name}
                    scaleTo={0.9}
                    onPress={() => {
                      setAccentName(preset.name as AccentName);
                      showToast(`Accent: ${preset.name}`);
                    }}
                    style={{
                      padding: 3,
                      borderRadius: 21,
                      borderWidth: 2,
                      borderColor: selected ? theme.text : 'transparent',
                    }}>
                    <LinearGradient
                      colors={[preset.start, preset.end]}
                      start={{x: 0, y: 0}}
                      end={{x: 1, y: 1}}
                      style={{width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)'}}
                    />
                  </AnimatedPressable>
                );
              })}
            </GlassSurface>

            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8, marginLeft: 4}}>
              {t('homeNavigation')}
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Play size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('continueWatchingRow')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('continueWatchingRowSub')}</Text>
                </View>
                <GlassToggle value={showCw} onValueChange={v => { setShowCw(v); settingsStorage.setShowContinueWatching(v); }} />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Sparkles size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('heroSaveBtn')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('heroSaveBtnSub')}</Text>
                </View>
                <GlassToggle value={showHeroAdd} onValueChange={v => { setShowHeroAdd(v); settingsStorage.setShowHeroBookmark(v); }} />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Layers size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('tabBarLabels')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('tabBarLabelsSub')}</Text>
                </View>
                <GlassToggle
                  value={showTabLabels}
                  onValueChange={v => {
                    setShowTabLabels(v);
                    settingsStorage.setShowTabBarLabels(v);
                    bumpUiRevision();
                  }}
                />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><EyeOff size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('hideDownloadsTab')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('hideDownloadsTabSub')}</Text>
                </View>
                <GlassToggle
                  value={hideDownloadsTab}
                  onValueChange={v => {
                    setHideDownloadsTab(v);
                    settingsStorage.setHideDownloadsTab(v);
                    bumpUiRevision();
                  }}
                />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Palette size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('dynamicTitleAccent')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('dynamicTitleAccentSub')}</Text>
                </View>
                <GlassToggle
                  value={dynamicTitleAccent}
                  onValueChange={v => {
                    setDynamicTitleAccent(v);
                    settingsStorage.setDynamicTitleAccent(v);
                  }}
                />
              </View>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'player' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('playerSettings'), t('playerSettingsSub'))}

            {/* Customize Player (Vega layout) */}
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>
              Customize player
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              <AnimatedPressable scaleTo={0.98} onPress={() => setSubPage('player_controls')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><SlidersHorizontal size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Control layout</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {hiddenControls.length === 0 ? 'All controls visible' : `${hiddenControls.length} control${hiddenControls.length > 1 ? 's' : ''} hidden`}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setSubPage('subtitles')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Palette size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('subtitleStyleTitle')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{subStyle.fontSize}px · {subStyle.edgeType}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('audio')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Play size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('prefAudioLang')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(AUDIO_OPTIONS, audioLang)}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('sub')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Subtitles size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('prefSubLang')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(SUB_OPTIONS, subLang)}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>

            {/* Opening Videos */}
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8, marginLeft: 4}}>
              Opening videos
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              {[
                {label: t('askLocalFileFirst'), sub: t('askLocalFileFirstSub'), val: askLocalFirst, set: (v: boolean) => { setAskLocalFirst(v); settingsStorage.setAskLocalFileFirst(v); }},
                {label: t('alwaysCastMode'), sub: t('alwaysCastModeSub'), val: alwaysCast, set: (v: boolean) => { setAlwaysCast(v); settingsStorage.setAlwaysCastEnabled(v); }},
                {label: t('externalPlayer'), sub: t('externalPlayerSub'), val: externalPlayer, set: (v: boolean) => { setExternalPlayer(v); settingsStorage.setExternalPlayer(v); }},
              ].map((row, idx) => (
                <React.Fragment key={row.label}>
                  {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} /> : null}
                  <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{row.label}</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>{row.sub}</Text>
                    </View>
                    <GlassToggle value={row.val} onValueChange={row.set} />
                  </View>
                </React.Fragment>
              ))}
            </GlassSurface>

            {/* Playback & Gestures */}
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 8, marginLeft: 4}}>
              {t('playbackGestures')}
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('fit')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Layers size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('defaultVideoFit')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(FIT_OPTIONS, defaultFit)}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('speed')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Play size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('defaultPlaybackSpeed')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{playbackSpeed.toFixed(2)}x</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('seek')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><RefreshCw size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('seekInterval')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{seekInt}s</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('buffer')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Database size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('bufferPreset')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(BUFFER_OPTIONS, bufferPreset)}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>

              {[
                {label: t('autoRotatePlayer'), sub: t('autoRotatePlayerSub'), val: autoRotate, set: (v: boolean) => { setAutoRotate(v); settingsStorage.setAutoRotatePlayer(v); }},
                {label: t('autoPlayNext'), sub: t('autoPlayNextSub'), val: autoNext, set: (v: boolean) => { setAutoNext(v); settingsStorage.setAutoNextEnabled(v); }},
                {label: t('showRemainingTime'), sub: t('showRemainingTimeSub'), val: showRemain, set: (v: boolean) => { setShowRemain(v); settingsStorage.setShowRemainingTime(v); }},
                {label: t('swipeGestures'), sub: t('swipeGesturesSub'), val: swipeGestures, set: (v: boolean) => { setSwipeGestures(v); settingsStorage.setSwipeGesturesEnabled(v); }},
                {label: 'Hold screen for 2× Speed', sub: 'Press & hold video while controls are hidden', val: hold2x, set: (v: boolean) => { setHold2x(v); settingsStorage.setHold2xEnabled(v); }},
                {label: t('hideSeekButtons'), sub: t('hideSeekButtonsSub'), val: hideSeek, set: (v: boolean) => { setHideSeek(v); settingsStorage.setHideSeekButtons(v); }},
                {label: t('volumeBoost'), sub: t('volumeBoostSub'), val: volumeBoost, set: (v: boolean) => { setVolumeBoost(v); settingsStorage.setVolumeBoostEnabled(v); }},
                {label: t('notifMediaControls'), sub: t('notifMediaControlsSub'), val: notifControls, set: (v: boolean) => { setNotifControls(v); settingsStorage.setNotificationControlsEnabled(v); }},
                {label: t('ambientLighting'), sub: t('ambientLightingSub'), val: ambientGlow, set: (v: boolean) => { setAmbientGlow(v); settingsStorage.setAmbientGlowEnabled(v); }},
              ].map(row => (
                <React.Fragment key={row.label}>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} />
                  <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{row.label}</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>{row.sub}</Text>
                    </View>
                    <GlassToggle value={row.val} onValueChange={row.set} />
                  </View>
                </React.Fragment>
              ))}

              {ambientGlow ? (
                <>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} />
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14}}>
                    <Text style={{color: theme.text, fontWeight: '700', fontSize: 14.5}}>Ambient intensity</Text>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                      <Pressable onPress={() => { const v = Math.max(10, ambientIntensity - 10); setAmbientIntensity(v); settingsStorage.setAmbientIntensity(v); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                      </Pressable>
                      <Text style={{color: theme.text, fontWeight: '800', minWidth: 44, textAlign: 'center'}}>{ambientIntensity}%</Text>
                      <Pressable onPress={() => { const v = Math.min(100, ambientIntensity + 10); setAmbientIntensity(v); settingsStorage.setAmbientIntensity(v); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                  <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} />
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14}}>
                    <Text style={{color: theme.text, fontWeight: '700', fontSize: 14.5}}>Ambient spread</Text>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                      <Pressable onPress={() => { const v = Math.max(20, ambientSpread - 20); setAmbientSpread(v); settingsStorage.setAmbientSpread(v); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                      </Pressable>
                      <Text style={{color: theme.text, fontWeight: '800', minWidth: 48, textAlign: 'center'}}>{ambientSpread}%</Text>
                      <Pressable onPress={() => { const v = Math.min(300, ambientSpread + 20); setAmbientSpread(v); settingsStorage.setAmbientSpread(v); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              ) : null}

              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => {
                  settingsStorage.setSeenPlayerGuide(false);
                  showToast(t('replayGestureGuideSub'));
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Info size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{t('replayGestureGuide')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('replayGestureGuideSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'player_controls' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18}}>
              <AnimatedPressable
                scaleTo={0.92}
                onPress={() => setSubPage('player')}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  borderTopColor: theme.topHighlight,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ArrowLeft size={19} color={theme.text} />
              </AnimatedPressable>
              <View style={{flex: 1}}>
                <Text style={{color: theme.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.6}}>
                  Control layout
                </Text>
                <Text style={{color: theme.muted, fontSize: 12.5}}>
                  Show or hide player bar controls
                </Text>
              </View>
            </View>
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              {[
                {id: 'quality', label: t('quality')},
                {id: 'audio', label: t('audio')},
                {id: 'subtitles', label: t('subtitles')},
                {id: 'server', label: t('server')},
                {id: 'speed', label: t('speed')},
                {id: 'episodes', label: t('episodes')},
                {id: 'next', label: t('next')},
                {id: 'pip', label: t('pipLabel')},
                {id: 'fit', label: t('fit')},
                {id: 'rotate', label: t('landscape')},
                {id: 'sleep', label: 'Sleep timer'},
                {id: 'lock', label: 'Screen lock'},
                {id: 'cast', label: 'Cast'},
                {id: 'decoder', label: 'Video decoder'},
              ].map((ctrl, idx) => {
                const visible = !hiddenControls.includes(ctrl.id);
                return (
                  <React.Fragment key={ctrl.id}>
                    {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} /> : null}
                    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14}}>
                      <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{ctrl.label}</Text>
                      <GlassToggle
                        value={visible}
                        onValueChange={nextVis => {
                          const updated = nextVis
                            ? hiddenControls.filter(x => x !== ctrl.id)
                            : [...hiddenControls, ctrl.id];
                          setHiddenControls(updated);
                          settingsStorage.setHiddenPlayerControls(updated);
                        }}
                      />
                    </View>
                  </React.Fragment>
                );
              })}
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'subtitles' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('subtitleStyleTitle'), t('subtitleStyleSub'))}
            <GlassSurface radius={24} style={{height: 150, alignItems: 'center', justifyContent: 'flex-end', padding: 18, marginBottom: 18, backgroundColor: '#101218'}}>
              <View style={{paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: `rgba(0,0,0,${subStyle.bgOpacity / 100})`}}>
                <Text
                  style={{
                    color: subStyle.textColor,
                    fontSize: subStyle.fontSize * 0.85,
                    fontWeight: '700',
                    opacity: subStyle.textOpacity / 100,
                    fontFamily:
                      subStyle.fontFamily && subStyle.fontFamily !== 'default'
                        ? subStyle.fontFamily
                        : undefined,
                    textShadowColor:
                      subStyle.edgeType !== 'None' ? subStyle.edgeColor || '#000000' : 'transparent',
                    textShadowOffset: {width: 0, height: 1},
                    textShadowRadius:
                      subStyle.edgeType !== 'None' ? Math.max(1, (subStyle.outlineWidth ?? 2) * 2) : 0,
                  }}>
                  This is how subtitles look
                </Text>
              </View>
            </GlassSurface>

            <GlassSurface radius={26} style={{padding: 16, gap: 16}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('fontSize')}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Pressable onPress={() => { const next = {...subStyle, fontSize: Math.max(12, subStyle.fontSize - 2)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                  </Pressable>
                  <Text style={{color: theme.text, fontWeight: '800', fontSize: 17}}>{subStyle.fontSize}</Text>
                  <Pressable onPress={() => { const next = {...subStyle, fontSize: Math.min(36, subStyle.fontSize + 2)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('subfont')} style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('fontFamily')}</Text>
                <Text style={{color: theme.muted, fontWeight: '700'}}>{labelOf(SUB_FONT_OPTIONS, subStyle.fontFamily || 'default')} ▾</Text>
              </AnimatedPressable>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{gap: 10}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('textColor')}</Text>
                <View style={{flexDirection: 'row', gap: 12}}>
                  {['#FFFFFF', '#FFE14A', '#7CF5FF', '#8DFF9A', '#FF8AC2'].map(c => (
                    <Pressable
                      key={c}
                      onPress={() => { const next = {...subStyle, textColor: c}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }}
                      style={{width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: subStyle.textColor === c ? 3 : 1, borderColor: theme.text}}
                    />
                  ))}
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('edge')} style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('edgeEffect')}</Text>
                <Text style={{color: theme.muted, fontWeight: '700'}}>{subStyle.edgeType} ▾</Text>
              </AnimatedPressable>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{gap: 10}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('edgeColor')}</Text>
                <View style={{flexDirection: 'row', gap: 12}}>
                  {['#000000', '#111827', '#FFFFFF', '#FF3B30', '#FFD60A'].map(c => (
                    <Pressable
                      key={c}
                      onPress={() => { const next = {...subStyle, edgeColor: c}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }}
                      style={{width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: subStyle.edgeColor === c ? 3 : 1, borderColor: theme.amberEnd}}
                    />
                  ))}
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('outlineWidth')}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Pressable onPress={() => { const next = {...subStyle, outlineWidth: Math.max(0, (subStyle.outlineWidth ?? 2) - 1)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                  </Pressable>
                  <Text style={{color: theme.text, fontWeight: '800', fontSize: 15}}>{subStyle.outlineWidth ?? 2}px</Text>
                  <Pressable onPress={() => { const next = {...subStyle, outlineWidth: Math.min(5, (subStyle.outlineWidth ?? 2) + 1)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('textOpacity')}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Pressable onPress={() => { const next = {...subStyle, textOpacity: Math.max(30, subStyle.textOpacity - 10)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                  </Pressable>
                  <Text style={{color: theme.text, fontWeight: '800', fontSize: 15}}>{subStyle.textOpacity}%</Text>
                  <Pressable onPress={() => { const next = {...subStyle, textOpacity: Math.min(100, subStyle.textOpacity + 10)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('bgOpacity')}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Pressable onPress={() => { const next = {...subStyle, bgOpacity: Math.max(0, subStyle.bgOpacity - 10)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                  </Pressable>
                  <Text style={{color: theme.text, fontWeight: '800', fontSize: 15}}>{subStyle.bgOpacity}%</Text>
                  <Pressable onPress={() => { const next = {...subStyle, bgOpacity: Math.min(100, subStyle.bgOpacity + 10)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                  </Pressable>
                </View>
              </View>

              <View style={{height: 1, backgroundColor: theme.border}} />

              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{t('bottomOffset')}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Pressable onPress={() => { const next = {...subStyle, bottomOffset: Math.max(4, subStyle.bottomOffset - 4)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                  </Pressable>
                  <Text style={{color: theme.text, fontWeight: '800', fontSize: 15}}>{subStyle.bottomOffset}dp</Text>
                  <Pressable onPress={() => { const next = {...subStyle, bottomOffset: Math.min(48, subStyle.bottomOffset + 4)}; setSubStyle(next); settingsStorage.setSubtitleStyle(next); }} style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                  </Pressable>
                </View>
              </View>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'livetv' ? (
          <Animated.View entering={FadeInDown.duration(220)} style={{paddingTop: 10}}>
            {renderHeader('Live TV (IPTV)', 'iptv-org GitHub & Custom M3U')}
            <GlassSurface radius={26} style={{overflow: 'hidden', marginBottom: 16}}>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setPicker('live_country')}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Globe size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Default Region</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {LIVE_TV_COUNTRIES.find(c => c.value === liveCountry)?.label || liveCountry.toUpperCase()}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setPicker('live_category')}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Tv size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Default Category</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {LIVE_TV_CATEGORIES.find(c => c.value === liveCategory)?.label || liveCategory}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><EyeOff size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Hide Adult / XXX Channels</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Filter adult IPTV feeds automatically</Text>
                </View>
                <GlassToggle
                  value={liveHideNsfw}
                  onValueChange={v => {
                    setLiveHideNsfw(v);
                    settingsStorage.setLiveTvHideNsfw(v);
                  }}
                />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><RefreshCw size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Auto-Switch Offline Channels</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Jump to next working stream if channel drops</Text>
                </View>
                <GlassToggle
                  value={liveAutoFallback}
                  onValueChange={v => {
                    setLiveAutoFallback(v);
                    settingsStorage.setLiveTvAutoFallback(v);
                  }}
                />
              </View>
            </GlassSurface>

            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>
              Custom M3U / M3U8 Playlists
            </Text>
            <GlassSurface radius={26} style={{padding: 16, gap: 10, marginBottom: 16}}>
              <TextInput
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
                placeholder="Playlist Name (e.g. Sports HD)"
                placeholderTextColor={theme.muted}
                style={{
                  height: 44,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 15,
                }}
              />
              <TextInput
                value={newPlaylistUrl}
                onChangeText={setNewPlaylistUrl}
                autoCapitalize="none"
                placeholder="https://example.com/playlist.m3u8"
                placeholderTextColor={theme.muted}
                style={{
                  height: 44,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  backgroundColor: theme.glass,
                  borderWidth: 1,
                  borderColor: theme.border,
                  color: theme.text,
                  fontSize: 15,
                }}
              />
              <AmberButton
                label="Add Custom Playlist"
                onPress={() => {
                  const url = newPlaylistUrl.trim();
                  const name = newPlaylistName.trim() || 'Custom IPTV';
                  if (!/^https?:\/\//i.test(url)) {
                    showToast('Enter a valid http(s) M3U URL');
                    return;
                  }
                  const next = [
                    ...livePlaylists,
                    {id: `pl-${Date.now()}`, name, url, enabled: true},
                  ];
                  setLivePlaylists(next);
                  settingsStorage.setLiveTvCustomPlaylists(next);
                  setNewPlaylistName('');
                  setNewPlaylistUrl('');
                  clearLiveTvCache();
                  showToast('Playlist added');
                }}
              />
              {livePlaylists.map(pl => (
                <View
                  key={pl.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 8,
                    borderTopWidth: 1,
                    borderColor: theme.border,
                  }}>
                  <View style={{flex: 1, paddingRight: 10}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontSize: 14, fontWeight: '700'}}>
                      {pl.name}
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 11.5}}>
                      {pl.url}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      const next = livePlaylists.filter(x => x.id !== pl.id);
                      setLivePlaylists(next);
                      settingsStorage.setLiveTvCustomPlaylists(next);
                      clearLiveTvCache();
                      showToast('Playlist removed');
                    }}>
                    <Trash2 size={17} color="#EF4444" />
                  </Pressable>
                </View>
              ))}
            </GlassSurface>

            <GlassSurface radius={26} style={{overflow: 'hidden', marginBottom: 16}}>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => {
                  clearLiveTvCache();
                  showToast('Live TV playlist cache cleared');
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Trash2 size={18} color={theme.amberEnd} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Clear Live TV Cache</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Force fresh fetch from iptv-org on next open</Text>
                </View>
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'preferences' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('preferences'), t('preferencesSub'))}
            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              {[
                {label: t('hapticFeedback'), sub: t('hapticFeedbackSub'), Icon: Smartphone, val: haptic, set: (v: boolean) => { setHaptic(v); settingsStorage.setHapticEnabled(v); }},
                {label: t('holdToPreview'), sub: t('holdToPreviewSub'), Icon: Play, val: holdPrev, set: (v: boolean) => { setHoldPrev(v); settingsStorage.setHoldPreviewEnabled(v); }},
                {label: t('onlyWhileHolding'), sub: t('onlyWhileHoldingSub'), Icon: Play, val: holdOnlyWhile, set: (v: boolean) => { setHoldOnlyWhile(v); settingsStorage.setHoldOnlyWhileHolding(v); }},
                {label: t('hideAdultProviders'), sub: t('hideAdultProvidersSub'), Icon: EyeOff, val: hideAdult, set: (v: boolean) => { setHideAdult(v); settingsStorage.setHideAdultProviders(v); useProviderStore.getState().refresh(); }},
                {label: t('autoUpdateProviders'), sub: t('autoUpdateProvidersSub'), Icon: RefreshCw, val: autoUpd, set: (v: boolean) => { setAutoUpd(v); settingsStorage.setAutoUpdateProviders(v); }},
                {label: t('skipWebView'), sub: t('skipWebViewSub'), Icon: Globe, val: skipWebview, set: (v: boolean) => { setSkipWebview(v); settingsStorage.setSkipWebView(v); }},
                {label: t('externalDownloader'), sub: t('externalDownloaderSub'), Icon: Download, val: extDownloader, set: (v: boolean) => { setExtDownloader(v); settingsStorage.setExternalDownloader(v); }},
                {label: 'Usage analytics', sub: 'Anonymous crash, playback & download metrics', Icon: Database, val: analyticsEnabled, set: (v: boolean) => { setAnalyticsEnabled(v); settingsStorage.setAnalyticsEnabled(v); }},
              ].map((item, idx) => (
                <React.Fragment key={item.label}>
                  {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} /> : null}
                  <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                    <View style={iconBoxStyle}><item.Icon size={18} color={theme.text} /></View>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{item.label}</Text>
                      <Text style={{color: theme.muted, fontSize: 12}}>{item.sub}</Text>
                    </View>
                    <GlassToggle value={item.val} onValueChange={item.set} />
                  </View>
                </React.Fragment>
              ))}
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setPicker('follow')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><RefreshCw size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('followIntervalSetting')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{labelOf(FOLLOW_INTERVAL_OPTIONS, followInterval)}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setShowDpiArgsModal(true)} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Shield size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('antiDpiArgs')}</Text>
                  <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>{dpiArgsInput}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setShowExcludedSheet(true)} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><SlidersHorizontal size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('excludedQualities')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{excluded.length ? excluded.join(', ') : '—'}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => setShowTmdbModal(true)} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Database size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('customTmdbKey')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{tmdbInput ? 'Configured' : 'TMDB'}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'language' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('languageSettings'), t('languagesAvailable'))}
            <GlassSurface radius={26} style={{overflow: 'hidden', marginBottom: 18}}>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setShowLangPicker(true)}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Globe size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                    {t('appLanguage')}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {activeLangMeta.nativeName} · {activeLangMeta.name}
                    {translatingUi ? ` (${t('translating')})` : ''}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Sparkles size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                    {t('autoTranslateContent')}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {t('autoTranslateContentSub')}
                  </Text>
                </View>
                <GlassToggle
                  value={autoTranslateContent}
                  onValueChange={v => {
                    setAutoTranslateContent(v);
                  }}
                />
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Subtitles size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                    {t('autoTranslateTitles')}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {t('autoTranslateTitlesSub')}
                  </Text>
                </View>
                <GlassToggle
                  value={autoTranslateTitles}
                  onValueChange={v => {
                    setAutoTranslateTitles(v);
                  }}
                />
              </View>
            </GlassSurface>
          </Animated.View>
        ) : subPage === 'followed' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('followedShows'), t('followedShowsSub'))}
            <GlassSurface radius={26} style={{padding: 16, gap: 14, marginBottom: 18}}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <View>
                  <Text style={{color: theme.text, fontSize: 16, fontWeight: '800'}}>
                    {followed.length} · {t('series')}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5}}>
                    {unseenFollowCount > 0 ? `${unseenFollowCount} ${t('followedShows')}` : t('followedShowsSub')}
                  </Text>
                </View>
                <AmberButton
                  label={checkingFollow ? t('checking') : t('checkNow')}
                  onPress={async () => {
                    if (checkingFollow) return;
                    setCheckingFollow(true);
                    try {
                      const res = await checkFollowedShowsForUpdates(true);
                      showToast(`${res.newEpisodes} / ${res.checked}`);
                    } finally {
                      setCheckingFollow(false);
                    }
                  }}
                />
              </View>
              <View style={{height: 1, backgroundColor: theme.border}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setPicker('follow')}
                style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>{t('checkFrequency')}</Text>
                <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '700'}}>
                  {labelOf(FOLLOW_INTERVAL_OPTIONS, followInterval)} ▾
                </Text>
              </AnimatedPressable>
            </GlassSurface>

            {followed.length === 0 ? (
              <GlassSurface radius={24} style={{padding: 24, alignItems: 'center', gap: 6}}>
                <Bell size={26} color={theme.muted} />
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700', marginTop: 4}}>
                  {t('noFollowedShows')}
                </Text>
                <Text style={{color: theme.muted, fontSize: 12.5, textAlign: 'center'}}>
                  {t('noFollowedShowsSub')}
                </Text>
              </GlassSurface>
            ) : (
              <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                {followed.map((item, idx) => (
                  <React.Fragment key={item.link}>
                    {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 76}} /> : null}
                    <Pressable
                      onPress={() => {
                        if (item.hasNewEpisode) clearFollowedBadge(item.link);
                      }}
                      style={{flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12}}>
                      {item.poster ? (
                        <Image source={{uri: item.poster}} style={{width: 48, height: 68, borderRadius: 12}} />
                      ) : (
                        <View style={{width: 48, height: 68, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                          <Bell size={18} color={theme.muted} />
                        </View>
                      )}
                      <View style={{flex: 1, gap: 4}}>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                          <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '800', flexShrink: 1}}>
                            {item.title}
                          </Text>
                          {item.hasNewEpisode ? (
                            <View style={{paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: theme.amberEnd}}>
                              <Text style={{color: '#111', fontSize: 10, fontWeight: '800'}}>NEW</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={{color: theme.muted, fontSize: 12}}>
                          {item.knownEpisodeCount} {t('episodes')}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          toggleFollow(item);
                          showToast(item.title);
                        }}
                        style={{paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: theme.glassStrong}}>
                        <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>{t('removeBtn')}</Text>
                      </Pressable>
                    </Pressable>
                  </React.Fragment>
                ))}
              </GlassSurface>
            )}
          </Animated.View>
        ) : subPage === 'providers_toggle' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('toggleProviders'), `${enabledProvidersCount} / ${installed.length} ${t('activeLower')}`)}
            <GlassSurface radius={26} style={{padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18}}>
              <View style={{flex: 1, paddingRight: 10}}>
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '800'}}>{t('quickProviderToggles')}</Text>
                <Text style={{color: theme.muted, fontSize: 12}}>{t('toggleProvidersSub')}</Text>
              </View>
              <Pressable
                onPress={() => {
                  enableAll();
                  showToast(t('enableAll'));
                }}
                style={{paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: theme.navActiveBg}}>
                <Text style={{color: theme.navActiveText, fontSize: 12.5, fontWeight: '800'}}>{t('enableAll')}</Text>
              </Pressable>
            </GlassSurface>

            {installed.length === 0 ? (
              <GlassSurface radius={24} style={{padding: 24, alignItems: 'center', gap: 6}}>
                <Layers size={26} color={theme.muted} />
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700', marginTop: 4}}>{t('noProvidersInstalled')}</Text>
                <Text style={{color: theme.muted, fontSize: 12.5, textAlign: 'center'}}>{t('providerManagerSub')}</Text>
              </GlassSurface>
            ) : (
              <GlassSurface radius={26} style={{overflow: 'hidden'}}>
                {installed.map((p, idx) => {
                  const isEnabled = !disabledValues.includes(p.value);
                  return (
                    <React.Fragment key={p.value}>
                      {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} /> : null}
                      <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12}}>
                        {p.icon ? (
                          <Image source={{uri: p.icon}} style={{width: 38, height: 38, borderRadius: 12}} />
                        ) : (
                          <View style={iconBoxStyle}>
                            <Text style={{color: theme.text, fontWeight: '800'}}>{p.display_name[0]}</Text>
                          </View>
                        )}
                        <View style={{flex: 1}}>
                          <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{p.display_name}</Text>
                          <Text style={{color: theme.muted, fontSize: 12}}>
                            {p.type || 'global'}{p.version ? ` · v${p.version}` : ''}
                          </Text>
                        </View>
                        <GlassToggle
                          value={isEnabled}
                          onValueChange={() => toggleDisabled(p.value)}
                        />
                      </View>
                    </React.Fragment>
                  );
                })}
              </GlassSurface>
            )}
          </Animated.View>
        ) : subPage === 'data' ? (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader(t('dataManagement'), t('dataManagementSub'))}

            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>
              {t('desktopSyncCode')}
            </Text>
            <GlassSurface radius={26} style={{padding: 16, gap: 12, marginBottom: 20}}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>{t('pairingSyncCode')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    Embedded in exported backup JSON files for cross-device library restore
                  </Text>
                </View>
              </View>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <View style={{flex: 1, height: 46, borderRadius: 16, backgroundColor: theme.glassStrong, borderWidth: 1, borderColor: theme.border, justifyContent: 'center', paddingHorizontal: 14}}>
                  <Text style={{color: theme.text, fontSize: 16, fontWeight: '800', fontFamily: 'monospace', letterSpacing: 1.2}}>
                    {syncCode}
                  </Text>
                </View>
                <AnimatedPressable
                  scaleTo={0.94}
                  onPress={async () => {
                    await Share.share({
                      title: 'Lumeo Sync Code',
                      message: `Lumeo Desktop Sync Code: ${syncCode}`,
                    });
                  }}
                  style={{width: 46, height: 46, borderRadius: 16, backgroundColor: theme.navActiveBg, alignItems: 'center', justifyContent: 'center'}}>
                  <Share2 size={18} color={theme.navActiveText} />
                </AnimatedPressable>
                <AnimatedPressable
                  scaleTo={0.94}
                  accessibilityLabel="Regenerate sync code"
                  onPress={() => {
                    const next = settingsStorage.regenerateDesktopSyncCode();
                    setSyncCode(next);
                    showToast(`New code: ${next}`);
                  }}
                  style={{width: 46, height: 46, borderRadius: 16, backgroundColor: theme.glassStrong, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center'}}>
                  <RefreshCw size={17} color={theme.text} />
                </AnimatedPressable>
              </View>
            </GlassSurface>

            <GlassSurface radius={26} style={{overflow: 'hidden'}}>
              <AnimatedPressable scaleTo={0.98} onPress={() => { cacheStorage.clearAll(); showToast(t('clearCache')); }} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Database size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('clearCache')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('clearCacheSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={async () => {
                  try {
                    await CookieManager.clearAll(true);
                    showToast(t('clearCookies'));
                  } catch {
                    showToast(t('clearCookies'));
                  }
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Globe size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('clearCookies')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('clearCookiesSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={async () => {
                  try {
                    const lib = useLibraryStore.getState();
                    const payload = JSON.stringify(
                      {
                        exportedAt: new Date().toISOString(),
                        app: 'Lumeo',
                        version: '1.0.0',
                        syncCode,
                        saved: lib.saved,
                        collections: lib.collections,
                        history: lib.history,
                        followed: lib.followed,
                        watchedLinks: lib.watchedLinks,
                        prefs: {
                          audio: settingsStorage.getPreferredAudioLang(),
                          sub: settingsStorage.getPreferredSubLang(),
                          fit: settingsStorage.getDefaultFitMode(),
                          seek: settingsStorage.getSeekInterval(),
                          speed: settingsStorage.getPlaybackSpeed(),
                          buffer: settingsStorage.getBufferPreset(),
                          subStyle: settingsStorage.getSubtitleStyle(),
                        },
                      },
                      null,
                      2,
                    );
                    await Share.share({title: 'Lumeo Backup', message: payload});
                  } catch {
                    showToast(t('exportBackup'));
                  }
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><ExternalLink size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('exportBackup')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('exportBackupSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={async () => {
                  try {
                    const picked = await DocumentPicker.getDocumentAsync({
                      type: 'application/json',
                      copyToCacheDirectory: true,
                    });
                    const uri = !picked.canceled ? picked.assets?.[0]?.uri : undefined;
                    if (!uri) return;
                    const text = await FileSystem.readAsStringAsync(uri);
                    const parsed = JSON.parse(text);
                    restoreBackup(parsed);
                    if (parsed?.prefs?.audio) {
                      settingsStorage.setPreferredAudioLang(parsed.prefs.audio);
                      setAudioLang(parsed.prefs.audio);
                    }
                    if (parsed?.prefs?.sub) {
                      settingsStorage.setPreferredSubLang(parsed.prefs.sub);
                      setSubLang(parsed.prefs.sub);
                    }
                    if (parsed?.prefs?.fit) {
                      settingsStorage.setDefaultFitMode(parsed.prefs.fit);
                      setDefaultFit(parsed.prefs.fit);
                    }
                    if (typeof parsed?.prefs?.seek === 'number') {
                      settingsStorage.setSeekInterval(parsed.prefs.seek);
                      setSeekInt(parsed.prefs.seek);
                    }
                    if (typeof parsed?.prefs?.speed === 'number') {
                      settingsStorage.setPlaybackSpeed(parsed.prefs.speed);
                      setPlaybackSpeed(parsed.prefs.speed);
                    }
                    if (parsed?.prefs?.buffer) {
                      settingsStorage.setBufferPreset(parsed.prefs.buffer);
                      setBufferPreset(parsed.prefs.buffer);
                    }
                    if (parsed?.prefs?.subStyle) {
                      settingsStorage.setSubtitleStyle(parsed.prefs.subStyle);
                      setSubStyle(settingsStorage.getSubtitleStyle());
                    }
                    showToast(t('importBackup'));
                  } catch {
                    showToast(t('importBackup'));
                  }
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Download size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('importBackup')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('importBackupSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={async () => {
                  const watched = useLibraryStore.getState().watchedLinks;
                  let removed = 0;
                  for (const item of useDownloadStore.getState().items) {
                    if (watched[item.link]) {
                      await useDownloadStore.getState().removeItem(item.id);
                      removed += 1;
                    }
                  }
                  showToast(`${t('cleanWatchedDownloads')} (${removed})`);
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Trash2 size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('cleanWatchedDownloads')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('cleanWatchedDownloadsSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => { clearHistory(); showToast(t('clearWatchProgress')); }} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><RefreshCw size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>{t('clearWatchProgress')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('clearWatchProgressSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => { appStorage.clearAll(); cacheStorage.clearAll(); showToast(t('eraseAllData')); }} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Trash2 size={18} color={theme.danger} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.danger, fontSize: 15.5, fontWeight: '700'}}>{t('eraseAllData')}</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>{t('eraseAllDataSub')}</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.duration(240)}>
            {renderHeader('About & updates', 'Developer info, support & app updates')}

            {/* Developer Info Card (from tempomailusa.com & GitHub) */}
            <GlassSurface radius={26} style={{padding: 18, marginBottom: 18, gap: 12}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 14}}>
                <Image
                  source={{uri: 'https://avatars.githubusercontent.com/u/251101167?v=4'}}
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1.5,
                    borderColor: theme.amberEnd,
                  }}
                />
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3}}>
                    Mo Waseem
                  </Text>
                  <Text style={{color: theme.amberEnd, fontSize: 12.5, fontWeight: '700', marginTop: 1}}>
                    Creator of Lumeo & TempoMailUSA
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                    github.com/Tempomailusa
                  </Text>
                </View>
              </View>
              <Text style={{color: theme.muted, fontSize: 13, lineHeight: 19}}>
                Independent software developer building Lumeo Mobile and TempoMailUSA (tempomailusa.com — 468+ disposable domains & 230+ developer and privacy tools).
              </Text>
              <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                <AnimatedPressable
                  scaleTo={0.95}
                  onPress={() => void Linking.openURL('https://tempomailusa.com')}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 14,
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                  <Globe size={14} color={theme.text} />
                  <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>tempomailusa.com</Text>
                </AnimatedPressable>
                <AnimatedPressable
                  scaleTo={0.95}
                  onPress={() => void Linking.openURL('mailto:support@tempomailusa.com')}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 14,
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                  <Mail size={14} color={theme.text} />
                  <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>support@tempomailusa.com</Text>
                </AnimatedPressable>
              </View>
            </GlassSurface>

            {/* Support & Donate (Hidden in Google Play Store builds for Payments Policy compliance) */}
            {!IS_PLAY_STORE_BUILD ? (
              <>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>
              Support & Donate
            </Text>
            <GlassSurface radius={26} style={{padding: 16, marginBottom: 18, gap: 10}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2}}>
                <View style={{width: 34, height: 34, borderRadius: 17, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center'}}>
                  <Heart size={17} color={theme.amberEnd} fill={theme.amberEnd} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '800'}}>Support Development</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    Keep Lumeo free and ad-free
                  </Text>
                </View>
              </View>

              <AnimatedPressable
                scaleTo={0.97}
                onPress={async () => {
                  const upiUri =
                    'upi://pay?pa=mowaseem8085-1@okaxis&pn=Mo%20Waseem&tn=Support%20Lumeo&cu=INR';
                  try {
                    await Linking.openURL(upiUri);
                  } catch {
                    showToast('No UPI app found on this device');
                  }
                }}
                style={{
                  minHeight: 54,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 24,
                  backgroundColor: theme.amberEnd,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
                  <CreditCard size={18} color={theme.amberInk} />
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.amberInk, fontSize: 14.5, fontWeight: '800'}}>
                      Open with UPI app
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.amberInk, opacity: 0.78, fontSize: 11.5, fontWeight: '700'}}>
                      mowaseem8085-1@okaxis
                    </Text>
                  </View>
                </View>
                <Pressable
                  hitSlop={8}
                  onPress={async e => {
                    e.stopPropagation();
                    await Share.share({
                      title: 'Lumeo UPI ID',
                      message: 'mowaseem8085-1@okaxis',
                    }).catch(() => {});
                  }}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor: 'rgba(0,0,0,0.14)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Copy size={14} color={theme.amberInk} />
                </Pressable>
              </AnimatedPressable>

              <AnimatedPressable
                scaleTo={0.97}
                onPress={() => void Linking.openURL('https://tempomailusa.com/pay')}
                style={{
                  height: 46,
                  borderRadius: 23,
                  backgroundColor: theme.glassStrong,
                  borderWidth: 1,
                  borderColor: theme.border,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}>
                <Globe size={16} color={theme.text} />
                <Text style={{color: theme.text, fontSize: 14, fontWeight: '800'}}>
                  Pay on website
                </Text>
              </AnimatedPressable>
            </GlassSurface>
              </>
            ) : null}

            {/* Star on GitHub Card (Vega GitHubStarButton inspired) */}
            <GlassSurface radius={26} style={{overflow: 'hidden', marginBottom: 18, borderColor: `${theme.amberEnd}55`, borderWidth: 1}}>
              <AnimatedPressable
                scaleTo={0.97}
                onPress={() => void Linking.openURL('https://github.com/Tempomailusa/lumeo-mobile')}
                style={{flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14}}>
                <View style={{width: 44, height: 44, borderRadius: 22, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center'}}>
                  <Star size={21} color={theme.amberEnd} fill={theme.amberEnd} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 16, fontWeight: '800'}}>Star Lumeo on GitHub</Text>
                  <Text style={{color: theme.muted, fontSize: 12.5}}>github.com/Tempomailusa/lumeo-mobile</Text>
                </View>
                <ExternalLink size={18} color={theme.amberEnd} />
              </AnimatedPressable>
            </GlassSurface>

            {/* App & Updates (Vega About.tsx parity) */}
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8, marginLeft: 4}}>
              App & Updates
            </Text>
            <GlassSurface radius={26} style={{overflow: 'hidden', marginBottom: 18}}>
              <View style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Info size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Version</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Lumeo v{APP_VERSION} · Apache 2.0 Core</Text>
                </View>
              </View>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable
                scaleTo={0.98}
                onPress={async () => {
                  if (checkingUpdate) return;
                  const result = await checkForUpdates({manual: true});
                  if (result === 'update') {
                    const latest = useAppUpdateStore.getState().updateInfo;
                    showToast(`Update available: ${latest?.tagName || 'New version'}`);
                    await startUpdateFlow();
                  } else if (result === 'up_to_date') {
                    showToast(`Lumeo is up to date (v${APP_VERSION})`);
                  } else {
                    showToast('Could not check updates right now');
                  }
                }}
                style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><RefreshCw size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Check for updates</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    {updateInfo
                      ? `Update ready: ${updateInfo.tagName} (Tap to install)`
                      : latestReleaseTag
                        ? `Latest: ${latestReleaseTag}`
                        : 'Compare this build with latest release'}
                  </Text>
                </View>
                {checkingUpdate ? (
                  <ActivityIndicator size="small" color={theme.amberEnd} />
                ) : (
                  <ChevronRight size={18} color={theme.muted} />
                )}
              </AnimatedPressable>
              <View style={{height: 1, backgroundColor: theme.border, marginLeft: 66}} />
              <AnimatedPressable scaleTo={0.98} onPress={() => void Linking.openURL('https://github.com/Tempomailusa/lumeo-providers')} style={{flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14}}>
                <View style={iconBoxStyle}><Layers size={18} color={theme.text} /></View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>Official Providers Registry</Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>Shortcut keyword: "lumeo"</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </AnimatedPressable>
            </GlassSurface>
          </Animated.View>
        )}
      </ScrollView>

      {/* Frosted Glass Radio Picker Modals (mounted only when active so Settings mounts instantaneously) */}
      {picker === 'audio' ? (
        <RadioPickerSheet
          visible
          title={t('prefAudioLang')}
          options={AUDIO_OPTIONS}
          selectedValue={audioLang}
          onSelect={v => {
            setAudioLang(String(v));
            settingsStorage.setPreferredAudioLang(String(v));
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'sub' ? (
        <RadioPickerSheet
          visible
          title={t('prefSubLang')}
          options={SUB_OPTIONS}
          selectedValue={subLang}
          onSelect={v => {
            setSubLang(String(v));
            settingsStorage.setPreferredSubLang(String(v));
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'doh' ? (
        <RadioPickerSheet
          visible
          title={t('dnsOverHttps')}
          options={DOH_OPTIONS}
          selectedValue={doh}
          onSelect={v => {
            setDoh(v as DohPreset);
            void setDohPreset(v as DohPreset);
            showToast(`DNS: ${DOH_PRESETS[v as DohPreset].label}`);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'fit' ? (
        <RadioPickerSheet
          visible
          title={t('defaultVideoFit')}
          options={FIT_OPTIONS}
          selectedValue={defaultFit}
          onSelect={v => {
            setDefaultFit(v as 'contain' | 'cover' | 'stretch');
            settingsStorage.setDefaultFitMode(v as 'contain' | 'cover' | 'stretch');
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'speed' ? (
        <RadioPickerSheet
          visible
          title={t('defaultPlaybackSpeed')}
          options={SPEED_OPTIONS}
          selectedValue={playbackSpeed}
          onSelect={v => {
            const val = Number(v);
            setPlaybackSpeed(val);
            settingsStorage.setPlaybackSpeed(val);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'follow' ? (
        <RadioPickerSheet
          visible
          title={t('followIntervalSetting')}
          options={FOLLOW_INTERVAL_OPTIONS}
          selectedValue={followInterval}
          onSelect={v => {
            const val = v as 'manual' | '6h' | '12h' | '24h';
            setFollowInterval(val);
            settingsStorage.setFollowedCheckInterval(val);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'seek' ? (
        <RadioPickerSheet
          visible
          title={t('seekInterval')}
          options={SEEK_OPTIONS}
          selectedValue={seekInt}
          onSelect={v => {
            setSeekInt(Number(v));
            settingsStorage.setSeekInterval(Number(v));
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'edge' ? (
        <RadioPickerSheet
          visible
          title={t('edgeEffect')}
          options={[
            {label: 'Outline', value: 'Outline'},
            {label: 'Shadow', value: 'Shadow'},
            {label: 'Raised', value: 'Raised'},
            {label: 'None', value: 'None'},
          ]}
          selectedValue={subStyle.edgeType}
          onSelect={v => {
            const next = {...subStyle, edgeType: v as SubtitleStyleConfig['edgeType']};
            setSubStyle(next);
            settingsStorage.setSubtitleStyle(next);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'buffer' ? (
        <RadioPickerSheet
          visible
          title={t('bufferPreset')}
          options={BUFFER_OPTIONS}
          selectedValue={bufferPreset}
          onSelect={v => {
            const val = v as BufferPreset;
            setBufferPreset(val);
            settingsStorage.setBufferPreset(val);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'live_country' ? (
        <RadioPickerSheet
          visible
          title="Default Live TV Region"
          options={LIVE_TV_COUNTRIES}
          selectedValue={liveCountry}
          onSelect={v => {
            const val = String(v);
            setLiveCountry(val);
            settingsStorage.setLiveTvCountry(val);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'live_category' ? (
        <RadioPickerSheet
          visible
          title="Default Live TV Category"
          options={LIVE_TV_CATEGORIES}
          selectedValue={liveCategory}
          onSelect={v => {
            const val = String(v);
            setLiveCategory(val);
            settingsStorage.setLiveTvCategory(val);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {picker === 'subfont' ? (
        <RadioPickerSheet
          visible
          title={t('fontFamily')}
          options={SUB_FONT_OPTIONS}
          selectedValue={(subStyle.fontFamily || 'default') as SubFontFamily}
          onSelect={v => {
            const next = {...subStyle, fontFamily: v as SubFontFamily};
            setSubStyle(next);
            settingsStorage.setSubtitleStyle(next);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}

      {/* 35-Language Searchable Selector Sheet */}
      {showLangPicker ? (
        <GlassSheet
          visible
          onClose={() => setShowLangPicker(false)}
          title={t('appLanguage')}
          subtitle={`${SUPPORTED_LANGUAGES.length} ${t('languagesAvailable')}`}>
          <GlassSurface
            radius={18}
            style={{
              height: 44,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginBottom: 12,
            }}>
            <Search size={16} color={theme.muted} />
            <TextInput
              value={langSearch}
              onChangeText={setLangSearch}
              placeholder={t('searchLanguagePlaceholder')}
              placeholderTextColor={theme.muted}
              style={{flex: 1, color: theme.text, fontSize: 15, fontWeight: '600'}}
            />
            {langSearch ? (
              <Pressable onPress={() => setLangSearch('')}>
                <X size={16} color={theme.muted} />
              </Pressable>
            ) : null}
          </GlassSurface>
          <ScrollView style={{maxHeight: 380}} showsVerticalScrollIndicator={false}>
            <GlassSurface radius={22} style={{overflow: 'hidden'}}>
              {SUPPORTED_LANGUAGES.filter(l => {
                const ql = langSearch.trim().toLowerCase();
                return (
                  !ql ||
                  l.name.toLowerCase().includes(ql) ||
                  l.nativeName.toLowerCase().includes(ql) ||
                  l.code.toLowerCase().includes(ql)
                );
              }).map((item, idx) => {
                const selected = item.code === lang;
                return (
                  <React.Fragment key={item.code}>
                    {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 50}} /> : null}
                    <AnimatedPressable
                      scaleTo={0.98}
                      onPress={() => {
                        setLang(item.code);
                        setShowLangPicker(false);
                        showToast(`Language: ${item.nativeName} (${item.name})`);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 16,
                        paddingVertical: 13,
                        gap: 14,
                      }}>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          borderWidth: selected ? 6 : 2,
                          borderColor: selected ? theme.amberEnd : theme.muted,
                        }}
                      />
                      <View style={{flex: 1}}>
                        <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                          {item.nativeName}
                        </Text>
                        <Text style={{color: theme.muted, fontSize: 12}}>
                          {item.name} · {item.code.toUpperCase()}
                        </Text>
                      </View>
                    </AnimatedPressable>
                  </React.Fragment>
                );
              })}
            </GlassSurface>
          </ScrollView>
        </GlassSheet>
      ) : null}

      {/* Excluded Qualities Sheet */}
      {showExcludedSheet ? (
        <GlassSheet visible onClose={() => setShowExcludedSheet(false)} title="Excluded Qualities" subtitle="Hide servers matching these resolutions">
          <GlassSurface radius={22} style={{overflow: 'hidden'}}>
            {['360p', '480p', '720p', '1080p', '2160p'].map((qVal, idx) => {
              const on = excluded.includes(qVal);
              return (
                <React.Fragment key={qVal}>
                  {idx > 0 ? <View style={{height: 1, backgroundColor: theme.border, marginLeft: 16}} /> : null}
                  <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14}}>
                    <Text style={{color: theme.text, fontWeight: '700', fontSize: 15}}>{qVal}</Text>
                    <GlassToggle
                      value={on}
                      onValueChange={checked => {
                        const next = checked ? [...excluded, qVal] : excluded.filter(x => x !== qVal);
                        setExcluded(next);
                        settingsStorage.setExcludedQualities(next);
                      }}
                    />
                  </View>
                </React.Fragment>
              );
            })}
          </GlassSurface>
        </GlassSheet>
      ) : null}

      {/* TMDB API Key Modal */}
      {showTmdbModal ? (
        <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => setShowTmdbModal(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{flex: 1}}>
            <Animated.View entering={FadeIn.duration(180)} style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 22}}>
              <Animated.View entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
                <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 14}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>TMDB API Key</Text>
                    <Pressable onPress={() => setShowTmdbModal(false)}>
                      <X size={20} color={theme.text} />
                    </Pressable>
                  </View>
                  <TextInput
                    value={tmdbInput}
                    onChangeText={setTmdbInput}
                    autoCapitalize="none"
                    placeholder="Enter TMDB v3 API key"
                    placeholderTextColor={theme.muted}
                    style={{
                      height: 48,
                      borderRadius: 16,
                      paddingHorizontal: 14,
                      backgroundColor: theme.glass,
                      borderWidth: 1,
                      borderColor: theme.border,
                      color: theme.text,
                      fontSize: 16,
                    }}
                  />
                  <AmberButton
                    label="Save"
                    onPress={() => {
                      settingsStorage.setTmdbApiKey(tmdbInput.trim());
                      setShowTmdbModal(false);
                      showToast('TMDB key updated');
                    }}
                  />
                </GlassSurface>
              </Animated.View>
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}

      {/* AntiDPI Custom Args Modal */}
      {showDpiArgsModal ? (
        <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => setShowDpiArgsModal(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{flex: 1}}>
            <Animated.View entering={FadeIn.duration(180)} style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 22}}>
              <Animated.View entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
                <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 14}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>AntiDPI Arguments</Text>
                    <Pressable onPress={() => setShowDpiArgsModal(false)}>
                      <X size={20} color={theme.text} />
                    </Pressable>
                  </View>
                  <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                    {BYEDPI_PRESETS.map(p => {
                      const active = (dpiArgsInput.trim() || DEFAULT_BYEDPI_ARGS) === p.args;
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => setDpiArgsInput(p.args)}
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 12,
                            backgroundColor: active ? theme.amberEnd : theme.glass,
                            borderWidth: 1,
                            borderColor: active ? 'transparent' : theme.border,
                          }}>
                          <Text style={{color: active ? theme.amberInk : theme.text, fontSize: 12, fontWeight: '700'}}>
                            {p.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={dpiArgsInput}
                    onChangeText={setDpiArgsInput}
                    autoCapitalize="none"
                    placeholder={DEFAULT_BYEDPI_ARGS}
                    placeholderTextColor={theme.muted}
                    style={{
                      height: 48,
                      borderRadius: 16,
                      paddingHorizontal: 14,
                      backgroundColor: theme.glass,
                      borderWidth: 1,
                      borderColor: theme.border,
                      color: theme.text,
                      fontSize: 16,
                    }}
                  />
                  <AmberButton
                    label="Apply Arguments"
                    onPress={async () => {
                      const val = dpiArgsInput.trim() || DEFAULT_BYEDPI_ARGS;
                      setDpiArgsInput(val);
                      settingsStorage.setByeDpiArgs(val);
                      setShowDpiArgsModal(false);
                      if (byedpi) {
                        try {
                          const res = await restartByeDpi(val);
                          if (res.running && res.port) {
                            setByeDpiStatusLabel(`Active · Port ${res.port}`);
                          }
                          showToast('ByeDPI restarted with updated arguments');
                        } catch (e: any) {
                          showToast(e?.message || 'Failed to restart ByeDPI');
                        }
                      } else {
                        showToast('AntiDPI arguments saved');
                      }
                    }}
                  />
                </GlassSurface>
              </Animated.View>
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>
      ) : null}

      {showGuideModal ? (() => {
        const {HowItWorksGuideCard} = require('../../design-system/components/HowItWorksGuideCard');
        return (
          <Modal
            visible
            transparent
            animationType="fade"
            onRequestClose={() => setShowGuideModal(false)}>
            <Pressable
              onPress={() => setShowGuideModal(false)}
              style={{
                flex: 1,
                backgroundColor: 'rgba(0,0,0,0.68)',
                justifyContent: 'center',
                padding: 18,
              }}>
              <Pressable onPress={e => e.stopPropagation()}>
                <GlassSurface radius={28} style={{padding: 18, gap: 12}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                    <Text style={{color: theme.text, fontSize: 18, fontWeight: '800'}}>
                      How Lumeo Works
                    </Text>
                    <Pressable onPress={() => setShowGuideModal(false)} hitSlop={8}>
                      <X size={20} color={theme.text} />
                    </Pressable>
                  </View>
                  <HowItWorksGuideCard />
                </GlassSurface>
              </Pressable>
            </Pressable>
          </Modal>
        );
      })() : null}
    </AmbientCanvas>
  );
};
