import React, {Component, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInRight,
  runOnJS,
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
import * as Brightness from 'expo-brightness';
import * as DocumentPicker from 'expo-document-picker';
import * as NavigationBar from 'expo-navigation-bar';
import * as VideoThumbnails from 'expo-video-thumbnails';
import {VolumeManager} from 'react-native-volume-manager';
import Orientation from 'react-native-orientation-locker';
import LinearGradient from 'react-native-linear-gradient';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import axios from 'axios';
import {
  ArrowLeft,
  Cast,
  Check,
  Clock,
  Cpu,
  ExternalLink,
  FastForward,
  Gauge,
  Hand,
  Headphones,
  HelpCircle,
  ListVideo,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  MoveHorizontal,
  Pause,
  Play,
  Rewind,
  RotateCw,
  Search,
  Server,
  SkipForward,
  SlidersHorizontal,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  X,
} from 'lucide-react-native';
import {LumeoStreamLoader} from '../../design-system/components/LumeoStreamLoader';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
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
  getTitlePlayerPrefs,
  saveTitlePlayerPrefs,
  useMiniPlayerStore,
  type VideoFitMode,
} from '../../engine/player/playbackPrefsStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {EpisodeLink, Stream} from '../../engine/providers/types';
import {recordTasteSignal} from '../../engine/recommendations/smartPicker';
import {settingsStorage} from '../../engine/storage/settingsStore';

