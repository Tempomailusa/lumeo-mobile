import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Linking,
  Modal,
  PanResponder,
  Platform,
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
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import axios from 'axios';
import {
  Cast,
  ChevronDown,
  FastForward,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rewind,
  Search,
  Subtitles,
  Sun,
  Unlock,
  Volume2,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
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

const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}`;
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
  const videoRef = useRef<VideoRef>(null);
  const recordProgress = useLibraryStore(s => s.recordProgress);
  const setMiniPlayer = useMiniPlayerStore(s => s.setActive);

  const savedPrefs = useMemo(() => getTitlePlayerPrefs(infoLink), [infoLink]);
  const seekStep = settingsStorage.getSeekInterval();
  const prefAudioLang = settingsStorage.getPreferredAudioLang();
  const prefSubLang = settingsStorage.getPreferredSubLang();

  const [streams, setStreams] = useState<Stream[]>([]);
  const [selectedSrv, setSelectedSrv] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(savedPrefs.orientation === 'landscape');
  const [locked, setLocked] = useState(false);
  const [fitMode, setFitMode] = useState<VideoFitMode>(savedPrefs.fitMode || 'contain');
  const [speed, setSpeed] = useState(1.0);
  const [position, setPosition] = useState(initialPosition);
  const [duration, setDuration] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);

  // Subtitle offset + OpenSubtitles search
  const [subOffset, setSubOffset] = useState(savedPrefs.subtitleOffsetSec || 0);
  const [showSubModal, setShowSubModal] = useState(false);
  const [subQuery, setSubQuery] = useState(title);
  const [subResults, setSubResults] = useState<any[]>([]);
  const [extraSubUri, setExtraSubUri] = useState<string | null>(null);
  const [selectedAudioIdx, setSelectedAudioIdx] = useState<number | undefined>();
  const [selectedSubIdx, setSelectedSubIdx] = useState<number | undefined>();

  // HUD indicators for brightness / volume / double-tap seek
  const [brightnessHud, setBrightnessHud] = useState<number | null>(null);
  const [volumeHud, setVolumeHud] = useState<number | null>(null);
  const [seekRipple, setSeekRipple] = useState<string | null>(null);
  const lastTapRef = useRef<{time: number; x: number}>({time: 0, x: 0});
  const gestureStartRef = useRef<{side: 'left' | 'right'; val: number}>({side: 'left', val: 0.5});

  const activeStream = streams[selectedSrv];

  useEffect(() => {
    setLoading(true);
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

  useEffect(() => {
    if (fullscreen) Orientation.lockToLandscape();
    else Orientation.lockToPortrait();
    return () => {
      Orientation.unlockAllOrientations();
    };
  }, [fullscreen]);

  const currentIndex = allEpisodes.findIndex(e => e.link === episodeLink);
  const nextEpisode =
    currentIndex >= 0 && currentIndex + 1 < allEpisodes.length
      ? allEpisodes[currentIndex + 1]
      : undefined;

  const activeSkip = useMemo(() => {
    const list = activeStream?.skip || [];
    return list.find(s => position >= s.from && position < s.to);
  }, [activeStream, position]);

  const handleSeek = (target: number) => {
    const clamped = Math.max(0, Math.min(duration || 99999, target));
    videoRef.current?.seek(clamped);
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
          !locked && settingsStorage.isSwipeGesturesEnabled() && Math.abs(gs.dy) > 14 && Math.abs(gs.dy) > Math.abs(gs.dx),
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
      {/* Video Stage */}
      <View
        style={{
          height: videoHeight,
          backgroundColor: '#000',
          borderBottomLeftRadius: fullscreen ? 0 : 32,
          borderBottomRightRadius: fullscreen ? 0 : 32,
          overflow: 'hidden',
        }}>
        {activeStream?.link ? (
          <Video
            ref={videoRef}
            source={{
              uri: activeStream.link,
              headers: activeStream.headers,
              textTracks: [
                ...(activeStream.subtitles || []).map(s => ({
                  title: s.title,
                  language: s.language as any,
                  type: s.type as any,
                  uri: s.uri,
                })),
                ...(extraSubUri
                  ? [
                      {
                        title: 'External Subtitle',
                        language: 'en' as any,
                        type: 'application/x-subrip' as any,
                        uri: extraSubUri,
                      },
                    ]
                  : []),
              ],
            }}
            paused={paused}
            rate={speed}
            resizeMode={resizeEnum}
            selectedAudioTrack={
              selectedAudioIdx !== undefined
                ? {type: SelectedTrackType.INDEX, value: selectedAudioIdx}
                : prefAudioLang !== 'auto'
                  ? {type: SelectedTrackType.LANGUAGE, value: prefAudioLang}
                  : undefined
            }
            selectedTextTrack={
              selectedSubIdx !== undefined
                ? {type: SelectedTrackType.INDEX, value: selectedSubIdx}
                : {type: SelectedTrackType.LANGUAGE, value: prefSubLang}
            }
            style={{width: '100%', height: '100%'}}
            onLoad={d => {
              setDuration(d.duration || 0);
              if (initialPosition > 2) videoRef.current?.seek(initialPosition);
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
            onError={() => showToast('Stream failed — try another server')}
          />
        ) : poster ? (
          <Image
            source={{uri: poster}}
            blurRadius={8}
            style={{width: '100%', height: '100%', opacity: 0.45}}
          />
        ) : null}

        {loading ? (
          <View
            style={{
              position: 'absolute',
              inset: 0,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}>
            <ActivityIndicator size="large" color={theme.amberEnd} />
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
          style={{position: 'absolute', inset: 0}}>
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

          {/* Unlock Pill when Locked */}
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
                backgroundColor: 'rgba(0,0,0,0.7)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <Unlock size={15} color={theme.amberEnd} />
              <Text style={{color: '#FFF', fontWeight: '700', fontSize: 12.5}}>Unlock</Text>
            </Pressable>
          ) : null}

          {/* Center Transport Controls */}
          {controlsVisible && !locked ? (
            <View
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 26,
              }}>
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
              <Pressable
                onPress={() => setPaused(p => !p)}
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: theme.amberEnd,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {paused ? (
                  <Play size={28} color={theme.amberInk} fill={theme.amberInk} />
                ) : (
                  <Pause size={28} color={theme.amberInk} fill={theme.amberInk} />
                )}
              </Pressable>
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
            </View>
          ) : null}

          {/* HUD Pills (Brightness / Volume / Seek Ripple / Skip Intro) */}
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
              <Text style={{color: theme.amberEnd, fontWeight: '800', fontSize: 13}}>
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
                backgroundColor: theme.amberEnd,
              }}>
              <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 12.5}}>
                {activeSkip.title || 'Skip Intro'}
              </Text>
            </Pressable>
          ) : null}

          {/* Bottom Timeline & Quick Tools */}
          {controlsVisible && !locked ? (
            <View style={{paddingHorizontal: 16, paddingBottom: 16, gap: 10}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flexDirection: 'row', gap: 8}}>
                  <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700'}}>{fmtTime(position)}</Text>
                  </View>
                  <View style={{paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 12, fontWeight: '700'}}>
                      -{fmtTime(Math.max(0, duration - position))}
                    </Text>
                  </View>
                </View>

                <View style={{flexDirection: 'row', gap: 6}}>
                  {/* Live Subtitle Offset Controls */}
                  <Pressable
                    onPress={() => {
                      const next = Number((subOffset - 0.5).toFixed(1));
                      setSubOffset(next);
                      saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                      showToast(`Sub offset ${next}s`);
                    }}
                    style={{paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 11.5, fontWeight: '700'}}>-0.5s</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const next = Number((subOffset + 0.5).toFixed(1));
                      setSubOffset(next);
                      saveTitlePlayerPrefs(infoLink, {subtitleOffsetSec: next});
                      showToast(`Sub offset +${next}s`);
                    }}
                    style={{paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)'}}>
                    <Text style={{color: '#FFF', fontSize: 11.5, fontWeight: '700'}}>+0.5s</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShowSubModal(true)}
                    style={{width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'}}>
                    <Subtitles size={16} color="#FFF" />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const modes: VideoFitMode[] = ['contain', 'cover', 'stretch'];
                      const next = modes[(modes.indexOf(fitMode) + 1) % modes.length];
                      setFitMode(next);
                      saveTitlePlayerPrefs(infoLink, {fitMode: next});
                      showToast(`Fit: ${next}`);
                    }}
                    style={{paddingHorizontal: 9, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center'}}>
                    <Text style={{color: '#FFF', fontSize: 11, fontWeight: '800'}}>{fitMode.toUpperCase()}</Text>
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

              {/* Progress Scrubber Bar */}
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

      {/* Bottom Glass Sheet (Portrait mode matching movie app.html) */}
      {!fullscreen ? (
        <ScrollView
          style={{flex: 1}}
          contentContainerStyle={{padding: 18, paddingBottom: 40}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline'}}>
            <View style={{flex: 1, paddingRight: 10}}>
              <Text numberOfLines={1} style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>
                {title}
              </Text>
              {episodeTitle ? (
                <Text numberOfLines={1} style={{color: theme.muted, fontSize: 13}}>
                  {episodeTitle}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => {
                const speeds = [1, 1.25, 1.5, 2];
                setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]);
              }}>
              <GlassSurface radius={14} style={{paddingHorizontal: 10, paddingVertical: 6}}>
                <Text style={{color: theme.amberEnd, fontWeight: '800', fontSize: 12.5}}>
                  {speed}x
                </Text>
              </GlassSurface>
            </Pressable>
          </View>

          {/* Server Selector Grid */}
          <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 16, marginBottom: 10}}>
            Servers ({streams.length})
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
            {streams.map((s, idx) => {
              const on = idx === selectedSrv;
              return (
                <Pressable
                  key={`${s.server}_${idx}`}
                  onPress={() => setSelectedSrv(idx)}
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
                </Pressable>
              );
            })}
          </View>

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

      {/* OpenSubtitles Search Modal */}
      <Modal visible={showSubModal} transparent animationType="slide" onRequestClose={() => setShowSubModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end'}}>
          <View style={{backgroundColor: theme.sheet, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, maxHeight: '75%'}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
              <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>Search Subtitles</Text>
              <Pressable onPress={() => setShowSubModal(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <View style={{flexDirection: 'row', gap: 8, marginBottom: 12}}>
              <TextInput
                value={subQuery}
                onChangeText={setSubQuery}
                onSubmitEditing={() => void searchOpenSubtitles()}
                placeholder="Movie or episode name"
                placeholderTextColor={theme.muted}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 14,
                  paddingHorizontal: 12,
                  backgroundColor: theme.glass,
                  color: theme.text,
                }}
              />
              <Pressable
                onPress={() => void searchOpenSubtitles()}
                style={{width: 44, height: 44, borderRadius: 14, backgroundColor: theme.amberEnd, alignItems: 'center', justifyContent: 'center'}}>
                <Search size={18} color={theme.amberInk} />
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
