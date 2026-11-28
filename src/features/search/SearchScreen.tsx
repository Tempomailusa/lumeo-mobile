import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ChevronRight, Clock, Search, X} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {
  fetchImdbSuggestions,
  fetchTrendingTop10,
  type PublicMetaItem,
} from '../../engine/metadata/publicMetadata';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {Post} from '../../engine/providers/types';
import {appStorage} from '../../engine/storage/mmkv';
import {NonIntrusiveBanner} from '../ads/adManager';

const SEARCH_HISTORY_KEY = 'lumeo.searchHistory.v1';

interface SearchScreenProps {
  initialQuery?: string;
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({
  initialQuery = '',
  onOpenTitle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const getVisibleProviders = useProviderStore(s => s.getVisibleProviders);

  const [query, setQuery] = useState(initialQuery);
  const [recent, setRecent] = useState<string[]>(
    () => appStorage.getJson<string[]>(SEARCH_HISTORY_KEY) || [],
  );
  const [trending, setTrending] = useState<PublicMetaItem[]>([]);
  const [suggestions, setSuggestions] = useState<PublicMetaItem[]>([]);
  const [results, setResults] = useState<Array<Post & {providerName: string}>>([]);
  const [searching, setSearching] = useState(false);
  const [sourceFilter, setSourceFilter] = useState('All');

  useEffect(() => {
    fetchTrendingTop10('movie').then(setTrending).catch(() => {});
  }, []);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      void runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchImdbSuggestions(clean).then(setSuggestions).catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const runSearch = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const updatedHistory = [
      clean,
      ...recent.filter(r => r.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 12);
    setRecent(updatedHistory);
    appStorage.setJson(SEARCH_HISTORY_KEY, updatedHistory);

    const providers = getVisibleProviders();
    if (providers.length === 0) return;

    setSearching(true);
    setResults([]);
    try {
      const merged: Array<Post & {providerName: string}> = [];
      await Promise.allSettled(
        providers.map(async p => {
          const hits = await providerManager.getSearchPosts({
            providerValue: p.value,
            searchQuery: clean,
            page: 1,
          });
          hits.forEach(h =>
            merged.push({
              ...h,
              provider: h.provider || p.value,
              providerName: p.display_name,
            }),
          );
        }),
      );
      setResults(merged);
    } finally {
      setSearching(false);
    }
  };

  const providerTabs = useMemo(() => {
    const names = Array.from(new Set(results.map(r => r.providerName)));
    return ['All', ...names];
  }, [results]);

  const filteredResults = useMemo(
    () =>
      sourceFilter === 'All'
        ? results
        : results.filter(r => r.providerName === sourceFilter),
    [results, sourceFilter],
  );

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 130,
        }}>
        <Text
          style={{
            color: theme.text,
            fontSize: 34,
            fontWeight: '800',
            letterSpacing: -0.9,
            marginBottom: 16,
          }}>
          Search
        </Text>

