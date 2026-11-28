import React, {Component, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Linking,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  View,
} from 'react-native';
import Video, {
  ResizeMode,
  SelectedTrackType,
  type VideoRef,
} from 'react-native-video';
import * as Brightness from 'expo-brightness';
import {VolumeManager} from 'react-native-volume-manager';
import Orientation from 'react-native-orientation-locker';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import axios from 'axios';
import {
  Cast,
  ChevronDown,
  Clock,
  ExternalLink,
  FastForward,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rewind,
  Search,
  Sparkles,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {RadioPickerSheet} from '../../design-system/components/RadioPickerSheet';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {castService} from '../../engine/cast/castService';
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
  const videoRef = useRef<VideoRef>(null);
  const recordProgress = useLibraryStore(s => s.recordProgress);
  const setMiniPlayer = useMiniPlayerStore(s => s.setActive);

  const savedPrefs = useMemo(() => getTitlePlayerPrefs(infoLink), [infoLink]);
  const seekStep = settingsStorage.getSeekInterval();
  const hideSeekButtons = settingsStorage.isHideSeekButtons();
  const showRemaining = settingsStorage.isShowRemainingTime();
  const ambientGlow = settingsStorage.isAmbientGlowEnabled();
  const prefAudioLang = settingsStorage.getPreferredAudioLang();
  const prefSubLang = settingsStorage.getPreferredSubLang();

  const [streams, setStreams] = useState<Stream[]>([]);
  const [selectedSrv, setSelectedSrv] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(savedPrefs.orientation === 'landscape');
  const [locked, setLocked] = useState(false);
  const [fitMode, setFitMode] = useState<VideoFitMode>(
    savedPrefs.fitMode || settingsStorage.getDefaultFitMode(),
  );
  const [speed, setSpeed] = useState(1.0);
  const [position, setPosition] = useState(initialPosition);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [videoCrashFallback, setVideoCrashFallback] = useState(false);

  // Pickers & Subtitles
  const [subOffset, setSubOffset] = useState(savedPrefs.subtitleOffsetSec || 0);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showSpeedSheet, setShowSpeedSheet] = useState(false);
  const [showFitSheet, setShowFitSheet] = useState(false);
  const [showSleepSheet, setShowSleepSheet] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);

  const [subQuery, setSubQuery] = useState(title);
  const [subResults, setSubResults] = useState<any[]>([]);
  const [extraSubUri, setExtraSubUri] = useState<string | null>(null);
  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number | undefined>();
  const [selectedSubIdx, setSelectedSubIdx] = useState<number | undefined>();

  // HUD indicators
  const [brightnessHud, setBrightnessHud] = useState<number | null>(null);
  const [volumeHud, setVolumeHud] = useState<number | null>(null);
  const [seekRipple, setSeekRipple] = useState<string | null>(null);
  const lastTapRef = useRef<{time: number; x: number}>({time: 0, x: 0});
  const gestureStartRef = useRef<{side: 'left' | 'right'; val: number}>({side: 'left', val: 0.5});

  const activeStream = streams[selectedSrv];
  const playableMediaUri = isDirectMediaUri(activeStream?.link);

  useEffect(() => {
    setLoading(true);
    setVideoCrashFallback(false);
    providerManager
      .getStreams({providerValue: provider, link: episodeLink, type})
      .then(list => {
        const excluded = settingsStorage.getExcludedQualities();
        const filtered = list.filter(
          s => !excluded.some(q => (s.quality || '').includes(q.replace('p', ''))),
        );
        const finalStreams = filtered.length > 0 ? filtered : list;
        setStreams(finalStreams);
        if (settingsStorage.isExternalPlayer() && finalStreams[0]?.link) {
          void Linking.openURL(finalStreams[0].link).catch(() => {});
        }
      })
      .catch((e: any) => showToast(e?.message || 'Failed to resolve stream'))
      .finally(() => setLoading(false));
  }, [provider, episodeLink, type]);

  // Guarded orientation toggle so native stack never throws on mount
  useEffect(() => {
    try {
      if (fullscreen) {
        Orientation?.lockToLandscape?.();
      } else {
        Orientation?.unlockAllOrientations?.();
      }
    } catch {}
    return () => {
      try {
        Orientation?.unlockAllOrientations?.();
      } catch {}
    };
  }, [fullscreen]);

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
          title: s.title || s.language || 'Subtitle',
          language: (s.language || 'en') as any,
          type: normalizeTextTrackMime(s.type) as any,
          uri: s.uri,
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

  const handleSeek = (target: number) => {
    const clamped = Math.max(0, Math.min(duration || 99999, target));
    try {
      videoRef.current?.seek(clamped);
    } catch {}
    setPosition(clamped);
  };

  const triggerRippleSeek = (delta: number) => {
    handleSeek(position + delta);
    setSeekRipple(delta > 0 ? `+${delta}s` : `${delta}s`);
    setTimeout(() => setSeekRipple(null), 700);
  };

  const adjustBrightness = async (delta: number) => {
    try {
      const cur = await Brightness.getBrightnessAsync();
      const next = Math.max(0.05, Math.min(1, cur + delta));
      await Brightness.setBrightnessAsync(next);
      setBrightnessHud(Math.round(next * 100));
      setTimeout(() => setBrightnessHud(null), 900);
    } catch {}
  };

  const adjustVolume = async (delta: number) => {
    try {
      const res = await VolumeManager.getVolume();
      const cur = typeof res === 'number' ? res : res?.volume ?? 0.5;
      const next = Math.max(0, Math.min(1, cur + delta));
      await VolumeManager.setVolume(next);
      setVolumeHud(Math.round(next * 100));
      setTimeout(() => setVolumeHud(null), 900);
    } catch {}
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) =>
          !locked &&
          settingsStorage.isSwipeGesturesEnabled() &&
          Math.abs(gs.dy) > 14 &&
          Math.abs(gs.dy) > Math.abs(gs.dx),
        onPanResponderGrant: async evt => {
          const half = Dimensions.get('window').width / 2;
          const side = evt.nativeEvent.locationX < half ? 'left' : 'right';
          let cur = 0.5;
          try {
            if (side === 'left') cur = await Brightness.getBrightnessAsync();
            else {
              const res = await VolumeManager.getVolume();
              cur = typeof res === 'number' ? res : res?.volume ?? 0.5;
            }
          } catch {}
          gestureStartRef.current = {side, val: cur};
        },
        onPanResponderMove: (_, gs) => {
          const delta = -gs.dy / 220;
          const next = Math.max(0.05, Math.min(1, gestureStartRef.current.val + delta));
          if (gestureStartRef.current.side === 'left') {
            Brightness.setBrightnessAsync(next).catch(() => {});
            setBrightnessHud(Math.round(next * 100));
          } else {
            VolumeManager.setVolume(next).catch(() => {});
            setVolumeHud(Math.round(next * 100));
          }
        },
        onPanResponderRelease: () => {
          setTimeout(() => {
            setBrightnessHud(null);
            setVolumeHud(null);
          }, 700);
        },
      }),
    [locked],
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
        headers: activeStream.headers,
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

  const videoHeight = fullscreen ? Dimensions.get('window').height : 330;
  const resizeEnum =
    fitMode === 'cover'
      ? ResizeMode.COVER
      : fitMode === 'stretch'
        ? ResizeMode.STRETCH
        : ResizeMode.CONTAIN;

  return (
    <AmbientCanvas>
      <StatusBar hidden={fullscreen} />

      {/* Subtle Ambient Glow underneath portrait video stage matching movie app.html */}
      {!fullscreen && ambientGlow ? (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,77,109,0.22)', 'rgba(77,124,255,0.18)', 'transparent']}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            top: videoHeight - 30,
            height: 110,
            borderRadius: 55,
          }}
        />
      ) : null}

      {/* Video Stage */}
      <View
        style={{
          height: videoHeight,
          backgroundColor: '#000',
          borderBottomLeftRadius: fullscreen ? 0 : 32,
          borderBottomRightRadius: fullscreen ? 0 : 32,
          overflow: 'hidden',
        }}>
        {activeStream?.link && playableMediaUri && !videoCrashFallback ? (
          <VideoErrorBoundary onFail={() => setVideoCrashFallback(true)}>
            <Video
              key={`${activeStream.link}_${selectedSrv}`}
              ref={videoRef}
              source={{
                uri: activeStream.link,
                headers: activeStream.headers,
                ...(validTextTracks.length > 0 ? {textTracks: validTextTracks} : {}),
              }}
              paused={paused}
              rate={speed}
              resizeMode={resizeEnum}
              selectedAudioTrack={
                selectedAudioIdx !== undefined
                  ? {type: SelectedTrackType.INDEX, value: selectedAudioIdx}
                  : undefined
              }
              selectedTextTrack={
                selectedSubIdx !== undefined
                  ? {type: SelectedTrackType.INDEX, value: selectedSubIdx}
                  : validTextTracks.length > 0 && prefSubLang !== 'off'
                    ? {type: SelectedTrackType.LANGUAGE, value: prefSubLang}
                    : undefined
              }
              style={{width: '100%', height: '100%'}}
              onLoad={d => {
                setDuration(d.duration || 0);
                if (initialPosition > 2) {
                  try {
                    videoRef.current?.seek(initialPosition);
                  } catch {}
                }
                if (d.audioTracks?.length && prefAudioLang !== 'auto') {
                  const idx = d.audioTracks.findIndex(t =>
                    t.language?.toLowerCase().startsWith(prefAudioLang),
                  );
                  if (idx >= 0) setSelectedAudioIdx(idx);
                }
              }}
              onProgress={p => {
                const cur = Math.max(0, p.currentTime + subOffset * 0);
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
                    duration: p.seekableDuration || duration,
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
              onError={() => showToast('Stream failed — choose another server below')}
            />
          </VideoErrorBoundary>
        ) : poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={12}
            style={{width: '100%', height: '100%', opacity: 0.45}}
          />
        ) : null}

        {loading ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.48)',
            }}>
            <ActivityIndicator size="large" color={theme.text} />
          </View>
        ) : null}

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
              backgroundColor: 'rgba(0,0,0,0.72)',
              paddingHorizontal: 24,
              gap: 10,
            }}>
            <Text style={{color: '#FFF', fontSize: 15, fontWeight: '700', textAlign: 'center'}}>
              {activeStream.link.startsWith('magnet:')
                ? 'Torrent stream requires an external torrent player'
                : 'Could not initialize stream player'}
            </Text>
            <Pressable
              onPress={() => {
                if (activeStream?.link) {
                  void Linking.openURL(activeStream.link).catch(() => {});
                }
              }}
              style={{
                paddingHorizontal: 18,
                paddingVertical: 10,
                borderRadius: 20,
                backgroundColor: '#FFFFFF',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <ExternalLink size={15} color="#111" />
              <Text style={{color: '#111', fontWeight: '800', fontSize: 13}}>
                Open in External App
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Touch overlay */}
        <Pressable
          {...panResponder.panHandlers}
          onPress={e => {
            if (locked) return;
            const now = Date.now();
            const x = e.nativeEvent.locationX;
            const width = Dimensions.get('window').width;
            if (now - lastTapRef.current.time < 280) {
              triggerRippleSeek(x < width / 2 ? -seekStep : seekStep);
              lastTapRef.current.time = 0;
            } else {
              lastTapRef.current = {time: now, x};
              setControlsVisible(v => !v);
            }
          }}
          style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0}}>
          {/* Top Controls */}
          {controlsVisible && !locked ? (
            <View
              style={{
                paddingTop: fullscreen ? 16 : insets.top + 8,
                paddingHorizontal: 16,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
              <View style={{flexDirection: 'row', gap: 8}}>
                <Pressable
                  onPress={handleMinimize}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: 'rgba(0,0,0,0.52)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <ChevronDown size={20} color="#FFF" />
                </Pressable>
                <Pressable
                  onPress={onBack}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: 'rgba(0,0,0,0.52)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <X size={18} color="#FFF" />
                </Pressable>
              </View>

              <View style={{flexDirection: 'row', gap: 8}}>
                <Pressable
                  onPress={() => void adjustBrightness(0.15)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: 'rgba(0,0,0,0.52)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Sun size={16} color="#FFF" />
                </Pressable>
                <Pressable
                  onPress={() => void adjustVolume(0.15)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: 'rgba(0,0,0,0.52)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Volume2 size={16} color="#FFF" />
                </Pressable>
                <Pressable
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
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Cast size={16} color="#FFF" />
                </Pressable>
                <Pressable
                  onPress={() => setLocked(true)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: 'rgba(0,0,0,0.52)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Lock size={16} color="#FFF" />
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Unlock Pill */}
          {locked ? (
            <Pressable
              onPress={() => setLocked(false)}
              style={{
                position: 'absolute',
                top: 24,
                alignSelf: 'center',
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 20,
                backgroundColor: 'rgba(0,0,0,0.72)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <Unlock size={15} color="#FFF" />
              <Text style={{color: '#FFF', fontWeight: '700', fontSize: 12.5}}>Unlock</Text>
            </Pressable>
          ) : null}

          {/* Center Transport */}
          {controlsVisible && !locked ? (
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 26,
              }}>
              {!hideSeekButtons ? (
                <Pressable
                  onPress={() => triggerRippleSeek(-seekStep)}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 25,
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Rewind size={20} color="#FFF" />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setPaused(p => !p)}
                style={{
                  width: 70,
                  height: 70,
                  borderRadius: 35,
                  backgroundColor: theme.navActiveBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {paused ? (
                  <Play size={26} color={theme.navActiveText} fill={theme.navActiveText} />
                ) : (
                  <Pause size={26} color={theme.navActiveText} fill={theme.navActiveText} />
                )}
              </Pressable>
              {!hideSeekButtons ? (
                <Pressable
                  onPress={() => triggerRippleSeek(seekStep)}
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 25,
                    backgroundColor: 'rgba(0,0,0,0.55)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <FastForward size={20} color="#FFF" />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* HUD Indicators */}
          {(brightnessHud !== null || volumeHud !== null || seekRipple) ? (
            <View
              style={{
                position: 'absolute',
                alignSelf: 'center',
                top: 76,
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 16,
                backgroundColor: 'rgba(0,0,0,0.75)',
              }}>
              <Text style={{color: '#FFFFFF', fontWeight: '800', fontSize: 13}}>
                {seekRipple
                  ? seekRipple
                  : brightnessHud !== null
                    ? `Brightness ${brightnessHud}%`
                    : `Volume ${volumeHud}%`}
              </Text>
            </View>
          ) : null}

          {activeSkip ? (
            <Pressable
              onPress={() => handleSeek(activeSkip.to)}
              style={{
                position: 'absolute',
                right: 16,
                bottom: 72,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 18,
                backgroundColor: theme.navActiveBg,
              }}>
              <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 12.5}}>
                {activeSkip.title || 'Skip Intro'}
              </Text>
            </Pressable>
          ) : null}

          {/* Bottom Timeline */}
          {controlsVisible && !locked ? (
            <View style={{paddingHorizontal: 16, paddingBottom: 16, gap: 10}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flexDirection: 'row', gap: 8}}>
                  <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700'}}>{fmtTime(position)}</Text>
                  </View>
                  <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700'}}>
                      {showRemaining ? `-${fmtTime(Math.max(0, duration - position))}` : fmtTime(duration)}
                    </Text>
                  </View>
                </View>

                <View style={{flexDirection: 'row', gap: 6}}>
                  <Pressable
                    onPress={() => setShowSubModal(true)}
                    style={{width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'}}>
                    <Subtitles size={16} color="#FFF" />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const next = !fullscreen;
                      setFullscreen(next);
                      saveTitlePlayerPrefs(infoLink, {
                        orientation: next ? 'landscape' : 'portrait',
                      });
                    }}
                    style={{width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'}}>
                    {fullscreen ? <Minimize2 size={16} color="#FFF" /> : <Maximize2 size={16} color="#FFF" />}
                  </Pressable>
                </View>
              </View>

              <Pressable
                onPress={e => {
                  const w = Dimensions.get('window').width - 32;
                  const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / Math.max(1, w)));
                  if (duration > 0) handleSeek(ratio * duration);
                }}
                style={{height: 16, justifyContent: 'center'}}>
                <View style={{height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden'}}>
                  <View
                    style={{
                      width: `${duration > 0 ? Math.min(100, (position / duration) * 100) : 0}%`,
                      height: '100%',
                      backgroundColor: theme.amberEnd,
                    }}
                  />
                </View>
              </Pressable>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* Bottom Glass Panel (Servers + Player Tool Strip matching movie app.html) */}
      {!fullscreen ? (
        <ScrollView
          style={{flex: 1}}
          contentContainerStyle={{padding: 18, paddingBottom: 42}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline'}}>
            <View style={{flex: 1, paddingRight: 10}}>
              <Text numberOfLines={1} style={{color: theme.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4}}>
                {title}
              </Text>
              {episodeTitle ? (
                <Text numberOfLines={1} style={{color: theme.muted, fontSize: 13}}>
                  {episodeTitle}
                </Text>
              ) : null}
            </View>
          </View>

          {/* ptools horizontal glass action strip */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{marginHorizontal: -18, marginTop: 14}}
            contentContainerStyle={{paddingHorizontal: 18, gap: 12}}>
            {[
              {label: 'Subtitles', Icon: Subtitles, onPress: () => setShowSubModal(true)},
              {label: `${speed}x Speed`, Icon: Sparkles, onPress: () => setShowSpeedSheet(true)},
              {label: `Fit: ${fitMode}`, Icon: Maximize2, onPress: () => setShowFitSheet(true)},
              {
                label: sleepMinutes ? `${sleepMinutes}m Sleep` : 'Sleep',
                Icon: Clock,
                onPress: () => setShowSleepSheet(true),
              },
              {
                label: 'Cast',
                Icon: Cast,
                onPress: () =>
                  activeStream?.link &&
                  void castService.playOnGoogleCast({url: activeStream.link, title, poster}),
              },
            ].map(tool => (
              <AnimatedPressable
                key={tool.label}
                scaleTo={0.93}
                onPress={tool.onPress}
                style={{alignItems: 'center', gap: 5, minWidth: 56}}>
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 16,
                    backgroundColor: theme.glass,
                    borderWidth: 1,
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <tool.Icon size={18} color={theme.text} />
                </View>
                <Text style={{color: theme.muted, fontSize: 11, fontWeight: '700'}}>
                  {tool.label}
                </Text>
              </AnimatedPressable>
            ))}
          </ScrollView>

          {/* Servers ONLY inside Player */}
          <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 18, marginBottom: 10}}>
            Servers ({streams.length})
          </Text>
          {loading ? (
            <ActivityIndicator size="small" color={theme.text} style={{marginVertical: 16}} />
          ) : streams.length === 0 ? (
            <Text style={{color: theme.muted, fontSize: 13.5}}>
              No playable streams returned by provider for this title.
            </Text>
          ) : (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
              {streams.map((s, idx) => {
                const on = idx === selectedSrv;
                return (
                  <AnimatedPressable
                    key={`${s.server}_${idx}`}
                    scaleTo={0.95}
                    onPress={() => {
                      setVideoCrashFallback(false);
                      setSelectedSrv(idx);
                    }}
                    style={{
                      width: '31%',
                      height: 62,
                      borderRadius: 18,
                      backgroundColor: on ? theme.accentSoft : theme.glass,
                      borderWidth: on ? 1.5 : 1,
                      borderColor: on ? theme.amberEnd : theme.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 6,
                    }}>
                    <Text numberOfLines={1} style={{color: theme.text, fontWeight: '700', fontSize: 13}}>
                      {s.server || `Server ${idx + 1}`}
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 11}}>
                      {s.quality || s.type || 'Auto'}
                    </Text>
                  </AnimatedPressable>
                );
              })}
            </View>
          )}

          {/* Up Next Episodes */}
          {allEpisodes.length > 1 ? (
            <View style={{marginTop: 22}}>
              <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 10}}>
                Up next
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 12}}>
                {allEpisodes.map(ep => (
                  <PosterCard
                    key={ep.link}
                    width={126}
                    title={ep.title}
                    image={ep.image || poster}
                    onPress={() => onSwitchEpisode(ep)}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      {/* Picker Sheets */}
      <RadioPickerSheet
        visible={showSpeedSheet}
        title="Playback speed"
        options={[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => ({label: `${v}x`, value: v}))}
        selectedValue={speed}
        onSelect={setSpeed}
        onClose={() => setShowSpeedSheet(false)}
      />

      <RadioPickerSheet
        visible={showFitSheet}
        title="Video fit"
        options={[
          {label: 'Contain', value: 'contain'},
          {label: 'Cover (Fill)', value: 'cover'},
          {label: 'Stretch', value: 'stretch'},
        ]}
        selectedValue={fitMode}
        onSelect={v => {
          setFitMode(v as VideoFitMode);
          saveTitlePlayerPrefs(infoLink, {fitMode: v as VideoFitMode});
        }}
        onClose={() => setShowFitSheet(false)}
      />

      <RadioPickerSheet
        visible={showSleepSheet}
        title="Sleep timer"
        options={[
          {label: 'Off', value: 0},
          {label: '15 minutes', value: 15},
          {label: '30 minutes', value: 30},
          {label: '45 minutes', value: 45},
          {label: '60 minutes', value: 60},
        ]}
        selectedValue={sleepMinutes}
        onSelect={setSleepMinutes}
        onClose={() => setShowSleepSheet(false)}
      />

      {/* Subtitle Search + Offset Modal */}
      <Modal visible={showSubModal} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setShowSubModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end'}}>
          <View style={{backgroundColor: theme.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: theme.topHighlight, padding: 18, maxHeight: '78%'}}>
            <View style={{width: 44, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 14}} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
              <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>Subtitles</Text>
              <Pressable onPress={() => setShowSubModal(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <GlassSurface radius={18} style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, marginBottom: 12}}>
              <Text style={{color: theme.text, fontWeight: '700'}}>Subtitle sync offset</Text>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <Pressable
                  onPress={() => {
                    const next = Number((subOffset - 0.5).toFixed(1));
                    setSubOffset(next);
                    saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                  }}
                  style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                  <Text style={{color: theme.text, fontWeight: '800'}}>-</Text>
                </Pressable>
                <Text style={{color: theme.text, fontWeight: '800', minWidth: 44, textAlign: 'center'}}>
                  {subOffset > 0 ? `+${subOffset}s` : `${subOffset}s`}
                </Text>
                <Pressable
                  onPress={() => {
                    const next = Number((subOffset + 0.5).toFixed(1));
                    setSubOffset(next);
                    saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                  }}
                  style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                  <Text style={{color: theme.text, fontWeight: '800'}}>+</Text>
                </Pressable>
              </View>
            </GlassSurface>
            <View style={{flexDirection: 'row', gap: 8, marginBottom: 12}}>
              <TextInput
                value={subQuery}
                onChangeText={setSubQuery}
                onSubmitEditing={() => void searchOpenSubtitles()}
                placeholder="Search OpenSubtitles..."
                placeholderTextColor={theme.muted}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  backgroundColor: theme.glass,
                  color: theme.text,
                  fontSize: 15,
                }}
              />
              <Pressable
                onPress={() => void searchOpenSubtitles()}
                style={{width: 44, height: 44, borderRadius: 14, backgroundColor: theme.navActiveBg, alignItems: 'center', justifyContent: 'center'}}>
                <Search size={18} color={theme.navActiveText} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{gap: 8, paddingBottom: 20}}>
              {subResults.map((sub, i) => (
                <Pressable
                  key={sub.IDSubtitleFile || i}
                  onPress={() => {
                    const uri = String(sub.SubDownloadLink || '').replace(/\.gz$/, '');
                    if (uri) {
                      setExtraSubUri(uri);
                      setShowSubModal(false);
                      showToast(`Loaded ${sub.LanguageName || 'Subtitle'}`);
                    }
                  }}>
                  <GlassSurface radius={14} style={{padding: 12}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontWeight: '700'}}>
                      {sub.MovieName || subQuery}
                    </Text>
                    <Text style={{color: theme.muted, fontSize: 12}}>
                      {sub.LanguageName} · {sub.InfoReleaseGroup || 'SRT'}
                    </Text>
                  </GlassSurface>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
