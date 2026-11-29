import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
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
  User,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {HeroDeck, type HeroDeckItem} from '../../design-system/components/HeroDeck';
import {PosterCard} from '../../design-system/components/PosterCard';
import {PosterRailSkeleton} from '../../design-system/components/Skeleton';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  fetchAnimeTrending,
  fetchReleaseCalendar,
  fetchTrendingTop10,
  type PublicMetaItem,
} from '../../engine/metadata/publicMetadata';
import {useLibraryStore, type HistoryEntry} from '../../engine/library/libraryStore';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {Catalog, Post} from '../../engine/providers/types';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {NonIntrusiveBanner} from '../ads/adManager';

const HOME_CHIPS = ['All', 'Movies', 'Series', '4K', 'Anime', 'Regional'] as const;

interface HomeScreenProps {
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onOpenGrid: (params: {title: string; filter: string; provider: string; posts?: Post[]}) => void;
  onOpenSources: () => void;
  onOpenProfiles: () => void;
  onOpenProviders: () => void;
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
  onSearchTitle,
  onPlayLocal,
  onResume,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const activeProfile = useProfilesStore(s =>
    s.profiles.find(p => p.id === s.activeProfileId) || s.profiles[0],
  );
  const {activeValue, installed, getActiveProvider} = useProviderStore();
  const activeProvider = getActiveProvider();
  const activeProviderValue = activeProvider?.value || '';
  const {history, saved, collections, isWatched, isSaved, toggleSaved} = useLibraryStore();