interface PlayerScreenProps {
  infoLink: string;
  episodeLink: string;
  provider: string;
  title: string;
  episodeTitle?: string;
  poster?: string;
  type: string;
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

const GUIDE_STEPS = [
  {
    title: 'Long-Press & Drag to Scrub',
    desc: 'Press and hold anywhere on the screen, then slide left or right to smoothly scrub forward or backward through any movie or episode.',
    badge: 'HOLD + SLIDE',
  },
  {
    title: 'Double-Tap Quick Seek',
    desc: 'Double-tap the left or right half of the player to jump backward or forward by your seek interval.',
    badge: 'DOUBLE TAP',
  },
  {
    title: 'Edge Swipe Brightness & Volume',
    desc: 'Slide up or down on the left side for Brightness, and the right side for Volume.',
    badge: 'EDGE SWIPE',
  },
  {
    title: 'Servers, Speed & Subtitles',
    desc: 'Tap Servers to switch playback mirrors anytime, Subtitles for OpenSubtitles & sync, or Speed / Fit in the top bar.',
    badge: 'IN-PLAYER TOOLS',
  },
  {
    title: 'Screen Lock & Episodes',
    desc: 'Lock touches while watching, or open Episodes to jump to any chapter without leaving fullscreen.',
    badge: 'LOCK & CHAPTERS',
  },
];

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

const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}`;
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
  const recordProgress = useLibraryStore(s => s.recordProgress);
  const setMiniPlayer = useMiniPlayerStore(s => s.setActive);

  const savedPrefs = useMemo(() => getTitlePlayerPrefs(infoLink), [infoLink]);
  const seekStep = settingsStorage.getSeekInterval();
  const [hideSeekButtons, setHideSeekButtons] = useState(() => settingsStorage.isHideSeekButtons());
  const [showRemaining, setShowRemaining] = useState(() => settingsStorage.isShowRemainingTime());
  const prefAudioLang = settingsStorage.getPreferredAudioLang();
  const prefSubLang = settingsStorage.getPreferredSubLang();
  const [swipeEnabled, setSwipeEnabled] = useState(() => settingsStorage.isSwipeGesturesEnabled());
  const autoRotateEnabled = settingsStorage.isAutoRotatePlayer();
  const volumeBoost = settingsStorage.isVolumeBoostEnabled();
  const [ambientGlow, setAmbientGlow] = useState(() => settingsStorage.isAmbientGlowEnabled());
  const hiddenControls = useMemo(() => settingsStorage.getHiddenPlayerControls(), []);
  const showCtrl = useCallback((id: string) => !hiddenControls.includes(id), [hiddenControls]);
  const notifControls = settingsStorage.isNotificationControlsEnabled();
  const [subStyle, setSubStyle] = useState(() => settingsStorage.getSubtitleStyle());

  // Direct fullscreen landscape by default (real Vega player flow)
  const [landscape, setLandscape] = useState(savedPrefs.orientation !== 'portrait');
  const [streams, setStreams] = useState<Stream[]>([]);
  const [selectedSrv, setSelectedSrv] = useState(0);
  const [loading, setLoading] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const [fitMode, setFitMode] = useState<VideoFitMode>(
    savedPrefs.fitMode || settingsStorage.getDefaultFitMode(),
  );
  const [speed, setSpeed] = useState(() => settingsStorage.getPlaybackSpeed());
  const [position, setPosition] = useState(initialPosition);
  const [bufferedPos, setBufferedPos] = useState(0);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [videoCrashFallback, setVideoCrashFallback] = useState(false);
  const [useTexture, setUseTexture] = useState(false);

  // Drawers inside landscape player (Audio, Quality, Subtitles, Servers, Episodes, Speed, Fit, Sleep, More)
  const [activeDrawer, setActiveDrawer] = useState<
    'audio' | 'quality' | 'servers' | 'episodes' | 'subtitles' | 'speed' | 'fit' | 'sleep' | 'decoder' | 'more' | null
  >(null);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepEndOfEpisode, setSleepEndOfEpisode] = useState(false);

  // Tracks (Audio, Subtitles, Video Quality)
  const [audioTracks, setAudioTracks] = useState<Array<{index: number; title?: string; language?: string}>>([]);
  const [videoTracks, setVideoTracks] = useState<Array<{index?: number; width?: number; height?: number; bitrate?: number}>>([]);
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

  // Seekbar Storyboard Preview
  const [seekStoryboard, setSeekStoryboard] = useState<{
    sec: number;
    ratio: number;
    thumbUri?: string;
  } | null>(null);
  const thumbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbCacheRef = useRef<Record<number, string>>({});

  // First-time interactive guide
  const [guideStep, setGuideStep] = useState<number | null>(() =>
    settingsStorage.hasSeenPlayerGuide() ? null : 0,
  );

  // HUD indicators + Long-press timeline scrubber state
  const [brightnessHud, setBrightnessHud] = useState<number | null>(null);
  const [volumeHud, setVolumeHud] = useState<number | null>(null);
  const [seekRipple, setSeekRipple] = useState<string | null>(null);
  const [scrubOverlay, setScrubOverlay] = useState<{
    startSec: number;
    targetSec: number;
    durationSec: number;
  } | null>(null);

  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const positionRef = useRef(position);
  positionRef.current = position;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const resumePosRef = useRef(initialPosition);
  const failedServersRef = useRef<Set<number>>(new Set());

  const winWRef = useRef(winW);
  winWRef.current = winW;
  const edgeValRef = useRef<{side: 'left' | 'right'; val: number}>({side: 'left', val: 0.5});
  const scrubStartRef = useRef(0);
  const scrubActiveRef = useRef(false);

  const winWSV = useSharedValue(winW);
  const durationSV = useSharedValue(duration);
  const swipeEnabledSV = useSharedValue(swipeEnabled);
  const lockedSV = useSharedValue(locked);
  const longPressOpacity = useSharedValue(0);

  useEffect(() => {
    winWSV.value = winW;
  }, [winW, winWSV]);

  useEffect(() => {
    durationSV.value = duration;
  }, [duration, durationSV]);

  useEffect(() => {
    swipeEnabledSV.value = swipeEnabled;
  }, [swipeEnabled, swipeEnabledSV]);

  useEffect(() => {
    lockedSV.value = locked;
  }, [locked, lockedSV]);

  // Lock landscape & immersive bars on focus; restore portrait cleanly on leave
  useFocusEffect(
    useCallback(() => {
      try {
        navigation?.setOptions?.({
          orientation: autoRotateEnabled
            ? 'all'
            : landscape
              ? 'landscape'
              : 'portrait_up',
          statusBarHidden: true,
          navigationBarHidden: true,
        });
      } catch {}
      try {
        if (autoRotateEnabled) {
          Orientation?.unlockAllOrientations?.();
        } else if (landscape) {
          Orientation?.lockToLandscape?.();
        } else {
          Orientation?.lockToPortrait?.();
        }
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

  // Clean Android hardware back button handling
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (guideStep !== null) {
        settingsStorage.setSeenPlayerGuide(true);
        setGuideStep(null);
        return true;
      }
      if (activeDrawer) {
        setActiveDrawer(null);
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
  }, [guideStep, activeDrawer, locked, onBack]);

  // Fetch streams (supports local device files, Ask Local File First, Always Cast, & External Player)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setVideoCrashFallback(false);
    setSelectedSrv(0);

    const resolveStreams = async () => {
      try {
        // Direct local video file (picked via Load Local File or offline path)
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
          if (!cancelled) {
            setStreams([
              {
                server: 'Local Device File',
                link: episodeLink,
                type: ext,
                quality: 'Local',
              },
            ]);
          }
          return;
        }

        // Prefer finished offline copy if Ask Local File First is ON, and always keep it as fallback
        let localMatchStream: Stream | null = null;
        const offlineTask = useDownloadStore
          .getState()
          .items.find(
            t =>
              t.status === 'completed' &&
              t.filePath &&
              (t.link === episodeLink || t.title.toLowerCase() === title.toLowerCase()),
          );
        if (offlineTask?.filePath) {
          const localUri =
            offlineTask.filePath.startsWith('file://') ||
            offlineTask.filePath.startsWith('content://')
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
        if (localMatchStream && settingsStorage.isAskLocalFileFirst()) {
          list = [localMatchStream];
        } else {
          try {
            const remote = await providerManager.getStreams({
              providerValue: provider,
              link: episodeLink,
              type,
            });
            list = localMatchStream ? [...remote, localMatchStream] : remote;
          } catch (err) {
            if (localMatchStream) {
              list = [localMatchStream];
            } else {
              throw err;
            }
          }
        }
        if (cancelled) return;

        const excluded = settingsStorage.getExcludedQualities();
        const filtered = list.filter(
          s => !excluded.some(q => (s.quality || '').includes(q.replace('p', ''))),
        );
        const finalStreams = filtered.length > 0 ? filtered : list;
        setStreams(finalStreams);
        appAnalytics.track('play_start', {
          title,
          provider,
          media_type: type,
          quality: finalStreams[0]?.quality || 'Auto',
          is_offline:
            provider === 'local' ||
            Boolean(finalStreams[0]?.link?.startsWith('file://')),
        });

        if (settingsStorage.isExternalPlayer() && finalStreams[0]?.link) {
          void Linking.openURL(finalStreams[0].link).catch(() => {});
        } else if (settingsStorage.isAlwaysCastEnabled() && finalStreams[0]?.link) {
          void castService
            .playOnGoogleCast({
              url: finalStreams[0].link,
              title: episodeTitle ? `${title} · ${episodeTitle}` : title,
              poster,
            })
            .catch(() => {});
        }
      } catch (e: any) {
        if (!cancelled) {
          showToast(e?.message || 'Failed to resolve stream');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void resolveStreams();
    return () => {
      cancelled = true;
    };
  }, [provider, episodeLink, type, title, episodeTitle, poster]);

  // Track playback duration, drop-off %, and silent local taste reinforcement on exit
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
        recordTasteSignal({
          signal: 'bounce',
          title,
          mediaType: type,
        });
      }
    };
  }, [title, provider, type]);

  // Auto-hide controls after 4.5s
  const resetControlsTimer = useCallback(() => {
    if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    if (controlsVisible && !paused && !activeDrawer && !scrubOverlay && guideStep === null) {
      controlsTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 4500);
    }
  }, [controlsVisible, paused, activeDrawer, scrubOverlay, guideStep]);

  useEffect(() => {
    resetControlsTimer();
    return () => {
      if (controlsTimerRef.current) clearTimeout(controlsTimerRef.current);
    };
  }, [resetControlsTimer]);

  // Optional sleep timer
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

  const requestStoryboardThumb = useCallback(
    (sec: number, showBarStoryboard: boolean) => {
      const d = durationRef.current || 1;
      const ratio = Math.max(0, Math.min(1, sec / d));
      const bucket = Math.floor(sec / 5) * 5;
      const cachedThumb = thumbCacheRef.current[bucket];
      if (showBarStoryboard) {
        setSeekStoryboard({sec, ratio, thumbUri: cachedThumb});
      }
      if (cachedThumb || !activeStream?.link) return;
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
            if (showBarStoryboard) {
              setSeekStoryboard(prev => (prev ? {...prev, thumbUri: res.uri} : prev));
            }
          }
        } catch {}
      }, 150);
    },
    [activeStream?.link, cleanHeaders],
  );

  const handleSeek = useCallback((target: number) => {
    const maxD = durationRef.current > 0 ? durationRef.current : 999999;
    const clamped = Math.max(0, Math.min(maxD, target));
    try {
      videoRef.current?.seek(clamped);
    } catch {}
    setPosition(clamped);
  }, []);

  const triggerRippleSeek = useCallback(
    (delta: number) => {
      handleSeek(positionRef.current + delta);
      setSeekRipple(delta > 0 ? `+${delta}s` : `${delta}s`);
      setTimeout(() => setSeekRipple(null), 650);
      resetControlsTimer();
    },
    [handleSeek, resetControlsTimer],
  );

  // Edge swipe start/move handlers
  const beginEdgeSwipe = useCallback(async (x: number) => {
    const side = x < winWRef.current / 2 ? 'left' : 'right';
    let cur = 0.5;
    try {
      if (side === 'left' && Brightness?.getBrightnessAsync) {
        cur = await Brightness.getBrightnessAsync();
      } else if (side === 'right' && VolumeManager?.getVolume) {
        const res = await VolumeManager.getVolume();
        cur = typeof res === 'number' ? res : res?.volume ?? 0.5;
      }
    } catch {}
    edgeValRef.current = {side, val: Number.isFinite(cur) ? cur : 0.5};
  }, []);

  const moveEdgeSwipe = useCallback((dy: number) => {
    const delta = -dy / 220;
    const next = Math.max(0.03, Math.min(1, edgeValRef.current.val + delta));
    if (edgeValRef.current.side === 'left') {
      try {
        Brightness?.setBrightnessAsync?.(next)?.catch?.(() => {});
      } catch {}
      setBrightnessHud(Math.round(next * 100));
    } else {
      try {
        VolumeManager?.setVolume?.(next)?.catch?.(() => {});
      } catch {}
      setVolumeHud(Math.round(next * 100));
    }
  }, []);

  const endEdgeSwipe = useCallback(() => {
    setTimeout(() => {
      setBrightnessHud(null);
      setVolumeHud(null);
    }, 650);
  }, []);

  // Long-press + drag scrub helpers
  const startLongScrub = useCallback(() => {
    scrubActiveRef.current = true;
    scrubStartRef.current = positionRef.current;
    if (settingsStorage.isHapticEnabled()) {
      try {
        ReactNativeHapticFeedback.trigger('impactMedium', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      } catch {}
    }
    setScrubOverlay({
      startSec: positionRef.current,
      targetSec: positionRef.current,
      durationSec: durationRef.current || 1,
    });
  }, []);

  const updateLongScrub = useCallback((dx: number) => {
    if (!scrubActiveRef.current) return;
    const d = durationRef.current || 3600;
    // Map full screen drag to proportional seek range (minimum 180s span)
    const spanSec = Math.max(180, Math.min(d, 720));
    const deltaSec = (dx / Math.max(300, winWRef.current)) * spanSec;
    const targetSec = Math.max(0, Math.min(d, scrubStartRef.current + deltaSec));
    setScrubOverlay({
      startSec: scrubStartRef.current,
      targetSec,
      durationSec: d,
    });
  }, []);

  const commitLongScrub = useCallback(
    (dx: number) => {
      if (!scrubActiveRef.current) return;
      scrubActiveRef.current = false;
      const d = durationRef.current || 3600;
      const spanSec = Math.max(180, Math.min(d, 720));
      const deltaSec = (dx / Math.max(300, winWRef.current)) * spanSec;
      const targetSec = Math.max(0, Math.min(d, scrubStartRef.current + deltaSec));
      handleSeek(targetSec);
      if (settingsStorage.isHapticEnabled()) {
        try {
          ReactNativeHapticFeedback.trigger('selection', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        } catch {}
      }
      setScrubOverlay(null);
    },
    [handleSeek],
  );

  // RNGH Unified Gesture System on Video Overlay (worklet-safe with SharedValues)
  const toggleControlsFromWorklet = useCallback(() => {
    setControlsVisible(v => !v);
  }, []);

  const singleTap = useMemo(
    () =>
      Gesture.Tap()
        .maxDuration(240)
        .onEnd(() => {
          'worklet';
          if (lockedSV.value) return;
          runOnJS(toggleControlsFromWorklet)();
        }),
    [lockedSV, toggleControlsFromWorklet],
  );

  const doubleTap = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(2)
        .maxDuration(260)
        .onEnd(e => {
          'worklet';
          if (lockedSV.value) return;
          const delta = e.x < winWSV.value / 2 ? -seekStep : seekStep;
          runOnJS(triggerRippleSeek)(delta);
        }),
    [lockedSV, winWSV, seekStep, triggerRippleSeek],
  );

  const longPressScrub = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(320)
        .onStart(() => {
          'worklet';
          if (lockedSV.value) return;
          longPressOpacity.value = withTiming(1, {duration: 150});
          runOnJS(startLongScrub)();
        })
        .onUpdate(e => {
          'worklet';
          if (lockedSV.value) return;
          runOnJS(updateLongScrub)(e.translationX);
        })
        .onEnd(e => {
          'worklet';
          longPressOpacity.value = withTiming(0, {duration: 160});
          if (!lockedSV.value) runOnJS(commitLongScrub)(e.translationX);
        })
        .onFinalize(() => {
          'worklet';
          longPressOpacity.value = withTiming(0, {duration: 160});
        }),
    [lockedSV, longPressOpacity, startLongScrub, updateLongScrub, commitLongScrub],
  );

  const verticalSwipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-16, 16])
        .failOffsetX([-20, 20])
        .onStart(e => {
          'worklet';
          if (lockedSV.value || !swipeEnabledSV.value) return;
          runOnJS(beginEdgeSwipe)(e.x);
        })
        .onUpdate(e => {
          'worklet';
          if (lockedSV.value || !swipeEnabledSV.value) return;
          runOnJS(moveEdgeSwipe)(e.translationY);
        })
        .onFinalize(() => {
          'worklet';
          runOnJS(endEdgeSwipe)();
        }),
    [lockedSV, swipeEnabledSV, beginEdgeSwipe, moveEdgeSwipe, endEdgeSwipe],
  );

  const composedGesture = useMemo(
    () =>
      Gesture.Race(
        longPressScrub,
        verticalSwipe,
        Gesture.Exclusive(doubleTap, singleTap),
      ),
    [longPressScrub, verticalSwipe, doubleTap, singleTap],
  );

  // Horizontal drag on timeline seekbar with live Storyboard Preview
  const handleSeekBarScrubMove = useCallback(
    (x: number) => {
      const trackW = Math.max(100, winWRef.current - 150);
      const ratio = Math.max(0, Math.min(1, x / trackW));
      if (durationRef.current > 0) {
        const target = ratio * durationRef.current;
        setPosition(target);
        requestStoryboardThumb(target, true);
      }
    },
    [requestStoryboardThumb],
  );

  const handleSeekBarScrubEnd = useCallback(
    (x: number) => {
      const trackW = Math.max(100, winWRef.current - 150);
      const ratio = Math.max(0, Math.min(1, x / trackW));
      if (durationRef.current > 0) {
        handleSeek(ratio * durationRef.current);
      }
      setTimeout(() => setSeekStoryboard(null), 220);
      resetControlsTimer();
    },
    [handleSeek, resetControlsTimer],
  );

  const seekBarPan = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate(e => {
          'worklet';
          runOnJS(handleSeekBarScrubMove)(e.x);
        })
        .onEnd(e => {
          'worklet';
          runOnJS(handleSeekBarScrubEnd)(e.x);
        })
        .onFinalize(() => {
          'worklet';
          runOnJS(setSeekStoryboard)(null);
        }),
    [handleSeekBarScrubMove, handleSeekBarScrubEnd],
  );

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

  const resizeEnum =
    fitMode === 'cover'
      ? ResizeMode.COVER
      : fitMode === 'stretch'
        ? ResizeMode.STRETCH
        : ResizeMode.CONTAIN;

  const scrubAnimStyle = useAnimatedStyle(() => ({
    opacity: longPressOpacity.value,
  }));

  const currentGuide = guideStep !== null ? GUIDE_STEPS[guideStep] : null;

  return (
    <View style={{flex: 1, backgroundColor: '#000000'}}>
      <StatusBar hidden />

      {/* Fullscreen Video Layer inside non-collapsable SurfaceView wrapper (prevents Fabric crash) */}
      <View collapsable={false} style={{flex: 1, backgroundColor: '#000000'}}>
        {ambientGlow && poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={28}
            resizeMode="cover"
            resizeMethod="resize"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              opacity: 0.28,
            }}
          />
        ) : null}
        {!loading && activeStream?.link && playableMediaUri && !videoCrashFallback ? (
          <VideoErrorBoundary onFail={() => setVideoCrashFallback(true)}>
            <Video
              key={`${activeStream.link}_${selectedSrv}`}
              ref={videoRef}
              source={{
                uri: String(activeStream.link),
                ...(streamMediaType ? {type: streamMediaType} : {}),
                ...(cleanHeaders ? {headers: cleanHeaders} : {}),
                ...(validTextTracks.length > 0 ? {textTracks: validTextTracks} : {}),
                bufferConfig:
                  settingsStorage.getBufferPreset() === 'fast'
                    ? {minBufferMs: 2500, maxBufferMs: 15000, bufferForPlaybackMs: 800, bufferForPlaybackAfterRebufferMs: 1500}
                    : settingsStorage.getBufferPreset() === 'large'
                      ? {minBufferMs: 15000, maxBufferMs: 90000, bufferForPlaybackMs: 3000, bufferForPlaybackAfterRebufferMs: 6000}
                      : {minBufferMs: 5000, maxBufferMs: 45000, bufferForPlaybackMs: 1500, bufferForPlaybackAfterRebufferMs: 3000},
              }}
              paused={paused || guideStep !== null}
              rate={speed}
              volume={
                audioProfile === 'dialogue'
                  ? 1.5
                  : audioProfile === 'night'
                    ? 0.65
                    : volumeBoost
                      ? 1.35
                      : 1.0
              }
              showNotificationControls={notifControls}
              resizeMode={resizeEnum}
              useTextureView={useTexture}
              viewType={useTexture ? ViewType.TEXTURE : ViewType.SURFACE}
              progressUpdateInterval={1000}
              {...({
                subtitleDelayMs: Math.round(subOffset * 1000),
                audioDelayMs,
              } as any)}
              subtitleStyle={
                {
                  fontSize: subStyle.fontSize,
                  opacity: Math.max(0.05, subStyle.bgOpacity / 100),
                  paddingBottom: subStyle.bottomOffset,
                  textColor: withAlpha(subStyle.textColor, subStyle.textOpacity / 100),
                  fontFamily: subStyle.fontFamily && subStyle.fontFamily !== 'default' ? subStyle.fontFamily : undefined,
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
                    ? {
                        type: SelectedVideoTrackType.RESOLUTION,
                        value: videoTracks[selectedVideoIdx].height,
                      }
                    : typeof videoTracks[selectedVideoIdx]?.index === 'number'
                      ? {
                          type: SelectedVideoTrackType.INDEX,
                          value: videoTracks[selectedVideoIdx].index,
                        }
                      : undefined
              }
              selectedAudioTrack={
                selectedAudioIdx !== undefined
                  ? {type: SelectedTrackType.INDEX, value: String(selectedAudioIdx)}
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
                }
              }}
              onVideoTracks={e => {
                if (Array.isArray(e?.videoTracks)) {
                  setVideoTracks(e.videoTracks);
                }
              }}
              onLoad={d => {
                setBuffering(false);
                setDuration(d?.duration || 0);
                if (Array.isArray(d?.audioTracks)) {
                  setAudioTracks(d.audioTracks);
                }
                if (Array.isArray(d?.videoTracks)) {
                  setVideoTracks(d.videoTracks);
                }
                const resumeTarget = resumePosRef.current;
                if (resumeTarget > 2) {
                  try {
                    videoRef.current?.seek(resumeTarget);
                    setPosition(resumeTarget);
                  } catch {}
                }
                if (d?.audioTracks?.length && prefAudioLang !== 'auto') {
                  const idx = d.audioTracks.findIndex(t =>
                    t.language?.toLowerCase().startsWith(prefAudioLang),
                  );
                  if (idx >= 0) setSelectedAudioIdx(idx);
                }
              }}
              onProgress={p => {
                const cur = Math.max(0, p?.currentTime || 0);
                setPosition(cur);
                if (typeof p?.playableDuration === 'number') {
                  setBufferedPos(p.playableDuration);
                }
                if (Math.floor(cur) % 5 === 0) {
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
                  showToast('Sleep timer stopped playback at end of episode');
                  return;
                }
                if (settingsStorage.isAutoNextEnabled() && nextEpisode) {
                  onSwitchEpisode(nextEpisode);
                }
              }}
              onError={() => {
                setBuffering(false);
                if (positionRef.current > 2) {
                  resumePosRef.current = positionRef.current;
                }
                failedServersRef.current.add(selectedSrv);
                const nextIdx = streams.findIndex((_, idx) => !failedServersRef.current.has(idx));
                if (nextIdx >= 0) {
                  const nextName = streams[nextIdx]?.server || `Server ${nextIdx + 1}`;
                  showToast(`Server error — switching to ${nextName} (${fmtTime(resumePosRef.current)})`);
                  setVideoCrashFallback(false);
                  setSelectedSrv(nextIdx);
                } else {
                  showToast('All servers unavailable for this stream');
                }
              }}
            />
          </VideoErrorBoundary>
        ) : poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={10}
            resizeMethod="resize"
            style={{width: '100%', height: '100%', opacity: 0.36}}
          />
        ) : null}

        {/* Video Picture Profile / Color Filter Overlay */}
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

      {/* Gesture & Touch Overlay */}
      <GestureDetector gesture={composedGesture}>
        <View style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}>
          {/* Gradient scrims when controls visible */}
          {controlsVisible && !locked ? (
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(0,0,0,0.72)', 'transparent', 'transparent', 'rgba(0,0,0,0.82)']}
              locations={[0, 0.28, 0.68, 1]}
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
            />
          ) : null}

          {/* Vega-Style Pre-Player Animated Hourglass Stage */}
          {loading ? (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(180)}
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
              }}>
              <Pressable
                onPress={onBack}
                style={{
                  position: 'absolute',
                  top: Math.max(insets.top + 10, 18),
                  left: Math.max(insets.left + 14, 22),
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.18)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ArrowLeft size={20} color="#FFFFFF" />
              </Pressable>

              <LumeoStreamLoader size={98} accentColor={theme.amberEnd} />

              <View style={{alignItems: 'center', gap: 4, paddingHorizontal: 28}}>
                <Text style={{color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: -0.2}}>
                  {provider === 'local' ? t('loadingLocalVideo') : t('loadingStream')}
                </Text>
                <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.62)', fontSize: 13, fontWeight: '600'}}>
                  {episodeTitle ? `${title} · ${episodeTitle}` : title}
                </Text>
              </View>
            </Animated.View>
          ) : null}

          {/* Error / External Player Fallback */}
          {!loading && activeStream?.link && (!playableMediaUri || videoCrashFallback) ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.78)',
                paddingHorizontal: 32,
                gap: 12,
              }}>
              <Text style={{color: '#FFF', fontSize: 16, fontWeight: '800', textAlign: 'center'}}>
                {activeStream.link.startsWith('magnet:')
                  ? 'Torrent stream requires an external torrent player'
                  : 'Could not initialize native decoder for this server'}
              </Text>
              <View style={{flexDirection: 'row', gap: 10}}>
                {streams.length > 1 ? (
                  <Pressable
                    onPress={() => {
                      setVideoCrashFallback(false);
                      setSelectedSrv((selectedSrv + 1) % streams.length);
                    }}
                    style={{
                      paddingHorizontal: 18,
                      paddingVertical: 11,
                      borderRadius: 20,
                      backgroundColor: 'rgba(255,255,255,0.16)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.24)',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13}}>
                      Try Next Server
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => void Linking.openURL(activeStream.link).catch(() => {})}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 11,
                    borderRadius: 20,
                    backgroundColor: '#FFFFFF',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  }}>
                  <ExternalLink size={15} color="#111" />
                  <Text style={{color: '#111', fontWeight: '800', fontSize: 13}}>
                    External App
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Vega Layout Controls Layer in Lumeo Frosted Glass */}
          {!loading && controlsVisible && !locked ? (
            <View
              style={{
                flex: 1,
                justifyContent: 'space-between',
                paddingTop: Math.max(12, insets.top),
                paddingBottom: Math.max(12, insets.bottom),
                paddingHorizontal: Math.max(20, insets.left, insets.right),
              }}>
              {/* Top Row: Clean Borderless Title + Standalone Top Action Icons */}
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
                <View style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: winW * 0.56}}>
                  <AnimatedPressable
                    scaleTo={0.9}
                    onPress={onBack}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <ArrowLeft size={20} color="#FFF" />
                  </AnimatedPressable>
                  <View style={{flex: 1}}>
                    <Text numberOfLines={1} style={{color: '#FFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.2}}>
                      {title}
                    </Text>
                    <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: '600'}}>
                      {[
                        episodeTitle,
                        selectedVideoIdx !== 'auto' && videoTracks[selectedVideoIdx]?.height
                          ? `${videoTracks[selectedVideoIdx].height}p`
                          : activeStream?.quality,
                        activeStream?.server,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Playing'}
                    </Text>
                  </View>
                </View>

                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  {showCtrl('quality') ? (
                    <Pressable
                      onPress={() => {
                        setActiveDrawer('quality');
                        resetControlsTimer();
                      }}
                      style={{
                        height: 36,
                        paddingHorizontal: 11,
                        borderRadius: 12,
                        backgroundColor:
                          activeDrawer === 'quality' || selectedVideoIdx !== 'auto'
                            ? theme.amberEnd
                            : 'rgba(255,255,255,0.14)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text
                        style={{
                          color:
                            activeDrawer === 'quality' || selectedVideoIdx !== 'auto'
                              ? '#111'
                              : '#FFF',
                          fontSize: 12,
                          fontWeight: '800',
                        }}>
                        {selectedVideoIdx !== 'auto' && videoTracks[selectedVideoIdx]?.height
                          ? `${videoTracks[selectedVideoIdx].height}p`
                          : activeStream?.quality?.match(/\d{3,4}p|4K|HD/i)?.[0] || 'HD'}
                      </Text>
                    </Pressable>
                  ) : null}
                  {showCtrl('sleep') ? (
                    <TopControlIconBtn
                      active={sleepMinutes > 0 || sleepEndOfEpisode}
                      accent={theme.amberEnd}
                      onPress={() => {
                        setActiveDrawer('sleep');
                        resetControlsTimer();
                      }}>
                      <Moon size={19} color={sleepMinutes > 0 || sleepEndOfEpisode ? '#111' : '#FFF'} />
                    </TopControlIconBtn>
                  ) : null}
                  {showCtrl('lock') ? (
                    <TopControlIconBtn
                      onPress={() => {
                        setLocked(true);
                        setControlsVisible(false);
                      }}>
                      <Lock size={19} color="#FFF" />
                    </TopControlIconBtn>
                  ) : null}
                  {showCtrl('cast') ? (
                    <TopControlIconBtn
                      onPress={() => {
                        if (activeStream?.link) {
                          void castService.playOnGoogleCast({
                            url: activeStream.link,
                            title: episodeTitle ? `${title} · ${episodeTitle}` : title,
                            poster,
                          });
                        }
                        resetControlsTimer();
                      }}>
                      <Cast size={19} color="#FFF" />
                    </TopControlIconBtn>
                  ) : null}
                  {showCtrl('decoder') ? (
                    <TopControlIconBtn
                      active={useTexture}
                      accent={theme.amberEnd}
                      onPress={() => {
                        setActiveDrawer('decoder');
                        resetControlsTimer();
                      }}>
                      <Cpu size={19} color={useTexture ? '#111' : '#FFF'} />
                    </TopControlIconBtn>
                  ) : null}
                  <TopControlIconBtn onPress={() => setGuideStep(0)}>
                    <HelpCircle size={19} color="#FFF" />
                  </TopControlIconBtn>
                </View>
              </View>

              {/* Center Stage: Vega Rewind - Play/Pause (with live buffer ring) - FastForward */}
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 44}}>
                {!hideSeekButtons ? (
                  <AnimatedPressable
                    scaleTo={0.9}
                    onPress={() => triggerRippleSeek(-seekStep)}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 28,
                      backgroundColor: 'rgba(12,13,18,0.58)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.2)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Rewind size={21} color="#FFF" />
                    <Text style={{color: '#FFF', fontSize: 9.5, fontWeight: '800', marginTop: 1}}>
                      -{seekStep}
                    </Text>
                  </AnimatedPressable>
                ) : null}

                <AnimatedPressable
                  scaleTo={0.92}
                  onPress={() => {
                    setPaused(p => !p);
                    resetControlsTimer();
                  }}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    shadowColor: '#000',
                    shadowOpacity: 0.45,
                    shadowRadius: 16,
                    elevation: 10,
                  }}>
                  {buffering ? (
                    <ActivityIndicator size="small" color="#111217" />
                  ) : paused ? (
                    <Play size={28} color="#111217" fill="#111217" />
                  ) : (
                    <Pause size={28} color="#111217" fill="#111217" />
                  )}
                </AnimatedPressable>

                {!hideSeekButtons ? (
                  <AnimatedPressable
                    scaleTo={0.9}
                    onPress={() => triggerRippleSeek(seekStep)}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 28,
                      backgroundColor: 'rgba(12,13,18,0.58)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.2)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <FastForward size={21} color="#FFF" />
                    <Text style={{color: '#FFF', fontSize: 9.5, fontWeight: '800', marginTop: 1}}>
                      +{seekStep}
                    </Text>
                  </AnimatedPressable>
                ) : null}
              </View>

              {/* Bottom Section: Storyboard Preview + Seekbar Row + Standalone Player Bar */}
              <View style={{gap: 10, position: 'relative'}}>
                {/* Floating Seekbar Storyboard Frame Card */}
                {seekStoryboard ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      bottom: 84,
                      left: Math.max(
                        12,
                        Math.min(
                          winW - 196,
                          48 + seekStoryboard.ratio * Math.max(100, winW - 160) - 66,
                        ),
                      ),
                      width: 136,
                      borderRadius: 14,
                      backgroundColor: 'rgba(14,15,22,0.92)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.22)',
                      overflow: 'hidden',
                      alignItems: 'center',
                      padding: seekStoryboard.thumbUri ? 4 : 8,
                      gap: 4,
                    }}>
                    {seekStoryboard.thumbUri ? (
                      <Image
                        source={{uri: seekStoryboard.thumbUri}}
                        style={{width: 128, height: 72, borderRadius: 10, backgroundColor: '#111'}}
                        resizeMode="cover"
                      />
                    ) : null}
                    <Text style={{color: '#FFF', fontSize: 12.5, fontWeight: '800'}}>
                      {fmtTime(seekStoryboard.sec)}
                    </Text>
                  </View>
                ) : null}

                {/* Seekbar Row with Elapsed + Track + Buffered + Thumb + Tappable Remaining Toggle */}
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700', minWidth: 48}}>
                    {fmtTime(position)}
                  </Text>

                  <View style={{flex: 1}}>
                    <GestureDetector gesture={seekBarPan}>
                      <Pressable
                        onPress={e => {
                          const trackW = Math.max(100, winW - 150);
                          const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackW));
                          if (duration > 0) handleSeek(ratio * duration);
                          resetControlsTimer();
                        }}
                        style={{height: 26, justifyContent: 'center'}}>
                        <View style={{height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.24)', overflow: 'hidden'}}>
                          {/* Buffered bar */}
                          <View
                            style={{
                              position: 'absolute',
                              left: 0,
                              top: 0,
                              bottom: 0,
                              width: `${duration > 0 ? Math.min(100, (bufferedPos / duration) * 100) : 0}%`,
                              backgroundColor: 'rgba(255,255,255,0.25)',
                            }}
                          />
                          {/* Played accent fill */}
                          <View
                            style={{
                              width: `${duration > 0 ? Math.min(100, (position / duration) * 100) : 0}%`,
                              height: '100%',
                              backgroundColor: theme.amberEnd,
                            }}
                          />
                        </View>
                        {/* Glowing Scrub Thumb */}
                        <View
                          style={{
                            position: 'absolute',
                            left: `${duration > 0 ? Math.min(98.5, Math.max(0, (position / duration) * 100)) : 0}%`,
                            marginLeft: -7,
                            width: 14,
                            height: 14,
                            borderRadius: 7,
                            backgroundColor: '#FFFFFF',
                            borderWidth: 2,
                            borderColor: theme.amberEnd,
                          }}
                        />
                      </Pressable>
                    </GestureDetector>
                  </View>

                  <Pressable
                    onPress={() => {
                      const next = !showRemaining;
                      setShowRemaining(next);
                      settingsStorage.setShowRemainingTime(next);
                      resetControlsTimer();
                    }}
                    hitSlop={8}>
                    <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700', minWidth: 52, textAlign: 'right'}}>
                      {showRemaining ? `-${fmtTime(Math.max(0, duration - position))}` : fmtTime(duration)}
                    </Text>
                  </Pressable>
                </View>

                {/* Clean Flat Edge-to-Edge Player Controls (Standalone Icons, Zero Bulky Pill Container) */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    paddingHorizontal: 4,
                    paddingVertical: 2,
                    gap: 10,
                    alignItems: 'center',
                    minWidth: winW - Math.max(40, insets.left + insets.right),
                    justifyContent: 'space-between',
                  }}>
                  {showCtrl('quality') ? (
                    <VegaBottomBtn
                      label={
                        selectedVideoIdx !== 'auto' && videoTracks[selectedVideoIdx]?.height
                          ? `${videoTracks[selectedVideoIdx].height}p`
                          : activeStream?.quality?.match(/\d{3,4}p|4K|HD/i)?.[0] || t('quality')
                      }
                      Icon={SlidersHorizontal}
                      active={activeDrawer === 'quality' || selectedVideoIdx !== 'auto'}
                      onPress={() => setActiveDrawer('quality')}
                    />
                  ) : null}
                  {showCtrl('audio') ? (
                    <VegaBottomBtn
                      label={
                        selectedAudioIdx !== undefined && audioTracks[selectedAudioIdx]?.language
                          ? String(audioTracks[selectedAudioIdx].language).toUpperCase()
                          : t('audio')
                      }
                      Icon={Headphones}
                      active={activeDrawer === 'audio'}
                      onPress={() => setActiveDrawer('audio')}
                    />
                  ) : null}
                  {showCtrl('subtitles') ? (
                    <VegaBottomBtn
                      label={t('subtitles')}
                      Icon={Subtitles}
                      active={activeDrawer === 'subtitles'}
                      onPress={() => setActiveDrawer('subtitles')}
                    />
                  ) : null}
                  {showCtrl('server') ? (
                    <VegaBottomBtn
                      label={activeStream?.server ? activeStream.server.slice(0, 12) : t('server')}
                      Icon={Server}
                      active={activeDrawer === 'servers'}
                      onPress={() => setActiveDrawer('servers')}
                    />
                  ) : null}
                  {showCtrl('speed') ? (
                    <VegaBottomBtn
                      label={`${speed}x`}
                      Icon={Gauge}
                      active={activeDrawer === 'speed' || speed !== 1}
                      onPress={() => setActiveDrawer('speed')}
                    />
                  ) : null}
                  {allEpisodes.length > 1 && showCtrl('episodes') ? (
                    <VegaBottomBtn
                      label={t('episodes')}
                      Icon={ListVideo}
                      active={activeDrawer === 'episodes'}
                      onPress={() => setActiveDrawer('episodes')}
                    />
                  ) : null}
                  {nextEpisode && showCtrl('next') ? (
                    <VegaBottomBtn
                      label={t('next')}
                      Icon={SkipForward}
                      onPress={() => onSwitchEpisode(nextEpisode)}
                    />
                  ) : null}
                  {showCtrl('pip') ? (
                    <VegaBottomBtn
                      label={t('pipLabel')}
                      Icon={Minimize2}
                      onPress={handleMinimize}
                    />
                  ) : null}
                  {showCtrl('fit') ? (
                    <VegaBottomBtn
                      label={t('fit')}
                      Icon={Maximize2}
                      active={activeDrawer === 'fit'}
                      onPress={() => setActiveDrawer('fit')}
                    />
                  ) : null}
                  {showCtrl('rotate') ? (
                    <VegaBottomBtn
                      label={landscape ? t('portrait') : t('landscape')}
                      Icon={RotateCw}
                      onPress={() => {
                        const next = !landscape;
                        setLandscape(next);
                        saveTitlePlayerPrefs(infoLink, {orientation: next ? 'landscape' : 'portrait'});
                      }}
                    />
                  ) : null}
                  <VegaBottomBtn
                    label={t('moreSettings')}
                    Icon={Cpu}
                    active={activeDrawer === 'more'}
                    onPress={() => setActiveDrawer('more')}
                  />
                </ScrollView>
              </View>
            </View>
          ) : null}

          {/* Lock Pill */}
          {locked ? (
            <Pressable
              onPress={() => setLocked(false)}
              style={{
                position: 'absolute',
                top: 24,
                alignSelf: 'center',
                paddingHorizontal: 18,
                paddingVertical: 9,
                borderRadius: 22,
                backgroundColor: 'rgba(0,0,0,0.75)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.2)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
              }}>
              <Unlock size={15} color="#FFF" />
              <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13}}>{t('unlockScreen')}</Text>
            </Pressable>
          ) : null}

          {/* Skip Intro / Recap Floating Button */}
          {activeSkip ? (
            <AnimatedPressable
              scaleTo={0.94}
              onPress={() => handleSeek(activeSkip.to)}
              style={{
                position: 'absolute',
                right: Math.max(24, insets.right),
                bottom: 84,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 20,
                backgroundColor: '#FFFFFF',
              }}>
              <Text style={{color: '#111217', fontWeight: '800', fontSize: 13}}>
                {activeSkip.title || 'Skip Intro'}
              </Text>
            </AnimatedPressable>
          ) : null}

          {/* Long-Press + Drag Timeline Scrub HUD */}
          {scrubOverlay ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  top: 24,
                  alignSelf: 'center',
                  width: Math.min(440, winW * 0.72),
                  padding: 14,
                  borderRadius: 22,
                  backgroundColor: 'rgba(18,19,26,0.92)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.2)',
                  gap: 8,
                },
                scrubAnimStyle,
              ]}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  <MoveHorizontal size={15} color="#FFF" />
                  <Text style={{color: '#FFF', fontSize: 15, fontWeight: '800'}}>
                    {fmtTime(scrubOverlay.targetSec)}
                  </Text>
                  <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 12.5, fontWeight: '700'}}>
                    / {fmtTime(scrubOverlay.durationSec)}
                  </Text>
                </View>
                <Text style={{color: theme.amberEnd, fontSize: 13, fontWeight: '800'}}>
                  {scrubOverlay.targetSec >= scrubOverlay.startSec ? '+' : '-'}
                  {fmtTime(Math.abs(scrubOverlay.targetSec - scrubOverlay.startSec))}
                </Text>
              </View>
              <View style={{height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden'}}>
                <View
                  style={{
                    height: '100%',
                    width: `${Math.min(100, (scrubOverlay.targetSec / Math.max(1, scrubOverlay.durationSec)) * 100)}%`,
                    backgroundColor: '#FFFFFF',
                  }}
                />
              </View>
            </Animated.View>
          ) : null}

          {/* Brightness / Volume / Double-Tap Seek HUD */}
          {(brightnessHud !== null || volumeHud !== null || seekRipple) ? (
            <Animated.View
              entering={FadeIn.duration(120)}
              exiting={FadeOut.duration(140)}
              pointerEvents="none"
              style={{
                position: 'absolute',
                alignSelf: 'center',
                top: 26,
                paddingHorizontal: 16,
                paddingVertical: 9,
                borderRadius: 18,
                backgroundColor: 'rgba(16,17,24,0.88)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
              }}>
              {brightnessHud !== null ? <Sun size={15} color="#FFF" /> : null}
              {volumeHud !== null ? <Volume2 size={15} color="#FFF" /> : null}
              <Text style={{color: '#FFFFFF', fontWeight: '800', fontSize: 13.5}}>
                {seekRipple
                  ? seekRipple
                  : brightnessHud !== null
                    ? `Brightness ${brightnessHud}%`
                    : `Volume ${volumeHud}%`}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </GestureDetector>

      {/* In-Player Slide-Over Side Drawer (Servers, Episodes, Subtitles, Speed, Fit, Sleep) */}
      {activeDrawer ? (
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.48)',
            flexDirection: 'row',
            justifyContent: 'flex-end',
            zIndex: 55,
          }}>
          <Pressable style={{flex: 1}} onPress={() => setActiveDrawer(null)} />
          <Animated.View
            entering={SlideInRight.duration(220)}
            style={{
              width: Math.min(370, winW * 0.68),
              height: winH,
              backgroundColor: 'rgba(18,19,26,0.96)',
              borderLeftWidth: 1,
              borderColor: 'rgba(255,255,255,0.14)',
              padding: 18,
              paddingTop: Math.max(18, insets.top),
            }}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <Text style={{color: '#FFF', fontSize: 18, fontWeight: '800', textTransform: 'capitalize'}}>
                {activeDrawer === 'servers'
                  ? `${t('server')} (${streams.length})`
                  : activeDrawer === 'quality'
                    ? t('quality')
                    : activeDrawer === 'decoder'
                      ? t('quality')
                      : activeDrawer === 'audio'
                        ? t('audio')
                        : activeDrawer === 'subtitles'
                          ? t('subtitles')
                          : activeDrawer === 'speed'
                            ? t('speed')
                            : activeDrawer === 'fit'
                              ? t('fit')
                              : activeDrawer === 'episodes'
                                ? t('episodes')
                                : activeDrawer === 'more'
                                  ? t('moreSettings')
                                  : activeDrawer}
              </Text>
              <Pressable onPress={() => setActiveDrawer(null)} hitSlop={10}>
                <X size={20} color="#FFF" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 10, paddingBottom: 24}}>
              {activeDrawer === 'audio' ? (
                <>
                  <Text style={{color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '700'}}>
                    {t('audioProfile')}
                  </Text>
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
                          onPress={() => {
                            setAudioProfile(p.id);
                            showToast(`Audio profile: ${p.label}`);
                          }}
                          style={{
                            flex: 1,
                            paddingVertical: 10,
                            paddingHorizontal: 8,
                            borderRadius: 14,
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
                  <GlassSurface radius={16} style={{padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Audio sync delay</Text>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                      <Pressable
                        onPress={() => setAudioDelayMs(d => d - 100)}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>-</Text>
                      </Pressable>
                      <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13, minWidth: 48, textAlign: 'center'}}>
                        {audioDelayMs > 0 ? `+${audioDelayMs}ms` : `${audioDelayMs}ms`}
                      </Text>
                      <Pressable
                        onPress={() => setAudioDelayMs(d => d + 100)}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>+</Text>
                      </Pressable>
                    </View>
                  </GlassSurface>
                  {audioTracks.length === 0 ? (
                    <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 13.5}}>
                      Single default audio track active for this stream.
                    </Text>
                  ) : (
                    audioTracks.map((t, idx) => {
                      const active = selectedAudioIdx === t.index || (selectedAudioIdx === undefined && idx === 0);
                      return (
                        <Pressable
                          key={`${t.index}_${idx}`}
                          onPress={() => {
                            setSelectedAudioIdx(t.index);
                            setActiveDrawer(null);
                            showToast(`Audio: ${t.title || t.language || `Track ${idx + 1}`}`);
                          }}
                          style={{
                            padding: 13,
                            borderRadius: 15,
                            backgroundColor: active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                            borderWidth: 1,
                            borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.1)',
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}>
                          <View>
                            <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>
                              {t.title || `Audio Track ${idx + 1}`}
                            </Text>
                            {t.language ? (
                              <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 12}}>
                                {t.language.toUpperCase()}
                              </Text>
                            ) : null}
                          </View>
                          {active ? <Check size={17} color="#FFF" /> : null}
                        </Pressable>
                      );
                    })
                  )}
                </>
              ) : activeDrawer === 'quality' ? (
                <>
                  <Text style={{color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '700'}}>
                    Adaptive Video Resolution
                  </Text>
                  <Pressable
                    onPress={() => {
                      setSelectedVideoIdx('auto');
                      setActiveDrawer(null);
                      showToast('Quality: Auto (Adaptive)');
                    }}
                    style={{
                      padding: 13,
                      borderRadius: 15,
                      backgroundColor: selectedVideoIdx === 'auto' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)',
                      borderWidth: 1,
                      borderColor: selectedVideoIdx === 'auto' ? '#FFFFFF' : 'rgba(255,255,255,0.1)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}>
                    <View>
                      <Text style={{color: '#FFF', fontWeight: '800', fontSize: 14}}>
                        Auto (Adaptive)
                      </Text>
                      <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>
                        Active source: {activeStream?.quality || activeStream?.server || 'Standard HD'}
                      </Text>
                    </View>
                    {selectedVideoIdx === 'auto' ? <Check size={17} color="#FFF" /> : null}
                  </Pressable>
                  {videoTracks
                    .map((v, idx) => ({v, idx}))
                    .sort((a, b) => (b.v.height || 0) - (a.v.height || 0))
                    .map(({v, idx}) => (
                      <Pressable
                        key={`${v.width}_${v.height}_${idx}`}
                        onPress={() => {
                          setSelectedVideoIdx(idx);
                          setActiveDrawer(null);
                          showToast(`Quality: ${v.height ? `${v.height}p` : `Track ${idx + 1}`}`);
                        }}
                        style={{
                          padding: 13,
                          borderRadius: 15,
                          backgroundColor: selectedVideoIdx === idx ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)',
                          borderWidth: 1,
                          borderColor: selectedVideoIdx === idx ? '#FFFFFF' : 'rgba(255,255,255,0.1)',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}>
                        <Text style={{color: '#FFF', fontWeight: '800', fontSize: 14}}>
                          {v.height ? `${v.height}p` : `Track ${idx + 1}`}
                          {v.bitrate ? ` · ${(v.bitrate / 1000000).toFixed(1)} Mbps` : ''}
                        </Text>
                        {selectedVideoIdx === idx ? <Check size={17} color="#FFF" /> : null}
                      </Pressable>
                    ))}
                  {streams.length > 1 ? (
                    <>
                      <Text style={{color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '700', marginTop: 8}}>
                        Switch Stream Quality / Server
                      </Text>
                      {streams.map((s, idx) => {
                        const selected = idx === selectedSrv;
                        return (
                          <Pressable
                            key={`q_${s.server}_${idx}`}
                            onPress={() => {
                              if (positionRef.current > 2) {
                                resumePosRef.current = positionRef.current;
                              }
                              setVideoCrashFallback(false);
                              setSelectedVideoIdx('auto');
                              setSelectedSrv(idx);
                              setActiveDrawer(null);
                              showToast(`Switched to ${s.quality || s.server || `Stream ${idx + 1}`}`);
                            }}
                            style={{
                              padding: 13,
                              borderRadius: 15,
                              backgroundColor: selected ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                              borderWidth: 1,
                              borderColor: selected ? '#FFFFFF' : 'rgba(255,255,255,0.1)',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}>
                            <View style={{flex: 1, paddingRight: 8}}>
                              <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '800', fontSize: 14}}>
                                {s.quality || 'Auto HD'} · {s.server || `Server ${idx + 1}`}
                              </Text>
                              <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>
                                {s.type?.toUpperCase() || 'STREAM'}
                              </Text>
                            </View>
                            {selected ? <Check size={17} color="#FFF" /> : null}
                          </Pressable>
                        );
                      })}
                    </>
                  ) : null}
                </>
              ) : activeDrawer === 'decoder' ? (
                <>
                  <Pressable
                    onPress={() => {
                      const next = !useTexture;
                      setUseTexture(next);
                      showToast(next ? 'Compatibility Texture Decoder active' : 'Hardware Surface Decoder active');
                    }}
                    style={{
                      padding: 13,
                      borderRadius: 15,
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.14)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}>
                    <View style={{flex: 1, paddingRight: 10}}>
                      <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>Compatibility Texture Decoder</Text>
                      <Text style={{color: 'rgba(255,255,255,0.62)', fontSize: 11.5}}>Enable if green bars or black frames appear</Text>
                    </View>
                    <GlassToggle value={useTexture} onValueChange={setUseTexture} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setSelectedVideoIdx('auto');
                      setActiveDrawer(null);
                    }}
                    style={{
                      padding: 13,
                      borderRadius: 15,
                      backgroundColor: selectedVideoIdx === 'auto' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700'}}>Auto Quality (Adaptive)</Text>
                    {selectedVideoIdx === 'auto' ? <Check size={17} color="#FFF" /> : null}
                  </Pressable>
                  {videoTracks.map((v, idx) => (
                    <Pressable
                      key={`${v.width}_${v.height}_${idx}`}
                      onPress={() => {
                        setSelectedVideoIdx(idx);
                        setActiveDrawer(null);
                      }}
                      style={{
                        padding: 13,
                        borderRadius: 15,
                        backgroundColor: selectedVideoIdx === idx ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '700'}}>
                        {v.height ? `${v.height}p` : `Track ${idx + 1}`}{v.bitrate ? ` · ${Math.round(v.bitrate / 1000)} kbps` : ''}
                      </Text>
                      {selectedVideoIdx === idx ? <Check size={17} color="#FFF" /> : null}
                    </Pressable>
                  ))}
                </>
              ) : activeDrawer === 'more' ? (
                <>
                  <GlassSurface radius={16} style={{padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>{t('swipeGestures')}</Text>
                    <GlassToggle value={swipeEnabled} onValueChange={v => { setSwipeEnabled(v); settingsStorage.setSwipeGesturesEnabled(v); }} />
                  </GlassSurface>
                  <Text style={{color: 'rgba(255,255,255,0.62)', fontSize: 12, fontWeight: '700', marginTop: 4}}>
                    {t('pictureMode')}
                  </Text>
                  <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
                    {(
                      [
                        {id: 'standard', label: 'Standard'},
                        {id: 'cinema', label: 'Cinema Warm'},
                        {id: 'vivid', label: 'Vivid'},
                        {id: 'night_eye', label: 'Night Eye'},
                        {id: 'oled', label: 'OLED Dim'},
                      ] as const
                    ).map(pm => {
                      const on = pictureMode === pm.id;
                      return (
                        <Pressable
                          key={pm.id}
                          onPress={() => {
                            setPictureMode(pm.id);
                            showToast(`Picture filter: ${pm.label}`);
                          }}
                          style={{
                            paddingVertical: 9,
                            paddingHorizontal: 12,
                            borderRadius: 13,
                            backgroundColor: on ? theme.amberEnd : 'rgba(255,255,255,0.08)',
                          }}>
                          <Text style={{color: on ? '#111' : '#FFF', fontWeight: '800', fontSize: 12}}>
                            {pm.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{padding: 13, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>Ambient Glow</Text>
                      <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>Soft atmospheric edge illumination</Text>
                    </View>
                    <GlassToggle value={ambientGlow} onValueChange={v => { setAmbientGlow(v); settingsStorage.setAmbientGlowEnabled(v); }} />
                  </View>
                  <View style={{padding: 13, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>Hide Seek Buttons</Text>
                      <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>Minimal center transport controls</Text>
                    </View>
                    <GlassToggle value={hideSeekButtons} onValueChange={v => { setHideSeekButtons(v); settingsStorage.setHideSeekButtons(v); }} />
                  </View>
                  <GlassSurface radius={16} style={{padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Subtitle Font Size</Text>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                      <Pressable
                        onPress={() => {
                          const next = {...subStyle, fontSize: Math.max(12, subStyle.fontSize - 2)};
                          setSubStyle(next);
                          settingsStorage.setSubtitleStyle(next);
                        }}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>-</Text>
                      </Pressable>
                      <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13}}>{subStyle.fontSize}px</Text>
                      <Pressable
                        onPress={() => {
                          const next = {...subStyle, fontSize: Math.min(36, subStyle.fontSize + 2)};
                          setSubStyle(next);
                          settingsStorage.setSubtitleStyle(next);
                        }}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>+</Text>
                      </Pressable>
                    </View>
                  </GlassSurface>
                  <Pressable
                    onPress={() => {
                      setActiveDrawer(null);
                      setGuideStep(0);
                    }}
                    style={{padding: 13, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.12)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: '#FFF', fontWeight: '700'}}>Show Gesture Walkthrough</Text>
                    <HelpCircle size={17} color="#FFF" />
                  </Pressable>
                </>
              ) : activeDrawer === 'servers' ? (
                streams.length === 0 ? (
                  <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 13.5}}>
                    No playable servers returned for this episode.
                  </Text>
                ) : (
                  streams.map((s, idx) => {
                    const selected = idx === selectedSrv;
                    return (
                      <Pressable
                        key={`${s.server}_${idx}`}
                        onPress={() => {
                          if (positionRef.current > 2) {
                            resumePosRef.current = positionRef.current;
                          }
                          setVideoCrashFallback(false);
                          setSelectedSrv(idx);
                          setActiveDrawer(null);
                        }}
                        style={{
                          padding: 13,
                          borderRadius: 16,
                          backgroundColor: selected ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                          borderWidth: 1,
                          borderColor: selected ? '#FFFFFF' : 'rgba(255,255,255,0.12)',
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <View style={{flex: 1, paddingRight: 8}}>
                          <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '800', fontSize: 14}}>
                            {s.server || `Server ${idx + 1}`}
                          </Text>
                          <Text style={{color: 'rgba(255,255,255,0.65)', fontSize: 12}}>
                            {s.quality || s.type || 'Auto HD'}
                          </Text>
                        </View>
                        {selected ? <Check size={17} color="#FFF" /> : null}
                      </Pressable>
                    );
                  })
                )
              ) : activeDrawer === 'episodes' ? (
                allEpisodes.map((ep, idx) => {
                  const cur = ep.link === episodeLink;
                  return (
                    <Pressable
                      key={`${ep.link}_${idx}`}
                      onPress={() => {
                        setActiveDrawer(null);
                        onSwitchEpisode(ep);
                      }}
                      style={{
                        padding: 12,
                        borderRadius: 15,
                        backgroundColor: cur ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        borderWidth: 1,
                        borderColor: cur ? '#FFFFFF' : 'rgba(255,255,255,0.1)',
                      }}>
                      <Text numberOfLines={2} style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>
                        {ep.title}
                      </Text>
                    </Pressable>
                  );
                })
              ) : activeDrawer === 'speed' ? (
                [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(v => (
                  <Pressable
                    key={v}
                    onPress={() => {
                      setSpeed(v);
                      settingsStorage.setPlaybackSpeed(v);
                      setActiveDrawer(null);
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 15,
                      backgroundColor: speed === v ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700'}}>{v}x Speed</Text>
                    {speed === v ? <Check size={17} color="#FFF" /> : null}
                  </Pressable>
                ))
              ) : activeDrawer === 'fit' ? (
                (['contain', 'cover', 'stretch'] as VideoFitMode[]).map(mode => (
                  <Pressable
                    key={mode}
                    onPress={() => {
                      setFitMode(mode);
                      saveTitlePlayerPrefs(infoLink, {fitMode: mode});
                      setActiveDrawer(null);
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 15,
                      backgroundColor: fitMode === mode ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700', textTransform: 'capitalize'}}>{mode}</Text>
                    {fitMode === mode ? <Check size={17} color="#FFF" /> : null}
                  </Pressable>
                ))
              ) : activeDrawer === 'sleep' ? (
                <>
                  {nextEpisode ? (
                    <Pressable
                      onPress={() => {
                        setSleepEndOfEpisode(v => !v);
                        setSleepMinutes(0);
                        setActiveDrawer(null);
                        showToast(!sleepEndOfEpisode ? 'Sleep at end of episode enabled' : 'Sleep timer cleared');
                      }}
                      style={{
                        padding: 14,
                        borderRadius: 15,
                        backgroundColor: sleepEndOfEpisode ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '700'}}>End of current episode</Text>
                      {sleepEndOfEpisode ? <Check size={17} color="#FFF" /> : null}
                    </Pressable>
                  ) : null}
                  {[0, 15, 30, 45, 60].map(m => (
                    <Pressable
                      key={m}
                      onPress={() => {
                        setSleepMinutes(m);
                        setSleepEndOfEpisode(false);
                        setActiveDrawer(null);
                      }}
                      style={{
                        padding: 14,
                        borderRadius: 15,
                        backgroundColor: sleepMinutes === m && !sleepEndOfEpisode ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '700'}}>{m === 0 ? 'Off' : `${m} minutes`}</Text>
                      {sleepMinutes === m && !sleepEndOfEpisode ? <Check size={17} color="#FFF" /> : null}
                    </Pressable>
                  ))}
                </>
              ) : (
                /* Subtitles drawer */
                <>
                  <Pressable
                    onPress={() => {
                      setSubDisabled(true);
                      setSelectedSubIdx(undefined);
                      setActiveDrawer(null);
                      showToast('Subtitles turned off');
                    }}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: subDisabled ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Off (Disable Subtitles)</Text>
                    {subDisabled ? <Check size={16} color="#FFF" /> : null}
                  </Pressable>
                  <GlassSurface radius={16} style={{padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>Sync offset</Text>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                      <Pressable
                        onPress={() => {
                          const next = Number((subOffset - 0.5).toFixed(1));
                          setSubOffset(next);
                          saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                        }}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>-</Text>
                      </Pressable>
                      <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13, minWidth: 38, textAlign: 'center'}}>
                        {subOffset > 0 ? `+${subOffset}s` : `${subOffset}s`}
                      </Text>
                      <Pressable
                        onPress={() => {
                          const next = Number((subOffset + 0.5).toFixed(1));
                          setSubOffset(next);
                          saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                        }}
                        style={{width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
                        <Text style={{color: '#FFF', fontWeight: '800'}}>+</Text>
                      </Pressable>
                    </View>
                  </GlassSurface>

                  <View style={{flexDirection: 'row', gap: 8}}>
                    <Pressable
                      onPress={async () => {
                        try {
                          const res = await DocumentPicker.getDocumentAsync({
                            type: '*/*',
                            copyToCacheDirectory: true,
                          });
                          const file = !res.canceled ? res.assets?.[0] : undefined;
                          if (!file?.uri) return;
                          if (!/\.(srt|vtt|ass|ssa|sub)$/i.test(file.name || file.uri)) {
                            showToast('Select a .srt, .vtt, or .ass subtitle file');
                            return;
                          }
                          setSubDisabled(false);
                          setExtraSubUri(file.uri);
                          setSelectedSubIdx(Math.max(0, (activeStream?.subtitles?.length || 0)));
                          showToast(`Loaded ${file.name || 'local subtitle'}`);
                        } catch {
                          showToast('Could not pick subtitle file');
                        }
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        paddingHorizontal: 10,
                        borderRadius: 14,
                        backgroundColor: 'rgba(255,255,255,0.12)',
                        alignItems: 'center',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '800', fontSize: 12}}>
                        {t('localSubtitle')}
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={translatingSub}
                      onPress={async () => {
                        const targetTrack =
                          validTextTracks[selectedSubIdx ?? 0] ||
                          (extraSubUri ? {uri: extraSubUri} : validTextTracks[0]);
                        if (!targetTrack?.uri) {
                          showToast('Load or pick a subtitle track first');
                          return;
                        }
                        const targetLangCode = appLang === 'en' ? 'hi' : appLang;
                        const targetMeta = getLanguageMeta(targetLangCode);
                        setTranslatingSub(true);
                        showToast(`${t('translating')} ${targetMeta.name}`);
                        try {
                          const vttUri = await translateSubtitleFileToVtt(
                            targetTrack.uri,
                            targetLangCode,
                          );
                          setSubDisabled(false);
                          setExtraSubUri(vttUri);
                          setSelectedSubIdx(Math.max(0, activeStream?.subtitles?.length || 0));
                          showToast(`${t('subtitles')} (${targetMeta.nativeName})`);
                        } catch {
                          showToast('Could not translate this subtitle file');
                        } finally {
                          setTranslatingSub(false);
                        }
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        paddingHorizontal: 10,
                        borderRadius: 14,
                        backgroundColor: theme.amberEnd,
                        alignItems: 'center',
                        opacity: translatingSub ? 0.6 : 1,
                      }}>
                      <Text style={{color: '#111', fontWeight: '800', fontSize: 12}}>
                        {translatingSub
                          ? t('translating')
                          : `${t('translateSubtitles')} (${appLang === 'en' ? 'Hindi' : appLangMeta.nativeName})`}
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
                      style={{
                        flex: 1,
                        height: 42,
                        borderRadius: 12,
                        paddingHorizontal: 12,
                        backgroundColor: 'rgba(255,255,255,0.08)',
                        color: '#FFF',
                        fontSize: 14,
                      }}
                    />
                    <Pressable
                      onPress={() => void searchOpenSubtitles()}
                      style={{width: 42, height: 42, borderRadius: 12, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center'}}>
                      <Search size={17} color="#111" />
                    </Pressable>
                  </View>

                  {validTextTracks.map((t, i) => (
                    <Pressable
                      key={`${t.uri}_${i}`}
                      onPress={() => {
                        setSubDisabled(false);
                        setSelectedSubIdx(i);
                        setActiveDrawer(null);
                      }}
                      style={{
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: !subDisabled && selectedSubIdx === i ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>{t.title}</Text>
                      {!subDisabled && selectedSubIdx === i ? <Check size={16} color="#FFF" /> : null}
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
                          setActiveDrawer(null);
                          showToast(`Loaded ${sub.LanguageName || 'Subtitle'}`);
                        }
                      }}
                      style={{padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)'}}>
                      <Text numberOfLines={1} style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>
                        {sub.MovieName || subQuery}
                      </Text>
                      <Text style={{color: 'rgba(255,255,255,0.6)', fontSize: 11.5}}>
                        {sub.LanguageName} · {sub.InfoReleaseGroup || 'SRT'}
                      </Text>
                    </Pressable>
                  ))}
                </>
              )}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}

      {/* First-Time Interactive Controls Guide Modal */}
      <Modal
        visible={currentGuide !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          settingsStorage.setSeenPlayerGuide(true);
          setGuideStep(null);
        }}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(6,7,11,0.78)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 28,
          }}>
          {currentGuide ? (
            <Animated.View
              entering={FadeIn.duration(180)}
              style={{
                width: Math.min(440, winW - 48),
                borderRadius: 28,
                padding: 22,
                backgroundColor: 'rgba(24,25,33,0.96)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.2)',
                gap: 14,
              }}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)'}}>
                  <Hand size={13} color="#FFF" />
                  <Text style={{color: '#FFF', fontSize: 11, fontWeight: '800'}}>
                    {currentGuide.badge} · {(guideStep || 0) + 1}/{GUIDE_STEPS.length}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    settingsStorage.setSeenPlayerGuide(true);
                    setGuideStep(null);
                  }}>
                  <Text style={{color: 'rgba(255,255,255,0.6)', fontWeight: '700', fontSize: 13}}>
                    Skip
                  </Text>
                </Pressable>
              </View>

              <Text style={{color: '#FFF', fontSize: 21, fontWeight: '800', letterSpacing: -0.4}}>
                {currentGuide.title}
              </Text>
              <Text style={{color: 'rgba(255,255,255,0.75)', fontSize: 14, lineHeight: 20}}>
                {currentGuide.desc}
              </Text>

              {/* Progress Dots */}
              <View style={{flexDirection: 'row', gap: 6, marginTop: 2}}>
                {GUIDE_STEPS.map((_, idx) => (
                  <Pressable
                    key={idx}
                    onPress={() => setGuideStep(idx)}
                    style={{
                      height: 6,
                      width: idx === guideStep ? 24 : 8,
                      borderRadius: 3,
                      backgroundColor: idx === guideStep ? '#FFFFFF' : 'rgba(255,255,255,0.25)',
                    }}
                  />
                ))}
              </View>

              <View style={{flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 4}}>
                {(guideStep || 0) > 0 ? (
                  <Pressable
                    onPress={() => setGuideStep(s => Math.max(0, (s || 0) - 1))}
                    style={{
                      paddingHorizontal: 16,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: 'rgba(255,255,255,0.1)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13.5}}>Back</Text>
                  </Pressable>
                ) : (
                  <View />
                )}

                <Pressable
                  onPress={() => {
                    if ((guideStep || 0) + 1 < GUIDE_STEPS.length) {
                      setGuideStep((guideStep || 0) + 1);
                    } else {
                      settingsStorage.setSeenPlayerGuide(true);
                      setGuideStep(null);
                    }
                  }}
                  style={{
                    paddingHorizontal: 24,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: '#111217', fontWeight: '800', fontSize: 14}}>
                    {(guideStep || 0) + 1 < GUIDE_STEPS.length ? 'Next Tip' : 'Start Watching'}
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
};

const TopControlIconBtn: React.FC<{
  active?: boolean;
  accent?: string;
  onPress: () => void;
  children: React.ReactNode;
}> = ({active = false, accent = '#FF9A1F', onPress, children}) => (
  <Pressable
    onPress={onPress}
    style={{
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: active ? accent : 'rgba(255,255,255,0.1)',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
    {children}
  </Pressable>
);

const VegaBottomBtn: React.FC<{
  label: string;
  Icon: React.ComponentType<{size: number; color: string}>;
  active?: boolean;
  onPress: () => void;
}> = ({label, Icon, active = false, onPress}) => (
  <Pressable
    onPress={onPress}
    style={{
      minHeight: 42,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 16,
      backgroundColor: active ? 'rgba(255,255,255,0.18)' : 'transparent',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    }}>
    <Icon size={18} color={active ? '#FFFFFF' : 'rgba(255,255,255,0.78)'} />
    <Text numberOfLines={1} style={{color: active ? '#FFFFFF' : 'rgba(255,255,255,0.78)', fontSize: 12, fontWeight: '600'}}>
      {label}
    </Text>
  </Pressable>
);
