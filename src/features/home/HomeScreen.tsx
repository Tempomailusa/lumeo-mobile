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
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useFocusEffect} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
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
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  fetchAnimeTrending,
  fetchReleaseCalendar,
  fetchTrendingTop10,
  type PublicMetaItem,
} from '../../engine/metadata/publicMetadata';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {Catalog, Post} from '../../engine/providers/types';
import {useProfilesStore} from '../../engine/storage/profilesStore';
import {NonIntrusiveBanner} from '../ads/adManager';

const HOME_CHIPS = ['All', 'Movies', 'Series', '4K', 'Anime', 'Regional'] as const;

interface HomeScreenProps {
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onOpenGrid: (params: {title: string; filter: string; provider: string; posts?: Post[]}) => void;
  onOpenSources: () => void;
  onOpenProfiles: () => void;
  onOpenProviders: () => void;
  onSearchTitle: (query: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenTitle,
  onOpenGrid,
  onOpenSources,
  onOpenProfiles,
  onOpenProviders,
  onSearchTitle,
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
  const [prevHeroImage, setPrevHeroImage] = useState<string | undefined>();
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);

  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [rows, setRows] = useState<Record<string, Post[]>>({});
  const [top10Movies, setTop10Movies] = useState<PublicMetaItem[]>([]);
  const [animeTrending, setAnimeTrending] = useState<PublicMetaItem[]>([]);
  const [calendarItems, setCalendarItems] = useState<PublicMetaItem[]>([]);
  const [showCalendarModal, setShowCalendarModal] = useState(false);

