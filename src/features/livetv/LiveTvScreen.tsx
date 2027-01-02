import React, {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import {FlashList} from '@shopify/flash-list';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Globe,
  Heart,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Tv,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  channelToStream,
  fetchLiveChannels,
  getLiveTvCategories,
  getLiveTvCountries,
  type LiveChannel,
  type LiveTvCategory,
  type LiveTvCountry,
} from '../../engine/livetv/liveTvService';
import type {EpisodeLink, Stream} from '../../engine/providers/types';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {isTV} from '../../engine/utils/isTv';
import {ADS_ENABLED, SectionAdCard, useIsAdFree} from '../ads/adManager';

interface LiveTvScreenProps {
  onBack?: () => void;
  onOpenSettings: () => void;
  onWatchChannel: (params: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    episodeTitle?: string;
    poster?: string;
    type: string;
    isLive: boolean;
    directStream: Stream;
    allEpisodes: EpisodeLink[];
  }) => void;
}

interface LiveChannelTileProps {
  item: LiveChannel;
  isFav: boolean;
  cardBg: string;
  tileLogoBg: string;
  borderColor: string;
  topHighlight: string;
  textColor: string;
  mutedColor: string;
  amberEnd: string;
  amberInk: string;
  onPress: (ch: LiveChannel) => void;
  onToggleFavorite: (id: string) => void;
}

