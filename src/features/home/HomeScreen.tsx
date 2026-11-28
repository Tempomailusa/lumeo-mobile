import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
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
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  Bell,
  Calendar,
  ChevronDown,
  Layers,
  MapPin,
  Play,
  Sparkles,
  User,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {showToast} from '../../design-system/components/ToastHost';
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

const SCREEN_W = Dimensions.get('window').width;
const HERO_W = SCREEN_W - 44;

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
  const {activeValue, getActiveProvider} = useProviderStore();
  const activeProvider = getActiveProvider();
  const {history, saved, collections, isWatched} = useLibraryStore();

  const [chip, setChip] = useState<string>('All');
  const [heroIdx, setHeroIdx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);

  const [catalogs, setCatalogs] = useState<Catalog[]>([]);
  const [rows, setRows] = useState<Record<string, Post[]>>({});
  const [top10Movies, setTop10Movies] = useState<PublicMetaItem[]>([]);
  const [animeTrending, setAnimeTrending] = useState<PublicMetaItem[]>([]);
  const [calendarItems, setCalendarItems] = useState<PublicMetaItem[]>([]);
  const [showCalendarModal, setShowCalendarModal] = useState(false);

  const loadDiscovery = useCallback(async () => {
    const [top10, cal, anime] = await Promise.all([
      fetchTrendingTop10('movie'),
      fetchReleaseCalendar('US'),
      fetchAnimeTrending(),
    ]);
    setTop10Movies(top10);
    setCalendarItems(cal);
    setAnimeTrending(anime);
  }, []);

  const loadProviderHome = useCallback(async () => {
    if (!activeProvider) {
      setCatalogs([]);
      setRows({});
      return;
    }
    setLoadingRows(true);
    try {
      const {catalog} = await providerManager.getCatalog(activeProvider.value);
      setCatalogs(catalog);
      const slice = catalog.slice(0, 6);
      const entries = await Promise.all(
        slice.map(async c => {
          try {
            const posts = await providerManager.getPosts({
              providerValue: activeProvider.value,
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
      setCatalogs([]);
    } finally {
      setLoadingRows(false);
    }
  }, [activeProvider]);

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery]);

  useEffect(() => {
    void loadProviderHome();
  }, [loadProviderHome, activeValue]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDiscovery(), loadProviderHome()]);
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

  const heroItems = useMemo(() => {
    const firstCatalog = filteredCatalogs[0];
    const providerPosts = firstCatalog ? rows[firstCatalog.filter] || [] : [];
    if (providerPosts.length > 0) {
      return providerPosts.slice(0, 5).map(p => ({
        title: p.title,
        image: p.image,
        subtitle: `${activeProvider?.display_name || 'Lumeo'} · ${p.year || 'Featured'}`,
        onOpen: () =>
          onOpenTitle({
            link: p.link,
            provider: p.provider || activeProvider?.value || '',
            poster: p.image,
            title: p.title,
          }),
      }));
    }
    return top10Movies.slice(0, 5).map(m => ({
      title: m.title,
      image: m.backdrop || m.poster || '',
      subtitle: `Trending · ${m.year || ''} ${m.rating ? `· ★ ${m.rating}` : ''}`,
      onOpen: () => onSearchTitle(m.title),
    }));
  }, [filteredCatalogs, rows, activeProvider, top10Movies, onOpenTitle, onSearchTitle]);

  const latestResume = history[0];
  const pinnedCollections = collections.filter(c => c.pinnedToHome && c.itemLinks.length > 0);

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.amberEnd}
          />
        }
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: 130,
          paddingHorizontal: 18,
        }}>
        {/* Header matching movie app.html */}
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          <Pressable
            onPress={onOpenProfiles}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: activeProfile.avatarColor || theme.amberEnd,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <User size={22} color="#111111" />
          </Pressable>

          <View style={{flex: 1}}>
            <Pressable
              onPress={onOpenSources}
              style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
              <MapPin size={13} color={theme.muted} />
              <Text
                numberOfLines={1}
                style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                {activeProvider?.display_name || 'Choose source'}
              </Text>
              <ChevronDown size={13} color={theme.muted} />
            </Pressable>
            <Text
              numberOfLines={1}
              style={{
                color: theme.text,
                fontSize: 20,
                fontWeight: '700',
                letterSpacing: -0.4,
              }}>
              What are we watching?
            </Text>
          </View>

          <GlassSurface
            radius={30}
            style={{flexDirection: 'row', gap: 4, padding: 4}}>
            <Pressable
              onPress={() => setShowCalendarModal(true)}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Bell size={18} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={onOpenSources}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Layers size={18} color={theme.text} />
            </Pressable>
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

        {/* Stacked Hero Carousel */}
        {heroItems.length > 0 ? (
          <View style={{marginTop: 22}}>
            <View
              style={{
                marginHorizontal: 18,
                height: 16,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                backgroundColor: theme.glassStrong,
                borderWidth: 1,
                borderBottomWidth: 0,
                borderColor: theme.border,
                marginBottom: -4,
              }}
            />
            <FlatList
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={heroItems}
              keyExtractor={(_, idx) => String(idx)}
              onMomentumScrollEnd={e => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / HERO_W);
                setHeroIdx(idx);
              }}
              renderItem={({item}) => (
                <Pressable
                  onPress={item.onOpen}
                  style={{
                    width: HERO_W,
                    height: 360,
                    borderRadius: 30,
                    overflow: 'hidden',
                    backgroundColor: theme.glass,
                    marginRight: 4,
                  }}>
                  {item.image ? (
                    <Image
                      source={{uri: item.image}}
                      resizeMode="cover"
                      style={{width: '100%', height: '100%'}}
                    />
                  ) : null}
                  <LinearGradient
                    colors={['transparent', 'rgba(0,0,0,0.88)']}
                    locations={[0.45, 1]}
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: 0,
                      bottom: 0,
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      left: 16,
                      right: 16,
                      bottom: 18,
                      alignItems: 'center',
                    }}>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: '#FFFFFF',
                        fontSize: 30,
                        fontWeight: '800',
                        letterSpacing: -0.8,
                        textAlign: 'center',
                        textTransform: 'uppercase',
                      }}>
                      {item.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: 'rgba(255,255,255,0.82)',
                        fontSize: 13,
                        fontWeight: '600',
                        marginTop: 4,
                        marginBottom: 12,
                      }}>
                      {item.subtitle}
                    </Text>
                    <AmberButton
                      label="Watch Now"
                      height={46}
                      icon={<Play size={16} color={theme.amberInk} fill={theme.amberInk} />}
                      onPress={item.onOpen}
                    />
                  </View>
                </Pressable>
              )}
            />
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'center',
                gap: 6,
                marginTop: 12,
              }}>
              {heroItems.map((_, i) => (
                <View
                  key={i}
                  style={{
                    height: 6,
                    width: i === heroIdx ? 22 : 6,
                    borderRadius: 6,
                    backgroundColor: i === heroIdx ? theme.text : theme.border,
                  }}
                />
              ))}
            </View>
          </View>
        ) : null}

        {/* Empty Provider Prompt */}
        {!activeProvider ? (
          <GlassSurface radius={26} style={{padding: 20, marginTop: 22, alignItems: 'center', gap: 10}}>
            <Sparkles size={26} color={theme.amberEnd} />
            <Text style={{color: theme.text, fontSize: 18, fontWeight: '800', textAlign: 'center'}}>
              Connect a Provider Source
            </Text>
            <Text style={{color: theme.muted, fontSize: 13.5, textAlign: 'center'}}>
              Add your provider repository URL in Provider Manager to unlock your catalogs and streaming links.
            </Text>
            <AmberButton label="Open Provider Manager" height={46} onPress={onOpenProviders} />
          </GlassSurface>
        ) : null}

        {/* Continue Watching */}
        {latestResume ? (
          <View style={{marginTop: 26}}>
            <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', marginBottom: 12}}>
              Continue watching
            </Text>
            <Pressable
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
                    backgroundColor: theme.amberEnd,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Play size={18} color={theme.amberInk} fill={theme.amberInk} />
                </View>
              </GlassSurface>
            </Pressable>
          </View>
        ) : null}

        {/* Provider Catalog Rails */}
        {loadingRows && filteredCatalogs.length === 0 ? (
          <View style={{paddingVertical: 32, alignItems: 'center'}}>
            <ActivityIndicator size="small" color={theme.amberEnd} />
          </View>
        ) : (
          filteredCatalogs.map(cat => {
            const posts = rows[cat.filter] || [];
            if (posts.length === 0) return null;
            return (
              <View key={cat.filter} style={{marginTop: 26}}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: 12,
                  }}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '700'}}>
                    {cat.title}
                  </Text>
                  <Pressable
                    onPress={() =>
                      onOpenGrid({
                        title: cat.title,
                        filter: cat.filter,
                        provider: activeProvider?.value || '',
                        posts,
                      })
                    }>
                    <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
                      See all
                    </Text>
                  </Pressable>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 13}}>
                  {posts.map((p, idx) => (
                    <PosterCard
                      key={`${p.link}_${idx}`}
                      title={p.title}
                      image={p.image}
                      rating={p.rating}
                      subtitle={p.year || p.tag}
                      watched={isWatched(p.link)}
                      onPress={() =>
                        onOpenTitle({
                          link: p.link,
                          provider: p.provider || activeProvider?.value || '',
                          poster: p.image,
                          title: p.title,
                        })
                      }
                    />
                  ))}
                </ScrollView>
              </View>
            );
          })
        )}

        {/* Trending Top 10 Outlined Rail */}
        {top10Movies.length > 0 ? (
          <View style={{marginTop: 28}}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                marginBottom: 12,
              }}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '700'}}>
                Trending Top 10
              </Text>
              <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                Tap to find sources
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{marginHorizontal: -18}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 10}}>
              {top10Movies.map((item, idx) => (
                <Pressable
                  key={item.id}
                  onPress={() => onSearchTitle(item.title)}
                  style={{flexDirection: 'row', alignItems: 'flex-end', width: 146}}>
                  <Text
                    style={{
                      fontSize: 84,
                      fontWeight: '800',
                      lineHeight: 74,
                      color: theme.mode === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(22,22,28,0.16)',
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
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Anime Trending Rail when Anime or All chip active */}
        {(chip === 'All' || chip === 'Anime') && animeTrending.length > 0 ? (
          <View style={{marginTop: 28}}>
            <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', marginBottom: 12}}>
              Trending Anime
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{marginHorizontal: -18}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 13}}>
              {animeTrending.map(a => (
                <PosterCard
                  key={a.id}
                  title={a.title}
                  image={a.poster}
                  rating={a.rating}
                  subtitle={a.year}
                  onPress={() => onSearchTitle(a.title)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Pinned Custom Collections */}
        {pinnedCollections.map(col => {
          const items = saved.filter(s => col.itemLinks.includes(s.link));
          if (items.length === 0) return null;
          return (
            <View key={col.id} style={{marginTop: 28}}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '700', marginBottom: 12}}>
                {col.name}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{marginHorizontal: -18}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 13}}>
                {items.map(item => (
                  <PosterCard
                    key={item.link}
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
                ))}
              </ScrollView>
            </View>
          );
        })}

        <NonIntrusiveBanner />
      </ScrollView>

      {/* Release Calendar Modal */}
      <Modal
        visible={showCalendarModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCalendarModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 32,
              borderTopRightRadius: 32,
              padding: 20,
              maxHeight: '82%',
            }}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Calendar size={20} color={theme.amberEnd} />
                <Text style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>
                  Airing Today & Calendar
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
                  <Pressable
                    key={item.id}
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
                        <Text style={{color: theme.amberEnd, fontSize: 11.5, fontWeight: '700', marginTop: 4}}>
                          {item.network || 'TV'} · {item.airStamp || 'Today'}
                        </Text>
                      </View>
                    </GlassSurface>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
