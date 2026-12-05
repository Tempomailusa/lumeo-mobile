import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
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

  const filteredChannels = useMemo(() => {
    const q = query.trim().toLowerCase();
    const catLower = category.toLowerCase();
    return channels.filter(ch => {
      if (onlyFavorites && !favorites.includes(ch.id)) return false;
      if (catLower !== 'all' && !ch.category.toLowerCase().includes(catLower)) return false;
      if (q && !`${ch.name} ${ch.category} ${ch.sourceName || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [channels, category, query, onlyFavorites, favorites]);

  const activeCountryMeta = useMemo(
    () =>
      countries.find(c => c.code.toLowerCase() === country.toLowerCase()) || {
        code: country,
        name: country === 'all' ? 'Global Featured' : country.toUpperCase(),
        flag: '',
      },
    [countries, country],
  );

  const handlePlayChannel = useCallback(
    (ch: LiveChannel) => {
      const allEps: EpisodeLink[] = filteredChannels.slice(0, 60).map(item => ({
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
    [filteredChannels, onWatchChannel],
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
          <FlatList
            key={`cols-${numColumns}`}
            data={filteredChannels}
            numColumns={numColumns}
            keyExtractor={(item, idx) => `${item.id}_${idx}`}
            contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 110, gap: 10}}
            columnWrapperStyle={{gap: 10}}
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
              const isFav = favorites.includes(item.id);
              return (
                <AnimatedPressable
                  scaleTo={0.97}
                  onPress={() => handlePlayChannel(item)}
                  style={{flex: 1}}>
                  <GlassSurface
                    radius={20}
                    style={{
                      padding: 12,
                      minHeight: 138,
                      justifyContent: 'space-between',
                    }}>
                    <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'}}>
                      <View
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 14,
                          backgroundColor: theme.glassStrong,
                          borderWidth: 1,
                          borderColor: theme.border,
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                        }}>
                        {item.logo ? (
                          <Image
                            source={{uri: item.logo}}
                            resizeMode="contain"
                            style={{width: 40, height: 40}}
                          />
                        ) : (
                          <Tv size={22} color={theme.amberEnd} />
                        )}
                      </View>
                      <Pressable
                        hitSlop={10}
                        onPress={() => toggleFavorite(item.id)}
                        style={{padding: 4}}>
                        <Heart
                          size={16}
                          color={isFav ? '#EF4444' : theme.muted}
                          fill={isFav ? '#EF4444' : 'transparent'}
                        />
                      </Pressable>
                    </View>

                    <View style={{marginTop: 10}}>
                      <Text
                        numberOfLines={1}
                        style={{color: theme.text, fontSize: 14, fontWeight: '800', letterSpacing: -0.2}}>
                        {item.name}
                      </Text>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginTop: 5,
                        }}>
                        <Text numberOfLines={1} style={{color: theme.muted, fontSize: 11.5, flex: 1}}>
                          {item.category}
                          {item.quality ? ` · ${item.quality}` : ''}
                        </Text>
                        <View
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 12,
                            backgroundColor: theme.amberEnd,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Play size={11} color={theme.amberInk} fill={theme.amberInk} />
                        </View>
                      </View>
                    </View>
                  </GlassSurface>
                </AnimatedPressable>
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
