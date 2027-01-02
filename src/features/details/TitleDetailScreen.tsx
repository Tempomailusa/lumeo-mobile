import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import {FlashList} from '@shopify/flash-list';
import Animated, {Easing, FadeIn} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  Film,
  Pause,
  Play,
  RefreshCw,
  Search,
  Share2,
  Star,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {RadioPickerSheet} from '../../design-system/components/RadioPickerSheet';
import {ShimmerBox} from '../../design-system/components/Skeleton';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {appAnalytics} from '../../engine/analytics/appAnalytics';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {
  useAutoTranslatedMap,
  useAutoTranslatedText,
  useT,
} from '../../engine/i18n/i18nStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {fetchTitleExtras} from '../../engine/metadata/publicMetadata';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import {
  cleanMediaTitle,
  extractSearchIdentity,
  MIN_SWITCH_SOURCE_SCORE,
  scoreSourceMatch,
} from '../../engine/providers/sourceMatcher';
import type {EpisodeLink, LinkGroup, MediaInfo} from '../../engine/providers/types';
import {
  getWarmGroupEpisodes,
  getWarmTitleMeta,
  isEntryFresh,
  prefetchGroupEpisodes,
  resolveDirectGroupEpisodes,
  saveCachedGroupEpisodes,
  saveCachedTitleMeta,
} from '../../engine/metadata/titleCacheService';
import {recordTasteSignal} from '../../engine/recommendations/smartPicker';
import {scheduleWhenIdle} from '../../engine/performance/idleWork';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {ensureGalleryDownloadPermission} from '../../engine/utils/mediaPermissions';
import {parseLumeoDeepLink} from '../../engine/sharing/deepLinkService';
import {useWatchTogetherStore} from '../../engine/watchTogether/watchTogetherService';
import {
  ADS_ENABLED,
  maybeShowDownloadInterstitial,
  SectionAdCard,
  useIsAdFree,
} from '../ads/adManager';
import {ShareWatchPartyModal} from './ShareWatchPartyModal';

const fmtDurationShort = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

const parseSeasonEpNums = (epTitle: string, groupTitle?: string) => {
  const seasonMatch =
    epTitle.match(/(?:^|[^a-z0-9])s(\d{1,3})/i) ||
    groupTitle?.match(/(?:season\s*|s)(\d{1,3})/i) ||
    groupTitle?.match(/^\s*(\d{1,3})\s*$/);
  const epMatch =
    epTitle.match(/(?:e|episode\s*|ep\s*)(\d{1,4})/i) ||
    epTitle.match(/^\s*(\d{1,4})(?:\s*$|[ .:_-])/);
  return {
    season: seasonMatch ? Number(seasonMatch[1]) : 1,
    episode: epMatch ? Number(epMatch[1]) : undefined,
  };
};

interface TitleDetailScreenProps {
  link: string;
  provider: string;
  poster?: string;
  fallbackTitle?: string;
  onBack: () => void;
  onPlay: (params: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    episodeTitle?: string;
    poster?: string;
    type: string;
    allEpisodes?: EpisodeLink[];
    initialPosition?: number;
  }) => void;
  onOpenOtherTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
}

