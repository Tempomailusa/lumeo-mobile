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
import {ChevronRight, Clock, Layers, Search, X} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {appAnalytics} from '../../engine/analytics/appAnalytics';
import {useAutoTranslatedMap, useT} from '../../engine/i18n/i18nStore';
import {
  fetchImdbSuggestions,
  fetchTrendingTop10,
  type PublicMetaItem,
} from '../../engine/metadata/publicMetadata';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {Post} from '../../engine/providers/types';
import {recordTasteSignal} from '../../engine/recommendations/smartPicker';
import {appStorage} from '../../engine/storage/mmkv';
import {NonIntrusiveBanner} from '../ads/adManager';

const SEARCH_HISTORY_KEY = 'lumeo.searchHistory.v1';

type SearchHit = Post & {providerName: string};

interface GroupedSearchItem {
  key: string;
  title: string;
  image: string;
  year?: string;
  tag?: string;
  sources: SearchHit[];
}

const normalizeGroupKey = (title: string, year?: string) => {
  const cleanTitle = title
    .toLowerCase()
    .replace(/\(\d{4}\)/g, '')
    .replace(/[^a-z0-9]/g, '');
  const cleanYear = year ? String(year).slice(0, 4) : '';
  return `${cleanTitle}_${cleanYear}`;
};

interface SearchScreenProps {
  initialQuery?: string;
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
}

