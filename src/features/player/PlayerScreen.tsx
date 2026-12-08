import React, {Component, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BackHandler,
  findNodeHandle,
  Image,
  Linking,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInRight,
  ZoomIn,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Video, {
  ResizeMode,
  SelectedTrackType,
  SelectedVideoTrackType,
  ViewType,
  type VideoRef,
} from 'react-native-video';
import * as DocumentPicker from 'expo-document-picker';
import * as NavigationBar from 'expo-navigation-bar';
import * as VideoThumbnails from 'expo-video-thumbnails';
import Orientation from 'react-native-orientation-locker';
import LinearGradient from 'react-native-linear-gradient';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import axios from 'axios';
import {
  ArrowLeft,
  Cast,
  Check,
  Headphones,
  ListVideo,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCw,
  Search,
  Server,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Subtitles,
  Unlock,
  X,
} from 'lucide-react-native';
import {LumeoStreamLoader} from '../../design-system/components/LumeoStreamLoader';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {appAnalytics} from '../../engine/analytics/appAnalytics';
import {castService} from '../../engine/cast/castService';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {translateSubtitleFileToVtt} from '../../engine/i18n/autoTranslator';
import {useI18nStore, useT} from '../../engine/i18n/i18nStore';
import {getLanguageMeta} from '../../engine/i18n/languages';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {
  decidePlaybackError,
  formatPlaybackErrorDetails,
  getReloadStartMs,
  isNetworkPlaybackError,
  markPlaybackLoaded,
  NO_PLAYBACK_RETRY,
  type PlaybackErrorDetails,
  type PlaybackRetryState,
} from '../../engine/player/playbackErrorRetry';
import {
  getTitlePlayerPrefs,
  saveTitlePlayerPrefs,
  useMiniPlayerStore,
  type VideoFitMode,
} from '../../engine/player/playbackPrefsStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {EpisodeLink, Stream} from '../../engine/providers/types';
import {recordTasteSignal} from '../../engine/recommendations/smartPicker';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {
  extractStreamLanguageOptions,
  formatAudioTrackLabel,
  matchesLanguagePref,
  QUICK_AUDIO_PREFS,
} from '../../engine/player/audioLanguages';
import {VegaGestures} from './components/VegaGestures';
import {VegaSeekControls} from './components/VegaSeekArc';
import {VegaSeekbar} from './components/VegaSeekbar';
import {
  VegaBottomControlBar,
  VegaErrorOverlay,
  VegaSourceColumns,
  type BottomBarItem,
} from './components/VegaPlayerOverlayUI';

const AnimatedVideo = Animated.createAnimatedComponent(Video);

interface PlayerScreenProps {
  infoLink: string;
  episodeLink: string;
  provider: string;
  title: string;
  episodeTitle?: string;
  poster?: string;
  type: string;
  isLive?: boolean;
  directStream?: Stream;
  allEpisodes?: EpisodeLink[];
  initialPosition?: number;
  onMinimize: () => void;
  onBack: () => void;
  onSwitchEpisode: (ep: EpisodeLink) => void;
}

class VideoErrorBoundary extends Component<
  {children: React.ReactNode; onFail: () => void},
  {failed: boolean}
> {
  state = {failed: false};
  static getDerivedStateFromError() {
    return {failed: true};
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

const withAlpha = (hex: string, opacity: number) => {
  let rgb = (hex || '#FFFFFF').replace('#', '');
  if (rgb.length === 3) {
    rgb = rgb
      .split('')
      .map(c => c + c)
      .join('');
  }
  if (rgb.length === 8) rgb = rgb.slice(2);
  if (!/^[0-9a-f]{6}$/i.test(rgb) || opacity >= 1) return `#${rgb.length === 6 ? rgb : 'FFFFFF'}`;
  const alpha = Math.round(Math.max(0.05, Math.min(1, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `#${alpha}${rgb}`;
};

const normalizeTextTrackMime = (raw?: string): string => {
  const clean = (raw || '').toLowerCase();
  if (clean.includes('vtt')) return 'text/vtt';
  if (clean.includes('ssa') || clean.includes('ass')) return 'text/x-ssa';
  if (clean.includes('ttml')) return 'application/ttml+xml';
  return 'application/x-subrip';
};

const isDirectMediaUri = (uri?: string): boolean =>
  Boolean(uri && /^(https?:\/\/|file:\/\/|content:\/\/|\/)/i.test(uri.trim()));

const sanitizeHeaders = (raw?: Record<string, any>): Record<string, string> | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.trim() && (typeof v === 'string' || typeof v === 'number')) {
      const s = String(v).trim();
      if (s) clean[k.trim()] = s;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
};

export const PlayerScreen: React.FC<PlayerScreenProps> = ({
  infoLink,
  episodeLink,
  provider,
  title,
  episodeTitle,
  poster,
  type,
  isLive = false,
  directStream,
  allEpisodes = [],
  initialPosition = 0,
  onMinimize,
  onBack,
  onSwitchEpisode,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const {width: winW, height: winH} = useWindowDimensions();

  const videoRef = useRef<VideoRef>(null);
  const videoHostRef = useRef<View>(null);
  const recordProgress = useLibraryStore(s => s.recordProgress);
  const setMiniPlayer = useMiniPlayerStore(s => s.setActive);

  const savedPrefs = useMemo(() => getTitlePlayerPrefs(infoLink), [infoLink]);
  const seekStep = settingsStorage.getSeekInterval();
  const [hideSeekButtons, setHideSeekButtons] = useState(() => settingsStorage.isHideSeekButtons());
  const [showRemaining, setShowRemaining] = useState(() => settingsStorage.isShowRemainingTime());
  const [prefAudioLang, setPrefAudioLang] = useState(() => settingsStorage.getPreferredAudioLang());
  const prefSubLang = settingsStorage.getPreferredSubLang();
  const [swipeEnabled, setSwipeEnabled] = useState(() => settingsStorage.isSwipeGesturesEnabled());
  const [hold2xEnabled, setHold2xEnabled] = useState(() => settingsStorage.isHold2xEnabled());
  const autoRotateEnabled = settingsStorage.isAutoRotatePlayer();
  const volumeBoostSetting = settingsStorage.isVolumeBoostEnabled();
  const [ambientGlow, setAmbientGlow] = useState(() => settingsStorage.isAmbientGlowEnabled());
  const hiddenControls = useMemo(() => settingsStorage.getHiddenPlayerControls(), []);
  const showCtrl = useCallback((id: string) => !hiddenControls.includes(id), [hiddenControls]);
  const notifControls = settingsStorage.isNotificationControlsEnabled();
  const [subStyle, setSubStyle] = useState(() => settingsStorage.getSubtitleStyle());

  const initialWarmStreams = useMemo(
    () =>
      provider && provider !== 'local'
        ? providerManager.getCachedStreams({providerValue: provider, link: episodeLink, type}) || []
        : [],
    [provider, episodeLink, type],
  );
  const [landscape, setLandscape] = useState(savedPrefs.orientation !== 'portrait');
  const [streams, setStreams] = useState<Stream[]>(() => initialWarmStreams);
  const [selectedSrv, setSelectedSrv] = useState(0);
  const [failedServers, setFailedServers] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(() => initialWarmStreams.length === 0);
  const [streamFetchError, setStreamFetchError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const [fitMode, setFitMode] = useState<VideoFitMode>(
    savedPrefs.fitMode || settingsStorage.getDefaultFitMode(),
  );
  const [speed, setSpeed] = useState(() => settingsStorage.getPlaybackSpeed());
  const [hold2xRate, setHold2xRate] = useState<number | null>(null);
  const [gestureVolumeBoost, setGestureVolumeBoost] = useState(1);
  const [position, setPosition] = useState(initialPosition);
  const [bufferedPos, setBufferedPos] = useState(0);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showUnlockBtn, setShowUnlockBtn] = useState(false);
  const [videoCrashFallback, setVideoCrashFallback] = useState(false);
  const [useTexture, setUseTexture] = useState(false);
  const [decoderMode, setDecoderMode] = useState<'hardware' | 'software'>('hardware');
  const [reloadStartMs, setReloadStartMs] = useState<number | undefined>(
    initialPosition > 2 ? Math.round(initialPosition * 1000) : undefined,
  );
  const [playbackError, setPlaybackError] = useState<PlaybackErrorDetails | null>(null);
  const [refreshingLinks, setRefreshingLinks] = useState(false);

  // Sheets & Drawers (matching Vega: bottom sheets for audio/subtitles/server/speed/sleep/more + right drawer for episodes)
  const [activeSheet, setActiveSheet] = useState<
    'audio' | 'subtitles' | 'server' | 'speed' | 'sleep' | 'more' | null
  >(null);
  const [showEpisodesDrawer, setShowEpisodesDrawer] = useState(false);
  const [episodeFilter, setEpisodeFilter] = useState('');
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepEndOfEpisode, setSleepEndOfEpisode] = useState(false);

  // Tracks & Subtitle search
  const [audioTracks, setAudioTracks] = useState<Array<{index: number; title?: string; language?: string}>>([]);
  const [videoTracks, setVideoTracks] = useState<
    Array<{index?: number; width?: number; height?: number; bitrate?: number}>
  >([]);
  const [selectedVideoIdx, setSelectedVideoIdx] = useState<number | 'auto'>('auto');
  const [subOffset, setSubOffset] = useState(savedPrefs.subtitleOffsetSec || 0);
  const [audioDelayMs, setAudioDelayMs] = useState(0);
  const [audioProfile, setAudioProfile] = useState<'standard' | 'dialogue' | 'night'>('standard');
  const [pictureMode, setPictureMode] = useState<'standard' | 'cinema' | 'vivid' | 'night_eye' | 'oled'>('standard');
  const [subQuery, setSubQuery] = useState(title);
  const [subResults, setSubResults] = useState<any[]>([]);
  const [extraSubUri, setExtraSubUri] = useState<string | null>(null);
  const [translatingSub, setTranslatingSub] = useState(false);
  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number | undefined>();
  const [selectedSubIdx, setSelectedSubIdx] = useState<number | undefined>();
  const [subDisabled, setSubDisabled] = useState(false);
  const appLang = useI18nStore(s => s.lang);
  const appLangMeta = getLanguageMeta(appLang);

  // Double-tap feedback synced to VegaSeekControls
  const [skipFeedbackLeft, setSkipFeedbackLeft] = useState(0);
  const [skipFeedbackRight, setSkipFeedbackRight] = useState(0);
  const skipFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Seekbar storyboard thumbnail preview cache
  const [storyboardUri, setStoryboardUri] = useState<string | undefined>();
  const thumbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbCacheRef = useRef<Record<number, string>>({});

  // Pinch-to-zoom SharedValues
  const zoomScale = useSharedValue(1);
  const zoomStartScale = useSharedValue(1);
  const zoomAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: Platform.OS === 'android' ? 1 : zoomScale.value}],
  }));
  const videoZoomProps = useAnimatedProps(() => ({
    videoZoom: zoomScale.value,
  }));

  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const positionRef = useRef(position);
  positionRef.current = position;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const resumePosRef = useRef(initialPosition);
  const failedServersRef = useRef<Set<number>>(new Set());
  const playbackRetryRef = useRef<PlaybackRetryState>(NO_PLAYBACK_RETRY);
  const linkRefreshStreamRef = useRef<string | null>(null);
  const refreshedLinksRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);
  const lastSavedSecRef = useRef<number>(-1);

  // Immersive landscape lifecycle
  useFocusEffect(
    useCallback(() => {
      try {
        navigation?.setOptions?.({
          orientation: autoRotateEnabled ? 'all' : landscape ? 'landscape' : 'portrait_up',
          statusBarHidden: true,
          navigationBarHidden: true,
        });
      } catch {}
      try {
        if (autoRotateEnabled) Orientation?.unlockAllOrientations?.();
        else if (landscape) Orientation?.lockToLandscape?.();
        else Orientation?.lockToPortrait?.();
      } catch {}
      try {
        StatusBar.setHidden(true, 'fade');
        NavigationBar?.setVisibilityAsync?.('hidden').catch(() => {});
      } catch {}

      return () => {
        try {
          Orientation?.lockToPortrait?.();
        } catch {}
        try {
          StatusBar.setHidden(false, 'fade');
          NavigationBar?.setVisibilityAsync?.('visible').catch(() => {});
        } catch {}
      };
    }, [landscape, autoRotateEnabled, navigation]),
  );

  // Hardware back
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showEpisodesDrawer) {
        setShowEpisodesDrawer(false);
        return true;
      }
      if (activeSheet) {
        setActiveSheet(null);
        return true;
      }
      if (locked) {
        setLocked(false);
        return true;
      }
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [showEpisodesDrawer, activeSheet, locked, onBack]);

  const loadStreamsFromSource = useCallback(
    async (isManualRefresh = false): Promise<boolean> => {
      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;
      let timedOut = false;
      const timeoutTimer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 45_000);

      if (isManualRefresh) setRefreshingLinks(true);
      else {
        const hasWarm =
          provider !== 'local' &&
          Boolean(
            providerManager.getCachedStreams({providerValue: provider, link: episodeLink, type})
              ?.length,
          );
        setLoading(!hasWarm);
        setStreamFetchError(null);
        setPlaybackError(null);
        setVideoCrashFallback(false);
        setSelectedSrv(0);
        failedServersRef.current = new Set();
        setFailedServers(new Set());
        playbackRetryRef.current = NO_PLAYBACK_RETRY;
        linkRefreshStreamRef.current = null;
        refreshedLinksRef.current = false;
      }

      try {
        if (directStream?.link || provider === 'livetv') {
          const liveItem: Stream = directStream?.link
            ? directStream
            : {
                server: `${title} · LIVE`,
                link: episodeLink,
                type: /\.mpd(\?|$)/i.test(episodeLink) ? 'mpd' : 'm3u8',
                quality: 'Live',
              };
          setStreams([liveItem]);
          return true;
        }
        if (
          provider === 'local' ||
          episodeLink.startsWith('file://') ||
          episodeLink.startsWith('content://')
        ) {
          const ext = /\.m3u8(\?|$)/i.test(episodeLink)
            ? 'm3u8'
            : /\.mpd(\?|$)/i.test(episodeLink)
              ? 'mpd'
              : 'mp4';
          setStreams([{server: 'Local Device File', link: episodeLink, type: ext, quality: 'Local'}]);
          return true;
        }

        let localMatchStream: Stream | null = null;
        const offlineTask = useDownloadStore
          .getState()
          .items.find(
            tItem =>
              tItem.status === 'completed' &&
              tItem.filePath &&
              (tItem.link === episodeLink ||
                (type !== 'series' &&
                  tItem.kind !== 'series' &&
                  tItem.title.toLowerCase() === title.toLowerCase())),
          );
        if (offlineTask?.filePath) {
          const localUri =
            offlineTask.filePath.startsWith('file://') || offlineTask.filePath.startsWith('content://')
              ? offlineTask.filePath
              : `file://${offlineTask.filePath}`;
          localMatchStream = {
            server: 'Downloaded Copy (Offline)',
            link: localUri,
            type: offlineTask.streamType || 'mp4',
            quality: offlineTask.quality || 'Offline',
          };
        }

        let list: Stream[];
        if (localMatchStream && settingsStorage.isAskLocalFileFirst() && !isManualRefresh) {
          list = [localMatchStream];
        } else {
          try {
            const remote = await providerManager.getStreams({
              providerValue: provider,
              link: episodeLink,
              type,
              signal: controller.signal,
              forceRefresh: isManualRefresh,
            });
            list = localMatchStream ? [...remote, localMatchStream] : remote;
          } catch (err) {
            if (localMatchStream && !isManualRefresh) {
              list = [localMatchStream];
            } else {
              throw err;
            }
          }
        }

        if (controller.signal.aborted && !timedOut) return false;

        const excluded = settingsStorage.getExcludedQualities();
        const filtered = list.filter(
          s => !excluded.some(q => (s.quality || '').includes(q.replace('p', ''))),
        );
        const finalStreams = filtered.length > 0 ? filtered : list;

        if (finalStreams.length === 0) {
          setStreams([]);
          setStreamFetchError('No streams returned by provider for this episode.');
          return false;
        }

        if (
          !isManualRefresh &&
          initialWarmStreams.length > 0 &&
          finalStreams.length === initialWarmStreams.length &&
          finalStreams[0]?.link === initialWarmStreams[0]?.link
        ) {
          // Warm stream is already mounted & buffering on <Video>; skip re-setting state mid-buffer
          return true;
        }
        failedServersRef.current = new Set();
        setFailedServers(new Set());
        setPlaybackError(null);
        setStreams(finalStreams);
        if (isManualRefresh) {
          setSelectedSrv(prev => (prev < finalStreams.length ? prev : 0));
          setReloadStartMs(
            resumePosRef.current > 2 ? Math.round(resumePosRef.current * 1000) : undefined,
          );
        }

        appAnalytics.track('play_start', {
          title,
          provider,
          media_type: type,
          quality: finalStreams[0]?.quality || 'Auto',
          is_offline:
            provider === 'local' || Boolean(finalStreams[0]?.link?.startsWith('file://')),
        });

        if (!isManualRefresh && settingsStorage.isExternalPlayer() && finalStreams[0]?.link) {
          void Linking.openURL(finalStreams[0].link).catch(() => {});
        } else if (!isManualRefresh && settingsStorage.isAlwaysCastEnabled() && finalStreams[0]?.link) {
          void castService
            .playOnGoogleCast({
              url: finalStreams[0].link,
              title: episodeTitle ? `${title} · ${episodeTitle}` : title,
              poster,
            })
            .catch(() => {});
        }
        return true;
      } catch (e: any) {
        if (controller.signal.aborted && !timedOut) return false;
        const msg = timedOut
          ? 'Stream extraction timed out. Check Anti-DPI / DoH or try switching servers.'
          : e?.message || 'Failed to resolve stream links';
        if (!isManualRefresh) {
          setStreamFetchError(msg);
        }
        showToast(msg);
        return false;
      } finally {
        clearTimeout(timeoutTimer);
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
        if (isManualRefresh) setRefreshingLinks(false);
        else setLoading(false);
      }
    },
    [provider, episodeLink, type, title, episodeTitle, poster],
  );

  useEffect(() => {
    void loadStreamsFromSource(false);
    return () => {
      streamAbortRef.current?.abort();
    };
  }, [loadStreamsFromSource]);

  // Analytics exit tracking
  useEffect(() => {
    return () => {
      const watchedSec = Math.max(0, Math.round(positionRef.current - resumePosRef.current));
      const durSec = Math.max(0, Math.round(durationRef.current));
      const completionPct =
        durSec > 0 ? Math.min(100, Math.round((positionRef.current / durSec) * 100)) : 0;
      appAnalytics.track('play_exit', {
        title,
        provider,
        media_type: type,
        watched_sec: watchedSec,
        duration_sec: durSec,
        completion_pct: completionPct,
        exit_reason: completionPct >= 90 ? 'completed' : 'back',
      });
      if (completionPct >= 25 || watchedSec >= 120) {
        recordTasteSignal({
          signal: 'watch',
          title,
          mediaType: type,
          progressRatio: completionPct / 100,
        });
      } else if (watchedSec >= 8 && completionPct < 10) {
        recordTasteSignal({signal: 'bounce', title, mediaType: type});
      }
    };
  }, [title, provider, type]);

  const clearControlTimeout = useCallback(() => {
    if (controlsTimerRef.current) {
      clearTimeout(controlsTimerRef.current);
      controlsTimerRef.current = null;
    }
  }, []);

  const setControlTimeout = useCallback(() => {
    clearControlTimeout();
    if (!paused && !activeSheet && !showEpisodesDrawer && hold2xRate === null) {
      controlsTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 5000);
    }
  }, [clearControlTimeout, paused, activeSheet, showEpisodesDrawer, hold2xRate]);

  useEffect(() => {
    if (controlsVisible) setControlTimeout();
    else clearControlTimeout();
    return clearControlTimeout;
  }, [controlsVisible, setControlTimeout, clearControlTimeout]);

  // Sleep timer
  useEffect(() => {
    if (!sleepMinutes) return;
    const timer = setTimeout(() => {
      setPaused(true);
      setSleepMinutes(0);
      showToast('Sleep timer paused playback');
    }, sleepMinutes * 60 * 1000);
    return () => clearTimeout(timer);
  }, [sleepMinutes]);

  const activeStream = streams[selectedSrv];
  const playableMediaUri = isDirectMediaUri(activeStream?.link);
  const cleanHeaders = useMemo(
    () => sanitizeHeaders(activeStream?.headers),
    [activeStream?.headers],
  );
  const streamMediaType = useMemo(() => {
    const raw = (activeStream?.type || '').toLowerCase();
    if (raw === 'm3u8' || raw === 'mpd') return raw;
    return undefined;
  }, [activeStream?.type]);

  const currentIndex = allEpisodes.findIndex(e => e.link === episodeLink);
  const nextEpisode =
    currentIndex >= 0 && currentIndex + 1 < allEpisodes.length
      ? allEpisodes[currentIndex + 1]
      : undefined;

  const activeSkip = useMemo(() => {
    const list = activeStream?.skip || [];
    return list.find(s => position >= s.from && position < s.to);
  }, [activeStream, position]);

  const validTextTracks = useMemo(() => {
    const list: Array<{title: string; language: any; type: any; uri: string}> = [];
    for (const s of activeStream?.subtitles || []) {
      if (isDirectMediaUri(s?.uri)) {
        list.push({
          title: String(s.title || s.language || 'Subtitle'),
          language: String(s.language || 'en') as any,
          type: normalizeTextTrackMime(s.type) as any,
          uri: String(s.uri),
        });
      }
    }
    if (extraSubUri && isDirectMediaUri(extraSubUri)) {
      list.push({
        title: 'Custom / Translated Subtitle',
        language: (appLang === 'en' ? 'en' : appLang) as any,
        type: normalizeTextTrackMime(extraSubUri) as any,
        uri: extraSubUri,
      });
    }
    return list;
  }, [activeStream, extraSubUri, appLang]);

  const handleSeek = useCallback((target: number) => {
    const maxD = durationRef.current > 0 ? durationRef.current : 999999;
    const clamped = Math.max(0, Math.min(maxD, target));
    try {
      videoRef.current?.seek(clamped);
    } catch {}
    setPosition(clamped);
  }, []);

  const handleSkipFeedback = useCallback((side: 'left' | 'right', totalTime: number) => {
    if (side === 'left') {
      setSkipFeedbackLeft(totalTime);
      setSkipFeedbackRight(0);
    } else {
      setSkipFeedbackRight(totalTime);
      setSkipFeedbackLeft(0);
    }
    if (skipFeedbackTimerRef.current) clearTimeout(skipFeedbackTimerRef.current);
    if (totalTime > 0) {
      skipFeedbackTimerRef.current = setTimeout(() => {
        setSkipFeedbackLeft(0);
        setSkipFeedbackRight(0);
      }, 650);
    }
  }, []);

  const requestStoryboardThumb = useCallback(
    (sec: number) => {
      const bucket = Math.floor(sec / 5) * 5;
      const cached = thumbCacheRef.current[bucket];
      setStoryboardUri(cached);
      if (cached || !activeStream?.link) return;
      if (thumbTimerRef.current) clearTimeout(thumbTimerRef.current);
      thumbTimerRef.current = setTimeout(async () => {
        try {
          const uri = String(activeStream.link);
          if (!isDirectMediaUri(uri) || /\.m3u8(\?|$)/i.test(uri)) return;
          const res = await VideoThumbnails.getThumbnailAsync(uri, {
            time: Math.max(0, Math.round(sec * 1000)),
            quality: 0.35,
            headers: cleanHeaders,
          });
          if (res?.uri) {
            thumbCacheRef.current[bucket] = res.uri;
            setStoryboardUri(res.uri);
          }
        } catch {}
      }, 150);
    },
    [activeStream?.link, cleanHeaders],
  );

  const toggleControls = useCallback(() => {
    setControlsVisible(v => !v);
  }, []);

  const handleLockedTap = useCallback(() => {
    setShowUnlockBtn(true);
    if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = setTimeout(() => setShowUnlockBtn(false), 3000);
  }, []);

  const handleToggleDecoder = useCallback(async () => {
    const tag = findNodeHandle(videoHostRef.current);
    const nextMode = decoderMode === 'hardware' ? 'software' : 'hardware';
    if (tag && NativeModules.VideoDecoder?.setMode) {
      try {
        if (positionRef.current > 2) resumePosRef.current = positionRef.current;
        const status = await NativeModules.VideoDecoder.setMode(tag, nextMode);
        const applied = status?.mode === 'software' ? 'software' : 'hardware';
        setDecoderMode(applied);
        setPlaybackError(null);
        showToast(applied === 'software' ? 'Switched to SW Decoder' : 'Switched to HW Decoder');
        return;
      } catch {}
    }
    const nextTex = !useTexture;
    setUseTexture(nextTex);
    setDecoderMode(nextTex ? 'software' : 'hardware');
    setPlaybackError(null);
    showToast(nextTex ? 'Compatibility Texture Decoder active' : 'Hardware Surface Decoder active');
  }, [decoderMode, useTexture]);

  const handleCycleFit = useCallback(() => {
    const order: VideoFitMode[] = ['contain', 'cover', 'stretch'];
    const next = order[(order.indexOf(fitMode) + 1) % order.length];
    setFitMode(next);
    zoomScale.value = withTiming(1, {duration: 180});
    zoomStartScale.value = 1;
    saveTitlePlayerPrefs(infoLink, {fitMode: next});
    showToast(`Fit: ${next[0].toUpperCase()}${next.slice(1)}`);
    setControlTimeout();
  }, [fitMode, infoLink, setControlTimeout, zoomScale, zoomStartScale]);

  const searchOpenSubtitles = async () => {
    if (!subQuery.trim()) return;
    try {
      const res = await axios.get(
        `https://rest.opensubtitles.org/search/query-${encodeURIComponent(subQuery.trim())}`,
        {headers: {'User-Agent': 'TemporaryUserAgent'}, timeout: 10000},
      );
      setSubResults(Array.isArray(res.data) ? res.data.slice(0, 15) : []);
    } catch {
      showToast('Subtitle search failed');
    }
  };

  const handleMinimize = useCallback(() => {
    if (activeStream?.link) {
      setMiniPlayer({
        title,
        subtitle: episodeTitle,
        poster,
        streamUrl: activeStream.link,
        headers: cleanHeaders,
        providerValue: provider,
        infoLink,
        episodeLink,
        type,
        allEpisodes,
        position,
        duration,
        paused,
      });
    }
    onMinimize();
  }, [
    activeStream,
    cleanHeaders,
    title,
    episodeTitle,
    poster,
    provider,
    infoLink,
    episodeLink,
    type,
    allEpisodes,
    position,
    duration,
    paused,
    setMiniPlayer,
    onMinimize,
  ]);

  const switchToServer = useCallback((idx: number) => {
    if (positionRef.current > 2) resumePosRef.current = positionRef.current;
    playbackRetryRef.current = NO_PLAYBACK_RETRY;
    linkRefreshStreamRef.current = null;
    if (failedServersRef.current.has(idx)) {
      const next = new Set(failedServersRef.current);
      next.delete(idx);
      failedServersRef.current = next;
      setFailedServers(next);
    }
    setPlaybackError(null);
    setVideoCrashFallback(false);
    setSelectedVideoIdx('auto');
    setSelectedAudioIdx(undefined);
    setSelectedSrv(idx);
  }, []);

  const handleVideoError = useCallback(
    (event: any) => {
      setBuffering(false);
      if (positionRef.current > 2) {
        resumePosRef.current = positionRef.current;
      }

      // 1. Vega retry policy: reload once at exact timestamp only if stream loaded earlier & error is transient
      const decision = decidePlaybackError(
        playbackRetryRef.current,
        activeStream?.link,
        event,
        Date.now(),
      );
      playbackRetryRef.current = decision.state;
      if (decision.action === 'retry') {
        setReloadStartMs(prev => getReloadStartMs(resumePosRef.current, prev));
        showToast('Connection interrupted — retrying...');
        return;
      }

      // 2. Mark current server failed and immediately advance to the next untouched working server
      const updatedFailed = new Set(failedServersRef.current);
      updatedFailed.add(selectedSrv);
      failedServersRef.current = updatedFailed;
      setFailedServers(updatedFailed);

      const nextIdx = streams.findIndex((_, idx) => idx !== selectedSrv && !updatedFailed.has(idx));
      if (nextIdx >= 0) {
        const nextName = streams[nextIdx]?.server || `Server ${nextIdx + 1}`;
        playbackRetryRef.current = NO_PLAYBACK_RETRY;
        linkRefreshStreamRef.current = null;
        setPlaybackError(null);
        setVideoCrashFallback(false);
        setSelectedVideoIdx('auto');
        setSelectedAudioIdx(undefined);
        setSelectedSrv(nextIdx);
        showToast(`Switching to ${nextName}`);
        return;
      }

      // 3. Only if EVERY server failed and we haven't refreshed links yet, fetch fresh links once
      if (
        !refreshedLinksRef.current &&
        activeStream?.link &&
        linkRefreshStreamRef.current !== activeStream.link &&
        provider !== 'local' &&
        !isLive
      ) {
        linkRefreshStreamRef.current = activeStream.link;
        refreshedLinksRef.current = true;
        showToast('Refreshing stream links...');
        void loadStreamsFromSource(true);
        return;
      }

      // 4. If Live TV channel failed & auto-fallback is enabled, advance to next live channel
      if (isLive && settingsStorage.isLiveTvAutoFallback() && nextEpisode) {
        showToast(`Channel offline — switching to ${nextEpisode.title}`);
        onSwitchEpisode(nextEpisode);
        return;
      }

      // 5. Exhausted all servers -> render diagnostic overlay with recovery buttons
      setPlaybackError(
        formatPlaybackErrorDetails(event, {
          decoderMode,
          streamTitle: activeStream?.server,
          exhaustedServers: true,
        }),
      );
      setControlsVisible(true);
    },
    [activeStream?.link, activeStream?.server, decoderMode, isLive, loadStreamsFromSource, nextEpisode, onSwitchEpisode, provider, selectedSrv, streams],
  );

  const bufferTiming = useMemo(() => {
    const p = settingsStorage.getBufferPreset();
    if (p === 'fast') {
      return {
        forwardMB: 24,
        backMB: 8,
        minBufferMs: 2500,
        bufferForPlaybackMs: 350,
        bufferForPlaybackAfterRebufferMs: 900,
      };
    }
    if (p === 'large') {
      return {
        forwardMB: 128,
        backMB: 48,
        minBufferMs: 8000,
        bufferForPlaybackMs: 1500,
        bufferForPlaybackAfterRebufferMs: 3000,
      };
    }
    return {
      forwardMB: 64,
      backMB: 16,
      minBufferMs: 4000,
      bufferForPlaybackMs: 600,
      bufferForPlaybackAfterRebufferMs: 1200,
    };
  }, []);

  const profileVolumeMult =
    audioProfile === 'dialogue' ? 1.45 : audioProfile === 'night' ? 0.68 : 1.0;
  const effectiveVolume = Math.max(0.1, Math.min(2.2, gestureVolumeBoost * profileVolumeMult));
  const effectiveRate = hold2xRate ?? speed;

  const resizeEnum =
    fitMode === 'cover'
      ? ResizeMode.COVER
      : fitMode === 'stretch'
        ? ResizeMode.STRETCH
        : ResizeMode.CONTAIN;

  const activeResolutionLabel = useMemo(() => {
    if (selectedVideoIdx !== 'auto' && videoTracks[selectedVideoIdx]?.height) {
      return `${videoTracks[selectedVideoIdx].height}p`;
    }
    return activeStream?.quality?.match(/\d{3,4}p|4K|2K|HD/i)?.[0] || t('server');
  }, [activeStream?.quality, selectedVideoIdx, t, videoTracks]);

  const streamLanguageOptions = useMemo(
    () => extractStreamLanguageOptions(streams),
    [streams],
  );
  const activeAudioShortLabel = useMemo(() => {
    const activeTr =
      audioTracks.find(tr => tr.index === selectedAudioIdx) || audioTracks[0];
    if (activeTr) return formatAudioTrackLabel(activeTr, 0).short;
    const activeLangFeed = streamLanguageOptions.find(o => o.streamIndex === selectedSrv);
    return activeLangFeed?.shortLabel || '';
  }, [audioTracks, selectedAudioIdx, streamLanguageOptions, selectedSrv]);

  const bottomItems: BottomBarItem[] = [
    {
      id: 'audio',
      label: activeAudioShortLabel || t('audio'),
      Icon: Headphones,
      active: activeSheet === 'audio',
      visible: showCtrl('audio'),
      onPress: () => setActiveSheet('audio'),
    },
    {
      id: 'subtitle',
      label: subDisabled ? 'Subs Off' : t('subtitles'),
      Icon: Subtitles,
      active: activeSheet === 'subtitles',
      visible: showCtrl('subtitles'),
      onPress: () => setActiveSheet('subtitles'),
    },
    {
      id: 'speed',
      label: `${speed.toFixed(1)}x`,
      Icon: SlidersHorizontal,
      active: activeSheet === 'speed' || speed !== 1,
      visible: showCtrl('speed'),
      onPress: () => setActiveSheet('speed'),
    },
    {
      id: 'pip',
      label: 'PIP',
      Icon: PictureInPicture2,
      active: false,
      visible: showCtrl('pip'),
      onPress: () => {
        try {
          (videoRef.current as any)?.enterPictureInPicture?.();
        } catch {
          handleMinimize();
        }
      },
    },
    {
      id: 'server',
      label: activeResolutionLabel,
      Icon: Server,
      active: activeSheet === 'server',
      visible: showCtrl('server') || showCtrl('quality'),
      onPress: () => setActiveSheet('server'),
    },
    {
      id: 'resize',
      label: fitMode === 'cover' ? 'Cover' : fitMode === 'stretch' ? 'Stretch' : 'Fit',
      Icon: Maximize2,
      active: fitMode !== 'contain',
      visible: showCtrl('fit'),
      onPress: handleCycleFit,
    },
    {
      id: 'episodes',
      label: t('episodes'),
      Icon: ListVideo,
      active: showEpisodesDrawer,
      visible: allEpisodes.length > 1 && showCtrl('episodes'),
      onPress: () => setShowEpisodesDrawer(true),
    },
    {
      id: 'next',
      label: t('next'),
      Icon: SkipForward,
      visible: Boolean(nextEpisode) && showCtrl('next'),
      onPress: () => nextEpisode && onSwitchEpisode(nextEpisode),
    },
  ];

  const filteredEpisodes = useMemo(() => {
    const q = episodeFilter.trim().toLowerCase();
    if (!q) return allEpisodes;
    return allEpisodes.filter(e => e.title.toLowerCase().includes(q));
  }, [allEpisodes, episodeFilter]);

  const horizPad = Math.max(18, insets.left, insets.right);
  const topPad = Math.max(12, insets.top);
  const botPad = Math.max(12, insets.bottom);

  return (
    <View style={{flex: 1, backgroundColor: '#000000'}}>
      <StatusBar hidden />

      {/* 1. Video Viewport + Vega Pinch Zoom wrapper */}
      <View ref={videoHostRef} collapsable={false} style={{flex: 1, backgroundColor: '#000000'}}>
        {ambientGlow && poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={28}
            resizeMode="cover"
            resizeMethod="resize"
            style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.28}}
          />
        ) : null}

        {!loading && activeStream?.link && playableMediaUri && !videoCrashFallback ? (
          <Animated.View
            pointerEvents="none"
            style={[{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}, zoomAnimatedStyle]}>
            <VideoErrorBoundary onFail={() => setVideoCrashFallback(true)}>
              <AnimatedVideo
                key={`${activeStream.link}_${selectedSrv}_${reloadStartMs ?? 0}`}
                ref={videoRef}
                animatedProps={Platform.OS === 'android' ? (videoZoomProps as any) : undefined}
                source={{
                  uri: String(activeStream.link),
                  ...(reloadStartMs !== undefined ? {startPosition: reloadStartMs} : {}),
                  ...(streamMediaType ? {type: streamMediaType} : {}),
                  ...(cleanHeaders ? {headers: cleanHeaders} : {}),
                  ...(validTextTracks.length > 0 ? {textTracks: validTextTracks} : {}),
                  shouldCache: !(activeStream as any)?.drm,
                  bufferConfig: {
                    minBufferMs: bufferTiming.minBufferMs,
                    maxBufferMs: 10 * 60 * 1000,
                    bufferForPlaybackMs: bufferTiming.bufferForPlaybackMs,
                    bufferForPlaybackAfterRebufferMs: bufferTiming.bufferForPlaybackAfterRebufferMs,
                    backBufferDurationMs: bufferTiming.backMB > 0 ? 10 * 60 * 1000 : 0,
                    forwardBufferMB: bufferTiming.forwardMB,
                    backBufferMB: bufferTiming.backMB,
                    maxHeapAllocationPercent: 0.18,
                    minBufferMemoryReservePercent: 0.2,
                    minBackBufferMemoryReservePercent: 0.25,
                    cacheSizeMB: 0,
                  } as any,
                }}
                paused={paused}
                rate={effectiveRate}
                volume={effectiveVolume}
                showNotificationControls={notifControls}
                resizeMode={resizeEnum}
                useTextureView={Platform.OS === 'android' ? useTexture : true}
                viewType={Platform.OS === 'android' && !useTexture ? ViewType.SURFACE : ViewType.TEXTURE}
                progressUpdateInterval={1000}
                {...({
                  subtitleDelayMs: Math.round(subOffset * 1000),
                  audioDelayMs,
                } as any)}
                subtitleStyle={
                  {
                    fontSize: subStyle.fontSize,
                    opacity: Math.max(0.05, subStyle.bgOpacity / 100),
                    paddingBottom: controlsVisible && !locked ? Math.max(subStyle.bottomOffset, 72) : subStyle.bottomOffset,
                    textColor: withAlpha(subStyle.textColor, subStyle.textOpacity / 100),
                    fontFamily:
                      subStyle.fontFamily && subStyle.fontFamily !== 'default' ? subStyle.fontFamily : undefined,
                    edgeType: subStyle.edgeType.toLowerCase(),
                    edgeColor: withAlpha(subStyle.edgeColor || '#000000', subStyle.textOpacity / 100),
                    outlineWidth: subStyle.outlineWidth || 2,
                    subtitlesFollowVideo: false,
                  } as any
                }
                selectedVideoTrack={
                  selectedVideoIdx === 'auto'
                    ? {type: SelectedVideoTrackType.AUTO}
                    : videoTracks[selectedVideoIdx]?.height
                      ? {type: SelectedVideoTrackType.RESOLUTION, value: videoTracks[selectedVideoIdx].height}
                      : typeof videoTracks[selectedVideoIdx]?.index === 'number'
                        ? {type: SelectedVideoTrackType.INDEX, value: videoTracks[selectedVideoIdx].index}
                        : undefined
                }
                selectedAudioTrack={
                  selectedAudioIdx !== undefined
                    ? {type: SelectedTrackType.INDEX, value: String(selectedAudioIdx)}
                    : prefAudioLang !== 'auto'
                      ? {type: SelectedTrackType.LANGUAGE, value: String(prefAudioLang)}
                      : undefined
                }
                selectedTextTrack={
                  subDisabled
                    ? {type: SelectedTrackType.DISABLED}
                    : selectedSubIdx !== undefined
                      ? {type: SelectedTrackType.INDEX, value: String(selectedSubIdx)}
                      : validTextTracks.length > 0 && prefSubLang !== 'off'
                        ? {type: SelectedTrackType.LANGUAGE, value: String(prefSubLang)}
                        : undefined
                }
                style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
                onBuffer={b => setBuffering(Boolean(b?.isBuffering))}
                onAudioTracks={e => {
                  if (Array.isArray(e?.audioTracks)) {
                    setAudioTracks(e.audioTracks);
                    if (selectedAudioIdx === undefined && prefAudioLang !== 'auto') {
                      const matched = e.audioTracks.find(tr =>
                        matchesLanguagePref(tr, prefAudioLang),
                      );
                      if (matched) setSelectedAudioIdx(matched.index);
                    }
                  }
                }}
                onVideoTracks={e => {
                  if (Array.isArray(e?.videoTracks)) setVideoTracks(e.videoTracks);
                }}
                onLoad={d => {
                  setBuffering(false);
                  setPlaybackError(null);
                  setDuration(d?.duration || 0);
                  playbackRetryRef.current = markPlaybackLoaded(
                    playbackRetryRef.current,
                    activeStream?.link,
                    Date.now(),
                  );
                  if (Array.isArray(d?.audioTracks)) setAudioTracks(d.audioTracks);
                  if (Array.isArray(d?.videoTracks)) setVideoTracks(d.videoTracks);
                  const resumeTarget = resumePosRef.current;
                  const loadedAt = Number(d?.currentTime) || 0;
                  if (resumeTarget > 2 && Math.abs(loadedAt - resumeTarget) > 2) {
                    try {
                      videoRef.current?.seek(resumeTarget);
                      setPosition(resumeTarget);
                    } catch {}
                  }
                  if (d?.audioTracks?.length && prefAudioLang !== 'auto') {
                    const matched = d.audioTracks.find(tr =>
                      matchesLanguagePref(tr, prefAudioLang),
                    );
                    if (matched) setSelectedAudioIdx(matched.index);
                  }
                }}
                onProgress={p => {
                  const cur = Math.max(0, p?.currentTime || 0);
                  setPosition(cur);
                  if (typeof p?.playableDuration === 'number') setBufferedPos(p.playableDuration);
                  const sec = Math.floor(cur);
                  if (sec % 5 === 0 && lastSavedSecRef.current !== sec) {
                    lastSavedSecRef.current = sec;
                    recordProgress({
                      link: infoLink,
                      episodeLink,
                      episodeTitle,
                      title,
                      poster: poster || '',
                      provider,
                      type,
                      position: cur,
                      duration: p?.seekableDuration || duration,
                    });
                  }
                }}
                onEnd={() => {
                  recordProgress({
                    link: infoLink,
                    episodeLink,
                    episodeTitle,
                    title,
                    poster: poster || '',
                    provider,
                    type,
                    position: duration,
                    duration,
                  });
                  if (sleepEndOfEpisode) {
                    setSleepEndOfEpisode(false);
                    setPaused(true);
                    showToast('Sleep timer stopped playback');
                    return;
                  }
                  if (settingsStorage.isAutoNextEnabled() && nextEpisode) {
                    onSwitchEpisode(nextEpisode);
                  }
                }}
                onError={handleVideoError}
              />
            </VideoErrorBoundary>
          </Animated.View>
        ) : poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={12}
            resizeMethod="resize"
            style={{width: '100%', height: '100%', opacity: 0.34}}
          />
        ) : null}

        {pictureMode !== 'standard' ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor:
                pictureMode === 'cinema'
                  ? 'rgba(32, 20, 8, 0.14)'
                  : pictureMode === 'vivid'
                    ? 'rgba(0, 18, 42, 0.08)'
                    : pictureMode === 'night_eye'
                      ? 'rgba(255, 146, 48, 0.14)'
                      : 'rgba(0, 0, 0, 0.24)',
            }}
          />
        ) : null}
      </View>

      {/* 2. Top/Bottom Scrim when controls visible */}
      {controlsVisible && !locked && !loading ? (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0.72)', 'transparent', 'transparent', 'rgba(0,0,0,0.82)']}
          locations={[0, 0.26, 0.68, 1]}
          style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10}}
        />
      ) : null}

      {/* 3. Vega Gestures Layer (Split L Brightness / R Volume, 2x Hold, Double-Tap Seek, Pinch Zoom) */}
      {!loading && !streamFetchError && !playbackError ? (
        <VegaGestures
          maxVolume={volumeBoostSetting ? 2 : 1}
          onVolumeBoostChange={setGestureVolumeBoost}
          forward={sec => handleSeek(positionRef.current + (sec ?? seekStep))}
          rewind={sec => handleSeek(positionRef.current - (sec ?? seekStep))}
          toggleControls={toggleControls}
          rewindTime={seekStep}
          showControls={controlsVisible}
          seekButtonsEnabled={!hideSeekButtons}
          seekEnabled={duration > 0}
          disableSwipe={!swipeEnabled}
          disableAll={locked || Boolean(activeSheet) || showEpisodesDrawer}
          enable2xHold={hold2xEnabled}
          onPlaybackRateOverride={setHold2xRate}
          clearControlTimeout={clearControlTimeout}
          setControlTimeout={setControlTimeout}
          zoomScale={zoomScale}
          zoomStartScale={zoomStartScale}
          onSkipFeedback={handleSkipFeedback}
          accentColor={theme.amberEnd}
        />
      ) : null}

      {/* 4. Independent Animated Seek Arcs Layer (stay visible on double-tap even when HUD hidden) */}
      {!loading && !locked && !hideSeekButtons && !streamFetchError && !playbackError ? (
        <VegaSeekControls
          seekSeconds={seekStep}
          onPressRewind={() => handleSeek(positionRef.current - seekStep)}
          onPressForward={() => handleSeek(positionRef.current + seekStep)}
          resetControlTimeout={setControlTimeout}
          showControls={controlsVisible}
          skipFeedbackLeft={skipFeedbackLeft}
          skipFeedbackRight={skipFeedbackRight}
        />
      ) : null}

      {/* 5. Center Play / Pause Button (Liquid Glass circular disc + Lumeo stream loader) */}
      {!loading && controlsVisible && !locked && !streamFetchError && !playbackError ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 29,
          }}>
          <Pressable
            onPress={() => {
              setPaused(p => !p);
              setControlTimeout();
            }}
            hitSlop={16}
            style={({pressed}) => [
              {
                width: 84,
                height: 84,
                borderRadius: 42,
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.34)',
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed && {transform: [{scale: 0.91}], backgroundColor: 'rgba(255,255,255,0.26)'},
            ]}>
            {buffering ? (
              <LumeoStreamLoader size={52} accentColor="#FFFFFF" />
            ) : paused ? (
              <Play size={36} color="#FFFFFF" fill="#FFFFFF" />
            ) : (
              <Pause size={36} color="#FFFFFF" fill="#FFFFFF" />
            )}
          </Pressable>
        </View>
      ) : !loading && buffering && !streamFetchError && !playbackError ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 29,
          }}>
          <LumeoStreamLoader size={56} accentColor={theme.amberEnd} />
        </View>
      ) : null}

      {/* 6. Top Controls Row (Liquid Glass Back Circle + Title Pill Left, Grouped Tools Pill Right) */}
      {!loading && controlsVisible && !locked && !streamFetchError ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: topPad,
            left: horizPad,
            right: horizPad,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            zIndex: 32,
          }}>
          <View style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10}}>
            <Pressable
              onPress={onBack}
              hitSlop={10}
              style={({pressed}) => [
                {
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.28)',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                pressed && {transform: [{scale: 0.92}], backgroundColor: 'rgba(255,255,255,0.24)'},
              ]}>
              <ArrowLeft size={20} color="#FFF" />
            </Pressable>
            <View
              style={{
                flexShrink: 1,
                borderRadius: 22,
                backgroundColor: 'rgba(255,255,255,0.14)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.28)',
                paddingHorizontal: 18,
                paddingVertical: 8,
              }}>
              <Text numberOfLines={1} style={{color: '#FFF', fontSize: 16, fontWeight: '700', letterSpacing: -0.25}}>
                {title}
              </Text>
              <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.68)', fontSize: 12, fontWeight: '500'}}>
                {[episodeTitle, activeResolutionLabel, activeStream?.server].filter(Boolean).join(' · ') || 'Playing'}
              </Text>
            </View>
          </View>

          <View
            style={{
              height: 44,
              borderRadius: 22,
              backgroundColor: 'rgba(255,255,255,0.14)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.28)',
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 5,
              gap: 4,
            }}>
            {showCtrl('sleep') ? (
              <Pressable
                onPress={() => setActiveSheet('sleep')}
                hitSlop={6}
                style={({pressed}) => [
                  {
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor:
                      sleepMinutes > 0 || sleepEndOfEpisode || activeSheet === 'sleep'
                        ? 'rgba(255,255,255,0.24)'
                        : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
                ]}>
                <Moon size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {showCtrl('lock') ? (
              <Pressable
                onPress={() => {
                  setLocked(true);
                  setControlsVisible(false);
                  setShowUnlockBtn(true);
                }}
                hitSlop={6}
                style={({pressed}) => [
                  {
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
                ]}>
                <Lock size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {showCtrl('rotate') ? (
              <Pressable
                onPress={() => {
                  const next = !landscape;
                  setLandscape(next);
                  saveTitlePlayerPrefs(infoLink, {orientation: next ? 'landscape' : 'portrait'});
                }}
                hitSlop={6}
                style={({pressed}) => [
                  {
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
                ]}>
                <RotateCw size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {showCtrl('cast') ? (
              <Pressable
                onPress={() => {
                  if (activeStream?.link) {
                    void castService.playOnGoogleCast({
                      url: activeStream.link,
                      title: episodeTitle ? `${title} · ${episodeTitle}` : title,
                      poster,
                    });
                  }
                  setControlTimeout();
                }}
                hitSlop={6}
                style={({pressed}) => [
                  {
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
                ]}>
                <Cast size={18} color="#FFFFFF" />
              </Pressable>
            ) : null}
            {showCtrl('decoder') ? (
              <Pressable
                onPress={() => void handleToggleDecoder()}
                hitSlop={6}
                style={({pressed}) => [
                  {
                    minWidth: 36,
                    height: 36,
                    paddingHorizontal: 8,
                    borderRadius: 18,
                    backgroundColor:
                      decoderMode === 'software' ? 'rgba(255,255,255,0.24)' : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  },
                  pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
                ]}>
                <Text style={{color: '#FFFFFF', fontSize: 12, fontWeight: '800'}}>
                  {decoderMode === 'software' ? 'SW' : 'HW'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setActiveSheet('more')}
              hitSlop={6}
              style={({pressed}) => [
                {
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: activeSheet === 'more' ? 'rgba(255,255,255,0.24)' : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                pressed && {backgroundColor: 'rgba(255,255,255,0.22)'},
              ]}>
              <Sparkles size={17} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* 7. Bottom Unified Liquid Glass Dock (.bottom: Seekbar + Translucent Chips) */}
      {!loading && controlsVisible && !locked && !streamFetchError && !playbackError ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: horizPad,
            right: horizPad,
            bottom: botPad,
            zIndex: 32,
          }}>
          <View
            style={{
              borderRadius: 28,
              backgroundColor: 'rgba(255,255,255,0.14)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.28)',
              paddingHorizontal: 18,
              paddingTop: 11,
              paddingBottom: 9,
              gap: 6,
              overflow: 'hidden',
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.10)']}
              start={{x: 0.08, y: 0}}
              end={{x: 0.92, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <VegaSeekbar
              position={position}
              buffered={bufferedPos}
              duration={duration}
              showRemaining={showRemaining}
              onToggleRemaining={() => {
                const next = !showRemaining;
                setShowRemaining(next);
                settingsStorage.setShowRemainingTime(next);
                setControlTimeout();
              }}
              onScrubMove={sec => {
                clearControlTimeout();
                requestStoryboardThumb(sec);
              }}
              onScrubEnd={sec => {
                handleSeek(sec);
                setControlTimeout();
              }}
              accentColor={theme.amberEnd}
              thumbUri={storyboardUri}
              skips={activeStream?.skip}
            />
            <VegaBottomControlBar items={bottomItems} accentColor={theme.amberEnd} />
          </View>
        </View>
      ) : null}

      {/* Floating Skip Intro / Recap */}
      {activeSkip && !loading && !locked && !streamFetchError ? (
        <Pressable
          onPress={() => handleSeek(activeSkip.to)}
          style={{
            position: 'absolute',
            right: horizPad + 8,
            bottom: botPad + 92,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 20,
            backgroundColor: '#FFFFFF',
            zIndex: 35,
          }}>
          <Text style={{color: '#111', fontWeight: '800', fontSize: 13}}>
            {activeSkip.title || 'Skip Intro'}
          </Text>
        </Pressable>
      ) : null}

      {/* 8. Screen Locked Overlay (bottom-center Liquid Glass Tap-to-Unlock pill) */}
      {locked ? (
        <Pressable
          onPress={handleLockedTap}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 50,
            backgroundColor: 'transparent',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}>
          {showUnlockBtn ? (
            <Pressable
              onPress={() => {
                setLocked(false);
                setShowUnlockBtn(false);
                setControlsVisible(true);
              }}
              style={{
                marginBottom: Math.max(24, botPad + 16),
                paddingHorizontal: 18,
                paddingVertical: 10,
                borderRadius: 24,
                backgroundColor: 'rgba(255,255,255,0.16)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.32)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}>
              <Unlock size={16} color="#FFF" />
              <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>{t('unlockScreen')}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      ) : null}

      {/* 9. Vega-Style Loading Hourglass Stage */}
      {loading ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(160)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#000000',
            gap: 14,
            zIndex: 60,
          }}>
          <Pressable
            onPress={onBack}
            style={{
              position: 'absolute',
              top: topPad,
              left: horizPad,
              width: 42,
              height: 42,
              borderRadius: 21,
              backgroundColor: 'rgba(255,255,255,0.12)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ArrowLeft size={20} color="#FFFFFF" />
          </Pressable>
          <LumeoStreamLoader size={94} accentColor={theme.amberEnd} />
          <View style={{alignItems: 'center', gap: 4, paddingHorizontal: 28}}>
            <Text style={{color: '#FFFFFF', fontSize: 17, fontWeight: '800'}}>
              {provider === 'local' ? t('loadingLocalVideo') : t('loadingStream')}
            </Text>
            <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600'}}>
              {episodeTitle ? `${title} · ${episodeTitle}` : title}
            </Text>
          </View>
        </Animated.View>
      ) : null}

      {/* 10. Diagnostic Vega Error Recovery Overlay */}
      {!loading &&
      (streamFetchError ||
        playbackError ||
        videoCrashFallback ||
        (activeStream?.link && !playableMediaUri)) ? (
        <VegaErrorOverlay
          details={
            playbackError || {
              title: activeStream?.link?.startsWith('magnet:')
                ? 'Torrent stream requires an external player'
                : 'Could not play episode stream',
              summary:
                streamFetchError ||
                'Verify Anti-DPI / DoH settings, switch servers, or refresh provider links.',
              codeLabel: null,
              isNetwork: true,
              rawMessage: streamFetchError || activeStream?.link || '',
            }
          }
          accentColor={theme.amberEnd}
          hasNextServer={streams.length > 1}
          canRefreshLinks={provider !== 'local'}
          refreshingLinks={refreshingLinks}
          decoderMode={decoderMode}
          onRetrySame={() => {
            setPlaybackError(null);
            setVideoCrashFallback(false);
            setStreamFetchError(null);
            if (streams.length === 0) {
              void loadStreamsFromSource(false);
            } else {
              setReloadStartMs(prev => getReloadStartMs(resumePosRef.current, prev));
            }
          }}
          onNextServer={() => {
            if (streams.length <= 1) return;
            switchToServer((selectedSrv + 1) % streams.length);
          }}
          onRefreshLinks={() => void loadStreamsFromSource(true)}
          onSwitchDecoder={() => void handleToggleDecoder()}
          onOpenExternal={() => {
            if (activeStream?.link) void Linking.openURL(activeStream.link).catch(() => {});
          }}
        />
      ) : null}

      {/* 11. Centered Liquid Glass Popup Sheet (.sheet matching Liquid Glass Player) */}
      {activeSheet ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.48)',
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 18,
            paddingVertical: 14,
            zIndex: 70,
          }}>
          <Pressable
            onPress={() => setActiveSheet(null)}
            style={StyleSheet.absoluteFill}
          />
          <Animated.View
            entering={ZoomIn.duration(210).easing(Easing.bezier(0.22, 1.08, 0.36, 1))}
            style={{
              width: Math.min(
                activeSheet === 'server' || activeSheet === 'more' ? 580 : 380,
                winW * 0.9,
              ),
              height:
                activeSheet === 'speed' || activeSheet === 'sleep'
                  ? Math.min(230, Math.round(winH * 0.78))
                  : winH < 500
                    ? Math.min(320, Math.round(winH * 0.86))
                    : Math.min(460, Math.round(winH * 0.76)),
              borderRadius: 28,
              backgroundColor: 'rgba(20,22,30,0.90)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.26)',
              paddingHorizontal: 18,
              paddingTop: 14,
              paddingBottom: 14,
              overflow: 'hidden',
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.06)']}
              start={{x: 0.1, y: 0}}
              end={{x: 0.9, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <View style={{flex: 1}}>
              {activeSheet !== 'server' ? (
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
                  <Text style={{color: '#FFF', fontSize: 16.5, fontWeight: '700', textTransform: 'capitalize'}}>
                    {activeSheet === 'audio'
                      ? t('audio')
                      : activeSheet === 'subtitles'
                        ? t('subtitles')
                        : activeSheet === 'speed'
                          ? t('speed')
                          : activeSheet === 'more'
                            ? t('moreSettings')
                            : 'Sleep timer'}
                  </Text>
                  <Pressable onPress={() => setActiveSheet(null)} hitSlop={10}>
                    <X size={19} color="#FFF" />
                  </Pressable>
                </View>
              ) : null}

              {activeSheet === 'server' ? (
                <VegaSourceColumns
                  streams={streams}
                  selectedSrv={selectedSrv}
                  failedServers={failedServers}
                  videoTracks={videoTracks}
                  selectedVideoIdx={selectedVideoIdx}
                  accentColor={theme.amberEnd}
                  onSelectServer={idx => {
                    switchToServer(idx);
                    setActiveSheet(null);
                  }}
                  onSelectVideoTrack={idx => {
                    setSelectedVideoIdx(idx);
                    setActiveSheet(null);
                    showToast(
                      idx === 'auto'
                        ? 'Quality: Auto'
                        : `Quality: ${videoTracks[idx]?.height ? `${videoTracks[idx].height}p` : `Track ${idx + 1}`}`,
                    );
                  }}
                  onPickLocalFile={async () => {
                    try {
                      const res = await DocumentPicker.getDocumentAsync({
                        type: ['video/*', 'video/mp4', 'video/x-matroska'],
                        multiple: false,
                        copyToCacheDirectory: false,
                      });
                      const asset = !res.canceled ? res.assets?.[0] : undefined;
                      if (asset?.uri) {
                        setStreams(prev => [
                          {server: 'Local File', link: asset.uri, type: 'mp4', quality: 'Local'},
                          ...prev,
                        ]);
                        setSelectedSrv(0);
                        setPlaybackError(null);
                        setActiveSheet(null);
                      }
                    } catch {}
                  }}
                />
              ) : (
                <ScrollView
                  style={{flex: 1}}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={true}
                  contentContainerStyle={{gap: 10, paddingBottom: 24}}>
                  {activeSheet === 'audio' ? (
                    <>
                      <View style={{flexDirection: 'row', gap: 8}}>
                        {(
                          [
                            {id: 'standard', label: 'Standard'},
                            {id: 'dialogue', label: 'Dialogue Boost'},
                            {id: 'night', label: 'Night Soft'},
                          ] as const
                        ).map(p => {
                          const on = audioProfile === p.id;
                          return (
                            <Pressable
                              key={p.id}
                              onPress={() => setAudioProfile(p.id)}
                              style={{
                                flex: 1,
                                paddingVertical: 10,
                                borderRadius: 12,
                                backgroundColor: on ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                                alignItems: 'center',
                              }}>
                              <Text style={{color: on ? '#111' : '#FFF', fontWeight: '800', fontSize: 12}}>
                                {p.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <GlassSurface radius={14} style={{padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Audio delay</Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                          <Pressable onPress={() => setAudioDelayMs(d => d - 100)} style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                            <Text style={{color: '#FFF', fontWeight: '800'}}>-</Text>
                          </Pressable>
                          <Text style={{color: '#FFF', fontWeight: '800', minWidth: 50, textAlign: 'center'}}>
                            {audioDelayMs > 0 ? `+${audioDelayMs}ms` : `${audioDelayMs}ms`}
                          </Text>
                          <Pressable onPress={() => setAudioDelayMs(d => d + 100)} style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                            <Text style={{color: '#FFF', fontWeight: '800'}}>+</Text>
                          </Pressable>
                        </View>
                      </GlassSurface>
                      {audioTracks.length > 0 ? (
                        <>
                          <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 11.5, fontWeight: '800', marginTop: 4}}>
                            AUDIO TRACKS IN STREAM ({audioTracks.length})
                          </Text>
                          {audioTracks.map((tr, idx) => {
                            const formatted = formatAudioTrackLabel(tr, idx);
                            const active =
                              selectedAudioIdx === tr.index ||
                              (selectedAudioIdx === undefined && idx === 0);
                            return (
                              <Pressable
                                key={`${tr.index}_${idx}`}
                                onPress={() => {
                                  setSelectedAudioIdx(tr.index);
                                  setActiveSheet(null);
                                  showToast(`Audio: ${formatted.short}`);
                                }}
                                style={{
                                  padding: 12,
                                  borderRadius: 14,
                                  backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                                  borderWidth: 1,
                                  borderColor: active ? theme.amberEnd : 'rgba(255,255,255,0.1)',
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                }}>
                                <Text style={{color: '#FFF', fontWeight: '700'}}>
                                  {formatted.label}
                                </Text>
                                {active ? <Check size={16} color={theme.amberEnd} /> : null}
                              </Pressable>
                            );
                          })}
                        </>
                      ) : (
                        <GlassSurface radius={14} style={{padding: 12}}>
                          <Text style={{color: 'rgba(255,255,255,0.72)', fontSize: 12.5, fontWeight: '600'}}>
                            This stream has a single default audio track. Pick another server below if the title offers Hindi/English feeds.
                          </Text>
                        </GlassSurface>
                      )}

                      {streamLanguageOptions.length > 0 ? (
                        <>
                          <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 11.5, fontWeight: '800', marginTop: 4}}>
                            LANGUAGE STREAMS ({streamLanguageOptions.length})
                          </Text>
                          {streamLanguageOptions.map(opt => {
                            const active = selectedSrv === opt.streamIndex;
                            return (
                              <Pressable
                                key={`lang_srv_${opt.streamIndex}`}
                                onPress={() => {
                                  switchToServer(opt.streamIndex);
                                  setActiveSheet(null);
                                  showToast(`Switched feed: ${opt.shortLabel}`);
                                }}
                                style={{
                                  padding: 12,
                                  borderRadius: 14,
                                  backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                                  borderWidth: 1,
                                  borderColor: active ? theme.amberEnd : 'rgba(255,255,255,0.1)',
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                }}>
                                <View>
                                  <Text style={{color: '#FFF', fontWeight: '700'}}>{opt.languageLabel}</Text>
                                  <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>
                                    {[opt.server, opt.quality].filter(Boolean).join(' · ')}
                                  </Text>
                                </View>
                                {active ? <Check size={16} color={theme.amberEnd} /> : null}
                              </Pressable>
                            );
                          })}
                        </>
                      ) : null}

                      <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 11.5, fontWeight: '800', marginTop: 4}}>
                        PREFERRED AUDIO LANGUAGE
                      </Text>
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                        {QUICK_AUDIO_PREFS.map(pref => {
                          const on = prefAudioLang === pref.code;
                          return (
                            <Pressable
                              key={pref.code}
                              onPress={() => {
                                setPrefAudioLang(pref.code);
                                settingsStorage.setPreferredAudioLang(pref.code);
                                if (pref.code !== 'auto') {
                                  const matchTrack = audioTracks.find(tr =>
                                    matchesLanguagePref(tr, pref.code),
                                  );
                                  if (matchTrack) {
                                    setSelectedAudioIdx(matchTrack.index);
                                  } else {
                                    const matchStream = streamLanguageOptions.find(opt =>
                                      matchesLanguagePref({language: opt.shortLabel}, pref.code),
                                    );
                                    if (matchStream && matchStream.streamIndex !== selectedSrv) {
                                      if (positionRef.current > 2) resumePosRef.current = positionRef.current;
                                      setSelectedSrv(matchStream.streamIndex);
                                    }
                                  }
                                }
                                showToast(`Preferred audio: ${pref.label}`);
                              }}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 12,
                                backgroundColor: on ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                              }}>
                              <Text style={{color: on ? '#111' : '#FFF', fontWeight: '800', fontSize: 12}}>
                                {pref.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  ) : activeSheet === 'speed' ? (
                    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                      {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(v => {
                        const active = speed === v;
                        return (
                          <Pressable
                            key={v}
                            onPress={() => {
                              setSpeed(v);
                              settingsStorage.setPlaybackSpeed(v);
                              setActiveSheet(null);
                            }}
                            style={{
                              width: '23%',
                              paddingVertical: 14,
                              borderRadius: 14,
                              backgroundColor: active ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                              alignItems: 'center',
                            }}>
                            <Text style={{color: active ? '#111' : '#FFF', fontWeight: '800'}}>{v}x</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : activeSheet === 'sleep' ? (
                    <>
                      {nextEpisode ? (
                        <Pressable
                          onPress={() => {
                            setSleepEndOfEpisode(v => !v);
                            setSleepMinutes(0);
                            setActiveSheet(null);
                          }}
                          style={{
                            padding: 12,
                            borderRadius: 14,
                            backgroundColor: sleepEndOfEpisode ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700'}}>End of current episode</Text>
                          {sleepEndOfEpisode ? <Check size={16} color={theme.amberEnd} /> : null}
                        </Pressable>
                      ) : null}
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                        {[0, 15, 30, 45, 60].map(m => {
                          const active = sleepMinutes === m && !sleepEndOfEpisode;
                          return (
                            <Pressable
                              key={m}
                              onPress={() => {
                                setSleepMinutes(m);
                                setSleepEndOfEpisode(false);
                                setActiveSheet(null);
                              }}
                              style={{
                                paddingHorizontal: 18,
                                paddingVertical: 12,
                                borderRadius: 14,
                                backgroundColor: active ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                              }}>
                              <Text style={{color: active ? '#111' : '#FFF', fontWeight: '800'}}>
                                {m === 0 ? 'Off' : `${m}m`}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  ) : activeSheet === 'more' ? (
                    <>
                      <View style={{flexDirection: winW > winH ? 'row' : 'column', flexWrap: 'wrap', gap: 8}}>
                        <GlassSurface
                          radius={14}
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            padding: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <View style={{flex: 1, paddingRight: 8}}>
                            <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Hold for 2× Speed</Text>
                            <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.58)', fontSize: 11}}>
                              Long-press when hidden
                            </Text>
                          </View>
                          <GlassToggle
                            value={hold2xEnabled}
                            onValueChange={v => {
                              setHold2xEnabled(v);
                              settingsStorage.setHold2xEnabled(v);
                            }}
                          />
                        </GlassSurface>
                        <GlassSurface
                          radius={14}
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            padding: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            {t('swipeGestures')}
                          </Text>
                          <GlassToggle
                            value={swipeEnabled}
                            onValueChange={v => {
                              setSwipeEnabled(v);
                              settingsStorage.setSwipeGesturesEnabled(v);
                            }}
                          />
                        </GlassSurface>
                        <GlassSurface
                          radius={14}
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            padding: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            Ambient Glow
                          </Text>
                          <GlassToggle
                            value={ambientGlow}
                            onValueChange={v => {
                              setAmbientGlow(v);
                              settingsStorage.setAmbientGlowEnabled(v);
                            }}
                          />
                        </GlassSurface>
                        <GlassSurface
                          radius={14}
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            padding: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            Hide Seek Buttons
                          </Text>
                          <GlassToggle
                            value={hideSeekButtons}
                            onValueChange={v => {
                              setHideSeekButtons(v);
                              settingsStorage.setHideSeekButtons(v);
                            }}
                          />
                        </GlassSurface>
                      </View>
                      <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5, fontWeight: '700', marginTop: 2}}>
                        Picture Mode
                      </Text>
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                        {(
                          [
                            {id: 'standard', label: 'Standard'},
                            {id: 'cinema', label: 'Cinema'},
                            {id: 'vivid', label: 'Vivid'},
                            {id: 'night_eye', label: 'Night Eye'},
                            {id: 'oled', label: 'OLED Dim'},
                          ] as const
                        ).map(pm => (
                          <Pressable
                            key={pm.id}
                            onPress={() => setPictureMode(pm.id)}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 9,
                              borderRadius: 12,
                              backgroundColor: pictureMode === pm.id ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                            }}>
                            <Text style={{color: pictureMode === pm.id ? '#111' : '#FFF', fontWeight: '800', fontSize: 12}}>
                              {pm.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </>
                  ) : (
                    /* Subtitles sheet */
                    <>
                      <Pressable
                        onPress={() => {
                          setSubDisabled(true);
                          setSelectedSubIdx(undefined);
                          setActiveSheet(null);
                        }}
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          backgroundColor: subDisabled ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                        }}>
                        <Text style={{color: '#FFF', fontWeight: '700'}}>Disabled</Text>
                        {subDisabled ? <Check size={16} color={theme.amberEnd} /> : null}
                      </Pressable>
                      <GlassSurface radius={14} style={{padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Subtitle delay</Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                          <Pressable
                            onPress={() => {
                              const next = Number((subOffset - 0.5).toFixed(1));
                              setSubOffset(next);
                              saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                            }}
                            style={{width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                            <Text style={{color: '#FFF', fontWeight: '800'}}>-</Text>
                          </Pressable>
                          <Text style={{color: '#FFF', fontWeight: '800', minWidth: 42, textAlign: 'center'}}>
                            {subOffset > 0 ? `+${subOffset}s` : `${subOffset}s`}
                          </Text>
                          <Pressable
                            onPress={() => {
                              const next = Number((subOffset + 0.5).toFixed(1));
                              setSubOffset(next);
                              saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                            }}
                            style={{width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                            <Text style={{color: '#FFF', fontWeight: '800'}}>+</Text>
                          </Pressable>
                        </View>
                      </GlassSurface>
                      <View style={{flexDirection: 'row', gap: 8}}>
                        <Pressable
                          onPress={async () => {
                            try {
                              const res = await DocumentPicker.getDocumentAsync({type: '*/*', copyToCacheDirectory: true});
                              const f = !res.canceled ? res.assets?.[0] : undefined;
                              if (f?.uri && /\.(srt|vtt|ass|ssa|sub)$/i.test(f.name || f.uri)) {
                                setSubDisabled(false);
                                setExtraSubUri(f.uri);
                                setSelectedSubIdx(Math.max(0, activeStream?.subtitles?.length || 0));
                                showToast(`Loaded ${f.name || 'subtitle'}`);
                              }
                            } catch {}
                          }}
                          style={{flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center'}}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 12}}>{t('localSubtitle')}</Text>
                        </Pressable>
                        <Pressable
                          disabled={translatingSub}
                          onPress={async () => {
                            const targetTrack =
                              validTextTracks[selectedSubIdx ?? 0] ||
                              (extraSubUri ? {uri: extraSubUri} : validTextTracks[0]);
                            if (!targetTrack?.uri) {
                              showToast('Load a subtitle first');
                              return;
                            }
                            const code = appLang === 'en' ? 'hi' : appLang;
                            const meta = getLanguageMeta(code);
                            setTranslatingSub(true);
                            try {
                              const vttUri = await translateSubtitleFileToVtt(targetTrack.uri, code);
                              setSubDisabled(false);
                              setExtraSubUri(vttUri);
                              setSelectedSubIdx(Math.max(0, activeStream?.subtitles?.length || 0));
                              showToast(`Translated (${meta.nativeName})`);
                            } catch {
                              showToast('Subtitle translation failed');
                            } finally {
                              setTranslatingSub(false);
                            }
                          }}
                          style={{flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: theme.amberEnd, alignItems: 'center', opacity: translatingSub ? 0.6 : 1}}>
                          <Text style={{color: '#111', fontWeight: '800', fontSize: 12}}>
                            {translatingSub ? t('translating') : `${t('translateSubtitles')} (${appLang === 'en' ? 'Hindi' : appLangMeta.nativeName})`}
                          </Text>
                        </Pressable>
                      </View>
                      <View style={{flexDirection: 'row', gap: 8}}>
                        <TextInput
                          value={subQuery}
                          onChangeText={setSubQuery}
                          onSubmitEditing={() => void searchOpenSubtitles()}
                          placeholder="Search OpenSubtitles..."
                          placeholderTextColor="rgba(255,255,255,0.45)"
                          style={{flex: 1, height: 40, borderRadius: 12, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.08)', color: '#FFF', fontSize: 13}}
                        />
                        <Pressable onPress={() => void searchOpenSubtitles()} style={{width: 40, height: 40, borderRadius: 12, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center'}}>
                          <Search size={16} color="#111" />
                        </Pressable>
                      </View>
                      {validTextTracks.map((tr, i) => (
                        <Pressable
                          key={`${tr.uri}_${i}`}
                          onPress={() => {
                            setSubDisabled(false);
                            setSelectedSubIdx(i);
                            setActiveSheet(null);
                          }}
                          style={{
                            padding: 12,
                            borderRadius: 12,
                            backgroundColor: !subDisabled && selectedSubIdx === i ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>{tr.title}</Text>
                          {!subDisabled && selectedSubIdx === i ? <Check size={16} color={theme.amberEnd} /> : null}
                        </Pressable>
                      ))}
                      {subResults.map((sub, i) => (
                        <Pressable
                          key={sub.IDSubtitleFile || i}
                          onPress={() => {
                            const uri = String(sub.SubDownloadLink || '').replace(/\.gz$/, '');
                            if (uri) {
                              setSubDisabled(false);
                              setExtraSubUri(uri);
                              setActiveSheet(null);
                              showToast(`Loaded ${sub.LanguageName || 'Subtitle'}`);
                            }
                          }}
                          style={{padding: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)'}}>
                          <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '700', fontSize: 12.5}}>
                            {sub.MovieName || subQuery}
                          </Text>
                          <Text style={{color: 'rgba(255,255,255,0.58)', fontSize: 11}}>
                            {sub.LanguageName} · {sub.InfoReleaseGroup || 'SRT'}
                          </Text>
                        </Pressable>
                      ))}
                    </>
                  )}
                </ScrollView>
              )}
            </View>
          </Animated.View>
        </View>
      ) : null}

      {/* 12. Liquid Glass Right Slide-Over Episodes Drawer (.eps) */}
      {showEpisodesDrawer ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.45)',
            flexDirection: 'row',
            justifyContent: 'flex-end',
            paddingVertical: Math.max(12, topPad),
            paddingRight: horizPad,
            zIndex: 75,
          }}>
          <Pressable style={{flex: 1}} onPress={() => setShowEpisodesDrawer(false)} />
          <Animated.View
            entering={SlideInRight.duration(220)}
            style={{
              width: Math.min(340, winW * 0.78),
              flexShrink: 0,
              borderRadius: 24,
              backgroundColor: 'rgba(20,22,30,0.90)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.26)',
              padding: 16,
              overflow: 'hidden',
            }}>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.06)']}
              start={{x: 0.1, y: 0}}
              end={{x: 0.9, y: 1}}
              style={StyleSheet.absoluteFill}
            />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
              <Text style={{color: '#FFF', fontSize: 17, fontWeight: '800'}}>
                {t('episodes')} ({allEpisodes.length})
              </Text>
              <Pressable onPress={() => setShowEpisodesDrawer(false)} hitSlop={10}>
                <X size={20} color="#FFF" />
              </Pressable>
            </View>
            {allEpisodes.length > 8 ? (
              <TextInput
                value={episodeFilter}
                onChangeText={setEpisodeFilter}
                placeholder="Filter episodes..."
                placeholderTextColor="rgba(255,255,255,0.45)"
                style={{
                  height: 38,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: '#FFF',
                  fontSize: 13,
                  marginBottom: 10,
                }}
              />
            ) : null}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingBottom: 24}}>
              {filteredEpisodes.map((ep, idx) => {
                const cur = ep.link === episodeLink;
                return (
                  <Pressable
                    key={`${ep.link}_${idx}`}
                    onPress={() => {
                      setShowEpisodesDrawer(false);
                      onSwitchEpisode(ep);
                    }}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: cur ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      borderWidth: 1,
                      borderColor: cur ? theme.amberEnd : 'rgba(255,255,255,0.1)',
                    }}>
                    <Text numberOfLines={2} style={{color: cur ? theme.amberEnd : '#FFF', fontWeight: '700', fontSize: 13}}>
                      {ep.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
};