        {/* Glass Search Pill */}
        <GlassSurface
          radius={26}
          style={{
            height: 52,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}>
          <Search size={20} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void runSearch(query)}
            placeholder="Search every source"
            placeholderTextColor={theme.muted}
            returnKeyType="search"
            style={{
              flex: 1,
              color: theme.text,
              fontSize: 16,
              fontWeight: '600',
            }}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => {
                setQuery('');
                setResults([]);
                setSuggestions([]);
              }}>
              <X size={18} color={theme.muted} />
            </Pressable>
          ) : null}
        </GlassSurface>

        {/* Autocomplete Suggestions while typing */}
        {query.trim().length >= 2 && suggestions.length > 0 && results.length === 0 ? (
          <View style={{marginTop: 14, gap: 6}}>
            {suggestions.slice(0, 5).map(s => (
              <Pressable
                key={s.id}
                onPress={() => {
                  setQuery(s.title);
                  void runSearch(s.title);
                }}>
                <GlassSurface
                  radius={18}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 10,
                    gap: 12,
                  }}>
                  {s.poster ? (
                    <Image
                      source={{uri: s.poster}}
                      style={{width: 36, height: 50, borderRadius: 8}}
                    />
                  ) : null}
                  <View style={{flex: 1}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                      {s.title}
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                      {s.year || ''} {s.description ? `· ${s.description}` : ''}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={theme.muted} />
                </GlassSurface>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Searching Indicator */}
        {searching ? (
          <View style={{paddingVertical: 30, alignItems: 'center', gap: 8}}>
            <ActivityIndicator size="large" color={theme.amberEnd} />
            <Text style={{color: theme.muted, fontSize: 13}}>
              Searching all installed sources...
            </Text>
          </View>
        ) : null}

        {/* Results */}
        {results.length > 0 ? (
          <View style={{marginTop: 18}}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{marginHorizontal: -18, marginBottom: 14}}
              contentContainerStyle={{paddingHorizontal: 18, gap: 8}}>
              {providerTabs.map(tab => (
                <GlassChip
                  key={tab}
                  label={tab}
                  active={sourceFilter === tab}
                  onPress={() => setSourceFilter(tab)}
                />
              ))}
            </ScrollView>

            <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 12}}>
              {filteredResults.length} result{filteredResults.length === 1 ? '' : 's'}
            </Text>

            <View style={{gap: 10}}>
              {filteredResults.map((r, i) => (
                <Pressable
                  key={`${r.provider}_${r.link}_${i}`}
                  onPress={() =>
                    onOpenTitle({
                      link: r.link,
                      provider: r.provider || '',
                      poster: r.image,
                      title: r.title,
                    })
                  }>
                  <GlassSurface
                    radius={22}
                    style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 14}}>
                    <View
                      style={{
                        width: 54,
                        aspectRatio: 2 / 3,
                        borderRadius: 13,
                        overflow: 'hidden',
                        backgroundColor: theme.glassStrong,
                      }}>
                      {r.image ? (
                        <Image source={{uri: r.image}} style={{width: '100%', height: '100%'}} />
                      ) : null}
                    </View>
                    <View style={{flex: 1}}>
                      <Text numberOfLines={1} style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                        {r.title}
                      </Text>
                      <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                        {r.year || r.tag || 'Available'}
                      </Text>
                      <View style={{flexDirection: 'row', gap: 6, marginTop: 7}}>
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 8,
                            backgroundColor: theme.glassStrong,
                          }}>
                          <Text style={{color: theme.text, fontSize: 11, fontWeight: '700'}}>
                            {r.providerName}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <ChevronRight size={18} color={theme.muted} />
                  </GlassSurface>
                </Pressable>
              ))}
            </View>
          </View>
        ) : !searching && query.trim() === '' ? (
          <>
            {recent.length > 0 ? (
              <View style={{marginTop: 22}}>
                <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 10}}>
                  Recent
                </Text>
                <View style={{gap: 8}}>
                  {recent.slice(0, 5).map(r => (
                    <Pressable
                      key={r}
                      onPress={() => {
                        setQuery(r);
                        void runSearch(r);
                      }}>
                      <GlassSurface
                        radius={20}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 16,
                          paddingVertical: 14,
                          gap: 12,
                        }}>
                        <Clock size={18} color={theme.muted} />
                        <Text style={{color: theme.text, fontSize: 15, fontWeight: '600', flex: 1}}>
                          {r}
                        </Text>
                        <ChevronRight size={18} color={theme.muted} />
                      </GlassSurface>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {trending.length > 0 ? (
              <View style={{marginTop: 24}}>
                <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 12}}>
                  Trending now
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 10}}>
                  {trending.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setQuery(item.title);
                        void runSearch(item.title);
                      }}
                      style={{flexDirection: 'row', alignItems: 'flex-end', width: 144}}>
                      <Text
                        style={{
                          fontSize: 80,
                          fontWeight: '800',
                          lineHeight: 70,
                          color: theme.mode === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(22,22,28,0.16)',
                          marginRight: -16,
                        }}>
                        {idx + 1}
                      </Text>
                      <PosterCard
                        width={92}
                        title={item.title}
                        image={item.poster}
                        rating={item.rating}
                        onPress={() => {
                          setQuery(item.title);
                          void runSearch(item.title);
                        }}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </>
        ) : null}

        <NonIntrusiveBanner />
      </ScrollView>
    </AmbientCanvas>
  );
};