export const SearchScreen: React.FC<SearchScreenProps> = ({
  initialQuery = '',
  onOpenTitle,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();
  const getVisibleProviders = useProviderStore(s => s.getVisibleProviders);

  const [query, setQuery] = useState(initialQuery);
  const [recent, setRecent] = useState<string[]>(
    () => appStorage.getJson<string[]>(SEARCH_HISTORY_KEY) || [],
  );
  const [trending, setTrending] = useState<PublicMetaItem[]>([]);
  const [suggestions, setSuggestions] = useState<PublicMetaItem[]>([]);
  const [results, setResults] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [sourceFilter, setSourceFilter] = useState('All');
  const [sourceSheetItem, setSourceSheetItem] = useState<GroupedSearchItem | null>(null);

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
      const merged: SearchHit[] = [];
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
      recordTasteSignal({signal: 'search', title: clean});
      appAnalytics.track('search_query', {
        query: clean,
        result_count: merged.length,
        provider_count: providers.length,
      });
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

  // Cross-provider unified grouping: merge matching titles into single multi-source cards
  const groupedResults = useMemo<GroupedSearchItem[]>(() => {
    if (sourceFilter !== 'All') {
      return filteredResults.map((r, i) => ({
        key: `${r.provider}_${r.link}_${i}`,
        title: r.title,
        image: r.image,
        year: r.year,
        tag: r.tag,
        sources: [r],
      }));
    }
    const map = new Map<string, GroupedSearchItem>();
    filteredResults.forEach((r, idx) => {
      const gk = normalizeGroupKey(r.title, r.year) || `raw_${idx}`;
      const existing = map.get(gk);
      if (existing) {
        if (!existing.sources.some(s => s.provider === r.provider && s.link === r.link)) {
          existing.sources.push(r);
        }
        if (!existing.image && r.image) existing.image = r.image;
      } else {
        map.set(gk, {
          key: gk,
          title: r.title,
          image: r.image,
          year: r.year,
          tag: r.tag,
          sources: [r],
        });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.sources.length - a.sources.length,
    );
  }, [filteredResults, sourceFilter]);

  const trTitleMap = useAutoTranslatedMap(
    useMemo(
      () => [
        ...groupedResults.slice(0, 30).map(g => g.title),
        ...trending.slice(0, 12).map(m => m.title),
      ],
      [groupedResults, trending],
    ),
    'title',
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
          {t('navSearch')}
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
            placeholder={t('searchPlaceholder')}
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
            <ActivityIndicator size="large" color={theme.text} />
            <Text style={{color: theme.muted, fontSize: 13}}>
              {t('searchingSources')}
            </Text>
          </View>
        ) : null}

        {/* Unified Grouped Results */}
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
                  label={tab === 'All' ? t('all') : tab}
                  active={sourceFilter === tab}
                  onPress={() => setSourceFilter(tab)}
                />
              ))}
            </ScrollView>

            <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 12}}>
              {groupedResults.length} title{groupedResults.length === 1 ? '' : 's'}
            </Text>

            <View style={{gap: 10}}>
              {groupedResults.map(g => (
                <Pressable
                  key={g.key}
                  onPress={() => {
                    if (g.sources.length === 1) {
                      const first = g.sources[0];
                      onOpenTitle({
                        link: first.link,
                        provider: first.provider || '',
                        poster: first.image,
                        title: first.title,
                      });
                    } else {
                      setSourceSheetItem(g);
                    }
                  }}>
                  <GlassSurface
                    radius={22}
                    style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 14}}>
                    <View
                      style={{
                        width: 54,
                        height: 81,
                        borderRadius: 13,
                        overflow: 'hidden',
                        backgroundColor: theme.glassStrong,
                      }}>
                      {g.image ? (
                        <Image source={{uri: g.image}} style={{width: '100%', height: '100%'}} />
                      ) : null}
                    </View>
                    <View style={{flex: 1}}>
                      <Text numberOfLines={1} style={{color: theme.text, fontSize: 15.5, fontWeight: '700'}}>
                        {trTitleMap[g.title] || g.title}
                      </Text>
                      <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                        {g.year || g.tag || 'Available'}
                        {g.sources.length > 1 ? ` · ${g.sources.length} ${t('sourcesAvailable')}` : ''}
                      </Text>
                      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7}}>
                        {g.sources.slice(0, 4).map((src, idx) => (
                          <View
                            key={`${src.provider}_${idx}`}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 8,
                              backgroundColor: idx === 0 && g.sources.length > 1 ? theme.accentSoft : theme.glassStrong,
                            }}>
                            <Text style={{color: theme.text, fontSize: 11, fontWeight: '700'}}>
                              {src.providerName}
                            </Text>
                          </View>
                        ))}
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
                  {t('recent')}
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
                  {t('trendingNow')}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{marginHorizontal: -18}}
                  contentContainerStyle={{paddingHorizontal: 18, gap: 10}}>
                  {trending.slice(0, 10).map((item, idx) => (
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
                        title={trTitleMap[item.title] || item.title}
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

      {/* Multi-Source Chooser Sheet for Unified Grouped Hits */}
      <GlassSheet
        visible={Boolean(sourceSheetItem)}
        onClose={() => setSourceSheetItem(null)}
        title={sourceSheetItem ? trTitleMap[sourceSheetItem.title] || sourceSheetItem.title : t('chooseProvider')}
        subtitle={`${sourceSheetItem?.sources.length || 0} ${t('sourcesAvailable')}`}>
        <ScrollView style={{maxHeight: 340}} showsVerticalScrollIndicator={false}>
          <View style={{gap: 10}}>
            {sourceSheetItem?.sources.map((src, idx) => (
              <Pressable
                key={`${src.provider}_${src.link}_${idx}`}
                onPress={() => {
                  setSourceSheetItem(null);
                  onOpenTitle({
                    link: src.link,
                    provider: src.provider || '',
                    poster: src.image,
                    title: src.title,
                  });
                }}>
                <GlassSurface radius={18} style={{flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12}}>
                  <View style={{width: 36, height: 36, borderRadius: 12, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Layers size={17} color={theme.text} />
                  </View>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 15, fontWeight: '800'}}>{src.providerName}</Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                      {src.title} {src.year ? `(${src.year})` : ''}
                    </Text>
                  </View>
                  <ChevronRight size={17} color={theme.muted} />
                </GlassSurface>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </GlassSheet>
    </AmbientCanvas>
  );
};
