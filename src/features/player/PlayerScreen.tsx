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
  Easing,
  FadeIn,
  FadeOut,
  SlideInRight,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Video, {
  ResizeMode,
  SelectedTrackType,
  ViewType,
  type VideoRef,
} from 'react-native-video';
import * as Brightness from 'expo-brightness';
import * as NavigationBar from 'expo-navigation-bar';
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
  ExternalLink,
  FastForward,
  Hand,
  HelpCircle,
  Layers,
  ListVideo,
  Lock,
  Maximize2,
  Minimize2,
  MoveHorizontal,
  Pause,
  Play,
  Rewind,
  Search,
  Server,
  Sparkles,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  X,
} from 'lucide-react-native';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {castService} from '../../engine/cast/castService';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {
  getTitlePlayerPrefs,
  saveTitlePlayerPrefs,
  useMiniPlayerStore,
  type VideoFitMode,
} from '../../engine/player/playbackPrefsStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {EpisodeLink, Stream} from '../../engine/providers/types';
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
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const {width: winW, height: winH} = useWindowDimensions();

  const videoRef = useRef<VideoRef>(null);
  const recordProgress = useLibraryStore(s => s.recordProgress);
  const setMiniPlayer = useMiniPlayerStore(s => s.setActive);

  const savedPrefs = useMemo(() => getTitlePlayerPrefs(infoLink), [infoLink]);
  const seekStep = settingsStorage.getSeekInterval();
  const hideSeekButtons = settingsStorage.isHideSeekButtons();
  const showRemaining = settingsStorage.isShowRemainingTime();
  const prefAudioLang = settingsStorage.getPreferredAudioLang();
  const prefSubLang = settingsStorage.getPreferredSubLang();
  const swipeEnabled = settingsStorage.isSwipeGesturesEnabled();
  const autoRotateEnabled = settingsStorage.isAutoRotatePlayer();
  const volumeBoost = settingsStorage.isVolumeBoostEnabled();
  const ambientGlow = settingsStorage.isAmbientGlowEnabled();
  const notifControls = settingsStorage.isNotificationControlsEnabled();
  const subStyle = useMemo(() => settingsStorage.getSubtitleStyle(), []);

  // Direct fullscreen landscape by default (real Vega player flow)
  const [landscape, setLandscape] = useState(savedPrefs.orientation !== 'portrait');
  const [streams, setStreams] = useState<Stream[]>([]);
  const [selectedSrv, setSelectedSrv] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const [fitMode, setFitMode] = useState<VideoFitMode>(
    savedPrefs.fitMode || settingsStorage.getDefaultFitMode(),
  );
  const [speed, setSpeed] = useState(() => settingsStorage.getPlaybackSpeed());
  const [position, setPosition] = useState(initialPosition);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [videoCrashFallback, setVideoCrashFallback] = useState(false);

  // Drawers inside landscape player (zero extra navigation screens)
  const [activeDrawer, setActiveDrawer] = useState<
    'servers' | 'episodes' | 'subtitles' | 'speed' | 'fit' | 'sleep' | null
  >(null);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);

  // Subtitles & Tracks
  const [subOffset, setSubOffset] = useState(savedPrefs.subtitleOffsetSec || 0);
  const [subQuery, setSubQuery] = useState(title);
  const [subResults, setSubResults] = useState<any[]>([]);
  const [extraSubUri, setExtraSubUri] = useState<string | null>(null);
  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number | undefined>();
  const [selectedSubIdx, setSelectedSubIdx] = useState<number | undefined>();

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
  const loaderSpin = useSharedValue(0);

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

  useEffect(() => {
    if (loading) {
      loaderSpin.value = 0;
      loaderSpin.value = withRepeat(
        withTiming(360, {duration: 1400, easing: Easing.linear}),
        -1,
        false,
      );
    } else {
      loaderSpin.value = 0;
    }
  }, [loading, loaderSpin]);

  const loaderRingStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${loaderSpin.value}deg`}],
  }));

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

        // Ask Local File First: prefer downloaded offline copy if already finished
        let localMatchStream: Stream | null = null;
        if (settingsStorage.isAskLocalFileFirst()) {
          const offlineTask = useDownloadStore
            .getState()
            .items.find(
              t =>
                t.status === 'completed' &&
                t.filePath &&
                (t.link === episodeLink || t.title.toLowerCase() === title.toLowerCase()),
            );
          if (offlineTask?.filePath) {
            const localUri = offlineTask.filePath.startsWith('file://') || offlineTask.filePath.startsWith('content://')
              ? offlineTask.filePath
              : `file://${offlineTask.filePath}`;
            localMatchStream = {
              server: 'Downloaded Copy (Offline)',
              link: localUri,
              type: offlineTask.streamType || 'mp4',
              quality: offlineTask.quality || 'Offline',
            };
          }
        }

        const list = localMatchStream
          ? [localMatchStream]
          : await providerManager.getStreams({providerValue: provider, link: episodeLink, type});
        if (cancelled) return;

        const excluded = settingsStorage.getExcludedQualities();
        const filtered = list.filter(
          s => !excluded.some(q => (s.quality || '').includes(q.replace('p', ''))),
        );
        const finalStreams = filtered.length > 0 ? filtered : list;
        setStreams(finalStreams);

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
        title: 'Loaded Subtitle',
        language: 'en' as any,
        type: 'application/x-subrip' as any,
        uri: extraSubUri,
      });
    }
    return list;
  }, [activeStream, extraSubUri]);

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

  // Horizontal drag on timeline seekbar
  const seekBarPan = useMemo(
    () =>
      Gesture.Pan().onUpdate(e => {
        'worklet';
        const trackW = Math.max(100, winWSV.value - 52);
        const ratio = Math.max(0, Math.min(1, e.x / trackW));
        if (durationSV.value > 0) {
          runOnJS(handleSeek)(ratio * durationSV.value);
        }
      }),
    [winWSV, durationSV, handleSeek],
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
              }}
              paused={paused || guideStep !== null}
              rate={speed}
              volume={volumeBoost ? 1.5 : 1.0}
              showNotificationControls={notifControls}
              resizeMode={resizeEnum}
              useTextureView={false}
              viewType={ViewType.SURFACE}
              progressUpdateInterval={1000}
              subtitleStyle={
                {
                  fontSize: subStyle.fontSize,
                  opacity: Math.max(0.2, subStyle.textOpacity / 100),
                  paddingBottom: subStyle.bottomOffset,
                  textColor: subStyle.textColor,
                  edgeType: subStyle.edgeType.toLowerCase(),
                } as any
              }
              selectedAudioTrack={
                selectedAudioIdx !== undefined
                  ? {type: SelectedTrackType.INDEX, value: String(selectedAudioIdx)}
                  : undefined
              }
              selectedTextTrack={
                selectedSubIdx !== undefined
                  ? {type: SelectedTrackType.INDEX, value: String(selectedSubIdx)}
                  : validTextTracks.length > 0 && prefSubLang !== 'off'
                    ? {type: SelectedTrackType.LANGUAGE, value: String(prefSubLang)}
                    : undefined
              }
              style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}
              onLoad={d => {
                setDuration(d?.duration || 0);
                if (initialPosition > 2) {
                  try {
                    videoRef.current?.seek(initialPosition);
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
                const cur = Math.max(0, (p?.currentTime || 0) + subOffset * 0);
                setPosition(cur);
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
                if (settingsStorage.isAutoNextEnabled() && nextEpisode) {
                  onSwitchEpisode(nextEpisode);
                }
              }}
              onError={() => {
                showToast('Stream unavailable — try switching server');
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

          {/* Animated Pre-Player Stream Resolving Stage */}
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
                backgroundColor: 'rgba(8,9,14,0.86)',
                gap: 16,
              }}>
              <Pressable
                onPress={onBack}
                style={{
                  position: 'absolute',
                  top: Math.max(insets.top + 8, 18),
                  left: Math.max(insets.left + 12, 20),
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ArrowLeft size={20} color="#FFFFFF" />
              </Pressable>

              <View style={{width: 82, height: 82, alignItems: 'center', justifyContent: 'center'}}>
                <Animated.View
                  style={[
                    {
                      position: 'absolute',
                      width: 82,
                      height: 82,
                      borderRadius: 41,
                      borderWidth: 3,
                      borderColor: 'rgba(255,255,255,0.14)',
                      borderTopColor: theme.amberEnd,
                      borderRightColor: theme.amberStart,
                    },
                    loaderRingStyle,
                  ]}
                />
                <View
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 27,
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Clock size={24} color="#FFFFFF" />
                </View>
              </View>

              <View style={{alignItems: 'center', gap: 4, paddingHorizontal: 28}}>
                <Text numberOfLines={1} style={{color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: -0.3}}>
                  {title}
                </Text>
                <Text style={{color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: '600'}}>
                  {provider === 'local'
                    ? 'Preparing local media file...'
                    : 'Resolving fastest server & stream...'}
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

          {/* Controls Layer */}
          {controlsVisible && !locked ? (
            <View
              style={{
                flex: 1,
                justifyContent: 'space-between',
                paddingTop: Math.max(14, insets.top),
                paddingBottom: Math.max(16, insets.bottom),
                paddingHorizontal: Math.max(24, insets.left, insets.right),
              }}>
              {/* Top Bar */}
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={onBack}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: 'rgba(0,0,0,0.52)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.18)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <ArrowLeft size={19} color="#FFF" />
                  </AnimatedPressable>
                  <View style={{flex: 1}}>
                    <Text numberOfLines={1} style={{color: '#FFF', fontSize: 16.5, fontWeight: '800', letterSpacing: -0.3}}>
                      {title}
                    </Text>
                    {episodeTitle ? (
                      <Text numberOfLines={1} style={{color: 'rgba(255,255,255,0.72)', fontSize: 12.5, fontWeight: '600'}}>
                        {episodeTitle}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={{flexDirection: 'row', gap: 8}}>
                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={() => setGuideStep(0)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: 'rgba(0,0,0,0.52)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.16)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <HelpCircle size={17} color="#FFF" />
                  </AnimatedPressable>
                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={handleMinimize}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: 'rgba(0,0,0,0.52)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.16)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Minimize2 size={17} color="#FFF" />
                  </AnimatedPressable>
                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={() =>
                      activeStream?.link &&
                      void castService.playOnGoogleCast({
                        url: activeStream.link,
                        title,
                        poster,
                      })
                    }
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: 'rgba(0,0,0,0.52)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.16)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Cast size={17} color="#FFF" />
                  </AnimatedPressable>
                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={() => setLocked(true)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: 'rgba(0,0,0,0.52)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.16)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Lock size={17} color="#FFF" />
                  </AnimatedPressable>
                </View>
              </View>

              {/* Center Transport */}
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 36}}>
                {!hideSeekButtons ? (
                  <AnimatedPressable
                    scaleTo={0.9}
                    onPress={() => triggerRippleSeek(-seekStep)}
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 27,
                      backgroundColor: 'rgba(0,0,0,0.54)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.18)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Rewind size={22} color="#FFF" />
                  </AnimatedPressable>
                ) : null}

                <AnimatedPressable
                  scaleTo={0.92}
                  onPress={() => {
                    setPaused(p => !p);
                    resetControlsTimer();
                  }}
                  style={{
                    width: 74,
                    height: 74,
                    borderRadius: 37,
                    backgroundColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {paused ? (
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
                      width: 54,
                      height: 54,
                      borderRadius: 27,
                      backgroundColor: 'rgba(0,0,0,0.54)',
                      borderWidth: 1,
                      borderColor: 'rgba(255,255,255,0.18)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <FastForward size={22} color="#FFF" />
                  </AnimatedPressable>
                ) : null}
              </View>

              {/* Bottom Timeline + Integrated Toolbar Pills */}
              <View style={{gap: 10}}>
                {/* Interactive Draggable Seekbar */}
                <GestureDetector gesture={seekBarPan}>
                  <Pressable
                    onPress={e => {
                      const trackW = Math.max(100, winW - Math.max(48, insets.left + insets.right));
                      const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackW));
                      if (duration > 0) handleSeek(ratio * duration);
                      resetControlsTimer();
                    }}
                    style={{height: 22, justifyContent: 'center'}}>
                    <View style={{height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden'}}>
                      <View
                        style={{
                          width: `${duration > 0 ? Math.min(100, (position / duration) * 100) : 0}%`,
                          height: '100%',
                          backgroundColor: theme.amberEnd,
                        }}
                      />
                    </View>
                  </Pressable>
                </GestureDetector>

                {/* Time & Action Pills */}
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                    <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                      <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700'}}>
                        {fmtTime(position)} / {showRemaining ? `-${fmtTime(Math.max(0, duration - position))}` : fmtTime(duration)}
                      </Text>
                    </View>
                    {activeServerLabel(streams, selectedSrv)}
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{gap: 8, alignItems: 'center'}}>
                    <PlayerToolPill
                      label={`Servers (${streams.length})`}
                      Icon={Server}
                      active={activeDrawer === 'servers'}
                      onPress={() => setActiveDrawer('servers')}
                    />
                    {allEpisodes.length > 1 ? (
                      <PlayerToolPill
                        label="Episodes"
                        Icon={ListVideo}
                        active={activeDrawer === 'episodes'}
                        onPress={() => setActiveDrawer('episodes')}
                      />
                    ) : null}
                    <PlayerToolPill
                      label="Subtitles"
                      Icon={Subtitles}
                      active={activeDrawer === 'subtitles'}
                      onPress={() => setActiveDrawer('subtitles')}
                    />
                    <PlayerToolPill
                      label={`${speed}x`}
                      Icon={Sparkles}
                      active={activeDrawer === 'speed'}
                      onPress={() => setActiveDrawer('speed')}
                    />
                    <PlayerToolPill
                      label={fitMode}
                      Icon={Maximize2}
                      active={activeDrawer === 'fit'}
                      onPress={() => setActiveDrawer('fit')}
                    />
                    <PlayerToolPill
                      label={sleepMinutes ? `${sleepMinutes}m` : 'Sleep'}
                      Icon={Clock}
                      active={activeDrawer === 'sleep'}
                      onPress={() => setActiveDrawer('sleep')}
                    />
                    <PlayerToolPill
                      label={landscape ? 'Portrait' : 'Landscape'}
                      Icon={Layers}
                      onPress={() => {
                        const next = !landscape;
                        setLandscape(next);
                        saveTitlePlayerPrefs(infoLink, {orientation: next ? 'landscape' : 'portrait'});
                      }}
                    />
                  </ScrollView>
                </View>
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
              <Text style={{color: '#FFF', fontWeight: '800', fontSize: 13}}>Unlock Screen</Text>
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
                {activeDrawer === 'servers' ? `Servers (${streams.length})` : activeDrawer}
              </Text>
              <Pressable onPress={() => setActiveDrawer(null)} hitSlop={10}>
                <X size={20} color="#FFF" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 10, paddingBottom: 24}}>
              {activeDrawer === 'servers' ? (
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
                [0.5, 0.75, 1, 1.25, 1.5, 2].map(v => (
                  <Pressable
                    key={v}
                    onPress={() => {
                      setSpeed(v);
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
                [0, 15, 30, 45, 60].map(m => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setSleepMinutes(m);
                      setActiveDrawer(null);
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 15,
                      backgroundColor: sleepMinutes === m ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '700'}}>{m === 0 ? 'Off' : `${m} minutes`}</Text>
                    {sleepMinutes === m ? <Check size={17} color="#FFF" /> : null}
                  </Pressable>
                ))
              ) : (
                /* Subtitles drawer */
                <>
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
                        setSelectedSubIdx(i);
                        setActiveDrawer(null);
                      }}
                      style={{
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: selectedSubIdx === i ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{color: '#FFF', fontWeight: '700', fontSize: 13}}>{t.title}</Text>
                      {selectedSubIdx === i ? <Check size={16} color="#FFF" /> : null}
                    </Pressable>
                  ))}

                  {subResults.map((sub, i) => (
                    <Pressable
                      key={sub.IDSubtitleFile || i}
                      onPress={() => {
                        const uri = String(sub.SubDownloadLink || '').replace(/\.gz$/, '');
                        if (uri) {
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

function activeServerLabel(streams: Stream[], idx: number) {
  const s = streams[idx];
  if (!s) return null;
  return (
    <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)'}}>
      <Text numberOfLines={1} style={{color: '#FFF', fontSize: 11.5, fontWeight: '700'}}>
        {s.server || `Server ${idx + 1}`}
      </Text>
    </View>
  );
}

const PlayerToolPill: React.FC<{
  label: string;
  Icon: React.ComponentType<{size: number; color: string}>;
  active?: boolean;
  onPress: () => void;
}> = ({label, Icon, active = false, onPress}) => (
  <Pressable
    onPress={onPress}
    style={{
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 18,
      backgroundColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.18)',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    }}>
    <Icon size={14} color={active ? '#111217' : '#FFFFFF'} />
    <Text style={{color: active ? '#111217' : '#FFFFFF', fontSize: 12, fontWeight: '800'}}>
      {label}
    </Text>
  </Pressable>
);