  const loadedProviderRef = useRef<string>('');

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 380], [0.42, 0], Extrapolation.CLAMP),
  }));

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
        const entries = await Promise.all(
          slice.map(async c => {
            try {
              const posts = await providerManager.getPosts({
                providerValue: activeProviderValue,
                filter: c.filter,
                page: 1,
              });
              return [c.filter, posts] as const;
            } catch {
              return [c.filter, [] as Post[]] as const;
            }
          }),
        );
        setRows(Object.fromEntries(entries));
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

  // Auto-load when returning to HomeTab if nothing is loaded yet
  useFocusEffect(
    useCallback(() => {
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

  const heroItems: HeroDeckItem[] = useMemo(() => {
    const firstCatalog = filteredCatalogs[0];
    const providerPosts = firstCatalog ? rows[firstCatalog.filter] || [] : [];
    if (providerPosts.length > 0) {
      return providerPosts.slice(0, 6).map(p => {
        const prov = p.provider || activeProviderValue;
        return {
          id: p.link,
          title: p.title,
          image: p.image,
          subtitle: `${activeProvider?.display_name || 'Lumeo'} · ${p.year || 'Featured'}`,
          saved: isSaved(p.link),
          onOpen: () =>
            onOpenTitle({
              link: p.link,
              provider: prov,
              poster: p.image,
              title: p.title,
            }),
          onToggleSave: () =>
            toggleSaved({
              link: p.link,
              title: p.title,
              poster: p.image,
              provider: prov,
              type: 'movie',
              year: p.year,
              rating: p.rating,
            }),
        };
      });
    }
    return top10Movies.slice(0, 6).map(m => ({
      id: m.id,
      title: m.title,
      image: m.poster || m.backdrop || '',
      subtitle: `Trending · ${m.year || '2026'}${m.rating ? ` · ★ ${m.rating}` : ''}`,
      onOpen: () => onSearchTitle(m.title),
    }));
  }, [
    filteredCatalogs,
    rows,
    activeProviderValue,
    activeProvider,
    top10Movies,
    isSaved,
    toggleSaved,
    onOpenTitle,
    onSearchTitle,
  ]);

  const handleActiveHeroChange = useCallback(
    (_: number, item: HeroDeckItem) => {
      if (item.image && item.image !== heroImage) {
        setPrevHeroImage(heroImage);
        setHeroImage(item.image);
      }
    },
    [heroImage],
  );

  const latestResume = history[0];
  const pinnedCollections = collections.filter(c => c.pinnedToHome && c.itemLinks.length > 0);
  const showSkeletonRails =
    (activeProviderValue && loadingRows && Object.keys(rows).length === 0) ||
    (!activeProviderValue && loadingDiscovery && top10Movies.length === 0);

  return (
    <AmbientCanvas>
      {/* Lightweight Dual-Layer Ambient Blurred Backdrop */}
      {(prevHeroImage || heroImage) ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: 460,
            },
            backdropStyle,
          ]}>
          {prevHeroImage ? (
            <Image
              source={{uri: prevHeroImage}}
              blurRadius={8}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              style={{position: 'absolute', width: '100%', height: '100%'}}
            />
          ) : null}
          {heroImage ? (
            <Animated.Image
              key={heroImage}
              entering={FadeIn.duration(320)}
              source={{uri: heroImage}}
              blurRadius={8}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              style={{position: 'absolute', width: '100%', height: '100%'}}
            />
          ) : null}
          <LinearGradient
            colors={['rgba(11,12,16,0.18)', theme.bg]}
            locations={[0.22, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />
        </Animated.View>
      ) : null}

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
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
        }}>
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
                fontSize: 21,
                fontWeight: '800',
                letterSpacing: -0.5,
              }}>
              What are we watching?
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

        {/* Category Filter Chips */}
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
          loading={loadingRows || loadingDiscovery}
          scrollY={scrollY}
          onActiveChange={handleActiveHeroChange}
        />

        {/* Compact Source Connect Strip when no provider installed yet */}
        {!activeProvider ? (
          <Animated.View entering={FadeInDown.delay(100).duration(380)}>
            <AnimatedPressable onPress={onOpenProviders} scaleTo={0.98}>
              <GlassSurface
                radius={22}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                  marginTop: 22,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: theme.navActiveBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Plus size={20} color={theme.navActiveText} strokeWidth={2.5} />
                </View>
                <View style={{flex: 1}}>
                  <Text style={{color: theme.text, fontSize: 15, fontWeight: '800', letterSpacing: -0.2}}>
                    Add provider source
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5, marginTop: 1}}>
                    Enter "lumeo" in Provider Manager to install sources
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </GlassSurface>
            </AnimatedPressable>
          </Animated.View>
        ) : null}

        {/* Continue Watching */}
        {latestResume ? (
          <Animated.View entering={FadeInDown.delay(80).duration(380)} style={{marginTop: 28}}>
            <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginBottom: 12}}>
              Continue watching
            </Text>
            <AnimatedPressable
              scaleTo={0.97}
              onPress={() =>
                onOpenTitle({
                  link: latestResume.link,
                  provider: latestResume.provider,
                  poster: latestResume.poster,
                  title: latestResume.title,
                })
              }>
              <GlassSurface
                radius={24}
                style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 14}}>
                <View
                  style={{
                    width: 56,
                    aspectRatio: 2 / 3,
                    borderRadius: 13,
                    overflow: 'hidden',
                    backgroundColor: theme.glassStrong,
                  }}>
                  {latestResume.poster ? (
                    <Image
                      source={{uri: latestResume.poster}}
                      style={{width: '100%', height: '100%'}}
                    />
                  ) : null}
                </View>
                <View style={{flex: 1}}>
                  <Text numberOfLines={1} style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                    {latestResume.title}
                  </Text>
                  <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                    {latestResume.episodeTitle || 'Resume playback'}
                  </Text>
                  <View
                    style={{
                      height: 4,
                      borderRadius: 4,
                      backgroundColor: theme.glassStrong,
                      marginTop: 9,
                      overflow: 'hidden',
                    }}>
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.min(100, Math.round(((latestResume.position || 0) / Math.max(1, latestResume.duration || 1)) * 100))}%`,
                        backgroundColor: theme.amberEnd,
                      }}
                    />
                  </View>
                </View>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: theme.navActiveBg,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Play size={17} color={theme.navActiveText} fill={theme.navActiveText} />
                </View>
              </GlassSurface>
            </AnimatedPressable>
          </Animated.View>
        ) : null}

        {/* Skeleton Loading Rails while provider/discovery catalogs hydrate */}
        {showSkeletonRails ? (
          <>
            <PosterRailSkeleton titleWidth={150} />
            <PosterRailSkeleton titleWidth={120} />
          </>
        ) : null}

        {/* Provider Catalog Rails (Virtualized FlatList for 60/120fps scroll) */}
        {filteredCatalogs.map(cat => {
          const posts = rows[cat.filter] || [];
          if (posts.length === 0) return null;
          return (
            <View key={cat.filter} style={{marginTop: 28}}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 12,
                }}>
                <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3}}>
                  {cat.title}
                </Text>
                <Pressable
                  onPress={() =>
                    onOpenGrid({
                      title: cat.title,
                      filter: cat.filter,
                      provider: activeProviderValue,
                      posts,
                    })
                  }>
                  <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                    See all
                  </Text>
                </Pressable>
              </View>

              <FlatList
                horizontal
                data={posts}
                keyExtractor={(p, idx) => `${p.link}_${idx}`}
                showsHorizontalScrollIndicator={false}
                removeClippedSubviews
                initialNumToRender={4}
                maxToRenderPerBatch={4}
                windowSize={5}
                style={{marginHorizontal: -18}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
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
                  />
                )}
              />
            </View>
          );
        })}

        {/* Trending Top 10 */}
        {top10Movies.length > 0 ? (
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
              <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                Tap to search
              </Text>
            </View>
            <FlatList
              horizontal
              data={top10Movies}
              keyExtractor={item => item.id}
              showsHorizontalScrollIndicator={false}
              removeClippedSubviews
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={5}
              style={{marginHorizontal: -18}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 10}}
              renderItem={({item, index: idx}) => (
                <AnimatedPressable
                  scaleTo={0.96}
                  onPress={() => onSearchTitle(item.title)}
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
                    />
                  </View>
                </AnimatedPressable>
              )}
            />
          </View>
        ) : null}

        {/* Trending Anime */}
        {(chip === 'All' || chip === 'Anime') && animeTrending.length > 0 ? (
          <View style={{marginTop: 30}}>
            <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginBottom: 12}}>
              Trending Anime
            </Text>
            <FlatList
              horizontal
              data={animeTrending}
              keyExtractor={a => a.id}
              showsHorizontalScrollIndicator={false}
              removeClippedSubviews
              initialNumToRender={4}
              maxToRenderPerBatch={4}
              windowSize={5}
              style={{marginHorizontal: -18}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
              renderItem={({item: a}) => (
                <PosterCard
                  title={a.title}
                  image={a.poster}
                  rating={a.rating}
                  subtitle={a.year}
                  onPress={() => onSearchTitle(a.title)}
                />
              )}
            />
          </View>
        ) : null}

        {/* Pinned Collections */}
        {pinnedCollections.map(col => {
          const items = saved.filter(s => col.itemLinks.includes(s.link));
          if (items.length === 0) return null;
          return (
            <View key={col.id} style={{marginTop: 30}}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, marginBottom: 12}}>
                {col.name}
              </Text>
              <FlatList
                horizontal
                data={items}
                keyExtractor={item => item.link}
                showsHorizontalScrollIndicator={false}
                removeClippedSubviews
                initialNumToRender={4}
                maxToRenderPerBatch={4}
                windowSize={5}
                style={{marginHorizontal: -18}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 13}}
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
                  />
                )}
              />
            </View>
          );
        })}

        <NonIntrusiveBanner />
      </Animated.ScrollView>

      {/* Release Calendar Sheet */}
      <Modal
        visible={showCalendarModal}
        transparent
        animationType="slide"
        statusBarTranslucent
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
    </AmbientCanvas>
  );
};