const TitleDownloadButton: React.FC<{
  provider: string;
  ep: EpisodeLink | undefined;
  size?: 'md' | 'lg';
  resolving: boolean;
  onPress: (ep: EpisodeLink) => void;
}> = React.memo(({provider, ep, size = 'md', resolving, onPress}) => {
  const theme = useLumeoTheme();
  const task = useDownloadStore(
    useCallback(
      s => (ep ? s.items.find(d => d.id === `${provider}_${ep.link}` || d.link === ep.link) : undefined),
      [provider, ep],
    ),
  );
  const dim = size === 'lg' ? 54 : 40;
  if (!ep) {
    return (
      <View
        style={{
          width: dim,
          height: dim,
          borderRadius: dim / 2,
          backgroundColor: theme.glass,
          borderWidth: 1,
          borderColor: theme.border,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0.5,
        }}>
        <Download size={size === 'lg' ? 20 : 16} color={theme.text} />
      </View>
    );
  }
  const isDownloading = task?.status === 'downloading';
  const isQueued = task?.status === 'queued';
  const isDone = task?.status === 'completed';
  const isFailed = task?.status === 'failed';
  const isPaused = task?.status === 'paused';
  const pct = task ? Math.round(task.progress || 0) : 0;

  return (
    <Pressable
      onPress={e => {
        e.stopPropagation?.();
        onPress(ep);
      }}
      style={{
        width: dim,
        height: dim,
        borderRadius: dim / 2,
        backgroundColor: isDone
          ? 'rgba(52,211,153,0.18)'
          : isDownloading || resolving
            ? theme.accentSoft
            : theme.glassStrong,
        borderWidth: 1,
        borderColor: isDone
          ? '#34D399'
          : isDownloading || resolving
            ? theme.amberEnd
            : theme.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {resolving || isQueued ? (
        <ActivityIndicator size="small" color={theme.amberEnd} />
      ) : isDownloading ? (
        <Text style={{color: theme.amberEnd, fontSize: 11, fontWeight: '900'}}>
          {pct > 0 ? `${pct}%` : 'DL'}
        </Text>
      ) : isDone ? (
        <Check size={size === 'lg' ? 20 : 16} color="#34D399" strokeWidth={2.6} />
      ) : isPaused ? (
        <Pause size={size === 'lg' ? 18 : 15} color={theme.amberEnd} />
      ) : isFailed ? (
        <RefreshCw size={size === 'lg' ? 18 : 15} color={theme.danger} />
      ) : (
        <Download size={size === 'lg' ? 20 : 16} color={theme.text} />
      )}
    </Pressable>
  );
});

export const TitleDetailScreen: React.FC<TitleDetailScreenProps> = ({
  link,
  provider,
  poster,
  fallbackTitle,
  onBack,
  onPlay,
  onOpenOtherTitle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const getVisibleProviders = useProviderStore(s => s.getVisibleProviders);

  const {
    history,
    isSaved,
    toggleSaved,
    isFollowed,
    toggleFollow,
    isWatched,
    markWatched,
    markBulkWatched,
    collections,
    toggleItemInCollection,
  } = useLibraryStore();
  const enqueueDownload = useDownloadStore(s => s.enqueue);
  const pauseDownload = useDownloadStore(s => s.pauseItem);
  const resumeDownload = useDownloadStore(s => s.resumeItem);

  const initialWarmMeta = useMemo(
    () => getWarmTitleMeta(provider, link),
    [provider, link],
  );
  const [info, setInfo] = useState<MediaInfo | null>(() => initialWarmMeta?.data || null);
  const [loading, setLoading] = useState(() => !initialWarmMeta?.data);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [metaRetryTick, setMetaRetryTick] = useState(0);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeLink[]>(() => {
    const firstGrp = initialWarmMeta?.data?.linkList?.[0];
    const direct = resolveDirectGroupEpisodes(firstGrp);
    if (direct.length > 0) return direct;
    if (firstGrp?.episodesLink) {
      return getWarmGroupEpisodes(provider, firstGrp.episodesLink)?.data || [];
    }
    return [];
  });
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const [episodeRetryTick, setEpisodeRetryTick] = useState(0);
  const [episodeQuery, setEpisodeQuery] = useState('');
  const [resolvingEpLinks, setResolvingEpLinks] = useState<Record<string, boolean>>({});
  const [selectedEpDetail, setSelectedEpDetail] = useState<{
    title: string;
    description: string;
    bannerUri?: string;
    ep: EpisodeLink;
    initialPos: number;
  } | null>(null);
  const [trailerYoutubeId, setTrailerYoutubeId] = useState<string | undefined>();
  const [localizedExtraTitle, setLocalizedExtraTitle] = useState<string | undefined>();
  const [localizedExtraDesc, setLocalizedExtraDesc] = useState<string | undefined>();
  const [extraBackdrop, setExtraBackdrop] = useState<string | undefined>();
  const [extraVideos, setExtraVideos] = useState<
    Array<{season?: number; episode?: number; title?: string; overview?: string; thumbnail?: string}>
  >([]);
  const {t} = useT();
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [altMatches, setAltMatches] = useState<Array<{title: string; link: string; poster: string; provider: string; providerName: string; year?: string; score: number}>>([]);
  const [switchSearchTarget, setSwitchSearchTarget] = useState('');
  const [loadingSwitch, setLoadingSwitch] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const adFree = useIsAdFree();
  const joinGuestParty = useWatchTogetherStore(s => s.joinGuestParty);

  // Reset per-title transient state cleanly when switching source/title via router
  useEffect(() => {
    const warm = getWarmTitleMeta(provider, link);
    setSelectedGroupIdx(0);
    setEpisodeQuery('');
    setMetaError(null);
    setEpisodeError(null);
    setTrailerYoutubeId(undefined);
    setLocalizedExtraTitle(undefined);
    setLocalizedExtraDesc(undefined);
    setExtraBackdrop(undefined);
    setExtraVideos([]);
    setInfo(warm?.data || null);
    setLoading(!warm?.data);
    if (warm?.data?.linkList?.[0]) {
      const grp = warm.data.linkList[0];
      const direct = resolveDirectGroupEpisodes(grp);
      if (direct.length > 0) {
        setEpisodes(direct);
      } else if (grp.episodesLink) {
        setEpisodes(getWarmGroupEpisodes(provider, grp.episodesLink)?.data || []);
      } else {
        setEpisodes([]);
      }
    } else {
      setEpisodes([]);
    }
  }, [provider, link]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let timedOut = false;
    const warm = getWarmTitleMeta(provider, link);
    if (warm?.data) {
      setInfo(warm.data);
      setMetaError(null);
      setLoading(false);
      if (isEntryFresh(warm.ts) && metaRetryTick === 0) {
        if (warm.data.imdbId) {
          const mediaKind = warm.data.type === 'series' ? 'series' : 'movie';
          const imdbId = warm.data.imdbId;
          scheduleWhenIdle(() => {
            fetchTitleExtras(imdbId, mediaKind)
              .then(extra => {
                if (!active) return;
                if (extra.trailerYoutubeId) setTrailerYoutubeId(extra.trailerYoutubeId);
                if (extra.title) setLocalizedExtraTitle(extra.title);
                if (extra.description) setLocalizedExtraDesc(extra.description);
                if (extra.backdrop) setExtraBackdrop(extra.backdrop);
                if (Array.isArray(extra.videos)) setExtraVideos(extra.videos);
              })
              .catch(() => {});
          }, 40);
        }
        return () => {
          active = false;
          controller.abort();
        };
      }
    } else {
      setMetaError(null);
      setLoading(true);
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 25_000);

    providerManager
      .getMetaData({
        providerValue: provider,
        link,
        signal: controller.signal,
        priority: 'high',
      })
      .then(data => {
        if (!active || controller.signal.aborted) return;
        saveCachedTitleMeta(provider, link, data);
        setInfo(data);
        setMetaError(null);
        const effectiveTitle = cleanMediaTitle(data.title) || cleanMediaTitle(fallbackTitle) || '';
        recordTasteSignal({
          signal: 'open',
          title: data.title || fallbackTitle,
          tags: data.tags,
          mediaType: data.type,
          synopsis: data.synopsis,
        });
        appAnalytics.track('title_open', {
          title: effectiveTitle || data.title || fallbackTitle || 'Unknown',
          provider,
          media_type: data.type || 'movie',
          has_imdb: Boolean(data.imdbId),
        });
        if (data.imdbId) {
          const mediaKind = data.type === 'series' ? 'series' : 'movie';
          const imdbId = data.imdbId;
          scheduleWhenIdle(() => {
            fetchTitleExtras(imdbId, mediaKind)
              .then(extra => {
                if (!active) return;
                if (extra.trailerYoutubeId) setTrailerYoutubeId(extra.trailerYoutubeId);
                if (extra.title) setLocalizedExtraTitle(extra.title);
                if (extra.description) setLocalizedExtraDesc(extra.description);
                if (extra.backdrop) setExtraBackdrop(extra.backdrop);
                if (Array.isArray(extra.videos)) setExtraVideos(extra.videos);
              })
              .catch(() => {});
          }, 40);
        }
      })
      .catch((e: any) => {
        if (!active) return;
        if (!warm?.data) {
          const msg = timedOut
            ? 'Source timed out loading details. Tap Retry or try another source.'
            : e?.message || 'Could not load title details.';
          setMetaError(msg);
          showToast(timedOut ? 'Source timed out — tap Retry' : msg);
        }
      })
      .finally(() => {
        clearTimeout(timer);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [provider, link, fallbackTitle, metaRetryTick]);

  const linkGroups = useMemo(() => info?.linkList || [], [info?.linkList]);
  const safeGroupIdx =
    linkGroups.length > 0 ? Math.max(0, Math.min(selectedGroupIdx, linkGroups.length - 1)) : 0;
  const activeGroup: LinkGroup | undefined = linkGroups[safeGroupIdx];

  useEffect(() => {
    if (!activeGroup) {
      setEpisodes([]);
      setEpisodeError(null);
      setLoadingEpisodes(false);
      return;
    }

    let streamWarmTimer: ReturnType<typeof setTimeout> | null = null;
    const mediaKind = info?.type || 'movie';
    const warmupList = (eps: EpisodeLink[]) => {
      if (streamWarmTimer) clearTimeout(streamWarmTimer);
      const currentHistory = useLibraryStore.getState().history;
      const targetResume = currentHistory.find(
        h => h.link === link && !h.watched && (h.position || 0) > 5,
      );
      const primaryLink = targetResume?.episodeLink || eps[0]?.link;
      if (!primaryLink) return;
      // Warm only the primary/resume episode gently after active list settles so threads never clog.
      streamWarmTimer = setTimeout(() => {
        providerManager.prefetchStreams({providerValue: provider, link: primaryLink, type: mediaKind});
      }, 600);
    };

    const direct = resolveDirectGroupEpisodes(activeGroup);
    if (direct.length > 0) {
      setEpisodes(direct);
      setEpisodeError(null);
      setLoadingEpisodes(false);
      warmupList(direct);
      return () => {
        if (streamWarmTimer) clearTimeout(streamWarmTimer);
      };
    }

    if (activeGroup.episodesLink) {
      const epUrl = activeGroup.episodesLink;
      const warmEp = getWarmGroupEpisodes(provider, epUrl);
      if (warmEp?.data && warmEp.data.length > 0) {
        setEpisodes(warmEp.data);
        setEpisodeError(null);
        setLoadingEpisodes(false);
        warmupList(warmEp.data);
        if (isEntryFresh(warmEp.ts) && episodeRetryTick === 0) {
          return () => {
            if (streamWarmTimer) clearTimeout(streamWarmTimer);
          };
        }
      } else {
        setEpisodes([]);
        setEpisodeError(null);
        setLoadingEpisodes(true);
      }

      const controller = new AbortController();
      let epTimedOut = false;
      const timer = setTimeout(() => {
        epTimedOut = true;
        controller.abort();
      }, 25_000);
      providerManager
        .getEpisodeLinks({
          providerValue: provider,
          url: epUrl,
          signal: controller.signal,
          priority: 'high',
        })
        .then(eps => {
          if (controller.signal.aborted) return;
          saveCachedGroupEpisodes(provider, epUrl, eps);
          setEpisodes(eps);
          setEpisodeError(null);
          warmupList(eps);
        })
        .catch(err => {
          if (controller.signal.aborted && !epTimedOut) return;
          if (!warmEp?.data?.length) {
            setEpisodes([]);
            setEpisodeError(
              epTimedOut
                ? 'Loading episodes timed out. Tap to retry.'
                : err?.message || 'Could not load links for this option',
            );
          }
        })
        .finally(() => {
          clearTimeout(timer);
          if (!controller.signal.aborted || epTimedOut) {
            setLoadingEpisodes(false);
          }
        });
      return () => {
        if (streamWarmTimer) clearTimeout(streamWarmTimer);
        clearTimeout(timer);
        controller.abort();
      };
    } else {
      setEpisodes([]);
      setEpisodeError(null);
      setLoadingEpisodes(false);
    }
  }, [activeGroup, provider, info?.type, link, episodeRetryTick]);

  // Proactively warm up to 2 sibling seasons/qualities cleanly AFTER active season settles
  useEffect(() => {
    if (linkGroups.length <= 1 || loading || loadingEpisodes) return;
    const siblingLinks = linkGroups
      .filter((g, idx) => idx !== safeGroupIdx && Boolean(g.episodesLink))
      .slice(0, 2);
    if (siblingLinks.length === 0) return;

    const timers: Array<ReturnType<typeof setTimeout>> = [];
    siblingLinks.forEach((grp, idx) => {
      const tmr = setTimeout(() => {
        if (grp.episodesLink) {
          void prefetchGroupEpisodes(provider, grp.episodesLink, {
            warmupStreams: false,
            mediaType: info?.type || 'series',
          });
        }
      }, 350 + idx * 450);
      timers.push(tmr);
    });
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [linkGroups, safeGroupIdx, provider, info?.type, loading, loadingEpisodes]);

  const rawDisplayTitle =
    cleanMediaTitle(localizedExtraTitle) ||
    cleanMediaTitle(fallbackTitle) ||
    cleanMediaTitle(info?.title) ||
    'Loading...';
  const displayTitle = useAutoTranslatedText(rawDisplayTitle, 'title');
  const displaySynopsis = useAutoTranslatedText(
    localizedExtraDesc || info?.synopsis || '',
    'content',
  );
  const displayPoster = info?.poster || info?.image || poster;
  const saved = isSaved(link);
  const followed = isFollowed(link);
  const watched = isWatched(link);

  const listForTitle = useMemo(
    () =>
      episodes.length > 0
        ? episodes
        : activeGroup?.directLinks?.map(d => ({
            title: d.title,
            link: d.link,
            description: d.description,
            image: d.image,
            skip: d.skip,
          })) || [],
    [episodes, activeGroup?.directLinks],
  );

  const epTrMap = useAutoTranslatedMap(
    useMemo(() => listForTitle.slice(0, 45).map(e => e.title), [listForTitle]),
    'content',
  );
  const tagTrMap = useAutoTranslatedMap(info?.tags?.slice(0, 5) || [], 'content');

  const titleHistory = history.find(
    h => h.link === link && !h.watched && (h.position || 0) > 5,
  );
  const matchedResumeEp = titleHistory
    ? listForTitle.find(ep => ep.link === (titleHistory.episodeLink || titleHistory.link))
    : undefined;
  const isResumable = Boolean(titleHistory && (titleHistory.position || 0) > 5);

  const primaryCtaLabel = loading
    ? 'Loading...'
    : isResumable
      ? matchedResumeEp && listForTitle.length > 1
        ? `Resume · ${matchedResumeEp.title}`
        : `Resume · ${fmtDurationShort(titleHistory?.position || 0)}`
      : listForTitle.length > 1
        ? t('playEpisode1')
        : t('play');

  const handlePlayPrimary = () => {
    const first =
      matchedResumeEp ||
      episodes[0] ||
      activeGroup?.directLinks?.[0] ||
      info?.linkList?.[0]?.directLinks?.[0];
    if (!first) {
      showToast(loading || loadingEpisodes ? 'Still loading streams...' : 'No playable links found for this option');
      return;
    }
    const listToPass =
      listForTitle.length > 0
        ? listForTitle
        : [first];
    onPlay({
      infoLink: link,
      episodeLink: first.link,
      provider,
      title: displayTitle,
      episodeTitle: listToPass.length > 1 ? first.title : undefined,
      poster: displayPoster,
      type: info?.type || 'movie',
      allEpisodes: listToPass,
      initialPosition:
        titleHistory && (titleHistory.episodeLink || titleHistory.link) === first.link
          ? titleHistory.position
          : 0,
    });
  };

  const downloadGroupScope = activeGroup?.title?.trim()
    ? activeGroup.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')
    : `g${safeGroupIdx}`;

  const getEpisodeDownloadId = useCallback(
    (epLink: string) => `${provider}_${downloadGroupScope}_${epLink}`,
    [provider, downloadGroupScope],
  );

  const findDownloadTask = useCallback(
    (epLink: string) => {
      const scopedId = getEpisodeDownloadId(epLink);
      return useDownloadStore.getState().items.find(
        d => d.id === scopedId || d.id === `${provider}_${epLink}`,
      );
    },
    [provider, getEpisodeDownloadId],
  );

  const handleDownloadEpisode = async (ep: EpisodeLink) => {
    const existingTask = findDownloadTask(ep.link);
    if (existingTask) {
      if (existingTask.status === 'completed') {
        showToast('Already downloaded for offline playback');
        return;
      }
      if (existingTask.status === 'downloading') {
        pauseDownload(existingTask.id);
        showToast('Download paused');
        return;
      }
      if (existingTask.status === 'paused' || existingTask.status === 'failed') {
        resumeDownload(existingTask.id);
        showToast('Added to Downloads');
        return;
      }
      if (existingTask.status === 'queued') {
        showToast('Queued in Downloads');
        return;
      }
    }
    if (resolvingEpLinks[ep.link]) return;

    setResolvingEpLinks(prev => ({...prev, [ep.link]: true}));
    try {
      const streams = await providerManager.getStreams({
        providerValue: provider,
        link: ep.link,
        type: info?.type || 'movie',
        isDownload: true,
      });
      const downloadable = streams.filter(
        s => s?.link && !s.drm && s.type !== 'torrent' && !/^magnet:/i.test(s.link),
      );
      const chosen = downloadable[0] || streams[0];
      if (!chosen?.link) {
        showToast('No downloadable stream available');
        return;
      }
      if (settingsStorage.isExternalDownloader()) {
        await Linking.openURL(chosen.link);
        showToast('Opened stream in external downloader');
        return;
      }
      if (settingsStorage.isSaveToGalleryEnabled()) {
        const granted = await ensureGalleryDownloadPermission();
        if (!granted) {
          showToast('Saved inside app Downloads (allow Media/Storage permission for Gallery sync)');
        }
      }
      enqueueDownload({
        id: getEpisodeDownloadId(ep.link),
        title: episodes.length > 1 ? `${displayTitle} - ${ep.title}` : displayTitle,
        seriesTitle: episodes.length > 1 ? displayTitle : undefined,
        poster: ep.image || displayPoster || '',
        provider,
        link: ep.link,
        streamUrl: chosen.link,
        streamType: chosen.type || 'mp4',
        quality: chosen.quality || 'HD',
        kind: info?.type === 'series' ? 'series' : 'movie',
        headers: chosen.headers,
        candidateStreams: downloadable.length > 0 ? downloadable : streams,
      });
      maybeShowDownloadInterstitial();
      showToast('Added to Downloads');
    } catch (e: any) {
      showToast(e?.message || 'Download failed to start');
    } finally {
      setResolvingEpLinks(prev => {
        const next = {...prev};
        delete next[ep.link];
        return next;
      });
    }
  };

  const renderDownloadButton = useCallback(
    (ep: EpisodeLink | undefined, size: 'md' | 'lg' = 'md') => (
      <TitleDownloadButton
        provider={provider}
        ep={ep}
        size={size}
        resolving={Boolean(ep && resolvingEpLinks[ep.link])}
        onPress={item => void handleDownloadEpisode(item)}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [provider, resolvingEpLinks],
  );

  const handleSwitchProvider = async () => {
    const rawTarget = info?.title || fallbackTitle || rawDisplayTitle;
    const identity = extractSearchIdentity(
      rawTarget,
      info?.type === 'series' ? 'series' : 'movie',
    );
    setSwitchSearchTarget(identity.query);
    setShowSwitchModal(true);
    setLoadingSwitch(true);
    setAltMatches([]);

    const candidates: Array<{
      title: string;
      link: string;
      poster: string;
      provider: string;
      providerName: string;
      year?: string;
      score: number;
    }> = [];
    const others = getVisibleProviders().filter(p => p.value !== provider);

    await Promise.allSettled(
      others.map(async p => {
        const primaryHits = await providerManager.getSearchPosts({
          providerValue: p.value,
          searchQuery: identity.query,
          page: 1,
        });

        let matched = primaryHits
          .map(h => ({
            hit: h,
            score: scoreSourceMatch(rawTarget, h.title, {
              targetYear: identity.year,
              candidateYear: h.year,
            }),
          }))
          .filter(x => x.score >= MIN_SWITCH_SOURCE_SCORE);

        // Retry shorter title stem ONLY if full cleaned query found zero qualifying matches
        if (
          matched.length === 0 &&
          identity.shortQuery.length >= 4 &&
          identity.shortQuery.toLowerCase() !== identity.query.toLowerCase()
        ) {
          const fallbackHits = await providerManager.getSearchPosts({
            providerValue: p.value,
            searchQuery: identity.shortQuery,
            page: 1,
          });
          matched = fallbackHits
            .map(h => ({
              hit: h,
              score: scoreSourceMatch(rawTarget, h.title, {
                targetYear: identity.year,
                candidateYear: h.year,
              }),
            }))
            .filter(x => x.score >= MIN_SWITCH_SOURCE_SCORE);
        }

        const seenLinks = new Set<string>();
        matched.sort((a, b) => b.score - a.score);
        for (const item of matched) {
          if (seenLinks.has(item.hit.link)) continue;
          seenLinks.add(item.hit.link);
          candidates.push({
            title: cleanMediaTitle(item.hit.title) || item.hit.title,
            link: item.hit.link,
            poster: item.hit.image,
            provider: p.value,
            providerName: p.display_name,
            year: item.hit.year,
            score: item.score,
          });
          if (seenLinks.size >= 2) break;
        }
      }),
    );

    candidates.sort((a, b) => b.score - a.score);
    setAltMatches(candidates);
    setLoadingSwitch(false);
    appAnalytics.track('source_switch', {
      from_provider: provider,
      title: identity.query,
      matches_found: candidates.length,
    });
  };

  const dynamicAccent = settingsStorage.isDynamicTitleAccent();

  const historyByEpLink = useMemo(() => {
    const map = new Map<string, (typeof history)[number]>();
    for (const h of history) {
      if (!h.watched && (h.position || 0) > 5) {
        map.set(h.episodeLink || h.link, h);
      }
    }
    return map;
  }, [history]);

  const hasMultipleGroups = linkGroups.length > 1;
  const showEpisodesSection =
    episodes.length > 1 ||
    (episodes.length >= 1 && (hasMultipleGroups || info?.type === 'series'));

  const filteredEpisodes = useMemo(() => {
    if (loadingEpisodes && episodes.length === 0) return [];
    if (!showEpisodesSection) return [];
    const q = episodeQuery.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(ep => {
      const lbl = (epTrMap[ep.title] || ep.title).toLowerCase();
      return lbl.includes(q) || (ep.description || '').toLowerCase().includes(q);
    });
  }, [loadingEpisodes, showEpisodesSection, episodes, episodeQuery, epTrMap]);

  type EpisodeFeedRow =
    | {kind: 'episode'; key: string; ep: EpisodeLink; epIndex: number}
    | {kind: 'ad'; key: string};

  const episodeFeedRows = useMemo<EpisodeFeedRow[]>(() => {
    const out: EpisodeFeedRow[] = [];
    filteredEpisodes.forEach((ep, idx) => {
      out.push({
        kind: 'episode',
        key: `${safeGroupIdx}_${ep.link}_${idx}`,
        ep,
        epIndex: idx,
      });
      if (ADS_ENABLED && !adFree && (idx + 1) % 4 === 0 && idx < filteredEpisodes.length - 1) {
        out.push({
          kind: 'ad',
          key: `ep_ad_${safeGroupIdx}_${idx}`,
        });
      }
    });
    return out;
  }, [filteredEpisodes, safeGroupIdx, adFree]);

  const dropdownOptions = linkGroups.map((g, i) => ({
    label: g.title || (info?.type === 'series' ? `Season ${i + 1}` : `Option ${i + 1}`),
    value: i,
    description: g.quality || undefined,
  }));

  const detailHeader = (
    <>
        {/* Top Blurred Poster Stage */}
        <View style={{height: 410, position: 'relative'}}>
          {displayPoster ? (
            <Image
              source={{uri: displayPoster}}
              blurRadius={dynamicAccent ? 8 : 6}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={displayPoster}
              transition={0}
              style={{position: 'absolute', width: '100%', height: '100%', opacity: dynamicAccent ? 0.65 : 0.46}}
            />
          ) : null}
          <LinearGradient
            colors={[dynamicAccent ? `${theme.amberStart}28` : 'transparent', theme.bg]}
            locations={[0.35, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />

          <View
            style={{
              paddingTop: insets.top + 10,
              paddingHorizontal: 18,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}>
            <AnimatedPressable
              scaleTo={0.92}
              onPress={onBack}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: 'rgba(0,0,0,0.48)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.16)',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ArrowLeft size={20} color="#FFF" />
            </AnimatedPressable>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
              <AnimatedPressable
                scaleTo={0.92}
                accessibilityLabel="Share or Watch Together"
                onPress={() => setShowShareModal(true)}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  backgroundColor: 'rgba(0,0,0,0.48)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Share2 size={18} color="#FFF" />
              </AnimatedPressable>
              <AnimatedPressable
                scaleTo={0.94}
                onPress={() => {
                  markWatched(link, !watched, displayTitle, displayPoster, provider);
                  showToast(!watched ? 'Marked as watched' : 'Marked as unwatched');
                }}
                style={{
                  height: 42,
                  paddingHorizontal: 14,
                  borderRadius: 21,
                  backgroundColor: watched ? theme.navActiveBg : 'rgba(0,0,0,0.48)',
                  borderWidth: 1,
                  borderColor: watched ? 'transparent' : 'rgba(255,255,255,0.16)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}>
                <Check size={16} color={watched ? theme.navActiveText : '#FFF'} />
                <Text style={{color: watched ? theme.navActiveText : '#FFF', fontWeight: '700', fontSize: 12.5}}>
                  {watched ? 'Watched' : 'Mark Watched'}
                </Text>
              </AnimatedPressable>
            </View>
          </View>

          {displayPoster ? (
            <View
              style={{
                alignSelf: 'center',
                marginTop: 18,
                width: 170,
                aspectRatio: 2 / 3,
                borderRadius: 24,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: theme.topHighlight,
                shadowColor: '#000',
                shadowOpacity: 0.45,
                shadowRadius: 20,
                shadowOffset: {width: 0, height: 10},
                elevation: 10,
              }}>
              <Image
                source={{uri: displayPoster}}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={displayPoster}
                style={{width: '100%', height: '100%'}}
              />
            </View>
          ) : null}
        </View>

        <View style={{paddingHorizontal: 18, marginTop: -24}}>
          <Text numberOfLines={2} style={{color: theme.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.7}}>
            {displayTitle}
          </Text>

          {/* Meta Row */}
          <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginVertical: 12}}>
            {info?.rating ? (
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                <Star size={14} color={theme.star} fill={theme.star} />
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 13.5}}>{info.rating}</Text>
              </View>
            ) : null}
            <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
              {info?.type?.toUpperCase() || 'TITLE'}
            </Text>
            {info?.tags?.slice(0, 3).map(tag => (
              <View
                key={tag}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: theme.glassStrong,
                }}>
                <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>
                  {tagTrMap[tag] || tag}
                </Text>
              </View>
            ))}
          </View>

          {/* Primary Play / Resume + Download CTA */}
          <View style={{flexDirection: 'row', gap: 10, alignItems: 'center'}}>
            <AmberButton
              label={primaryCtaLabel}
              height={54}
              style={{flex: 1}}
              icon={<Play size={18} color={theme.amberInk} fill={theme.amberInk} />}
              onPress={handlePlayPrimary}
            />
            {renderDownloadButton(episodes[0] || activeGroup?.directLinks?.[0] as any, 'lg')}
          </View>

          {/* 4 Quick Actions matching movie app.html */}
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 20}}>
            {[
              {
                label: followed ? t('following') : t('follow'),
                Icon: Bell,
                active: followed,
                onPress: () => {
                  const nowFol = toggleFollow(
                    {link, title: displayTitle, poster: displayPoster || '', provider},
                    episodes.length,
                  );
                  if (nowFol) {
                    recordTasteSignal({
                      signal: 'follow',
                      title: info?.title || displayTitle,
                      tags: info?.tags,
                      mediaType: info?.type,
                    });
                  }
                  showToast(nowFol ? 'You will get episode updates' : 'Unfollowed');
                },
              },
              {
                label: t('trailer'),
                Icon: Film,
                active: Boolean(trailerYoutubeId || info?.trailerUrl),
                onPress: () => {
                  void import('../../design-system/components/TrailerPlayerModal').then(m =>
                    m.openInAppTrailer({
                      title: rawDisplayTitle,
                      youtubeId: trailerYoutubeId || undefined,
                      url: info?.trailerUrl || undefined,
                    }),
                  );
                },
              },
              {
                label: t('switchSource'),
                Icon: RefreshCw,
                active: false,
                onPress: () => void handleSwitchProvider(),
              },
              {
                label: saved ? t('saved') : t('save'),
                Icon: Bookmark,
                active: saved,
                onPress: () => {
                  const nowSaved = toggleSaved({
                    link,
                    title: displayTitle,
                    poster: displayPoster || '',
                    provider,
                    type: info?.type,
                    rating: info?.rating,
                  });
                  if (nowSaved) {
                    recordTasteSignal({
                      signal: 'save',
                      title: info?.title || displayTitle,
                      tags: info?.tags,
                      mediaType: info?.type,
                    });
                  }
                  showToast(nowSaved ? 'Saved to Library' : 'Removed from Library');
                },
                onLongPress: () => setShowCollectionModal(true),
              },
            ].map(act => (
              <AnimatedPressable
                key={act.label}
                scaleTo={0.94}
                onPress={act.onPress}
                onLongPress={act.onLongPress}
                style={{alignItems: 'center', gap: 7, flex: 1}}>
                <View
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 18,
                    backgroundColor: act.active ? theme.navActiveBg : theme.glass,
                    borderWidth: 1,
                    borderColor: act.active ? 'transparent' : theme.border,
                    borderTopColor: act.active ? 'transparent' : theme.topHighlight,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <act.Icon
                    size={20}
                    color={act.active ? theme.navActiveText : theme.text}
                    fill={
                      act.active && (act.Icon === Bookmark || act.Icon === Bell)
                        ? theme.navActiveText
                        : 'transparent'
                    }
                  />
                </View>
                <Text style={{color: act.active ? theme.text : theme.muted, fontSize: 12, fontWeight: '600'}}>
                  {act.label}
                </Text>
              </AnimatedPressable>
            ))}
          </View>

          {/* Ad right below title / action buttons */}
          <View style={{marginTop: 10}}>
            <SectionAdCard variant="banner" />
          </View>

          {loading ? (
            <View style={{marginTop: 20, gap: 10}}>
              <ShimmerBox width="95%" height={14} borderRadius={7} />
              <ShimmerBox width="80%" height={14} borderRadius={7} />
              <ShimmerBox width="55%" height={14} borderRadius={7} />
            </View>
          ) : metaError && !info ? (
            <GlassSurface
              radius={20}
              style={{
                marginTop: 20,
                padding: 16,
                gap: 12,
              }}>
              <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                Could not load title details
              </Text>
              <Text style={{color: theme.muted, fontSize: 13, lineHeight: 19}}>
                {metaError}
              </Text>
              <View style={{flexDirection: 'row', gap: 10}}>
                <AnimatedPressable
                  scaleTo={0.96}
                  onPress={() => setMetaRetryTick(n => n + 1)}
                  style={{
                    flex: 1,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: theme.amberEnd,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}>
                  <RefreshCw size={15} color={theme.amberInk} />
                  <Text style={{color: theme.amberInk, fontSize: 13.5, fontWeight: '800'}}>
                    Retry
                  </Text>
                </AnimatedPressable>
                <AnimatedPressable
                  scaleTo={0.96}
                  onPress={() => void handleSwitchProvider()}
                  style={{
                    flex: 1,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '700'}}>
                    Switch Source
                  </Text>
                </AnimatedPressable>
              </View>
            </GlassSurface>
          ) : displaySynopsis ? (
            <Text style={{color: theme.muted, fontSize: 14.5, lineHeight: 22, marginTop: 18}}>
              {displaySynopsis}
            </Text>
          ) : null}

          {/* Organized Dropdown for Seasons / Quality Versions (Servers stay ONLY inside Player) */}
          {hasMultipleGroups ? (
            <View style={{marginTop: 22}}>
              <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8}}>
                {info?.type === 'series' ? 'Season' : 'Quality / Version'}
              </Text>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setShowGroupPicker(true)}>
                <GlassSurface
                  refraction
                  radius={20}
                  style={{
                    height: 48,
                    paddingHorizontal: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                  <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700', flex: 1}}>
                    {activeGroup?.title || `Option ${safeGroupIdx + 1}`}
                  </Text>
                  <ChevronDown size={18} color={theme.muted} />
                </GlassSurface>
              </AnimatedPressable>
              <SectionAdCard variant="banner" />
            </View>
          ) : null}

          {/* Episodes / Selected Quality Links */}
          {loadingEpisodes && episodes.length === 0 ? (
            <View style={{marginTop: 20, gap: 10}}>
              <ShimmerBox width="100%" height={78} borderRadius={20} />
              <ShimmerBox width="100%" height={78} borderRadius={20} />
            </View>
          ) : showEpisodesSection ? (
            <View style={{marginTop: 20, gap: 10}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontSize: 17, fontWeight: '700'}}>
                  {info?.type === 'series'
                    ? `${t('episodes')} (${episodes.length})`
                    : episodes.length > 1
                      ? `Versions / Links (${episodes.length})`
                      : 'Selected Quality'}
                </Text>
                {episodes.length > 1 ? (
                  <View style={{flexDirection: 'row', gap: 8}}>
                    <Pressable
                      onPress={async () => {
                        const remaining = episodes.filter(e => !isWatched(e.link));
                        if (remaining.length === 0) {
                          showToast('All episodes already watched');
                          return;
                        }
                        showToast(`Queueing ${remaining.length} episodes...`);
                        for (const ep of remaining) {
                          await handleDownloadEpisode(ep);
                        }
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 12,
                        backgroundColor: theme.glass,
                        borderWidth: 1,
                        borderColor: theme.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}>
                      <Download size={14} color={theme.text} />
                      <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                        Download All
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        markBulkWatched(
                          episodes.map(e => e.link),
                          true,
                        );
                        showToast('Marked season watched');
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 12,
                        backgroundColor: theme.glass,
                        borderWidth: 1,
                        borderColor: theme.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}>
                      <CheckCheck size={14} color={theme.text} />
                      <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                        Mark All
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* Find Episode Search Bar */}
              {episodes.length > 1 ? (
                <GlassSurface
                  radius={18}
                  style={{
                    height: 44,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                  }}>
                  <Search size={16} color={theme.muted} />
                  <TextInput
                    value={episodeQuery}
                    onChangeText={setEpisodeQuery}
                    placeholder="Find episode..."
                    placeholderTextColor={theme.muted}
                    style={{flex: 1, color: theme.text, fontSize: 16, fontWeight: '600'}}
                  />
                  {episodeQuery ? (
                    <Pressable hitSlop={8} onPress={() => setEpisodeQuery('')}>
                      <X size={16} color={theme.muted} />
                    </Pressable>
                  ) : null}
                </GlassSurface>
              ) : null}
            </View>
          ) : !loading && activeGroup && (episodeError || (hasMultipleGroups && episodes.length === 0)) ? (
            <Pressable
              onPress={() => setEpisodeRetryTick(n => n + 1)}
              style={{
                marginTop: 20,
                padding: 14,
                borderRadius: 18,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}>
              <Text style={{flex: 1, color: theme.muted, fontSize: 13, fontWeight: '600'}}>
                {episodeError || 'No episodes or links loaded for this option. Tap to retry.'}
              </Text>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 5}}>
                <RefreshCw size={14} color={theme.amberEnd} />
                <Text style={{color: theme.amberEnd, fontSize: 12.5, fontWeight: '800'}}>
                  Retry
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
    </>
  );

  const extraVideoIndex = useMemo(() => {
    const bySeasonEp = new Map<string, (typeof extraVideos)[number]>();
    const byEp = new Map<number, (typeof extraVideos)[number]>();
    for (const v of extraVideos) {
      if (v.season !== undefined && v.episode !== undefined) {
        bySeasonEp.set(`${v.season}_${v.episode}`, v);
      }
      if (v.episode !== undefined && !byEp.has(v.episode)) {
        byEp.set(v.episode, v);
      }
    }
    return {bySeasonEp, byEp};
  }, [extraVideos]);

  return (
    <AmbientCanvas>
      <FlashList
        data={episodeFeedRows}
        keyExtractor={item => item.key}
        getItemType={item => item.kind}
        extraData={`${safeGroupIdx}_${episodes.length}_${loadingEpisodes}_${Object.keys(resolvingEpLinks).length}_${history.length}_${episodeQuery}_${extraVideos.length}_${adFree ? 1 : 0}`}
        drawDistance={420}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={detailHeader}
        ListFooterComponent={
          <View style={{paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110}}>
            <SectionAdCard variant="card" />
          </View>
        }
        renderItem={({item: row}) => {
          if (row.kind === 'ad') {
            return (
              <View style={{paddingHorizontal: 18, paddingTop: 8}}>
                <SectionAdCard variant="card" />
              </View>
            );
          }
          const ep = row.ep;
          const idx = row.epIndex;
          const epWatched = isWatched(ep.link);
          const epHist = historyByEpLink.get(ep.link);
          const epPct =
            epHist && epHist.duration > 0
              ? Math.min(100, Math.round((epHist.position / epHist.duration) * 100))
              : 0;
          const parsedNums = parseSeasonEpNums(ep.title, activeGroup?.title);
          const epKeyNum = parsedNums.episode ?? idx + 1;
          const metaEp =
            extraVideoIndex.bySeasonEp.get(`${parsedNums.season}_${epKeyNum}`) ||
            extraVideoIndex.byEp.get(epKeyNum);
          const bannerUri =
            ep.image?.trim() ||
            metaEp?.thumbnail?.trim() ||
            extraBackdrop ||
            info?.image ||
            displayPoster;
          const epTitleText = epTrMap[ep.title] || ep.title;
          const epDescText =
            ep.description?.trim() ||
            metaEp?.overview?.trim() ||
            displaySynopsis?.trim() ||
            '';

          return (
            <View style={{paddingHorizontal: 18, paddingTop: 10}}>
              <TouchableOpacity
                activeOpacity={0.84}
                onPress={() =>
                  onPlay({
                    infoLink: link,
                    episodeLink: ep.link,
                    provider,
                    title: displayTitle,
                    episodeTitle: ep.title,
                    poster: bannerUri || displayPoster,
                    type: info?.type || 'series',
                    allEpisodes: episodes,
                    initialPosition: epHist?.position || 0,
                  })
                }>
                <GlassSurface
                  radius={22}
                  style={{
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                  <View
                    style={{
                      width: 112,
                      height: 64,
                      borderRadius: 14,
                      overflow: 'hidden',
                      backgroundColor: theme.glassStrong,
                      position: 'relative',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                    {bannerUri ? (
                      <Image
                        source={{uri: bannerUri}}
                        recyclingKey={bannerUri}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        transition={0}
                        style={{width: '100%', height: '100%'}}
                      />
                    ) : null}
                    <View
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: 0,
                        bottom: 0,
                        backgroundColor: 'rgba(0,0,0,0.28)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <View
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          backgroundColor: epWatched ? theme.navActiveBg : 'rgba(0,0,0,0.62)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        {epWatched ? (
                          <Check size={14} color={theme.navActiveText} />
                        ) : (
                          <Play size={13} color="#FFF" fill="#FFF" />
                        )}
                      </View>
                    </View>
                    {epPct > 0 ? (
                      <View
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: 3,
                          backgroundColor: 'rgba(255,255,255,0.25)',
                        }}>
                        <View
                          style={{
                            height: '100%',
                            width: `${epPct}%`,
                            backgroundColor: theme.amberEnd,
                          }}
                        />
                      </View>
                    ) : null}
                  </View>

                  <View style={{flex: 1, minWidth: 0, gap: 4}}>
                    <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: theme.text,
                          fontSize: 14.5,
                          fontWeight: '800',
                          flexShrink: 1,
                        }}>
                        {epTitleText}
                      </Text>
                      {epHist ? (
                        <Text style={{color: theme.amberEnd, fontSize: 10.5, fontWeight: '800'}}>
                          {fmtDurationShort(epHist.position)}
                        </Text>
                      ) : null}
                    </View>

                    {epDescText ? (
                      <View style={{gap: 2}}>
                        <Text
                          numberOfLines={2}
                          style={{
                            color: theme.muted,
                            fontSize: 11.5,
                            lineHeight: 15.5,
                          }}>
                          {epDescText}
                        </Text>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          hitSlop={6}
                          onPress={e => {
                            e.stopPropagation();
                            setSelectedEpDetail({
                              title: epTitleText,
                              description: epDescText,
                              bannerUri,
                              ep,
                              initialPos: epHist?.position || 0,
                            });
                          }}
                          style={{alignSelf: 'flex-start'}}>
                          <Text
                            style={{
                              color: theme.amberEnd,
                              fontSize: 11.5,
                              fontWeight: '800',
                            }}>
                            More
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>

                  <View style={{flexShrink: 0}}>
                    {renderDownloadButton(ep, 'md')}
                  </View>
                </GlassSurface>
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* Dropdown Picker Sheet for Seasons / Quality Versions */}
      <RadioPickerSheet
        visible={showGroupPicker}
        title={info?.type === 'series' ? 'Select Season' : 'Select Quality / Version'}
        options={dropdownOptions}
        selectedValue={safeGroupIdx}
        onSelect={val => {
          setEpisodeRetryTick(0);
          setSelectedGroupIdx(val);
        }}
        onClose={() => setShowGroupPicker(false)}
      />

      {/* Switch Source Sheet (Zero Bottom Gap via GlassSheet) */}
      <GlassSheet
        visible={showSwitchModal}
        onClose={() => setShowSwitchModal(false)}
        title="Switch Source">
        <View style={{maxHeight: 420}}>
          {loadingSwitch ? (
            <ActivityIndicator size="large" color={theme.text} style={{marginVertical: 28}} />
          ) : altMatches.length === 0 ? (() => {
            const otherCount = useProviderStore
              .getState()
              .getVisibleProviders()
              .filter(p => p.value !== provider).length;
            return (
              <View style={{paddingVertical: 14, gap: 10}}>
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '800'}}>
                  {otherCount === 0 ? 'Install more providers to switch' : 'No matching source found'}
                </Text>
                <Text style={{color: theme.muted, fontSize: 13.5, lineHeight: 20}}>
                  {otherCount === 0
                    ? 'Only 1 source is currently installed or enabled. Install additional providers in Provider Manager to search and switch servers.'
                    : switchSearchTarget
                      ? `Searched ${otherCount} other installed provider${otherCount === 1 ? '' : 's'}, but none returned a verified match for "${switchSearchTarget}". Install more providers in Provider Manager to compare more sources.`
                      : 'No verified matches found on other installed providers.'}
                </Text>
                <AmberButton
                  label="Open Provider Manager"
                  height={46}
                  onPress={() => {
                    setShowSwitchModal(false);
                    void import('../../app/navigationBridge').then(m => m.navigateToProviders());
                  }}
                />
              </View>
            );
          })() : (
            <ScrollView contentContainerStyle={{gap: 10, paddingBottom: 4}} showsVerticalScrollIndicator={false}>
              {altMatches.map((m, idx) => (
                <Pressable
                  key={`${m.provider}_${idx}`}
                  onPress={() => {
                    appAnalytics.track('source_switch', {
                      from_provider: provider,
                      selected_provider: m.provider,
                      title: m.title,
                    });
                    setShowSwitchModal(false);
                    onOpenOtherTitle({
                      link: m.link,
                      provider: m.provider,
                      poster: m.poster,
                      title: m.title,
                    });
                  }}>
                  <GlassSurface radius={18} style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                    {m.poster ? (
                      <Image
                        source={{uri: m.poster}}
                        recyclingKey={m.poster}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        style={{width: 44, height: 64, borderRadius: 10}}
                      />
                    ) : null}
                    <View style={{flex: 1}}>
                      <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                        {m.title}
                      </Text>
                      <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700', marginTop: 3}}>
                        {m.providerName}{m.year ? ` · ${m.year}` : ''}
                      </Text>
                    </View>
                  </GlassSurface>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </GlassSheet>

      {/* Add to Collection Modal */}
      <Modal visible={showCollectionModal} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowCollectionModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
          <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 12}}>
            <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>Add to Collection</Text>
            {collections.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 13.5}}>
                Create a custom collection from the Library tab first.
              </Text>
            ) : (
              collections.map(col => {
                const inCol = col.itemLinks.includes(link);
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => {
                      if (!saved) {
                        toggleSaved({
                          link,
                          title: displayTitle,
                          poster: displayPoster || '',
                          provider,
                        });
                      }
                      toggleItemInCollection(col.id, link);
                    }}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: theme.glass,
                    }}>
                    <Text style={{color: theme.text, fontWeight: '700'}}>{col.name}</Text>
                    {inCol ? <Check size={18} color={theme.text} /> : null}
                  </Pressable>
                );
              })
            )}
            <AmberButton label="Done" height={44} onPress={() => setShowCollectionModal(false)} />
          </GlassSurface>
        </View>
      </Modal>

      {/* Episode Description Details Card Modal (Tap outside or Back or Close dismisses) */}
      <Modal
        visible={Boolean(selectedEpDetail)}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setSelectedEpDetail(null)}>
        <Pressable
          onPress={() => setSelectedEpDetail(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.74)',
            justifyContent: 'center',
            padding: 22,
          }}>
          <Animated.View
            entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
            <Pressable onPress={e => e.stopPropagation()}>
              <GlassSurface
                strong
                radius={28}
                style={{
                  backgroundColor: theme.sheet,
                  overflow: 'hidden',
                  borderWidth: 1,
                  borderColor: theme.topHighlight,
                }}>
                {selectedEpDetail?.bannerUri ? (
                  <Image
                    source={{uri: selectedEpDetail.bannerUri}}
                    recyclingKey={selectedEpDetail.bannerUri}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={0}
                    style={{width: '100%', aspectRatio: 16 / 9}}
                  />
                ) : null}

                <View style={{padding: 20, gap: 12}}>
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 19,
                      fontWeight: '800',
                      letterSpacing: -0.3,
                    }}>
                    {selectedEpDetail?.title}
                  </Text>

                  <ScrollView style={{maxHeight: 220}} showsVerticalScrollIndicator={false}>
                    <Text
                      style={{
                        color: theme.muted,
                        fontSize: 14,
                        lineHeight: 21,
                      }}>
                      {selectedEpDetail?.description}
                    </Text>
                  </ScrollView>

                  <View style={{flexDirection: 'row', gap: 10, marginTop: 4}}>
                    {selectedEpDetail ? (
                      <AmberButton
                        label={t('play')}
                        height={46}
                        style={{flex: 1}}
                        icon={<Play size={16} color={theme.amberInk} fill={theme.amberInk} />}
                        onPress={() => {
                          const target = selectedEpDetail;
                          setSelectedEpDetail(null);
                          onPlay({
                            infoLink: link,
                            episodeLink: target.ep.link,
                            provider,
                            title: displayTitle,
                            episodeTitle: target.ep.title,
                            poster: target.bannerUri || displayPoster,
                            type: info?.type || 'series',
                            allEpisodes: episodes,
                            initialPosition: target.initialPos,
                          });
                        }}
                      />
                    ) : null}
                    <Pressable
                      onPress={() => setSelectedEpDetail(null)}
                      style={{
                        height: 46,
                        paddingHorizontal: 18,
                        borderRadius: 23,
                        backgroundColor: theme.glassStrong,
                        borderWidth: 1,
                        borderColor: theme.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text style={{color: theme.text, fontWeight: '800', fontSize: 14}}>
                        {t('close')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </GlassSurface>
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
      <ShareWatchPartyModal
        visible={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={displayTitle}
        provider={provider}
        infoLink={link}
        poster={displayPoster}
        mediaForParty={
          episodes[0] || activeGroup?.directLinks?.[0] || listForTitle[0]
            ? {
                provider,
                infoLink: link,
                episodeLink:
                  (matchedResumeEp || episodes[0] || activeGroup?.directLinks?.[0] || listForTitle[0])!
                    .link,
                title: displayTitle,
                episodeTitle:
                  listForTitle.length > 1
                    ? (matchedResumeEp || episodes[0] || listForTitle[0])?.title
                    : undefined,
                poster: displayPoster,
                type: info?.type || 'movie',
              }
            : null
        }
        onStartHostedPlayback={media =>
          onPlay({
            infoLink: media.infoLink,
            episodeLink: media.episodeLink,
            provider: media.provider,
            title: media.title,
            episodeTitle: media.episodeTitle,
            poster: media.poster,
            type: media.type,
            allEpisodes: listForTitle.length > 0 ? listForTitle : episodes,
            initialPosition: titleHistory?.position || 0,
          })
        }
        onJoinPartyUrl={async rawInput => {
          const parsed = parseLumeoDeepLink(rawInput);
          if (!parsed || parsed.kind !== 'watch') {
            showToast('Invalid Watch Party invite');
            return;
          }
          showToast('Joining Watch Party...');
          const res = await joinGuestParty({
            room: parsed.room,
            code: parsed.code,
            fallbackMedia: {
              provider: parsed.provider || provider,
              infoLink: parsed.link || link,
              episodeLink: parsed.episodeLink || parsed.link || episodes[0]?.link || link,
              title: parsed.title || displayTitle,
              episodeTitle: parsed.episodeTitle,
              poster: parsed.poster || displayPoster,
              type: parsed.type || info?.type || 'movie',
            },
          });
          if (!res.ok) {
            showToast(res.error || 'Could not join Watch Party');
            return;
          }
          const targetProvider = parsed.provider || provider;
          const targetInfo = parsed.link || link;
          const targetEp = parsed.episodeLink || parsed.link || episodes[0]?.link || targetInfo;
          onPlay({
            infoLink: targetInfo,
            episodeLink: targetEp,
            provider: targetProvider,
            title: parsed.title || displayTitle,
            episodeTitle: parsed.episodeTitle,
            poster: parsed.poster || displayPoster,
            type: parsed.type || info?.type || 'movie',
            allEpisodes: listForTitle.length > 0 ? listForTitle : episodes,
            initialPosition: 0,
          });
        }}
      />
    </AmbientCanvas>
  );
};
