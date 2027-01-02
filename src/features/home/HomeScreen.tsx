import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import {FlashList} from '@shopify/flash-list';
import {create} from 'zustand';
import LinearGradient from 'react-native-linear-gradient';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  Film,
  FolderOpen,
  Layers,
  MapPin,
  Play,
  Plus,
  Radio,
  Sparkles,
  Star,
  User,
  RefreshCw,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {AppUpdateCard} from '../../design-system/components/AppUpdateCard';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {HeroDeck, type HeroDeckItem} from '../../design-system/components/HeroDeck';
import {PosterCard} from '../../design-system/components/PosterCard';
import {PosterRailSkeleton} from '../../design-system/components/Skeleton';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {appAnalytics} from '../../engine/analytics/appAnalytics';
import {useAutoTranslatedMap, useT} from '../../engine/i18n/i18nStore';
import {type PublicMetaItem} from '../../engine/metadata/publicMetadata';
import {useLibraryStore, type HistoryEntry} from '../../engine/library/libraryStore';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {sanitizeDisplayTitle} from '../../engine/providers/sourceMatcher';
import type {Catalog, Post} from '../../engine/providers/types';
import {buildSmartPicks, type SmartPickCandidate} from '../../engine/recommendations/smartPicker';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {
  cancelProviderHomePrefetch,
  getCachedDiscoveryHome,
  getCachedProviderHome,
  prefetchDiscoveryHome,
  prefetchProviderHome,
} from '../../engine/home/homePreloadService';
import {beginUIInteraction, endUIInteraction} from '../../engine/performance/idleWork';
import {useAppUpdateStore} from '../../engine/updater/appUpdater';
import {
  ADS_ENABLED,
  NativePosterAdCard,
  SectionAdCard,
  useIsAdFree,
} from '../ads/adManager';

type RailEntry<T> = T | {__adKey: string};

function injectHorizontalAds<T>(
  items: T[],
  railPrefix: string,
  adsActive: boolean,
): RailEntry<T>[] {
  if (!adsActive || items.length < 4) return items;
  const out: RailEntry<T>[] = [];
  let adsAdded = 0;
  for (let i = 0; i < items.length; i++) {
    out.push(items[i]);
    if ((i + 1) % 4 === 0 && adsAdded < 2 && i < items.length - 1) {
      out.push({__adKey: `${railPrefix}_had_${i}`});
      adsAdded += 1;
    }
  }
  return out;
}

const useHomeBackdropStore = create<{heroUri?: string; setHeroUri: (uri?: string) => void}>(
  set => ({
    heroUri: undefined,
    setHeroUri: uri => set({heroUri: uri}),
  }),
);

const HomeHeroBackdrop: React.FC<{active: boolean; topInset: number; bg: string}> = React.memo(
  ({active, topInset, bg}) => {
    const heroUri = useHomeBackdropStore(s => s.heroUri);
    if (!active || !heroUri) return null;
    return (
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: -18,
          right: -18,
          top: -(topInset + 12),
          height: 440,
          opacity: 0.34,
        }}>
        <Image
          source={{uri: heroUri}}
          blurRadius={2}
          contentFit="cover"
          cachePolicy="memory-disk"
          recyclingKey={heroUri}
          transition={120}
          style={{width: '100%', height: '100%'}}
        />
        <LinearGradient
          colors={['rgba(11,12,16,0.18)', bg]}
          locations={[0.22, 1]}
          style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
        />
      </View>
    );
  },
);

const HOME_CHIPS = [
  'All',
  'Movies',
  'Series',
  '4K',
  'Anime',
  'Regional',
  'Quick (<100m)',
  'Feel-Good',
  'Mind-Bending',
  'Thriller',
  'Comfort Watch',
] as const;

const ContinueWatchingRail: React.FC<{
  posterItemLayout: (_: unknown, index: number) => {length: number; offset: number; index: number};
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  openCardPreview: (params: {
    title: string;
    poster?: string;
    subtitle?: string;
    link: string;
    provider: string;
  }) => void;
  dismissHoldPreview: () => void;
}> = React.memo(({posterItemLayout, onOpenTitle, openCardPreview, dismissHoldPreview}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const history = useLibraryStore(s => s.history);

  if (!settingsStorage.isShowContinueWatching() || history.length === 0) return null;

  return (
    <View style={{marginTop: 28}}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 12,
        }}>
        <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
          {t('continueWatching')}
        </Text>
        <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
          {t('recentlyWatched')}
        </Text>
      </View>
      <FlatList
        horizontal
        data={history.slice(0, 12)}
        keyExtractor={(h, idx) => `${h.episodeLink || h.link}_${idx}`}
        getItemLayout={posterItemLayout}
        showsHorizontalScrollIndicator={false}
        overScrollMode="never"
        decelerationRate="fast"
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        style={{marginHorizontal: -18}}
        contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
        renderItem={({item: entry}) => {
          const ratio =
            entry.duration > 0
              ? Math.min(0.99, Math.max(0.03, (entry.position || 0) / entry.duration))
              : 0.05;
          const minsLeft =
            entry.duration > 0
              ? Math.max(1, Math.round((entry.duration - entry.position) / 60))
              : 0;
          return (
            <PosterCard
              title={entry.title}
              image={entry.poster}
              progress={ratio}
              subtitle={
                entry.episodeTitle
                  ? entry.episodeTitle
                  : minsLeft > 0
                    ? `${minsLeft}m left`
                    : 'Resume available'
              }
              onPress={() =>
                onOpenTitle({
                  link: entry.link,
                  provider: entry.provider,
                  poster: entry.poster,
                  title: entry.title,
                })
              }
              onLongPress={() =>
                openCardPreview({
                  title: entry.title,
                  poster: entry.poster,
                  subtitle: entry.episodeTitle || 'Continue watching',
                  link: entry.link,
                  provider: entry.provider,
                })
              }
              onPressOut={dismissHoldPreview}
            />
          );
        }}
      />
    </View>
  );
});

