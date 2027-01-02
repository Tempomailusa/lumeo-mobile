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
  Share,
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
  BufferingStrategyType,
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
  Headphones,
  ListVideo,
  Lock,
  Maximize2,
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
  Users,
  X,
} from 'lucide-react-native';
import {LumeoStreamLoader} from '../../design-system/components/LumeoStreamLoader';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {NativeLiquidGlassView} from '../../design-system/components/NativeLiquidGlassView';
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
import {useWatchTogetherStore} from '../../engine/watchTogether/watchTogetherService';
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
  PlayerGlassSurface,
  PlayerSheetCard,
  PlayerSheetPill,
  PlayerSheetRow,
  PlayerSheetSectionLabel,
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
  let hasUa = false;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.trim() && (typeof v === 'string' || typeof v === 'number')) {
      const s = String(v).trim();
      if (s) {
        clean[k.trim()] = s;
        if (k.trim().toLowerCase() === 'user-agent') hasUa = true;
      }
    }
  }
  if (Object.keys(clean).length === 0) return undefined;
  if (!hasUa) {
    clean['User-Agent'] =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  }
  return clean;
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
  const [ambientIntensity] = useState(() => settingsStorage.getAmbientIntensity());
  const [ambientSpread] = useState(() => settingsStorage.getAmbientSpread());
  const [showGestureGuide, setShowGestureGuide] = useState(() => !settingsStorage.hasSeenPlayerGuide());
  const hiddenControls = useMemo(() => settingsStorage.getHiddenPlayerControls(), []);
  const showCtrl = useCallback((id: string) => !hiddenControls.includes(id), [hiddenControls]);
  const notifControls = settingsStorage.isNotificationControlsEnabled();
  const [subStyle] = useState(() => settingsStorage.getSubtitleStyle());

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
  const [playerToast, setPlayerToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setPlayerToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setPlayerToast(null), 1900);
  }, []);
  useEffect(() => {
    if (Platform.OS === 'android') {
      NativeModules.HttpDownloadModule?.setParallelStreaming?.(true);
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
    };
  }, []);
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
  const streamLoadedRef = useRef(false);
  const controlsVisibleRef = useRef(controlsVisible);
  controlsVisibleRef.current = controlsVisible;

  const partyRole = useWatchTogetherStore(s => s.role);
  const partyStatus = useWatchTogetherStore(s => s.status);
  const partyPeersCount = useWatchTogetherStore(s => s.peersCount);
  const partyShareUrl = useWatchTogetherStore(s => s.shareUrl);
  const partyRoom = useWatchTogetherStore(s => s.room);
  const partyCode = useWatchTogetherStore(s => s.code);
  const partyRemoteState = useWatchTogetherStore(s => s.remoteState);
  const partyRemoteCommand = useWatchTogetherStore(s => s.remoteCommand);
  const publishHostState = useWatchTogetherStore(s => s.publishHostState);
  const startHostParty = useWatchTogetherStore(s => s.startHostParty);
  const leaveParty = useWatchTogetherStore(s => s.leaveParty);
  const lastRemoteStateAtRef = useRef(0);
  const lastRemoteCmdAtRef = useRef(0);

  // Watch Together Host -> publish pause/resume/episode changes immediately
  useEffect(() => {
    if (partyRole !== 'host' || partyStatus !== 'connected') return;
    publishHostState({
      playing: !paused,
      positionSec: positionRef.current,
      episodeLink,
      episodeTitle,
      infoLink,
      provider,
      title,
      poster,
      type,
    });
  }, [partyRole, partyStatus, paused, episodeLink, episodeTitle, infoLink, provider, title, poster, type, publishHostState]);

  // Watch Together Host -> handle remote guest commands
  useEffect(() => {
    if (partyRole !== 'host' || !partyRemoteCommand) return;
    if (partyRemoteCommand.issuedAt <= lastRemoteCmdAtRef.current) return;
    lastRemoteCmdAtRef.current = partyRemoteCommand.issuedAt;
    if (partyRemoteCommand.action === 'play') {
      setPaused(false);
      showToast('Watch Party resumed');
    } else if (partyRemoteCommand.action === 'pause') {
      setPaused(true);
      showToast('Watch Party paused');
    } else if (partyRemoteCommand.action === 'seek') {
      try {
        videoRef.current?.seek(partyRemoteCommand.positionSec);
        positionRef.current = partyRemoteCommand.positionSec;
        setPosition(partyRemoteCommand.positionSec);
      } catch {}
    }
  }, [partyRole, partyRemoteCommand, showToast]);

  // Watch Together Guest -> follow host play/pause/seek/episode state
  useEffect(() => {
    if (partyRole !== 'guest' || partyStatus !== 'connected' || !partyRemoteState) return;
    if (partyRemoteState.updatedAt <= lastRemoteStateAtRef.current) return;
    lastRemoteStateAtRef.current = partyRemoteState.updatedAt;

    if (
      partyRemoteState.episodeLink &&
      partyRemoteState.episodeLink !== episodeLink
    ) {
      const matchEp = allEpisodes.find(e => e.link === partyRemoteState.episodeLink);
      if (matchEp) {
        onSwitchEpisode(matchEp);
        return;
      }
    }

    setPaused(!partyRemoteState.playing);
    const drift = Math.abs(positionRef.current - partyRemoteState.positionSec);
    if (drift > 2.8) {
      try {
        videoRef.current?.seek(partyRemoteState.positionSec);
        positionRef.current = partyRemoteState.positionSec;
        setPosition(partyRemoteState.positionSec);
      } catch {}
    }
  }, [partyRole, partyStatus, partyRemoteState, episodeLink, allEpisodes, onSwitchEpisode]);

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
      }, 30_000);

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
          setPaused(true);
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
    [
      provider,
      episodeLink,
      type,
      title,
      episodeTitle,
      poster,
      directStream,
      initialWarmStreams,
      showToast,
    ],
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
  }, [sleepMinutes, showToast]);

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
    setControlsVisible(v => {
      const next = !v;
      if (next) setPosition(positionRef.current);
      return next;
    });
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
  }, [decoderMode, useTexture, showToast]);

  const handleCycleFit = useCallback(() => {
    const order: VideoFitMode[] = ['contain', 'cover', 'stretch'];
    const next = order[(order.indexOf(fitMode) + 1) % order.length];
    setFitMode(next);
    zoomScale.value = withTiming(1, {duration: 180});
    zoomStartScale.value = 1;
    saveTitlePlayerPrefs(infoLink, {fitMode: next});
    showToast(`Fit: ${next[0].toUpperCase()}${next.slice(1)}`);
    setControlTimeout();
  }, [fitMode, infoLink, setControlTimeout, zoomScale, zoomStartScale, showToast]);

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
    [
      activeStream?.link,
      activeStream?.server,
      decoderMode,
      isLive,
      loadStreamsFromSource,
      nextEpisode,
      onSwitchEpisode,
      provider,
      selectedSrv,
      showToast,
      streams,
    ],
  );

  // Fail-fast watchdog when a stream stalls on initial loading / prolonged rebuffer
  useEffect(() => {
    if (
      loading ||
      !activeStream?.link ||
      !playableMediaUri ||
      videoCrashFallback ||
      streamFetchError ||
      playbackError ||
      paused
    ) {
      return;
    }
    if (!buffering && streamLoadedRef.current) return;

    const stallMs = streamLoadedRef.current ? 18_000 : 12_000;
    const watchdog = setTimeout(() => {
      if (positionRef.current > 2) resumePosRef.current = positionRef.current;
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
        showToast(`${activeStream.server || 'Server'} timed out — switching to ${nextName}`);
        return;
      }

      if (!streamLoadedRef.current && decoderMode === 'hardware') {
        showToast('Stream unresponsive — trying SW decoder');
        void handleToggleDecoder();
        return;
      }

      setBuffering(false);
      setPlaybackError({
        title: 'Stream timed out while buffering',
        summary: 'The mirror did not respond in time. Switch server, toggle SW/HW decoder, or refresh links.',
        codeLabel: 'TIMEOUT',
        isNetwork: true,
        rawMessage: activeStream.link,
      });
      setControlsVisible(true);
    }, stallMs);
    return () => clearTimeout(watchdog);
  }, [
    loading,
    activeStream?.link,
    activeStream?.server,
    playableMediaUri,
    videoCrashFallback,
    streamFetchError,
    playbackError,
    paused,
    buffering,
    selectedSrv,
    streams,
    decoderMode,
    handleToggleDecoder,
    showToast,
  ]);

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

  const activeQualityShort =
    selectedVideoIdx !== 'auto' && videoTracks[selectedVideoIdx]?.height
      ? `${videoTracks[selectedVideoIdx].height}p`
      : activeResolutionLabel !== t('server')
        ? activeResolutionLabel
        : 'Auto';
  const qualityBadgeLabel = /4k|2160/i.test(activeQualityShort)
    ? '4K'
    : /480|360/i.test(activeQualityShort)
      ? 'SD'
      : 'HD';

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
      label: subDisabled ? 'None' : validTextTracks[selectedSubIdx ?? 0]?.title || t('subtitles'),
      Icon: Subtitles,
      active: activeSheet === 'subtitles' || !subDisabled,
      visible: showCtrl('subtitles'),
      onPress: () => setActiveSheet('subtitles'),
    },
    {
      id: 'speed',
      label: `${Number.isInteger(speed) || Number((speed * 10) % 1) === 0 ? speed.toFixed(1) : speed}x`,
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
      badge: qualityBadgeLabel,
      label: activeQualityShort === 'Auto' ? t('server') : activeQualityShort,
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
            blurRadius={Math.max(8, Math.min(55, Math.round(28 * (ambientSpread / 100))))}
            resizeMode="cover"
            resizeMethod="resize"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              opacity: Math.max(0.06, Math.min(0.45, (ambientIntensity / 100) * 0.4)),
              transform: [{scale: Math.max(1, 1 + (ambientSpread - 100) / 320)}],
            }}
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
                  shouldCache: !activeStream?.drm,
                  bufferConfig: {
                    minBufferMs: bufferTiming.minBufferMs,
                    maxBufferMs: 10 * 60 * 1000,
                    bufferForPlaybackMs: bufferTiming.bufferForPlaybackMs,
                    bufferForPlaybackAfterRebufferMs: bufferTiming.bufferForPlaybackAfterRebufferMs,
                    backBufferDurationMs: bufferTiming.backMB > 0 ? 10 * 60 * 1000 : 0,
                    forwardBufferMB: bufferTiming.forwardMB,
                    backBufferMB: bufferTiming.backMB,
                    maxHeapAllocationPercent: 0.22,
                    minBufferMemoryReservePercent: 0.18,
                    minBackBufferMemoryReservePercent: 0.22,
                    cacheSizeMB: 0,
                  } as any,
                }}
                paused={paused}
                rate={effectiveRate}
                volume={effectiveVolume}
                bufferingStrategy={BufferingStrategyType.DEPENDING_ON_MEMORY}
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
                onLoadStart={() => {
                  streamLoadedRef.current = false;
                  setBuffering(true);
                }}
                onLoad={d => {
                  streamLoadedRef.current = true;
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
                  const tag = findNodeHandle(videoHostRef.current);
                  if (tag && NativeModules.VideoDecoder?.getStatus) {
                    void NativeModules.VideoDecoder.getStatus(tag)
                      .then((st: any) => {
                        if (st?.mode === 'software' || st?.mode === 'hardware') {
                          setDecoderMode(st.mode);
                        }
                      })
                      .catch(() => {});
                  }
                }}
                onProgress={p => {
                  const cur = Math.max(0, p?.currentTime || 0);
                  positionRef.current = cur;
                  if (controlsVisibleRef.current || Boolean(activeStream?.skip?.length)) {
                    setPosition(cur);
                    if (typeof p?.playableDuration === 'number') setBufferedPos(p.playableDuration);
                  }
                  if (partyRole === 'host' && partyStatus === 'connected') {
                    publishHostState({
                      playing: !paused,
                      positionSec: cur,
                      episodeLink,
                      episodeTitle,
                      infoLink,
                      provider,
                      title,
                      poster,
                      type,
                    });
                  }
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

      {/* 2. Top/Bottom Scrim matching airy Vega + Liquid Glass preview */}
      {controlsVisible && !locked && !loading ? (
        <LinearGradient
          pointerEvents="none"
          colors={[
            'rgba(0,0,0,0.62)',
            'rgba(0,0,0,0.14)',
            'transparent',
            'transparent',
            'rgba(0,0,0,0.22)',
            'rgba(0,0,0,0.78)',
          ]}
          locations={[0, 0.22, 0.4, 0.6, 0.76, 1]}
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

      {/* 5. Center Play / Pause Button (Crisp frosted circle, zero square clip artifacts) */}
      {!loading && controlsVisible && !locked && !streamFetchError && !playbackError ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            paddingBottom: 18,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 29,
          }}>
          <Pressable
            onPress={() => {
              setPaused(p => !p);
              setControlTimeout();
            }}
            hitSlop={16}>
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                backgroundColor: 'rgba(20, 22, 28, 0.42)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.30)',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}>
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.10)']}
                locations={[0, 0.45, 1]}
                start={{x: 0.05, y: 0}}
                end={{x: 0.92, y: 1}}
                style={[StyleSheet.absoluteFill, {borderRadius: 38}]}
              />
              {buffering ? (
                <LumeoStreamLoader size={46} accentColor={theme.amberEnd} />
              ) : paused ? (
                <Play size={32} color="#FFFFFF" fill="#FFFFFF" />
              ) : (
                <Pause size={32} color="#FFFFFF" fill="#FFFFFF" />
              )}
            </View>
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
            paddingBottom: 18,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 29,
          }}>
          <LumeoStreamLoader size={54} accentColor={theme.amberEnd} />
        </View>
      ) : null}

      {/* 6. Top Controls Row (Airy Vega Back + Borderless Title Left, Frosted Tool Rail Right) */}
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
            gap: 14,
            zIndex: 32,
          }}>
          <View style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12}}>
            <Pressable onPress={onBack} hitSlop={10}>
              <PlayerGlassSurface
                radius={19}
                baseBg="rgba(255,255,255,0.09)"
                borderColor="rgba(255,255,255,0.15)"
                style={{width: 38, height: 38, alignItems: 'center', justifyContent: 'center'}}>
                <ArrowLeft size={19} color="#FFF" />
              </PlayerGlassSurface>
            </Pressable>
            <View style={{flex: 1, minWidth: 0}}>
              <Text
                numberOfLines={1}
                style={{color: '#FFF', fontSize: 16, fontWeight: '700', letterSpacing: -0.2}}>
                {title}
              </Text>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2}}>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: '#4ade80',
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    color: 'rgba(255,255,255,0.68)',
                    fontSize: 12,
                    fontWeight: '500',
                    flexShrink: 1,
                  }}>
                  {[
                    episodeTitle,
                    activeStream?.server || 'Auto',
                    activeResolutionLabel !== t('server') ? activeResolutionLabel : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </View>
          </View>

          <PlayerGlassSurface
            radius={20}
            baseBg="rgba(20, 22, 28, 0.44)"
            borderColor="rgba(255, 255, 255, 0.18)"
            style={{
              height: 40,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 6,
              gap: 6,
            }}>
            {partyRole !== 'idle' ? (
              <Pressable onPress={() => setActiveSheet('more')} hitSlop={6}>
                <View
                  style={{
                    height: 28,
                    paddingHorizontal: 8,
                    borderRadius: 14,
                    backgroundColor: 'rgba(52, 211, 153, 0.22)',
                    borderWidth: 1,
                    borderColor: 'rgba(52, 211, 153, 0.5)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}>
                  <Users size={13} color="#34D399" />
                  <Text style={{color: '#34D399', fontSize: 10.5, fontWeight: '800'}}>
                    {partyPeersCount + 1}
                  </Text>
                </View>
              </Pressable>
            ) : null}
            {showCtrl('sleep') ? (
              <Pressable onPress={() => setActiveSheet('sleep')} hitSlop={6}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    backgroundColor:
                      sleepMinutes > 0 || sleepEndOfEpisode || activeSheet === 'sleep'
                        ? 'rgba(255,255,255,0.22)'
                        : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Moon size={17} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : null}
            {showCtrl('lock') ? (
              <Pressable
                onPress={() => {
                  setLocked(true);
                  setControlsVisible(false);
                  setShowUnlockBtn(true);
                }}
                hitSlop={6}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Lock size={17} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : null}
            {showCtrl('rotate') ? (
              <Pressable
                onPress={() => {
                  const next = !landscape;
                  setLandscape(next);
                  saveTitlePlayerPrefs(infoLink, {orientation: next ? 'landscape' : 'portrait'});
                  showToast('Orientation toggled');
                }}
                hitSlop={6}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <RotateCw size={17} color="#FFFFFF" />
                </View>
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
                  } else {
                    showToast('Searching for TVs nearby…');
                  }
                  setControlTimeout();
                }}
                hitSlop={6}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Cast size={17} color="#FFFFFF" />
                </View>
              </Pressable>
            ) : null}
            <View
              style={{
                width: 1,
                height: 16,
                backgroundColor: 'rgba(255,255,255,0.22)',
                marginHorizontal: 2,
              }}
            />
            {showCtrl('decoder') ? (
              <Pressable onPress={() => void handleToggleDecoder()} hitSlop={6}>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 7,
                    borderWidth: 1.4,
                    borderColor: 'rgba(255,255,255,0.65)',
                    backgroundColor:
                      decoderMode === 'software' ? 'rgba(255,255,255,0.22)' : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 0.3}}>
                    {decoderMode === 'software' ? 'SW' : 'HW'}
                  </Text>
                </View>
              </Pressable>
            ) : null}
            <Pressable onPress={() => setActiveSheet('more')} hitSlop={6}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor:
                    activeSheet === 'more' || pictureMode !== 'standard'
                      ? 'rgba(255,255,255,0.22)'
                      : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Sparkles size={17} color="#FFFFFF" />
              </View>
            </Pressable>
          </PlayerGlassSurface>
        </View>
      ) : null}

      {/* First-Time / Replayed Gesture Guide Overlay */}
      {showGestureGuide && !loading && !locked && !streamFetchError && !playbackError ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: topPad + 54,
            left: horizPad,
            right: horizPad,
            alignItems: 'center',
            zIndex: 45,
          }}>
          <PlayerGlassSurface
            radius={20}
            baseBg="rgba(16, 18, 24, 0.86)"
            borderColor="rgba(255, 255, 255, 0.22)"
            style={{paddingHorizontal: 16, paddingVertical: 12, maxWidth: 460, gap: 8}}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
              <Text style={{color: '#FFF', fontSize: 13.5, fontWeight: '800'}}>
                Player Gestures
              </Text>
              <Pressable
                onPress={() => {
                  settingsStorage.setSeenPlayerGuide(true);
                  setShowGestureGuide(false);
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 12,
                  backgroundColor: theme.amberEnd,
                }}>
                <Text style={{color: theme.amberInk, fontSize: 11.5, fontWeight: '800'}}>Got it</Text>
              </Pressable>
            </View>
            <Text style={{color: 'rgba(255,255,255,0.78)', fontSize: 12, lineHeight: 17}}>
              Left edge drag: Brightness · Right edge drag: Volume · Double-tap sides: Seek ±{seekStep}s · Hold center: 2× Speed · Pinch: Zoom
            </Text>
          </PlayerGlassSurface>
        </View>
      ) : null}

      {/* Floating Top-Center Liquid Glass Toast */}
      {playerToast ? (
        <Animated.View
          pointerEvents="none"
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(180)}
          style={{
            position: 'absolute',
            top: topPad,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 85,
          }}>
          <PlayerGlassSurface
            radius={22}
            baseBg="rgba(22, 24, 32, 0.84)"
            borderColor="rgba(255, 255, 255, 0.22)"
            style={{paddingHorizontal: 18, paddingVertical: 8}}>
            <Text style={{color: '#FFFFFF', fontSize: 13, fontWeight: '600'}}>{playerToast}</Text>
          </PlayerGlassSurface>
        </Animated.View>
      ) : null}

      {/* 7. Bottom Unified Frosted Dock (Seekbar + Clean Action Strip) */}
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
          <PlayerGlassSurface
            radius={22}
            baseBg="rgba(16, 18, 24, 0.56)"
            borderColor="rgba(255, 255, 255, 0.15)"
            clipContent={false}
            style={{
              paddingHorizontal: 14,
              paddingTop: 10,
              paddingBottom: 6,
              gap: 7,
            }}>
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
          </PlayerGlassSurface>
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
                showToast('Controls unlocked');
              }}
              style={{marginBottom: Math.max(24, botPad + 16)}}>
              <PlayerGlassSurface
                radius={24}
                style={{
                  paddingHorizontal: 22,
                  paddingVertical: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                }}>
                <Unlock size={18} color="#FFF" />
                <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>{t('unlockScreen')}</Text>
              </PlayerGlassSurface>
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

      {/* 11. Centered Liquid Glass Popup Sheet */}
      {activeSheet ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.34)',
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
            entering={ZoomIn.duration(200).easing(Easing.bezier(0.22, 1.08, 0.36, 1))}
            style={{
              width: Math.min(
                activeSheet === 'server' ? 610 : activeSheet === 'more' ? 500 : 380,
                winW * 0.90,
              ),
              height:
                activeSheet === 'speed' || activeSheet === 'sleep'
                  ? Math.min(340, Math.round(winH * 0.86))
                  : activeSheet === 'server'
                    ? Math.min(350, Math.round(winH * 0.86))
                    : winH < 500
                      ? Math.min(340, Math.round(winH * 0.88))
                      : Math.min(450, Math.round(winH * 0.82)),
              borderRadius: 26,
              backgroundColor: 'rgba(20, 22, 30, 0.58)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.20)',
              paddingHorizontal: 20,
              paddingTop: 16,
              paddingBottom: 16,
              overflow: 'hidden',
            }}>
            <NativeLiquidGlassView
              pointerEvents="none"
              cornerRadius={26}
              blurRadius={24}
              refractionHeight={14}
              refractionAmount={22}
              darkMode
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.08)']}
              locations={[0, 0.45, 1]}
              start={{x: 0.05, y: 0}}
              end={{x: 0.92, y: 1}}
              style={[StyleSheet.absoluteFill, {borderRadius: 26}]}
            />
            <View style={{flex: 1}}>
              <View style={{position: 'relative', justifyContent: 'center', alignItems: 'center', marginBottom: 12, minHeight: 30}}>
                <Text style={{color: '#FFF', fontSize: 16, fontWeight: '700', textAlign: 'center'}}>
                  {activeSheet === 'server'
                    ? 'Server & Quality'
                    : activeSheet === 'audio'
                      ? t('audio')
                      : activeSheet === 'subtitles'
                        ? t('subtitles')
                        : activeSheet === 'speed'
                          ? 'Playback speed'
                          : activeSheet === 'more'
                            ? 'Player Settings'
                            : 'Sleep timer'}
                </Text>
                <Pressable onPress={() => setActiveSheet(null)} hitSlop={10} style={{position: 'absolute', right: 0}}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 15,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.16)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <X size={15} color="#FFFFFF" />
                  </View>
                </Pressable>
              </View>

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
                      <PlayerSheetSectionLabel label="Sound Profile" />
                      <View style={{flexDirection: 'row', gap: 8}}>
                        {(
                          [
                            {id: 'standard', label: 'Standard'},
                            {id: 'dialogue', label: 'Dialogue Boost'},
                            {id: 'night', label: 'Night Soft'},
                          ] as const
                        ).map(p => (
                          <PlayerSheetPill
                            key={p.id}
                            flex
                            label={p.label}
                            selected={audioProfile === p.id}
                            onPress={() => setAudioProfile(p.id)}
                          />
                        ))}
                      </View>
                      <PlayerSheetCard style={{paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                        <View>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>Audio delay</Text>
                          <Text style={{color: 'rgba(255,255,255,0.56)', fontSize: 11, marginTop: 1}}>
                            Sync offset in milliseconds
                          </Text>
                        </View>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                          <Pressable
                            onPress={() => setAudioDelayMs(d => d - 100)}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              backgroundColor: 'rgba(255,255,255,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(255,255,255,0.16)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{color: '#FFF', fontWeight: '700', fontSize: 15}}>-</Text>
                          </Pressable>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, fontVariant: ['tabular-nums'], minWidth: 54, textAlign: 'center'}}>
                            {audioDelayMs > 0 ? `+${audioDelayMs}ms` : `${audioDelayMs}ms`}
                          </Text>
                          <Pressable
                            onPress={() => setAudioDelayMs(d => d + 100)}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              backgroundColor: 'rgba(255,255,255,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(255,255,255,0.16)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{color: '#FFF', fontWeight: '700', fontSize: 15}}>+</Text>
                          </Pressable>
                        </View>
                      </PlayerSheetCard>
                      {audioTracks.length > 0 ? (
                        <>
                          <PlayerSheetSectionLabel label={`Audio Tracks (${audioTracks.length})`} />
                          {audioTracks.map((tr, idx) => {
                            const formatted = formatAudioTrackLabel(tr, idx);
                            const active =
                              selectedAudioIdx === tr.index ||
                              (selectedAudioIdx === undefined && idx === 0);
                            return (
                              <PlayerSheetRow
                                key={`${tr.index}_${idx}`}
                                title={formatted.label}
                                selected={active}
                                onPress={() => {
                                  setSelectedAudioIdx(tr.index);
                                  setActiveSheet(null);
                                  showToast(`Audio: ${formatted.short}`);
                                }}
                              />
                            );
                          })}
                        </>
                      ) : (
                        <PlayerSheetCard style={{padding: 12}}>
                          <Text style={{color: 'rgba(255,255,255,0.68)', fontSize: 12.5, lineHeight: 17}}>
                            Single default audio track in this stream. Switch server if Hindi/English dual feeds are listed.
                          </Text>
                        </PlayerSheetCard>
                      )}

                      {streamLanguageOptions.length > 0 ? (
                        <>
                          <PlayerSheetSectionLabel label={`Language Feeds (${streamLanguageOptions.length})`} />
                          {streamLanguageOptions.map(opt => (
                            <PlayerSheetRow
                              key={`lang_srv_${opt.streamIndex}`}
                              title={opt.languageLabel}
                              subtitle={[opt.server, opt.quality].filter(Boolean).join(' · ')}
                              selected={selectedSrv === opt.streamIndex}
                              onPress={() => {
                                switchToServer(opt.streamIndex);
                                setActiveSheet(null);
                                showToast(`Switched feed: ${opt.shortLabel}`);
                              }}
                            />
                          ))}
                        </>
                      ) : null}

                      <PlayerSheetSectionLabel label="Preferred Language" />
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                        {QUICK_AUDIO_PREFS.map(pref => (
                          <PlayerSheetPill
                            key={pref.code}
                            label={pref.label}
                            selected={prefAudioLang === pref.code}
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
                          />
                        ))}
                      </View>
                    </>
                  ) : activeSheet === 'speed' ? (
                    <View style={{gap: 2}}>
                      {[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => (
                        <PlayerSheetRow
                          key={v}
                          title={`${v.toFixed(v % 0.5 === 0 && v !== 0.75 && v !== 1.25 ? 1 : 2)}x`}
                          subtitle={
                            v === 1
                              ? 'Normal pace'
                              : v < 1
                                ? 'Slower playback'
                                : v >= 1.5
                                  ? 'Fast skim'
                                  : 'Slightly faster'
                          }
                          selected={speed === v}
                          onPress={() => {
                            setSpeed(v);
                            settingsStorage.setPlaybackSpeed(v);
                            setActiveSheet(null);
                            showToast(`Speed: ${v}x`);
                          }}
                        />
                      ))}
                    </View>
                  ) : activeSheet === 'sleep' ? (
                    <View style={{gap: 2}}>
                      {[0, 15, 30, 45, 60].map(m => (
                        <PlayerSheetRow
                          key={m}
                          title={m === 0 ? 'Off' : `${m} min`}
                          selected={sleepMinutes === m && !sleepEndOfEpisode}
                          onPress={() => {
                            setSleepMinutes(m);
                            setSleepEndOfEpisode(false);
                            setActiveSheet(null);
                            showToast(m === 0 ? 'Sleep timer off' : `Sleep in ${m} min`);
                          }}
                        />
                      ))}
                      {nextEpisode ? (
                        <PlayerSheetRow
                          title="End of episode"
                          selected={sleepEndOfEpisode}
                          onPress={() => {
                            const next = !sleepEndOfEpisode;
                            setSleepEndOfEpisode(next);
                            setSleepMinutes(0);
                            setActiveSheet(null);
                            showToast(next ? 'Sleep at end of episode' : 'Sleep timer off');
                          }}
                        />
                      ) : null}
                    </View>
                  ) : activeSheet === 'more' ? (
                    <>
                      <PlayerSheetSectionLabel label="Watch Together" />
                      <PlayerSheetCard
                        style={{
                          paddingHorizontal: 13,
                          paddingVertical: 11,
                          marginBottom: 8,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                        }}>
                        <View style={{flex: 1}}>
                          <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13}}>
                            {partyRole === 'host'
                              ? `Hosting Party (${partyPeersCount + 1} watching)`
                              : partyRole === 'guest'
                                ? 'Synced to Watch Party Host'
                                : 'Start Watch Party'}
                          </Text>
                          <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.56)', fontSize: 11}}>
                            {partyRole !== 'idle' && partyRoom && partyCode
                              ? `Code: WT:${partyRoom}:${partyCode}`
                              : 'Invite friends to watch in real-time sync'}
                          </Text>
                        </View>
                        {partyRole === 'host' && partyShareUrl ? (
                          <View style={{flexDirection: 'row', gap: 6}}>
                            <Pressable
                              onPress={() => {
                                void Share.share({
                                  title: `Watch Together: ${title}`,
                                  message: `Join my Lumeo Watch Party for "${title}"!\n${partyShareUrl}\n\nCode: WT:${partyRoom}:${partyCode}`,
                                }).catch(() => {});
                              }}
                              style={{
                                paddingHorizontal: 11,
                                paddingVertical: 6,
                                borderRadius: 12,
                                backgroundColor: '#F59E0B',
                              }}>
                              <Text style={{color: '#111', fontWeight: '900', fontSize: 11.5}}>
                                Invite
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                leaveParty();
                                showToast('Watch Party ended');
                              }}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 12,
                                backgroundColor: 'rgba(239,68,68,0.22)',
                              }}>
                              <Text style={{color: '#FCA5A5', fontWeight: '800', fontSize: 11.5}}>
                                End
                              </Text>
                            </Pressable>
                          </View>
                        ) : partyRole === 'guest' ? (
                          <Pressable
                            onPress={() => {
                              leaveParty();
                              showToast('Left Watch Party');
                            }}
                            style={{
                              paddingHorizontal: 11,
                              paddingVertical: 6,
                              borderRadius: 12,
                              backgroundColor: 'rgba(239,68,68,0.22)',
                            }}>
                            <Text style={{color: '#FCA5A5', fontWeight: '800', fontSize: 11.5}}>
                              Leave
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={async () => {
                              const res = await startHostParty({
                                provider,
                                infoLink,
                                episodeLink,
                                title,
                                episodeTitle,
                                poster,
                                type,
                              });
                              if (res.ok && res.shareUrl) {
                                void Share.share({
                                  title: `Watch Together: ${title}`,
                                  message: `Join my Lumeo Watch Party for "${title}"!\n${res.shareUrl}\n\nCode: ${res.compactCode}`,
                                }).catch(() => {});
                              } else {
                                showToast(res.error || 'Could not create Watch Party');
                              }
                            }}
                            style={{
                              paddingHorizontal: 12,
                              paddingVertical: 6,
                              borderRadius: 12,
                              backgroundColor: '#F59E0B',
                            }}>
                            <Text style={{color: '#111', fontWeight: '900', fontSize: 11.5}}>
                              Create & Invite
                            </Text>
                          </Pressable>
                        )}
                      </PlayerSheetCard>
                      <PlayerSheetSectionLabel label="Controls & Visuals" />
                      <View style={{flexDirection: winW > winH ? 'row' : 'column', flexWrap: 'wrap', gap: 8}}>
                        <PlayerSheetCard
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            paddingHorizontal: 13,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <View style={{flex: 1, paddingRight: 8}}>
                            <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Hold for 2× Speed</Text>
                            <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.56)', fontSize: 11}}>
                              Long-press when hidden
                            </Text>
                          </View>
                          <GlassToggle
                            value={hold2xEnabled}
                            activeTrackColor="#FFFFFF"
                            activeThumbColor="#111217"
                            onValueChange={v => {
                              setHold2xEnabled(v);
                              settingsStorage.setHold2xEnabled(v);
                            }}
                          />
                        </PlayerSheetCard>
                        <PlayerSheetCard
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            paddingHorizontal: 13,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            {t('swipeGestures')}
                          </Text>
                          <GlassToggle
                            value={swipeEnabled}
                            activeTrackColor="#FFFFFF"
                            activeThumbColor="#111217"
                            onValueChange={v => {
                              setSwipeEnabled(v);
                              settingsStorage.setSwipeGesturesEnabled(v);
                            }}
                          />
                        </PlayerSheetCard>
                        <PlayerSheetCard
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            paddingHorizontal: 13,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            Ambient Glow
                          </Text>
                          <GlassToggle
                            value={ambientGlow}
                            activeTrackColor="#FFFFFF"
                            activeThumbColor="#111217"
                            onValueChange={v => {
                              setAmbientGlow(v);
                              settingsStorage.setAmbientGlowEnabled(v);
                            }}
                          />
                        </PlayerSheetCard>
                        <PlayerSheetCard
                          style={{
                            width: winW > winH ? '49%' : '100%',
                            paddingHorizontal: 13,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13, flex: 1, paddingRight: 8}}>
                            Hide Seek Buttons
                          </Text>
                          <GlassToggle
                            value={hideSeekButtons}
                            activeTrackColor="#FFFFFF"
                            activeThumbColor="#111217"
                            onValueChange={v => {
                              setHideSeekButtons(v);
                              settingsStorage.setHideSeekButtons(v);
                            }}
                          />
                        </PlayerSheetCard>
                      </View>
                      <PlayerSheetSectionLabel label="Picture Mode" />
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
                          <PlayerSheetPill
                            key={pm.id}
                            label={pm.label}
                            selected={pictureMode === pm.id}
                            onPress={() => setPictureMode(pm.id)}
                          />
                        ))}
                      </View>
                    </>
                  ) : (
                    /* Subtitles sheet */
                    <>
                      <PlayerSheetRow
                        title="Off"
                        selected={subDisabled}
                        onPress={() => {
                          setSubDisabled(true);
                          setSelectedSubIdx(undefined);
                          setActiveSheet(null);
                          showToast('Subtitles: Off');
                        }}
                      />
                      <PlayerSheetCard style={{paddingHorizontal: 13, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Subtitle delay</Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                          <Pressable
                            onPress={() => {
                              const next = Number((subOffset - 0.5).toFixed(1));
                              setSubOffset(next);
                              saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                            }}
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 15,
                              backgroundColor: 'rgba(255,255,255,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(255,255,255,0.16)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{color: '#FFF', fontWeight: '700'}}>-</Text>
                          </Pressable>
                          <Text style={{color: '#FFF', fontWeight: '700', fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'center'}}>
                            {subOffset > 0 ? `+${subOffset}s` : `${subOffset}s`}
                          </Text>
                          <Pressable
                            onPress={() => {
                              const next = Number((subOffset + 0.5).toFixed(1));
                              setSubOffset(next);
                              saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                            }}
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 15,
                              backgroundColor: 'rgba(255,255,255,0.12)',
                              borderWidth: 1,
                              borderColor: 'rgba(255,255,255,0.16)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{color: '#FFF', fontWeight: '700'}}>+</Text>
                          </Pressable>
                        </View>
                      </PlayerSheetCard>
                      <View style={{flexDirection: 'row', gap: 8}}>
                        <PlayerSheetPill
                          flex
                          label={t('localSubtitle')}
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
                        />
                        <PlayerSheetPill
                          flex
                          disabled={translatingSub}
                          selected={translatingSub}
                          label={
                            translatingSub
                              ? t('translating')
                              : `${t('translateSubtitles')} (${appLang === 'en' ? 'Hindi' : appLangMeta.nativeName})`
                          }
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
                        />
                      </View>
                      <View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}>
                        <TextInput
                          value={subQuery}
                          onChangeText={setSubQuery}
                          onSubmitEditing={() => void searchOpenSubtitles()}
                          placeholder="Search OpenSubtitles..."
                          placeholderTextColor="rgba(255,255,255,0.45)"
                          style={{
                            flex: 1,
                            height: 40,
                            borderRadius: 14,
                            paddingHorizontal: 13,
                            backgroundColor: 'rgba(255,255,255,0.065)',
                            borderWidth: 1,
                            borderColor: 'rgba(255,255,255,0.12)',
                            color: '#FFF',
                            fontSize: 13,
                          }}
                        />
                        <Pressable
                          onPress={() => void searchOpenSubtitles()}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 14,
                            backgroundColor: 'rgba(255,255,255,0.16)',
                            borderWidth: 1,
                            borderColor: 'rgba(255,255,255,0.28)',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Search size={16} color="#FFFFFF" />
                        </Pressable>
                      </View>
                      {validTextTracks.length > 0 ? (
                        <PlayerSheetSectionLabel label={`Subtitle Tracks (${validTextTracks.length})`} />
                      ) : null}
                      {validTextTracks.map((tr, i) => (
                        <PlayerSheetRow
                          key={`${tr.uri}_${i}`}
                          title={tr.title}
                          selected={!subDisabled && selectedSubIdx === i}
                          onPress={() => {
                            setSubDisabled(false);
                            setSelectedSubIdx(i);
                            setActiveSheet(null);
                            showToast(`Subtitles: ${tr.title}`);
                          }}
                        />
                      ))}
                      {subResults.map((sub, i) => (
                        <PlayerSheetRow
                          key={sub.IDSubtitleFile || i}
                          title={sub.MovieName || subQuery}
                          subtitle={`${sub.LanguageName} · ${sub.InfoReleaseGroup || 'SRT'}`}
                          onPress={() => {
                            const uri = String(sub.SubDownloadLink || '').replace(/\.gz$/, '');
                            if (uri) {
                              setSubDisabled(false);
                              setExtraSubUri(uri);
                              setActiveSheet(null);
                              showToast(`Loaded ${sub.LanguageName || 'Subtitle'}`);
                            }
                          }}
                        />
                      ))}
                    </>
                  )}
                </ScrollView>
              )}
            </View>
          </Animated.View>
        </View>
      ) : null}

      {/* 12. Edge-to-Edge Right Slide-Over Episodes Drawer (Matching Original Vega & Preview) */}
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
            zIndex: 75,
          }}>
          <Pressable style={{flex: 1}} onPress={() => setShowEpisodesDrawer(false)} />
          <Animated.View
            entering={SlideInRight.duration(220)}
            style={{
              width: Math.min(360, winW * 0.84),
              height: '100%',
              flexShrink: 0,
              backgroundColor: 'rgba(12, 13, 17, 0.95)',
              borderLeftWidth: 1,
              borderColor: 'rgba(255,255,255,0.14)',
              paddingTop: Math.max(16, topPad),
              paddingBottom: Math.max(14, botPad),
              paddingHorizontal: 14,
              paddingRight: Math.max(14, insets.right),
            }}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <ListVideo size={18} color="#FFFFFF" />
                <Text style={{color: '#FFF', fontSize: 16, fontWeight: '700'}}>
                  {t('episodes')}
                </Text>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: 'rgba(255,255,255,0.12)',
                  }}>
                  <Text style={{color: 'rgba(255,255,255,0.72)', fontSize: 11.5, fontWeight: '700'}}>
                    {allEpisodes.length}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setShowEpisodesDrawer(false)} hitSlop={10}>
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: 'rgba(255,255,255,0.10)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <X size={16} color="#FFF" />
                </View>
              </Pressable>
            </View>
            {allEpisodes.length > 6 ? (
              <TextInput
                value={episodeFilter}
                onChangeText={setEpisodeFilter}
                placeholder="Filter episodes..."
                placeholderTextColor="rgba(255,255,255,0.40)"
                style={{
                  height: 36,
                  borderRadius: 10,
                  paddingHorizontal: 11,
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.12)',
                  color: '#FFF',
                  fontSize: 12.5,
                  marginBottom: 10,
                }}
              />
            ) : null}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingBottom: 24}}>
              {filteredEpisodes.map((ep, idx) => {
                const cur = ep.link === episodeLink;
                const thumb = ep.image || poster;
                return (
                  <Pressable
                    key={`${ep.link}_${idx}`}
                    onPress={() => {
                      setShowEpisodesDrawer(false);
                      onSwitchEpisode(ep);
                    }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        padding: 8,
                        borderRadius: 14,
                        backgroundColor: cur ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.05)',
                        borderWidth: 1.5,
                        borderColor: cur ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.08)',
                      }}>
                      <View
                        style={{
                          width: 92,
                          height: 54,
                          borderRadius: 9,
                          backgroundColor: 'rgba(255,255,255,0.08)',
                          overflow: 'hidden',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        {thumb ? (
                          <Image
                            source={{uri: thumb}}
                            resizeMode="cover"
                            style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
                          />
                        ) : null}
                        {cur ? (
                          <View
                            style={{
                              width: 26,
                              height: 26,
                              borderRadius: 13,
                              backgroundColor: 'rgba(255,255,255,0.92)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Play size={12} color="#111111" fill="#111111" />
                          </View>
                        ) : null}
                      </View>
                      <View style={{flex: 1, minWidth: 0}}>
                        <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>
                          {ep.title}
                        </Text>
                        {ep.description ? (
                          <Text
                            numberOfLines={2}
                            style={{color: 'rgba(255,255,255,0.68)', fontSize: 11, lineHeight: 15, marginTop: 2}}>
                            {ep.description}
                          </Text>
                        ) : null}
                      </View>
                    </View>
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