const tileStyles = StyleSheet.create({
  cellWrap: {
    flex: 1,
    padding: 5,
  },
  card: {
    padding: 12,
    minHeight: 136,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: {
    width: 40,
    height: 40,
  },
  favBtn: {
    padding: 4,
  },
  bottomWrap: {
    marginTop: 10,
  },
  titleText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
  },
  metaText: {
    fontSize: 11.5,
    flex: 1,
  },
  playPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const LiveChannelTile = memo<LiveChannelTileProps>(
  ({
    item,
    isFav,
    cardBg,
    tileLogoBg,
    borderColor,
    topHighlight,
    textColor,
    mutedColor,
    amberEnd,
    amberInk,
    onPress,
    onToggleFavorite,
  }) => (
    <View style={tileStyles.cellWrap}>
      <Pressable
        android_ripple={{color: 'rgba(255,255,255,0.12)'}}
        onPress={() => onPress(item)}
        style={[
          tileStyles.card,
          {
            backgroundColor: cardBg,
            borderColor,
            borderTopColor: topHighlight,
          },
        ]}>
        <View style={tileStyles.topRow}>
          <View style={[tileStyles.logoBox, {backgroundColor: tileLogoBg, borderColor}]}>
            {item.logo ? (
              <Image
                source={{uri: item.logo}}
                recyclingKey={item.logo}
                contentFit="contain"
                cachePolicy="memory-disk"
                transition={0}
                style={tileStyles.logoImg}
              />
            ) : (
              <Tv size={22} color={amberEnd} />
            )}
          </View>
          <Pressable
            hitSlop={10}
            onPress={() => onToggleFavorite(item.id)}
            style={tileStyles.favBtn}>
            <Heart
              size={16}
              color={isFav ? '#EF4444' : mutedColor}
              fill={isFav ? '#EF4444' : 'transparent'}
            />
          </Pressable>
        </View>

        <View style={tileStyles.bottomWrap}>
          <Text numberOfLines={1} style={[tileStyles.titleText, {color: textColor}]}>
            {item.name}
          </Text>
          <View style={tileStyles.metaRow}>
            <Text numberOfLines={1} style={[tileStyles.metaText, {color: mutedColor}]}>
              {item.category}
              {item.quality ? ` · ${item.quality}` : ''}
            </Text>
            <View style={[tileStyles.playPill, {backgroundColor: amberEnd}]}>
              <Play size={11} color={amberInk} fill={amberInk} />
            </View>
          </View>
        </View>
      </Pressable>
    </View>
  ),
);

export const LiveTvScreen: React.FC<LiveTvScreenProps> = ({
  onBack,
  onOpenSettings,
  onWatchChannel,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();

  const [country, setCountry] = useState(() => settingsStorage.getLiveTvCountry());
  const [category, setCategory] = useState(() => settingsStorage.getLiveTvCategory());
  const [channels, setChannels] = useState<LiveChannel[]>([]);
  const [categories, setCategories] = useState<LiveTvCategory[]>([]);
  const [countries, setCountries] = useState<LiveTvCountry[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => settingsStorage.getLiveTvFavorites());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');

  const numColumns = isTV ? 4 : width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const adFree = useIsAdFree();
  const adsActive = ADS_ENABLED && !adFree;

  const loadData = useCallback(
    async (force = false) => {
      if (!force) setLoading(true);
      setError(null);
      try {
        const [cats, cnts, list] = await Promise.all([
          getLiveTvCategories(),
          getLiveTvCountries(),
          fetchLiveChannels({country, category: 'all', forceRefresh: force}),
        ]);
        setCategories(cats);
        setCountries(cnts);
        setChannels(list);
      } catch (e: any) {
        setError(e?.message || 'Unable to load Live TV channels right now.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [country],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      settingsStorage.setLiveTvFavorites(next);
      return next;
    });
  }, []);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const filteredChannels = useMemo(() => {
    const q = query.trim().toLowerCase();
    const catLower = category.toLowerCase();
    return channels.filter(ch => {
      if (onlyFavorites && !favoriteSet.has(ch.id)) return false;
      if (catLower !== 'all' && !ch.category.toLowerCase().includes(catLower)) return false;
      if (q && !`${ch.name} ${ch.category} ${ch.sourceName || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [channels, category, query, onlyFavorites, favoriteSet]);

  const activeCountryMeta = useMemo(
    () =>
      countries.find(c => c.code.toLowerCase() === country.toLowerCase()) || {
        code: country,
        name: country === 'all' ? 'Global Featured' : country.toUpperCase(),
        flag: '',
      },
    [countries, country],
  );

  const filteredChannelsRef = useRef(filteredChannels);
  filteredChannelsRef.current = filteredChannels;

  const liveEntries = useMemo<
    Array<{kind: 'channel'; key: string; channel: LiveChannel} | {kind: 'ad'; key: string}>
  >(() => {
    const out: Array<
      {kind: 'channel'; key: string; channel: LiveChannel} | {kind: 'ad'; key: string}
    > = [];
    filteredChannels.forEach((ch, idx) => {
      out.push({kind: 'channel', key: ch.id, channel: ch});
      if (adsActive && (idx + 1) % 8 === 0 && idx < filteredChannels.length - 1) {
        out.push({kind: 'ad', key: `ltv_ad_${idx}`});
      }
    });
    return out;
  }, [filteredChannels, adsActive]);

  const handlePlayChannel = useCallback(
    (ch: LiveChannel) => {
      const allEps: EpisodeLink[] = filteredChannelsRef.current.slice(0, 60).map(item => ({
        id: item.id,
        title: item.name,
        link: item.url,
        image: item.logo,
      }));
      onWatchChannel({
        infoLink: `livetv://${ch.id}`,
        episodeLink: ch.url,
        provider: 'livetv',
        title: ch.name,
        episodeTitle: `${ch.category} · LIVE`,
        poster: ch.logo,
        type: 'movie',
        isLive: true,
        directStream: channelToStream(ch),
        allEpisodes: allEps,
      });
    },
    [onWatchChannel],
  );

  const visibleCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(c => `${c.name} ${c.code}`.toLowerCase().includes(q));
  }, [countries, countryQuery]);

  return (
    <AmbientCanvas>
      <View style={{flex: 1, paddingTop: Math.max(insets.top + 8, 16)}}>
        {/* Header */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 18,
            marginBottom: 12,
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1}}>
            {onBack ? (
              <AnimatedPressable
                onPress={onBack}
                scaleTo={0.92}
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: theme.glassStrong,
                  borderWidth: 1,
                  borderColor: theme.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ArrowLeft size={18} color={theme.text} />
              </AnimatedPressable>
            ) : null}
            <View style={{flex: 1}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4}}>
                  Live TV
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 99,
                    backgroundColor: 'rgba(239, 68, 68, 0.16)',
                    borderWidth: 1,
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                  }}>
                  <Radio size={11} color="#EF4444" />
                  <Text style={{color: '#EF4444', fontSize: 10.5, fontWeight: '800'}}>
                    {filteredChannels.length} LIVE
                  </Text>
                </View>
              </View>
              <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                Powered by iptv-org · {activeCountryMeta.name}
              </Text>
            </View>
          </View>

          <GlassSurface radius={22} style={{flexDirection: 'row', gap: 4, padding: 4}}>
            <AnimatedPressable
              onPress={() => setShowCountryPicker(true)}
              scaleTo={0.93}
              style={{
                height: 36,
                paddingHorizontal: 10,
                borderRadius: 18,
                backgroundColor: theme.glassStrong,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}>
              <Globe size={15} color={theme.amberEnd} />
              <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>
                {country.toUpperCase()}
              </Text>
            </AnimatedPressable>
            <AnimatedPressable
              onPress={() => {
                setRefreshing(true);
                void loadData(true);
                showToast('Refreshing Live TV channels...');
              }}
              scaleTo={0.92}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <RefreshCw size={15} color={theme.text} />
            </AnimatedPressable>
            <AnimatedPressable
              onPress={onOpenSettings}
              scaleTo={0.92}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Settings size={15} color={theme.text} />
            </AnimatedPressable>
          </GlassSurface>
        </View>

        {/* Search Input */}
        <View style={{paddingHorizontal: 18, marginBottom: 10}}>
          <GlassSurface
            radius={18}
            style={{
              height: 44,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 12,
              gap: 8,
            }}>
            <Search size={16} color={theme.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search live channels, news, sports..."
              placeholderTextColor={theme.muted}
              style={{flex: 1, color: theme.text, fontSize: 15, paddingVertical: 0}}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')}>
                <X size={16} color={theme.muted} />
              </Pressable>
            ) : null}
          </GlassSurface>
        </View>

        {/* Category + Favorites Bar */}
        <View style={{marginBottom: 10}}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{paddingHorizontal: 18, gap: 8}}>
            <GlassChip
              label={`Favorites (${favorites.length})`}
              active={onlyFavorites}
              onPress={() => setOnlyFavorites(v => !v)}
            />
            {(categories.length > 0 ? categories : [{id: 'all', name: 'All Channels'}]).map(c => (
              <GlassChip
                key={c.id}
                label={c.name}
                active={!onlyFavorites && category.toLowerCase() === c.id.toLowerCase()}
                onPress={() => {
                  setOnlyFavorites(false);
                  setCategory(c.id);
                  settingsStorage.setLiveTvCategory(c.id);
                }}
              />
            ))}
          </ScrollView>
        </View>

        {/* Channels Grid */}
        {loading ? (
          <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10}}>
            <ActivityIndicator size="large" color={theme.amberEnd} />
            <Text style={{color: theme.muted, fontSize: 13.5}}>
              Loading Live TV channels...
            </Text>
          </View>
        ) : error ? (
          <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12}}>
            <Tv size={36} color={theme.muted} />
            <Text style={{color: theme.text, fontSize: 16, fontWeight: '700', textAlign: 'center'}}>
              Could not load Live TV
            </Text>
            <Text style={{color: theme.muted, fontSize: 13, textAlign: 'center'}}>{error}</Text>
            <AnimatedPressable
              onPress={() => void loadData(true)}
              style={{
                paddingHorizontal: 18,
                paddingVertical: 10,
                borderRadius: 14,
                backgroundColor: theme.amberEnd,
              }}>
              <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 13.5}}>Retry</Text>
            </AnimatedPressable>
          </View>
        ) : (
          <FlashList
            key={`cols-${numColumns}`}
            data={liveEntries}
            numColumns={numColumns}
            keyExtractor={item => item.key}
            getItemType={item => item.kind}
            overrideItemLayout={(layout, item) => {
              if (item.kind === 'ad') layout.span = numColumns;
            }}
            drawDistance={760}
            maxItemsInRecyclePool={18}
            overScrollMode="never"
            removeClippedSubviews
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{paddingHorizontal: 9, paddingBottom: 110}}
            extraData={`${favorites.length}_${adsActive ? 1 : 0}`}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void loadData(true);
                }}
                tintColor={theme.amberEnd}
              />
            }
            ListFooterComponent={
              <View style={{paddingHorizontal: 9}}>
                <SectionAdCard variant="card" />
              </View>
            }
            ListEmptyComponent={
              <View style={{alignItems: 'center', paddingVertical: 56, gap: 10}}>
                <SlidersHorizontal size={28} color={theme.muted} />
                <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                  No channels match your filters
                </Text>
                <Text style={{color: theme.muted, fontSize: 12.5}}>
                  Try another country, category, or add a custom M3U playlist in Live TV Settings.
                </Text>
              </View>
            }
            renderItem={({item}) => {
              if (item.kind === 'ad') {
                return (
                  <View style={{width: '100%', paddingHorizontal: 9}}>
                    <SectionAdCard variant="card" />
                  </View>
                );
              }
              return (
                <LiveChannelTile
                  item={item.channel}
                  isFav={favoriteSet.has(item.channel.id)}
                  cardBg={theme.glass}
                  tileLogoBg={theme.glassStrong}
                  borderColor={theme.border}
                  topHighlight={theme.topHighlight}
                  textColor={theme.text}
                  mutedColor={theme.muted}
                  amberEnd={theme.amberEnd}
                  amberInk={theme.amberInk}
                  onPress={handlePlayChannel}
                  onToggleFavorite={toggleFavorite}
                />
              );
            }}
          />
        )}
      </View>

      {/* Country / Region Picker Modal */}
      <Modal
        visible={showCountryPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCountryPicker(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
          <GlassSurface strong radius={24} style={{backgroundColor: theme.sheet, maxHeight: '78%', padding: 16}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
              <Text style={{color: theme.text, fontSize: 18, fontWeight: '800'}}>Select Region</Text>
              <Pressable onPress={() => setShowCountryPicker(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <TextInput
              value={countryQuery}
              onChangeText={setCountryQuery}
              placeholder="Search country..."
              placeholderTextColor={theme.muted}
              style={{
                height: 44,
                borderRadius: 14,
                paddingHorizontal: 12,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                color: theme.text,
                fontSize: 15,
                marginBottom: 10,
              }}
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {visibleCountries.map(c => {
                const active = c.code.toLowerCase() === country.toLowerCase();
                return (
                  <Pressable
                    key={c.code}
                    onPress={() => {
                      setCountry(c.code.toLowerCase());
                      settingsStorage.setLiveTvCountry(c.code.toLowerCase());
                      setShowCountryPicker(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 11,
                      paddingHorizontal: 10,
                      borderRadius: 12,
                      backgroundColor: active ? 'rgba(245, 158, 11, 0.14)' : 'transparent',
                    }}>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: active ? '800' : '600'}}>
                      {c.flag ? `${c.flag}  ` : ''}
                      {c.name}
                    </Text>
                    <Text style={{color: active ? theme.amberEnd : theme.muted, fontSize: 12, fontWeight: '700'}}>
                      {c.code.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </GlassSurface>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