interface HomeScreenProps {
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onOpenGrid: (params: {title: string; filter: string; provider: string; posts?: Post[]}) => void;
  onOpenSources: () => void;
  onOpenProfiles: () => void;
  onOpenProviders: () => void;
  onOpenLiveTv?: () => void;
  onSearchTitle: (query: string) => void;
  onPlayLocal: (params: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    type: string;
  }) => void;
  onResume: (entry: HistoryEntry) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenTitle,
  onOpenGrid,
  onOpenSources,
  onOpenProfiles,
  onOpenProviders,
  onOpenLiveTv,
  onSearchTitle,
  onPlayLocal,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();
  const activeProfile = useProfilesStore(s =>
    s.profiles.find(p => p.id === s.activeProfileId) || s.profiles[0],
  );
  const activeValue = useProviderStore(s => s.activeValue);
  const installed = useProviderStore(s => s.installed);
  const getActiveProvider = useProviderStore(s => s.getActiveProvider);
  const activeProvider = getActiveProvider();
  const activeProviderValue = activeProvider?.value || '';
  const history = useLibraryStore(s => s.history);
  const saved = useLibraryStore(s => s.saved);
  const collections = useLibraryStore(s => s.collections);
  const watchedLinks = useLibraryStore(s => s.watchedLinks);
  const isWatched = useLibraryStore(s => s.isWatched);
  const isSaved = useLibraryStore(s => s.isSaved);
  const toggleSaved = useLibraryStore(s => s.toggleSaved);

  const [chip, setChip] = useState<string>('All');
  const [refreshing, setRefreshing] = useState(false);

  const initialCachedHome = useMemo(
    () => getCachedProviderHome(activeProviderValue),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const initialDiscovery = useMemo(() => getCachedDiscoveryHome(), []);

  const [loadingRows, setLoadingRows] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [loadingDiscovery, setLoadingDiscovery] = useState(
    () => !(initialDiscovery && initialDiscovery.top10Movies.length > 0),
  );

  const [catalogs, setCatalogs] = useState<Catalog[]>(
    () => initialCachedHome?.catalogs || [],
  );
  const [rows, setRows] = useState<Record<string, Post[]>>(
    () => initialCachedHome?.rows || {},
  );
  const [top10Movies, setTop10Movies] = useState<PublicMetaItem[]>(
    () => initialDiscovery?.top10Movies || [],
  );
  const [animeTrending, setAnimeTrending] = useState<PublicMetaItem[]>(
    () => initialDiscovery?.animeTrending || [],
  );
  const [calendarItems, setCalendarItems] = useState<PublicMetaItem[]>(
    () => initialDiscovery?.calendarItems || [],
  );
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [previewItem, setPreviewItem] = useState<{
    title: string;
    poster?: string;
    subtitle?: string;
    rating?: string | number;
    link?: string;
    provider?: string;
    isDiscovery?: boolean;
  } | null>(null);
  const [, setPrefsSnap] = useState(
    () =>
      `${settingsStorage.isShowHeroBookmark() ? 1 : 0}_${settingsStorage.isShowContinueWatching() ? 1 : 0}`,
  );

  const loadedProviderRef = useRef<string>(
    initialCachedHome && Object.keys(initialCachedHome.rows).length > 0 ? activeProviderValue : '',
  );
  const currentProviderRef = useRef<string>(activeProviderValue);
  currentProviderRef.current = activeProviderValue;
  const homeLoadAbortRef = useRef<AbortController | null>(null);
  const checkForAppUpdates = useAppUpdateStore(s => s.checkForUpdates);
  const adFree = useIsAdFree();
  const adsActive = ADS_ENABLED && !adFree;

  useEffect(() => {
    void checkForAppUpdates();
    return () => {
      homeLoadAbortRef.current?.abort();
      endUIInteraction('home-scroll');
      endUIInteraction('home-momentum');
    };
  }, [checkForAppUpdates]);

  const loadDiscovery = useCallback(async (force = false) => {
    const cached = getCachedDiscoveryHome();
    if (!force && !cached?.top10Movies?.length) {
      setLoadingDiscovery(true);
    }
    try {
      const data = await prefetchDiscoveryHome(force);
      setTop10Movies(data.top10Movies);
      setCalendarItems(data.calendarItems);
      setAnimeTrending(data.animeTrending);
    } finally {
      setLoadingDiscovery(false);
    }
  }, []);

  const loadProviderHome = useCallback(
    async (forceReload = false) => {
      const targetProvider = activeProviderValue;
      homeLoadAbortRef.current?.abort();
      if (!targetProvider) {
        cancelProviderHomePrefetch();
        loadedProviderRef.current = '';
        setCatalogs([]);
        setRows({});
        setProviderError(null);
        setLoadingRows(false);
        return;
      }
      cancelProviderHomePrefetch(targetProvider);
      const providerSwitched = loadedProviderRef.current !== targetProvider;
      const cached = getCachedProviderHome(targetProvider);
      const cachedHasPosts = Boolean(
        cached && Object.values(cached.rows).some(list => Array.isArray(list) && list.length > 0),
      );
      if (cached && cached.catalogs.length > 0 && cachedHasPosts) {
        setCatalogs(prev => (providerSwitched || prev.length === 0 ? cached.catalogs : prev));
        setRows(prev => (providerSwitched || Object.keys(prev).length === 0 ? cached.rows : prev));
        setProviderError(null);
        if (!forceReload && Date.now() - cached.updatedAt < 45 * 1000) {
          loadedProviderRef.current = targetProvider;
          setLoadingRows(false);
          return;
        }
      } else if (providerSwitched) {
        setCatalogs([]);
        setRows({});
        setProviderError(null);
      }

      if (!forceReload && !providerSwitched && loadedProviderRef.current === targetProvider && catalogs.length > 0 && cachedHasPosts) {
        return;
      }
      loadedProviderRef.current = targetProvider;
      setProviderError(null);
      if (!cachedHasPosts || forceReload) {
        setLoadingRows(true);
      }
      const controller = new AbortController();
      homeLoadAbortRef.current = controller;
      let flushTimer: ReturnType<typeof setTimeout> | null = null;
      try {
        const pendingBatch: Record<string, Post[]> = {};
        const flushBatch = () => {
          flushTimer = null;
          if (currentProviderRef.current !== targetProvider || controller.signal.aborted) return;
          const entries = Object.entries(pendingBatch);
          if (entries.length === 0) return;
          for (const [k] of entries) delete pendingBatch[k];
          setRows(prev => {
            if (currentProviderRef.current !== targetProvider || controller.signal.aborted) return prev;
            const next = {...prev};
            for (const [k, v] of entries) next[k] = v;
            return next;
          });
        };

        const res = await prefetchProviderHome(targetProvider, {
          force: forceReload,
          signal: controller.signal,
          onCatalogLoaded: nextCat => {
            if (currentProviderRef.current === targetProvider && !controller.signal.aborted) {
              setCatalogs(nextCat);
            }
          },
          onRowLoaded: (filterKey, posts) => {
            if (currentProviderRef.current !== targetProvider || controller.signal.aborted) return;
            pendingBatch[filterKey] = posts;
            if (!flushTimer) {
              flushTimer = setTimeout(flushBatch, 35);
            }
          },
        });
        if (flushTimer) clearTimeout(flushTimer);
        if (currentProviderRef.current !== targetProvider || controller.signal.aborted) return;
        flushBatch();
        const gotAnyPosts = Boolean(
          res && Object.values(res.rows).some(list => Array.isArray(list) && list.length > 0),
        );
        if (res && res.catalogs.length > 0 && gotAnyPosts) {
          setCatalogs(res.catalogs);
          setRows(prev => (providerSwitched ? res.rows : {...prev, ...res.rows}));
          setProviderError(null);
        } else if (!cachedHasPosts) {
          loadedProviderRef.current = '';
          setProviderError('Source took too long or returned no titles');
        }
      } catch {
        if (!cachedHasPosts && currentProviderRef.current === targetProvider && !controller.signal.aborted) {
          loadedProviderRef.current = '';
          setCatalogs([]);
          setProviderError('Source connection timed out');
        }
      } finally {
        if (flushTimer) clearTimeout(flushTimer);
        if (currentProviderRef.current === targetProvider && !controller.signal.aborted) {
          setLoadingRows(false);
        }
      }
    },
    [activeProviderValue, catalogs.length],
  );

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery]);

  // Reload cleanly whenever activeProvider changes OR installed count changes
  useEffect(() => {
    setChip('All');
    useHomeBackdropStore.getState().setHeroUri(undefined);
    if (activeProviderValue && loadedProviderRef.current !== activeProviderValue) {
      const cached = getCachedProviderHome(activeProviderValue);
      setCatalogs(cached?.catalogs || []);
      setRows(cached?.rows || {});
      if (!cached || Object.keys(cached.rows).length === 0) {
        setLoadingRows(true);
      }
    }
    void loadProviderHome(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProviderValue, activeValue, installed.length]);

  // Auto-load when returning to HomeTab + refresh user appearance toggles only when changed
  const homeSnapshotRef = useRef({
    provider: activeProviderValue,
    hasCatalogs: catalogs.length > 0,
    loadingRows,
    hasTop10: top10Movies.length > 0,
    loadingDiscovery,
  });
  homeSnapshotRef.current = {
    provider: activeProviderValue,
    hasCatalogs: catalogs.length > 0,
    loadingRows,
    hasTop10: top10Movies.length > 0,
    loadingDiscovery,
  };

  useFocusEffect(
    useCallback(() => {
      const nextSnap = `${settingsStorage.isShowHeroBookmark() ? 1 : 0}_${settingsStorage.isShowContinueWatching() ? 1 : 0}`;
      setPrefsSnap(prev => (prev === nextSnap ? prev : nextSnap));
      const snap = homeSnapshotRef.current;
      if (snap.provider && !snap.hasCatalogs && !snap.loadingRows) {
        void loadProviderHome(true);
      }
      if (!snap.hasTop10 && !snap.loadingDiscovery) {
        void loadDiscovery();
      }
    }, [loadProviderHome, loadDiscovery]),
  );

  const handleLoadLocalFile = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'video/*',
        copyToCacheDirectory: false,
      });
      const file = !res.canceled ? res.assets?.[0] : undefined;
      if (!file?.uri) return;
      const cleanName = (file.name || 'Local Video').replace(/\.[^.]+$/, '');
      onPlayLocal({
        infoLink: file.uri,
        episodeLink: file.uri,
        provider: 'local',
        title: cleanName,
        type: 'movie',
      });
    } catch {
      showToast('Could not open file picker');
    }
  }, [onPlayLocal]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDiscovery(true), loadProviderHome(true)]);
    setRefreshing(false);
  };

  const filteredCatalogs = useMemo(() => {
    if (chip === 'All') return catalogs;
    const q = chip.toLowerCase();
    const matched = catalogs.filter(
      c =>
        c.title.toLowerCase().includes(q) ||
        c.filter.toLowerCase().includes(q) ||
        (q === 'regional' &&
          /(hindi|tamil|telugu|malayalam|kannada|punjabi|bollywood|south)/i.test(
            c.title,
          )),
    );
    return matched.length > 0 ? matched : catalogs;
  }, [catalogs, chip]);

  const showBookmarkOnHero = settingsStorage.isShowHeroBookmark();
  const heroItems: HeroDeckItem[] = useMemo(() => {
    void saved;
    if (!activeProviderValue) return [];
    const firstCatalog = filteredCatalogs[0];
    const providerPosts = firstCatalog ? rows[firstCatalog.filter] || [] : [];
    return providerPosts.slice(0, 6).map(p => {
      const prov = p.provider || activeProviderValue;
      const alreadySaved = isSaved(p.link);
      return {
        id: p.link,
        title: p.title,
        image: p.image,
        subtitle: `${activeProvider?.display_name || 'Lumeo'} · ${p.year || 'Featured'}`,
        saved: alreadySaved,
        onOpen: () =>
          onOpenTitle({
            link: p.link,
            provider: prov,
            poster: p.image,
            title: p.title,
          }),
        onToggleSave: showBookmarkOnHero
          ? () => {
              const nextSaved = toggleSaved({
                link: p.link,
                title: p.title,
                poster: p.image,
                provider: prov,
                type: 'movie',
                year: p.year,
                rating: p.rating,
              });
              showToast(nextSaved ? 'Saved to Library' : 'Removed from Library');
            }
          : undefined,
      };
    });
  }, [
    filteredCatalogs,
    rows,
    activeProviderValue,
    activeProvider,
    showBookmarkOnHero,
    saved,
    isSaved,
    toggleSaved,
    onOpenTitle,
  ]);

  const handleActiveHeroChange = useCallback(
    (_: number, item: HeroDeckItem) => {
      if (item.image) {
        useHomeBackdropStore.getState().setHeroUri(item.image);
      }
    },
    [],
  );

  useEffect(() => {
    if (heroItems[0]?.image && !useHomeBackdropStore.getState().heroUri) {
      useHomeBackdropStore.getState().setHeroUri(heroItems[0].image);
    }
  }, [heroItems]);

  const pinnedCollections = useMemo(
    () => collections.filter(c => c.pinnedToHome && c.itemLinks.length > 0),
    [collections],
  );
  const showSkeletonRails = Boolean(
    activeProviderValue && loadingRows && Object.keys(rows).length === 0,
  );

  const dismissHoldPreview = useCallback(() => {
    if (settingsStorage.isHoldOnlyWhileHolding()) {
      setPreviewItem(null);
    }
  }, []);

  const openCardPreview = useCallback(
    (item: {
      title: string;
      poster?: string;
      subtitle?: string;
      rating?: string | number;
      link?: string;
      provider?: string;
      isDiscovery?: boolean;
    }) => {
      if (!settingsStorage.isHoldPreviewEnabled()) return;
      setPreviewItem(item);
    },
    [],
  );

  const moodMatches = useMemo(() => {
    const moodChips = ['Quick (<100m)', 'Feel-Good', 'Mind-Bending', 'Thriller', 'Comfort Watch'];
    if (!moodChips.includes(chip)) return [];
    const pool = [...top10Movies, ...animeTrending];
    return pool.filter(m => {
      const g = (m.genres || []).join(' ').toLowerCase();
      if (chip === 'Quick (<100m)') return (m.runtimeMinutes && m.runtimeMinutes <= 105) || m.type === 'anime';
      if (chip === 'Feel-Good') return /comedy|family|animation|music|adventure/.test(g);
      if (chip === 'Mind-Bending') return /sci-fi|mystery|fantasy|psychology|time/.test(g);
      if (chip === 'Thriller') return /thriller|crime|horror|action|suspense/.test(g);
      if (chip === 'Comfort Watch') return /comedy|romance|drama|slice/.test(g);
      return true;
    });
  }, [chip, top10Movies, animeTrending]);

  const homeChipLabel = useCallback(
    (c: string) => {
      const map: Record<string, Parameters<typeof t>[0]> = {
        All: 'all',
        Movies: 'movies',
        Series: 'series',
        '4K': 'ultraHd',
        Anime: 'anime',
        Regional: 'regional',
        'Quick (<100m)': 'quickWatch',
        'Feel-Good': 'feelGood',
        'Mind-Bending': 'mindBending',
        Thriller: 'thriller',
        'Comfort Watch': 'comfortWatch',
      };
      return map[c] ? t(map[c], c) : c;
    },
    [t],
  );

  const smartPicks = useMemo(() => {
    const historyLinks = new Set(history.map(h => h.link));
    return buildSmartPicks({
      providerRows: rows,
      activeProvider: activeProviderValue,
      top10Movies,
      animeTrending,
      watchedMap: watchedLinks,
      historyLinks,
      chipFilter: chip,
    });
  }, [rows, activeProviderValue, top10Movies, animeTrending, watchedLinks, history, chip]);

  type HomeRailSection =
    | {kind: 'mood'; key: string; title: string; items: PublicMetaItem[]}
    | {kind: 'catalog'; key: string; title: string; filter: string; posts: Post[]}
    | {kind: 'smart_picks'; key: string; movieOfTheDay: SmartPickCandidate | null; picks: SmartPickCandidate[]}
    | {kind: 'top10'; key: string}
    | {kind: 'anime'; key: string}
    | {kind: 'collection'; key: string; id: string; name: string; items: typeof saved}
    | {kind: 'ad'; key: string; variant: 'card' | 'banner'};

  const homeSections = useMemo<HomeRailSection[]>(() => {
    const out: HomeRailSection[] = [];
    if (adsActive && activeProvider && settingsStorage.isShowContinueWatching() && history.length > 0) {
      out.push({kind: 'ad', key: 'ad_after_cw', variant: 'banner'});
    }
    if (moodMatches.length > 0) {
      out.push({
        kind: 'mood',
        key: `mood_${activeProviderValue}_${chip}`,
        title: `${homeChipLabel(chip)}`,
        items: moodMatches,
      });
    }
    let smartInserted = false;
    const hasSmartContent = Boolean(smartPicks.movieOfTheDay || smartPicks.picks.length > 0);
    let renderedCatCount = 0;
    filteredCatalogs.forEach((cat, idx) => {
      const posts = rows[cat.filter] || [];
      if (posts.length > 0) {
        out.push({
          kind: 'catalog',
          key: `cat_${activeProviderValue}_${cat.filter}`,
          title: cat.title,
          filter: cat.filter,
          posts,
        });
        renderedCatCount += 1;
        if (idx === 0 && adsActive) {
          // Place Ad card directly below Latest/New section (and Continue Watching)
          out.push({kind: 'ad', key: `ad_after_first_${activeProviderValue}`, variant: 'card'});
        }
        if (idx === 0 && hasSmartContent && !smartInserted) {
          out.push({
            kind: 'smart_picks',
            key: 'smart_picks',
            movieOfTheDay: smartPicks.movieOfTheDay,
            picks: smartPicks.picks,
          });
          if (adsActive) {
            out.push({kind: 'ad', key: 'ad_after_smart', variant: 'card'});
          }
          smartInserted = true;
        } else if (adsActive && renderedCatCount >= 2 && renderedCatCount % 2 === 1) {
          out.push({
            kind: 'ad',
            key: `ad_cat_${activeProviderValue}_${cat.filter}`,
            variant: renderedCatCount % 4 === 1 ? 'banner' : 'card',
          });
        }
      }
    });
    if (!smartInserted && hasSmartContent) {
      out.push({
        kind: 'smart_picks',
        key: 'smart_picks',
        movieOfTheDay: smartPicks.movieOfTheDay,
        picks: smartPicks.picks,
      });
      if (adsActive) {
        out.push({kind: 'ad', key: 'ad_after_smart_tail', variant: 'card'});
      }
    }
    if (activeProvider && top10Movies.length > 0) {
      out.push({kind: 'top10', key: 'top10'});
      if (adsActive) {
        out.push({kind: 'ad', key: 'ad_after_top10', variant: 'card'});
      }
    }
    if (activeProvider && (chip === 'All' || chip === 'Anime') && animeTrending.length > 0) {
      out.push({kind: 'anime', key: 'anime'});
      if (adsActive) {
        out.push({kind: 'ad', key: 'ad_after_anime', variant: 'banner'});
      }
    }
    for (const col of pinnedCollections) {
      const items = saved.filter(s => col.itemLinks.includes(s.link));
      if (items.length > 0) {
        out.push({
          kind: 'collection',
          key: `col_${col.id}`,
          id: col.id,
          name: col.name,
          items,
        });
      }
    }
    return out;
  }, [
    adsActive,
    history.length,
    moodMatches,
    homeChipLabel,
    filteredCatalogs,
    rows,
    smartPicks,
    activeProvider,
    activeProviderValue,
    top10Movies.length,
    chip,
    animeTrending.length,
    pinnedCollections,
    saved,
  ]);

  const sectionTitleMap = useAutoTranslatedMap(
    useMemo(
      () => catalogs.slice(0, 12).map(c => c.title),
      [catalogs],
    ),
    'content',
  );

  const visiblePostTitleMap = useAutoTranslatedMap(
    useMemo(() => {
      const list: string[] = [];
      heroItems.forEach(h => list.push(h.title));
      filteredCatalogs.slice(0, 3).forEach(cat => {
        (rows[cat.filter] || []).slice(0, 10).forEach(p => list.push(p.title));
      });
      return list;
    }, [heroItems, filteredCatalogs, rows]),
    'title',
  );

  const localizedHeroItems = useMemo(
    () =>
      heroItems.map(h => ({
        ...h,
        title: visiblePostTitleMap[h.title] || h.title,
      })),
    [heroItems, visiblePostTitleMap],
  );

  const posterItemLayout = useCallback(
    (_: unknown, index: number) => ({length: 129, offset: 129 * index, index}),
    [],
  );

  const renderHomeHeader = useMemo(
    () => (
    <View style={{position: 'relative'}}>
      {/* Isolated hero glow backdrop (zero HomeScreen re-renders on HeroDeck swipe) */}
      <HomeHeroBackdrop
        active={Boolean(activeProvider && heroItems.length > 0)}
        topInset={insets.top}
        bg={theme.bg}
      />

      {/* Header */}
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          <AnimatedPressable
            onPress={onOpenProfiles}
            scaleTo={0.92}
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: theme.glassStrong,
              borderWidth: 1,
              borderColor: theme.topHighlight,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <User size={20} color={theme.text} />
          </AnimatedPressable>

          <View style={{flex: 1}}>
            <Pressable
              onPress={onOpenSources}
              style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
              <MapPin size={12.5} color={theme.muted} />
              <Text
                numberOfLines={1}
                style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                {activeProvider?.display_name || activeProfile.name || t('chooseSource')}
              </Text>
              <ChevronDown size={13} color={theme.muted} />
            </Pressable>
            <Text
              numberOfLines={1}
              style={{
                color: theme.text,
                fontSize: 22,
                fontWeight: '800',
                letterSpacing: -0.5,
              }}>
              {t('discover')}
            </Text>
          </View>

          <GlassSurface
            radius={28}
            style={{flexDirection: 'row', gap: 4, padding: 4}}>
            {onOpenLiveTv ? (
              <AnimatedPressable
                onPress={onOpenLiveTv}
                scaleTo={0.94}
                style={{
                  height: 38,
                  paddingHorizontal: 11,
                  borderRadius: 19,
                  backgroundColor: 'rgba(239, 68, 68, 0.16)',
                  borderWidth: 1,
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                }}>
                <Radio size={14} color="#EF4444" />
                <Text style={{color: theme.text, fontSize: 12, fontWeight: '800'}}>Live TV</Text>
              </AnimatedPressable>
            ) : null}
            <AnimatedPressable
              onPress={() => setShowCalendarModal(true)}
              scaleTo={0.92}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Bell size={17} color={theme.text} />
            </AnimatedPressable>
            <AnimatedPressable
              onPress={onOpenSources}
              scaleTo={0.92}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Layers size={17} color={theme.text} />
            </AnimatedPressable>
          </GlassSurface>
        </View>

        {/* Automatic App Update Card (Vega-style GitHub APK / Play Store updater) */}
        <AppUpdateCard />

        {/* Category Filter Chips & HeroDeck (shown only once a provider source is connected) */}
        {activeProvider ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{marginHorizontal: -18, marginTop: 18}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 9}}>
              {HOME_CHIPS.map(c => (
                <GlassChip
                  key={c}
                  label={homeChipLabel(c)}
                  active={chip === c}
                  onPress={() => setChip(c)}
                />
              ))}
            </ScrollView>

            {/* 3D Layered Hero Deck (auto-renders shimmer skeleton while empty) */}
            <HeroDeck
              key={`hero_${activeProviderValue}`}
              items={localizedHeroItems}
              loading={loadingRows}
              onActiveChange={handleActiveHeroChange}
            />
          </>
        ) : (
          /* Clean 2-Card Empty Workspace when user chose "Explore app first" (No banners until source added) */
          <View style={{marginTop: 28, gap: 14}}>
            <View style={{paddingHorizontal: 4, marginBottom: 4}}>
              <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4}}>
                Get started with Lumeo
              </Text>
              <Text style={{color: theme.muted, fontSize: 13.5, marginTop: 4, lineHeight: 19}}>
                Connect a content provider or play a local video stored on your device.
              </Text>
            </View>

            <AnimatedPressable onPress={onOpenProviders} scaleTo={0.98}>
              <GlassSurface
                strong
                radius={24}
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 18,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 14,
                }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 16,
                    backgroundColor: theme.navActiveBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Plus size={22} color={theme.navActiveText} strokeWidth={2.5} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 16.5, fontWeight: '800', letterSpacing: -0.2}}>
                    Add Source
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                    Type "lumeo" or enter a provider repo URL
                  </Text>
                </View>
                <ChevronRight size={19} color={theme.muted} />
              </GlassSurface>
            </AnimatedPressable>

            <AnimatedPressable onPress={() => void handleLoadLocalFile()} scaleTo={0.98}>
              <GlassSurface
                radius={24}
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 18,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 14,
                }}>
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 16,
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <FolderOpen size={22} color={theme.text} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 16.5, fontWeight: '800', letterSpacing: -0.2}}>
                    Load Local File
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                    Play .mp4, .mkv, or .webm from device storage
                  </Text>
                </View>
                <ChevronRight size={19} color={theme.muted} />
              </GlassSurface>
            </AnimatedPressable>
          </View>
        )}

        {/* Continue Watching Poster Rail (isolated component so renderHomeHeader stays memoized across progress updates) */}
        <ContinueWatchingRail
          posterItemLayout={posterItemLayout}
          onOpenTitle={onOpenTitle}
          openCardPreview={openCardPreview}
          dismissHoldPreview={dismissHoldPreview}
        />

        {/* Skeleton Loading Rails while provider/discovery catalogs hydrate */}
        {showSkeletonRails ? (
          <>
            <PosterRailSkeleton titleWidth={150} />
            <PosterRailSkeleton titleWidth={120} />
          </>
        ) : activeProvider && providerError && heroItems.length === 0 ? (
          <View style={{marginTop: 18}}>
            <GlassSurface
              radius={22}
              style={{
                padding: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}>
              <View style={{flex: 1}}>
                <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                  {activeProvider.display_name} unavailable
                </Text>
                <Text style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                  {providerError}
                </Text>
              </View>
              <AnimatedPressable
                scaleTo={0.95}
                onPress={() => void loadProviderHome(true)}
                style={{
                  height: 36,
                  paddingHorizontal: 14,
                  borderRadius: 18,
                  backgroundColor: theme.amberEnd,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                }}>
                <RefreshCw size={14} color={theme.amberInk} />
                <Text style={{color: theme.amberInk, fontSize: 12.5, fontWeight: '800'}}>
                  Retry
                </Text>
              </AnimatedPressable>
            </GlassSurface>
          </View>
        ) : null}
    </View>
    ),
      [
      activeProvider,
      activeProviderValue,
      activeProfile.name,
      chip,
      dismissHoldPreview,
      handleActiveHeroChange,
      handleLoadLocalFile,
      heroItems.length,
      homeChipLabel,
      insets.top,
      loadProviderHome,
      loadingRows,
      localizedHeroItems,
      onOpenLiveTv,
      onOpenProfiles,
      onOpenProviders,
      onOpenSources,
      onOpenTitle,
      openCardPreview,
      posterItemLayout,
      providerError,
      showSkeletonRails,
      t,
      theme.amberEnd,
      theme.amberInk,
      theme.border,
      theme.glassStrong,
      theme.bg,
      theme.muted,
      theme.navActiveBg,
      theme.navActiveText,
      theme.text,
      theme.topHighlight,
    ],
  );

  return (
    <AmbientCanvas>
      <FlashList
        data={homeSections}
        keyExtractor={item => item.key}
        getItemType={item => item.kind}
        extraData={`${activeProviderValue}_${chip}_${Object.keys(rows).length}_${heroItems.length}_${loadingRows}_${adsActive ? 1 : 0}`}
        removeClippedSubviews={false}
        drawDistance={420}
        maxItemsInRecyclePool={8}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => beginUIInteraction('home-scroll')}
        onScrollEndDrag={() => endUIInteraction('home-scroll')}
        onMomentumScrollBegin={() => beginUIInteraction('home-momentum')}
        onMomentumScrollEnd={() => endUIInteraction('home-momentum')}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.text}
          />
        }
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: 132,
          paddingHorizontal: 18,
        }}
        ListHeaderComponent={renderHomeHeader}
        ListFooterComponent={<SectionAdCard variant="card" />}
        renderItem={({item: sec}) => {
          if (sec.kind === 'ad') {
            return (
              <View style={{marginTop: 14}}>
                <SectionAdCard variant={sec.variant} slotKey={sec.key} />
              </View>
            );
          }

          if (sec.kind === 'mood') {
            const railData = injectHorizontalAds(sec.items, sec.key, adsActive);
            return (
              <View style={{marginTop: 28}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12}}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                    {sec.title}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                    {sec.items.length} picks
                  </Text>
                </View>
                <FlatList
                  key={`rail_${sec.key}`}
                  horizontal
                  data={railData}
                  keyExtractor={m => ('__adKey' in m ? m.__adKey : `${sec.key}_${m.id}`)}
                  getItemLayout={posterItemLayout}
                  showsHorizontalScrollIndicator={false}
                  overScrollMode="never"
                  decelerationRate="fast"
                  removeClippedSubviews={false}
                  initialNumToRender={6}
                  maxToRenderPerBatch={6}
                  windowSize={5}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                  renderItem={({item: m}) => {
                    if ('__adKey' in m) return <NativePosterAdCard />;
                    return (
                      <PosterCard
                        title={visiblePostTitleMap[m.title] || m.title}
                        image={m.poster}
                        rating={m.rating}
                        subtitle={m.runtimeMinutes ? `${m.runtimeMinutes}m · ${m.year || ''}` : m.genres?.[0] || m.year}
                        onPress={() => onSearchTitle(m.title)}
                        onLongPress={() =>
                          openCardPreview({
                            title: visiblePostTitleMap[m.title] || m.title,
                            poster: m.poster,
                            subtitle: m.genres?.slice(0, 2).join(' · ') || m.year,
                            rating: m.rating,
                            isDiscovery: true,
                          })
                        }
                        onPressOut={dismissHoldPreview}
                      />
                    );
                  }}
                />
              </View>
            );
          }

          if (sec.kind === 'catalog') {
            const catRailData = injectHorizontalAds(sec.posts, sec.key, adsActive);
            return (
              <View style={{marginTop: 28}}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 12,
                  }}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                    {sectionTitleMap[sec.title] || sec.title}
                  </Text>
                  <Pressable
                    onPress={() =>
                      onOpenGrid({
                        title: sectionTitleMap[sec.title] || sec.title,
                        filter: sec.filter,
                        provider: activeProviderValue,
                        posts: sec.posts,
                      })
                    }>
                    <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                      {t('seeAll')}
                    </Text>
                  </Pressable>
                </View>

                <FlatList
                  key={`rail_${sec.key}`}
                  horizontal
                  data={catRailData}
                  keyExtractor={(p, idx) => ('__adKey' in p ? p.__adKey : `${sec.key}_${p.link}_${idx}`)}
                  getItemLayout={posterItemLayout}
                  showsHorizontalScrollIndicator={false}
                  overScrollMode="never"
                  decelerationRate="fast"
                  removeClippedSubviews={false}
                  initialNumToRender={6}
                  maxToRenderPerBatch={6}
                  windowSize={5}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                  ListFooterComponent={
                    <SeeAllRailCard
                      label={t('seeAll')}
                      count={sec.posts.length}
                      onPress={() =>
                        onOpenGrid({
                          title: sectionTitleMap[sec.title] || sec.title,
                          filter: sec.filter,
                          provider: activeProviderValue,
                          posts: sec.posts,
                        })
                      }
                    />
                  }
                  renderItem={({item: p}) => {
                    if ('__adKey' in p) return <NativePosterAdCard />;
                    return (
                      <PosterCard
                        title={visiblePostTitleMap[p.title] || p.title}
                        image={p.image}
                        rating={p.rating}
                        subtitle={p.year || p.tag}
                        watched={isWatched(p.link)}
                        onPress={() =>
                          onOpenTitle({
                            link: p.link,
                            provider: p.provider || activeProviderValue,
                            poster: p.image,
                            title: p.title,
                          })
                        }
                        onLongPress={() =>
                          openCardPreview({
                            title: visiblePostTitleMap[p.title] || p.title,
                            poster: p.image,
                            subtitle: p.year || p.tag,
                            rating: p.rating,
                            link: p.link,
                            provider: p.provider || activeProviderValue,
                          })
                        }
                        onPressOut={dismissHoldPreview}
                      />
                    );
                  }}
                />
              </View>
            );
          }

          if (sec.kind === 'smart_picks') {
            const openPick = (pick: SmartPickCandidate, slot: 'movie_of_the_day' | 'selected_for_you') => {
              appAnalytics.track('smart_pick_click', {
                title: pick.cleanTitle,
                slot,
                media_type: pick.mediaType,
                reason: pick.reason,
              });
              if (pick.isDiscovery) {
                onSearchTitle(pick.cleanTitle);
              } else {
                onOpenTitle({
                  link: pick.link,
                  provider: pick.provider,
                  poster: pick.poster,
                  title: pick.title,
                });
              }
            };
            const spot = sec.movieOfTheDay;
            return (
              <View style={{marginTop: 28, gap: 16}}>
                {spot ? (
                  <View>
                    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10}}>
                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 7}}>
                        <Sparkles size={17} color={theme.amberEnd} />
                        <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                          Movie of the Day
                        </Text>
                      </View>
                      <Text style={{color: theme.muted, fontSize: 12, fontWeight: '600'}}>
                        {spot.reason}
                      </Text>
                    </View>

                    <AnimatedPressable
                      scaleTo={0.985}
                      onPress={() => openPick(spot, 'movie_of_the_day')}
                      onLongPress={() =>
                        openCardPreview({
                          title: spot.cleanTitle,
                          poster: spot.poster,
                          subtitle: spot.reason,
                          rating: spot.rating,
                          link: spot.isDiscovery ? undefined : spot.link,
                          provider: spot.isDiscovery ? undefined : spot.provider,
                          isDiscovery: spot.isDiscovery,
                        })
                      }
                      onPressOut={dismissHoldPreview}>
                      <GlassSurface
                        strong
                        radius={26}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          padding: 12,
                          gap: 14,
                          borderColor: theme.topHighlight,
                        }}>
                        {spot.poster ? (
                          <Image
                            source={{uri: spot.poster}}
                            recyclingKey={spot.poster}
                            contentFit="cover"
                            cachePolicy="memory-disk"
                            transition={0}
                            style={{width: 78, height: 112, borderRadius: 16}}
                          />
                        ) : null}
                        <View style={{flex: 1, gap: 6}}>
                          <View
                            style={{
                              alignSelf: 'flex-start',
                              paddingHorizontal: 9,
                              paddingVertical: 3,
                              borderRadius: 999,
                              backgroundColor: theme.accentSoft,
                              borderWidth: 1,
                              borderColor: `${theme.amberEnd}55`,
                            }}>
                            <Text style={{color: theme.amberEnd, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4}}>
                              TODAY'S PICK
                            </Text>
                          </View>
                          <Text numberOfLines={2} style={{color: theme.text, fontSize: 16.5, fontWeight: '800', letterSpacing: -0.2}}>
                            {sanitizeDisplayTitle(visiblePostTitleMap[spot.title] || spot.cleanTitle) || spot.cleanTitle}
                          </Text>
                          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                            {spot.rating ? (
                              <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                                <Star size={12} color={theme.star} fill={theme.star} />
                                <Text style={{color: theme.text, fontSize: 12.5, fontWeight: '700'}}>
                                  {spot.rating}
                                </Text>
                              </View>
                            ) : null}
                            <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12, fontWeight: '600', flex: 1}}>
                              {spot.genres?.slice(0, 2).join(' · ') || spot.year || spot.mediaType.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            backgroundColor: theme.navActiveBg,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Play size={16} color={theme.navActiveText} fill={theme.navActiveText} />
                        </View>
                      </GlassSurface>
                    </AnimatedPressable>
                  </View>
                ) : null}

                {sec.picks.length > 0 ? (
                  <View>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 12,
                      }}>
                      <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                        Selected for You
                      </Text>
                      <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                        {sec.picks.length} titles
                      </Text>
                    </View>
                    <FlatList
                      key={`rail_${sec.key}`}
                      horizontal
                      data={injectHorizontalAds(sec.picks, sec.key, adsActive)}
                      keyExtractor={p => ('__adKey' in p ? p.__adKey : `smart_${p.id}`)}
                      getItemLayout={posterItemLayout}
                      showsHorizontalScrollIndicator={false}
                      overScrollMode="never"
                      decelerationRate="fast"
                      removeClippedSubviews={false}
                      initialNumToRender={6}
                      maxToRenderPerBatch={6}
                      windowSize={5}
                      style={{marginHorizontal: -18}}
                      contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                      renderItem={({item: pick}) => {
                        if ('__adKey' in pick) return <NativePosterAdCard />;
                        return (
                          <PosterCard
                            title={visiblePostTitleMap[pick.title] || pick.cleanTitle}
                            image={pick.poster}
                            rating={pick.rating}
                            subtitle={pick.reason}
                            watched={isWatched(pick.link)}
                            onPress={() => openPick(pick, 'selected_for_you')}
                            onLongPress={() =>
                              openCardPreview({
                                title: visiblePostTitleMap[pick.title] || pick.cleanTitle,
                                poster: pick.poster,
                                subtitle: pick.reason,
                                rating: pick.rating,
                                link: pick.isDiscovery ? undefined : pick.link,
                                provider: pick.isDiscovery ? undefined : pick.provider,
                                isDiscovery: pick.isDiscovery,
                              })
                            }
                            onPressOut={dismissHoldPreview}
                          />
                        );
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          }

          if (sec.kind === 'top10') {
            return (
              <View style={{marginTop: 30}}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 12,
                  }}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                    Trending Top 10
                  </Text>
                  <Pressable
                    onPress={() =>
                      onOpenGrid({
                        title: 'Trending Top 10',
                        filter: 'trending_top10',
                        provider: '__discovery__',
                        posts: top10Movies.map(m => ({
                          title: m.title,
                          link: m.id,
                          image: m.poster || '',
                          provider: '__discovery__',
                          year: m.year,
                          rating: m.rating,
                        })),
                      })
                    }>
                    <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                      See all
                    </Text>
                  </Pressable>
                </View>
                <FlatList
                  key={`rail_${sec.key}`}
                  horizontal
                  data={top10Movies}
                  keyExtractor={item => item.id}
                  getItemLayout={(_, index) => ({length: 156, offset: 156 * index, index})}
                  showsHorizontalScrollIndicator={false}
                  overScrollMode="never"
                  decelerationRate="fast"
                  removeClippedSubviews={false}
                  initialNumToRender={6}
                  maxToRenderPerBatch={6}
                  windowSize={5}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 10}}
                  ListFooterComponent={
                    <SeeAllRailCard
                      label="See all"
                      count={top10Movies.length}
                      onPress={() =>
                        onOpenGrid({
                          title: 'Trending Top 10',
                          filter: 'trending_top10',
                          provider: '__discovery__',
                          posts: top10Movies.map(m => ({
                            title: m.title,
                            link: m.id,
                            image: m.poster || '',
                            provider: '__discovery__',
                            year: m.year,
                            rating: m.rating,
                          })),
                        })
                      }
                    />
                  }
                  renderItem={({item, index: idx}) => (
                    <Pressable
                      onPress={() => onSearchTitle(item.title)}
                      onLongPress={() =>
                        openCardPreview({
                          title: item.title,
                          poster: item.poster,
                          subtitle: item.year,
                          rating: item.rating,
                          isDiscovery: true,
                        })
                      }
                      onPressOut={dismissHoldPreview}
                      style={{flexDirection: 'row', alignItems: 'flex-end', width: 146}}>
                      <Text
                        style={{
                          fontSize: 84,
                          fontWeight: '800',
                          lineHeight: 74,
                          color: theme.mode === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(22,22,28,0.14)',
                          marginRight: -16,
                          zIndex: 1,
                        }}>
                        {idx + 1}
                      </Text>
                      <View style={{flex: 1, zIndex: 2}}>
                        <PosterCard
                          width={96}
                          title={item.title}
                          image={item.poster}
                          rating={item.rating}
                          onPress={() => onSearchTitle(item.title)}
                          onLongPress={() =>
                            openCardPreview({
                              title: item.title,
                              poster: item.poster,
                              subtitle: item.year,
                              rating: item.rating,
                              isDiscovery: true,
                            })
                          }
                          onPressOut={dismissHoldPreview}
                        />
                      </View>
                    </Pressable>
                  )}
                />
              </View>
            );
          }

          if (sec.kind === 'anime') {
            return (
              <View style={{marginTop: 30}}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 12,
                  }}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                    Trending Anime
                  </Text>
                  <Pressable
                    onPress={() =>
                      onOpenGrid({
                        title: 'Trending Anime',
                        filter: 'anime_trending',
                        provider: '__discovery__',
                        posts: animeTrending.map(a => ({
                          title: a.title,
                          link: a.id,
                          image: a.poster || '',
                          provider: '__discovery__',
                          year: a.year,
                          rating: a.rating,
                        })),
                      })
                    }>
                    <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                      See all
                    </Text>
                  </Pressable>
                </View>
                <FlatList
                  key={`rail_${sec.key}`}
                  horizontal
                  data={injectHorizontalAds(animeTrending, sec.key, adsActive)}
                  keyExtractor={a => ('__adKey' in a ? a.__adKey : a.id)}
                  getItemLayout={posterItemLayout}
                  showsHorizontalScrollIndicator={false}
                  overScrollMode="never"
                  decelerationRate="fast"
                  removeClippedSubviews={false}
                  initialNumToRender={6}
                  maxToRenderPerBatch={6}
                  windowSize={5}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                  ListFooterComponent={
                    <SeeAllRailCard
                      label="See all"
                      count={animeTrending.length}
                      onPress={() =>
                        onOpenGrid({
                          title: 'Trending Anime',
                          filter: 'anime_trending',
                          provider: '__discovery__',
                          posts: animeTrending.map(a => ({
                            title: a.title,
                            link: a.id,
                            image: a.poster || '',
                            provider: '__discovery__',
                            year: a.year,
                            rating: a.rating,
                          })),
                        })
                      }
                    />
                  }
                  renderItem={({item: a}) => {
                    if ('__adKey' in a) return <NativePosterAdCard />;
                    return (
                      <PosterCard
                        title={a.title}
                        image={a.poster}
                        rating={a.rating}
                        subtitle={a.year}
                        onPress={() => onSearchTitle(a.title)}
                        onLongPress={() =>
                          openCardPreview({
                            title: a.title,
                            poster: a.poster,
                            subtitle: a.year,
                            rating: a.rating,
                            isDiscovery: true,
                          })
                        }
                        onPressOut={dismissHoldPreview}
                      />
                    );
                  }}
                />
              </View>
            );
          }

          // Pinned collection rail
          return (
            <View style={{marginTop: 30}}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 12,
                }}>
                <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                  {sec.name}
                </Text>
                <Pressable
                  onPress={() =>
                    onOpenGrid({
                      title: sec.name,
                      filter: sec.id,
                      provider: '__collection__',
                      posts: sec.items.map(s => ({
                        title: s.title,
                        link: s.link,
                        image: s.poster || '',
                        provider: s.provider,
                        year: s.year,
                        rating: s.rating,
                      })),
                    })
                  }>
                  <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                    See all
                  </Text>
                </Pressable>
              </View>
              <FlatList
                key={`rail_${sec.key}`}
                horizontal
                data={sec.items}
                keyExtractor={item => item.link}
                getItemLayout={posterItemLayout}
                showsHorizontalScrollIndicator={false}
                overScrollMode="never"
                decelerationRate="fast"
                removeClippedSubviews={false}
                initialNumToRender={6}
                maxToRenderPerBatch={6}
                windowSize={5}
                style={{marginHorizontal: -18}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                ListFooterComponent={
                  <SeeAllRailCard
                    label="See all"
                    count={sec.items.length}
                    onPress={() =>
                      onOpenGrid({
                        title: sec.name,
                        filter: sec.id,
                        provider: '__collection__',
                        posts: sec.items.map(s => ({
                          title: s.title,
                          link: s.link,
                          image: s.poster || '',
                          provider: s.provider,
                          year: s.year,
                          rating: s.rating,
                        })),
                      })
                    }
                  />
                }
                renderItem={({item}) => (
                  <PosterCard
                    title={item.title}
                    image={item.poster}
                    rating={item.rating}
                    subtitle={item.year}
                    watched={isWatched(item.link)}
                    onPress={() =>
                      onOpenTitle({
                        link: item.link,
                        provider: item.provider,
                        poster: item.poster,
                        title: item.title,
                      })
                    }
                    onLongPress={() =>
                      openCardPreview({
                        title: item.title,
                        poster: item.poster,
                        subtitle: item.year,
                        rating: item.rating,
                        link: item.link,
                        provider: item.provider,
                      })
                    }
                    onPressOut={dismissHoldPreview}
                  />
                )}
              />
            </View>
          );
        }}
      />

      {/* Release Calendar Sheet */}
      <Modal
        visible={showCalendarModal}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setShowCalendarModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              borderTopWidth: 1,
              borderColor: theme.topHighlight,
              padding: 20,
              paddingBottom: Math.max(24, insets.bottom + 14),
              maxHeight: '82%',
            }}>
            <View style={{width: 44, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 14}} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Calendar size={20} color={theme.text} />
                <Text style={{color: theme.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3}}>
                  Airing Today
                </Text>
              </View>
              <Pressable onPress={() => setShowCalendarModal(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{gap: 10, paddingBottom: 24}}>
              {calendarItems.length === 0 ? (
                <Text style={{color: theme.muted, fontSize: 14}}>
                  No schedule items loaded yet. Pull to refresh Home.
                </Text>
              ) : (
                calendarItems.map(item => (
                  <AnimatedPressable
                    key={item.id}
                    scaleTo={0.97}
                    onPress={() => {
                      setShowCalendarModal(false);
                      onSearchTitle(item.title);
                    }}>
                    <GlassSurface radius={20} style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                      {item.poster ? (
                        <Image source={{uri: item.poster}} style={{width: 48, height: 68, borderRadius: 12}} />
                      ) : null}
                      <View style={{flex: 1}}>
                        <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                          {item.title}
                        </Text>
                        <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                          {item.episodeLabel}
                        </Text>
                        <Text style={{color: theme.text, opacity: 0.75, fontSize: 11.5, fontWeight: '700', marginTop: 4}}>
                          {item.network || 'TV'} · {item.airStamp || 'Today'}
                        </Text>
                      </View>
                    </GlassSurface>
                  </AnimatedPressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Hold-to-Preview Quick Peek Modal */}
      <Modal
        visible={Boolean(previewItem)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPreviewItem(null)}>
        <Pressable
          onPress={() => setPreviewItem(null)}
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.72)',
            justifyContent: 'center',
            paddingHorizontal: 26,
          }}>
          {previewItem ? (
            <GlassSurface strong radius={28} style={{backgroundColor: theme.sheet, padding: 18, gap: 14}}>
              <View style={{flexDirection: 'row', gap: 14, alignItems: 'center'}}>
                {previewItem.poster ? (
                  <Image
                    source={{uri: previewItem.poster}}
                    style={{width: 82, height: 120, borderRadius: 16}}
                  />
                ) : (
                  <View
                    style={{
                      width: 82,
                      height: 120,
                      borderRadius: 16,
                      backgroundColor: theme.glass,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Film size={24} color={theme.muted} />
                  </View>
                )}
                <View style={{flex: 1, gap: 5}}>
                  <Text numberOfLines={2} style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>
                    {previewItem.title}
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 13}}>
                    {[previewItem.subtitle, previewItem.rating ? `★ ${previewItem.rating}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'Preview title'}
                  </Text>
                </View>
              </View>

              <View style={{flexDirection: 'row', gap: 10}}>
                <AnimatedPressable
                  scaleTo={0.96}
                  onPress={() => {
                    const current = previewItem;
                    setPreviewItem(null);
                    if (current.isDiscovery) {
                      onSearchTitle(current.title);
                    } else if (current.link && current.provider) {
                      onOpenTitle({
                        link: current.link,
                        provider: current.provider,
                        poster: current.poster,
                        title: current.title,
                      });
                    }
                  }}
                  style={{
                    flex: 1,
                    height: 46,
                    borderRadius: 23,
                    backgroundColor: theme.navActiveBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 8,
                  }}>
                  <Play size={16} color={theme.navActiveText} fill={theme.navActiveText} />
                  <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 14}}>
                    {previewItem.isDiscovery ? 'Search Title' : 'Open Title'}
                  </Text>
                </AnimatedPressable>
                <Pressable
                  onPress={() => setPreviewItem(null)}
                  style={{
                    height: 46,
                    paddingHorizontal: 18,
                    borderRadius: 23,
                    backgroundColor: theme.glass,
                    borderWidth: 1,
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{color: theme.text, fontWeight: '700'}}>Close</Text>
                </Pressable>
              </View>
            </GlassSurface>
          ) : null}
        </Pressable>
      </Modal>
    </AmbientCanvas>
  );
};

const SeeAllRailCard: React.FC<{
  label: string;
  count: number;
  onPress: () => void;
}> = React.memo(({label, count, onPress}) => {
  const theme = useLumeoTheme();
  return (
    <AnimatedPressable
      scaleTo={0.95}
      onPress={onPress}
      style={{
        width: 112,
        aspectRatio: 2 / 3,
      }}>
      <GlassSurface
        radius={18}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 10,
          gap: 10,
        }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: theme.navActiveBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <ArrowRight size={20} color={theme.navActiveText} strokeWidth={2.5} />
        </View>
        <View style={{alignItems: 'center'}}>
          <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '800'}}>
            {label}
          </Text>
          <Text style={{color: theme.muted, fontSize: 11, fontWeight: '600', marginTop: 2}}>
            {count}+ items
          </Text>
        </View>
      </GlassSurface>
    </AnimatedPressable>
  );
});