  const [chip, setChip] = useState<string>('All');
  const [heroImage, setHeroImage] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);

  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [rows, setRows] = useState<Record<string, Post[]>>({});
  const [top10Movies, setTop10Movies] = useState<PublicMetaItem[]>([]);
  const [animeTrending, setAnimeTrending] = useState<PublicMetaItem[]>([]);
  const [calendarItems, setCalendarItems] = useState<PublicMetaItem[]>([]);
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
  const [, setPrefsTick] = useState(0);

  const loadedProviderRef = useRef<string>('');

  const loadDiscovery = useCallback(async () => {
    setLoadingDiscovery(true);
    try {
      const [top10, cal, anime] = await Promise.all([
        fetchTrendingTop10('movie'),
        fetchReleaseCalendar('US'),
        fetchAnimeTrending(),
      ]);
      setTop10Movies(top10);
      setCalendarItems(cal);
      setAnimeTrending(anime);
    } finally {
      setLoadingDiscovery(false);
    }
  }, []);

  const loadProviderHome = useCallback(
    async (forceReload = false) => {
      if (!activeProviderValue) {
        loadedProviderRef.current = '';
        setCatalogs([]);
        setRows({});
        setLoadingRows(false);
        return;
      }
      if (!forceReload && loadedProviderRef.current === activeProviderValue && catalogs.length > 0) {
        return;
      }
      loadedProviderRef.current = activeProviderValue;
      setLoadingRows(true);
      try {
        const {catalog} = await providerManager.getCatalog(activeProviderValue);
        setCatalogs(catalog);
        const slice = catalog.slice(0, 6);
        // Stream each catalog row onto Home progressively instead of blocking on slowest row
        await Promise.all(
          slice.map(async c => {
            try {
              const posts = await providerManager.getPosts({
                providerValue: activeProviderValue,
                filter: c.filter,
                page: 1,
              });
              posts.slice(0, 8).forEach(p => {
                if (p.image) void Image.prefetch(p.image).catch(() => {});
              });
              setRows(prev => ({...prev, [c.filter]: posts}));
            } catch {
              setRows(prev => ({...prev, [c.filter]: []}));
            }
          }),
        );
      } catch {
        loadedProviderRef.current = '';
        setCatalogs([]);
      } finally {
        setLoadingRows(false);
      }
    },
    [activeProviderValue, catalogs.length],
  );

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery]);

  // Reload whenever activeProvider changes OR installed count changes
  useEffect(() => {
    if (activeProviderValue && loadedProviderRef.current !== activeProviderValue) {
      setCatalogs([]);
      setRows({});
    }
    void loadProviderHome(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProviderValue, activeValue, installed.length]);

  // Auto-load when returning to HomeTab + refresh user appearance toggles
  useFocusEffect(
    useCallback(() => {
      setPrefsTick(t => t + 1);
      if (activeProviderValue && catalogs.length === 0 && !loadingRows) {
        void loadProviderHome(true);
      }
      if (top10Movies.length === 0 && !loadingDiscovery) {
        void loadDiscovery();
      }
    }, [
      activeProviderValue,
      catalogs.length,
      loadingRows,
      loadProviderHome,
      top10Movies.length,
      loadingDiscovery,
      loadDiscovery,
    ]),
  );

  const handleLoadLocalFile = async () => {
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
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDiscovery(), loadProviderHome(true)]);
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
      if (item.image && item.image !== heroImage) {
        setHeroImage(item.image);
      }
    },
    [heroImage],
  );

  const pinnedCollections = collections.filter(c => c.pinnedToHome && c.itemLinks.length > 0);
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

  type HomeRailSection =
    | {kind: 'catalog'; key: string; title: string; filter: string; posts: Post[]}
    | {kind: 'top10'; key: string}
    | {kind: 'anime'; key: string}
    | {kind: 'collection'; key: string; id: string; name: string; items: typeof saved};

  const homeSections = useMemo<HomeRailSection[]>(() => {
    const out: HomeRailSection[] = [];
    for (const cat of filteredCatalogs) {
      const posts = rows[cat.filter] || [];
      if (posts.length > 0) {
        out.push({
          kind: 'catalog',
          key: `cat_${cat.filter}`,
          title: cat.title,
          filter: cat.filter,
          posts,
        });
      }
    }
    if (activeProvider && top10Movies.length > 0) {
      out.push({kind: 'top10', key: 'top10'});
    }
    if (activeProvider && (chip === 'All' || chip === 'Anime') && animeTrending.length > 0) {
      out.push({kind: 'anime', key: 'anime'});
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
    filteredCatalogs,
    rows,
    activeProvider,
    top10Movies.length,
    chip,
    animeTrending.length,
    pinnedCollections,
    saved,
  ]);

  const posterItemLayout = useCallback(
    (_: unknown, index: number) => ({length: 129, offset: 129 * index, index}),
    [],
  );

  const renderHomeHeader = (
    <View style={{position: 'relative'}}>
      {/* Lightweight single static hero glow backdrop (zero per-scroll blur recomputation) */}
      {activeProvider && heroItems.length > 0 && heroImage ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: -18,
            right: -18,
            top: -(insets.top + 12),
            height: 440,
            opacity: 0.34,
          }}>
          <Image
            source={{uri: heroImage}}
            blurRadius={2}
            resizeMode="cover"
            resizeMethod="resize"
            fadeDuration={0}
            style={{width: '100%', height: '100%'}}
          />
          <LinearGradient
            colors={['rgba(11,12,16,0.18)', theme.bg]}
            locations={[0.22, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />
        </View>
      ) : null}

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
                {activeProvider?.display_name || activeProfile.name || 'Choose source'}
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
              Discover
            </Text>
          </View>

          <GlassSurface
            radius={28}
            style={{flexDirection: 'row', gap: 4, padding: 4}}>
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
                  label={c}
                  active={chip === c}
                  onPress={() => setChip(c)}
                />
              ))}
            </ScrollView>

            {/* 3D Layered Hero Deck (auto-renders shimmer skeleton while empty) */}
            <HeroDeck
              items={heroItems}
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

        {/* Continue Watching Poster Rail (opens TitleDetailScreen rather than player directly) */}
        {settingsStorage.isShowContinueWatching() && history.length > 0 ? (
          <View style={{marginTop: 28}}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                marginBottom: 12,
              }}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                Continue watching
              </Text>
              <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                Recently watched
              </Text>
            </View>
            <FlatList
              horizontal
              data={history.slice(0, 12)}
              keyExtractor={(h, idx) => `${h.episodeLink || h.link}_${idx}`}
              getItemLayout={posterItemLayout}
              showsHorizontalScrollIndicator={false}
              removeClippedSubviews
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={5}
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
        ) : null}

        {/* Skeleton Loading Rails while provider/discovery catalogs hydrate */}
        {showSkeletonRails ? (
          <>
            <PosterRailSkeleton titleWidth={150} />
            <PosterRailSkeleton titleWidth={120} />
          </>
        ) : null}
    </View>
  );

  return (
    <AmbientCanvas>
      <FlatList
        data={homeSections}
        keyExtractor={item => item.key}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews
        initialNumToRender={3}
        maxToRenderPerBatch={3}
        windowSize={5}
        updateCellsBatchingPeriod={40}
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
        ListFooterComponent={<NonIntrusiveBanner />}
        renderItem={({item: sec}) => {
          if (sec.kind === 'catalog') {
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
                    {sec.title}
                  </Text>
                  <Pressable
                    onPress={() =>
                      onOpenGrid({
                        title: sec.title,
                        filter: sec.filter,
                        provider: activeProviderValue,
                        posts: sec.posts,
                      })
                    }>
                    <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                      See all
                    </Text>
                  </Pressable>
                </View>

                <FlatList
                  horizontal
                  data={sec.posts}
                  keyExtractor={(p, idx) => `${p.link}_${idx}`}
                  getItemLayout={posterItemLayout}
                  showsHorizontalScrollIndicator={false}
                  removeClippedSubviews
                  initialNumToRender={4}
                  maxToRenderPerBatch={4}
                  windowSize={5}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
                  ListFooterComponent={
                    <SeeAllRailCard
                      label="See all"
                      count={sec.posts.length}
                      onPress={() =>
                        onOpenGrid({
                          title: sec.title,
                          filter: sec.filter,
                          provider: activeProviderValue,
                          posts: sec.posts,
                        })
                      }
                    />
                  }
                  renderItem={({item: p}) => (
                    <PosterCard
                      title={p.title}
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
                          title: p.title,
                          poster: p.image,
                          subtitle: p.year || p.tag,
                          rating: p.rating,
                          link: p.link,
                          provider: p.provider || activeProviderValue,
                        })
                      }
                      onPressOut={dismissHoldPreview}
                    />
                  )}
                />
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
                  horizontal
                  data={top10Movies}
                  keyExtractor={item => item.id}
                  getItemLayout={(_, index) => ({length: 156, offset: 156 * index, index})}
                  showsHorizontalScrollIndicator={false}
                  removeClippedSubviews
                  initialNumToRender={4}
                  maxToRenderPerBatch={4}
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
                  horizontal
                  data={animeTrending}
                  keyExtractor={a => a.id}
                  getItemLayout={posterItemLayout}
                  showsHorizontalScrollIndicator={false}
                  removeClippedSubviews
                  initialNumToRender={4}
                  maxToRenderPerBatch={4}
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
                  renderItem={({item: a}) => (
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
                  )}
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
                horizontal
                data={sec.items}
                keyExtractor={item => item.link}
                getItemLayout={posterItemLayout}
                showsHorizontalScrollIndicator={false}
                removeClippedSubviews
                initialNumToRender={4}
                maxToRenderPerBatch={4}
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
}> = ({label, count, onPress}) => {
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
};
