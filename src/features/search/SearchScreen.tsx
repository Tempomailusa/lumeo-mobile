import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import {FlashList} from '@shopify/flash-list';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Layers,
  RefreshCw,
  Search,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {showToast} from '../../design-system/components/ToastHost';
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
import {sanitizeDisplayTitle} from '../../engine/providers/sourceMatcher';
import type {Post, ProviderExtension} from '../../engine/providers/types';
import {recordTasteSignal} from '../../engine/recommendations/smartPicker';
import {runProviderSearches} from '../../engine/search/runProviderSearches';
import {
  cleanReleaseNoise,
  extractBaseSearchTitle,
  scoreSearchResult,
} from '../../engine/search/searchRelevance';
import {appStorage} from '../../engine/storage/mmkv';
import {
  ADS_ENABLED,
  NativePosterAdCard,
  SectionAdCard,
  useIsAdFree,
} from '../ads/adManager';

const SEARCH_HISTORY_KEY = 'lumeo.searchHistory.v1';

type SearchHit = Post & {providerValue: string; providerName: string};

interface GroupedSearchItem {
  key: string;
  title: string;
  image: string;
  year?: string;
  tag?: string;
  sources: SearchHit[];
}

interface ProviderSearchState {
  value: string;
  name: string;
  isLoading: boolean;
  error?: string;
  posts: SearchHit[];
}

const normalizeGroupKey = (title: string, year?: string) => {
  const cleanTitle = cleanReleaseNoise(title).replace(/\s+/g, '');
  const fallback = title
    .toLowerCase()
    .replace(/\(\d{4}\)/g, '')
    .replace(/[^a-z0-9]/g, '');
  const cleanYear = year ? String(year).slice(0, 4) : '';
  return `${cleanTitle || fallback}_${cleanYear}`;
};

const SearchGroupRow: React.FC<{
  item: GroupedSearchItem;
  displayTitle: string;
  sourcesLabel: string;
  textColor: string;
  mutedColor: string;
  glassStrong: string;
  accentSoft: string;
  onPress: (item: GroupedSearchItem) => void;
  onOpenHit: (hit: SearchHit) => void;
}> = React.memo(
  ({
    item: g,
    displayTitle,
    sourcesLabel,
    textColor,
    mutedColor,
    glassStrong,
    accentSoft,
    onPress,
    onOpenHit,
  }) => (
    <Pressable onPress={() => onPress(g)} style={{marginBottom: 10}}>
      <GlassSurface
        radius={22}
        style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 14}}>
        <View
          style={{
            width: 54,
            height: 81,
            borderRadius: 13,
            overflow: 'hidden',
            backgroundColor: glassStrong,
          }}>
          {g.image ? (
            <Image
              source={{uri: g.image}}
              recyclingKey={g.image}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
              style={{width: '100%', height: '100%'}}
            />
          ) : null}
        </View>
        <View style={{flex: 1, minWidth: 0}}>
          <Text numberOfLines={1} style={{color: textColor, fontSize: 15.5, fontWeight: '700'}}>
            {sanitizeDisplayTitle(displayTitle) || displayTitle}
          </Text>
          <Text numberOfLines={1} style={{color: mutedColor, fontSize: 12.5, marginTop: 2}}>
            {g.year || g.tag || 'Available'}
            {g.sources.length > 1 ? ` · ${g.sources.length} ${sourcesLabel}` : ''}
          </Text>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7}}>
            {g.sources.slice(0, 4).map((src, idx) => (
              <Pressable
                key={`${src.providerValue}_${idx}`}
                onPress={e => {
                  e.stopPropagation();
                  onOpenHit(src);
                }}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: idx === 0 && g.sources.length > 1 ? accentSoft : glassStrong,
                }}>
                <Text style={{color: textColor, fontSize: 11, fontWeight: '700'}}>
                  {src.providerName}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <ChevronRight size={18} color={mutedColor} />
      </GlassSurface>
    </Pressable>
  ),
);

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
  const activeProviderValue = useProviderStore(s => s.activeValue);

  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(
    () => appStorage.getJson<string[]>(SEARCH_HISTORY_KEY) || [],
  );
  const [trending, setTrending] = useState<PublicMetaItem[]>([]);
  const [suggestions, setSuggestions] = useState<PublicMetaItem[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);

  const [providerStates, setProviderStates] = useState<ProviderSearchState[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'unified' | 'rows'>('unified');
  const [showEmptyProviders, setShowEmptyProviders] = useState(false);
  const [sourceSheetItem, setSourceSheetItem] = useState<GroupedSearchItem | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const suppressSuggestionsRef = useRef(false);
  const recentRef = useRef(recent);
  recentRef.current = recent;

  useEffect(() => {
    fetchTrendingTop10('movie').then(setTrending).catch(() => {});
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2 || suppressSuggestionsRef.current || (submittedQuery && clean === submittedQuery)) {
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }
    setSuggestLoading(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchImdbSuggestions(clean)
        .then(list => {
          if (!cancelled) setSuggestions(list);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        })
        .finally(() => {
          if (!cancelled) setSuggestLoading(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, submittedQuery]);

  const orderedProviders = useCallback((): ProviderExtension[] => {
    const visible = getVisibleProviders();
    return [
      ...visible.filter(p => p.value === activeProviderValue),
      ...visible.filter(p => p.value !== activeProviderValue),
    ];
  }, [getVisibleProviders, activeProviderValue]);

  const executeProviderBatch = useCallback(
    async (cleanQuery: string, providersToSearch: ProviderExtension[], signal: AbortSignal) => {
      let totalFound = 0;
      await runProviderSearches({
        providers: providersToSearch,
        concurrency: 2,
        timeoutMs: 24_000,
        signal,
        search: (p, providerSignal) =>
          providerManager.getSearchPosts({
            providerValue: p.value,
            searchQuery: cleanQuery,
            page: 1,
            signal: providerSignal,
          }),
        onSettled: (p, outcome) => {
          if (signal.aborted) return;
          if ('error' in outcome) {
            setProviderStates(prev =>
              prev.map(st =>
                st.value === p.value ? {...st, isLoading: false, error: outcome.error} : st,
              ),
            );
            return;
          }
          // Filter out broken-provider homepage/trending fallback garbage that has 0 token overlap
          const mapped: SearchHit[] = outcome.posts
            .filter(h => scoreSearchResult(h.title || '', cleanQuery) > 0)
            .sort(
              (a, b) =>
                scoreSearchResult(b.title || '', cleanQuery) -
                scoreSearchResult(a.title || '', cleanQuery),
            )
            .map(h => ({
              ...h,
              provider: h.provider || p.value,
              providerValue: h.provider || p.value,
              providerName: p.display_name,
            }));
          totalFound += mapped.length;
          setProviderStates(prev =>
            prev.map(st =>
              st.value === p.value
                ? {...st, isLoading: false, error: undefined, posts: mapped}
                : st,
            ),
          );
        },
      });
      if (!signal.aborted) {
        appAnalytics.track('search_query', {
          query: cleanQuery,
          result_count: totalFound,
          provider_count: providersToSearch.length,
        });
      }
    },
    [],
  );

  const runSearch = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      Keyboard.dismiss();
      suppressSuggestionsRef.current = true;
      setSuggestions([]);
      setQuery(clean);
      setSubmittedQuery(clean);
      setSourceFilter('All');
      setShowEmptyProviders(false);

      const updatedHistory = [
        clean,
        ...recentRef.current.filter(r => r.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 12);
      setRecent(updatedHistory);
      appStorage.setJson(SEARCH_HISTORY_KEY, updatedHistory);

      const providers = orderedProviders();
      if (providers.length === 0) {
        setProviderStates([]);
        showToast('No providers installed. Add one in Settings -> Providers.');
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setProviderStates(
        providers.map(p => ({
          value: p.value,
          name: p.display_name,
          isLoading: true,
          posts: [],
        })),
      );
      recordTasteSignal({signal: 'search', title: clean});
      await executeProviderBatch(clean, providers, controller.signal);
    },
    [orderedProviders, executeProviderBatch],
  );

  useEffect(() => {
    if (initialQuery) {
      void runSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleOpenHit = useCallback(
    (hit: {link?: string; provider?: string; providerValue?: string; image?: string; title?: string}) => {
      const targetProvider = hit.providerValue || hit.provider || '';
      const targetLink = hit.link || '';
      if (!targetLink || !targetProvider) {
        showToast('Source link unavailable for this result');
        return;
      }
      onOpenTitle({
        link: targetLink,
        provider: targetProvider,
        poster: hit.image,
        title: hit.title,
      });
    },
    [onOpenTitle],
  );

  const exitResultsMode = useCallback(() => {
    searchAbortRef.current?.abort();
    suppressSuggestionsRef.current = false;
    setSubmittedQuery('');
    setProviderStates([]);
    setSourceFilter('All');
  }, []);

  const retryFailedProviders = useCallback(() => {
    if (!submittedQuery) return;
    const failedValues = new Set(providerStates.filter(s => s.error).map(s => s.value));
    const providers = orderedProviders().filter(p => failedValues.has(p.value));
    if (providers.length === 0) return;
    const controller = new AbortController();
    searchAbortRef.current?.abort();
    searchAbortRef.current = controller;
    setProviderStates(prev =>
      prev.map(st =>
        failedValues.has(st.value) ? {...st, isLoading: true, error: undefined} : st,
      ),
    );
    void executeProviderBatch(submittedQuery, providers, controller.signal);
  }, [submittedQuery, providerStates, orderedProviders, executeProviderBatch]);

  const results = useMemo(() => {
    const out: SearchHit[] = [];
    for (const st of providerStates) {
      for (const p of st.posts) out.push(p);
    }
    return out;
  }, [providerStates]);

  const isSearchingAny = useMemo(
    () => providerStates.some(s => s.isLoading),
    [providerStates],
  );
  const failedStates = useMemo(
    () => providerStates.filter(s => !s.isLoading && Boolean(s.error)),
    [providerStates],
  );
  const emptyStates = useMemo(
    () => providerStates.filter(s => !s.isLoading && !s.error && s.posts.length === 0),
    [providerStates],
  );
  const loadedWithHits = useMemo(
    () => providerStates.filter(s => s.posts.length > 0),
    [providerStates],
  );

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

  const groupedResults = useMemo<GroupedSearchItem[]>(() => {
    const queryStr = submittedQuery || query;
    if (sourceFilter !== 'All') {
      return [...filteredResults]
        .sort((a, b) => scoreSearchResult(b.title, queryStr) - scoreSearchResult(a.title, queryStr))
        .map((r, i) => ({
          key: `${r.providerValue}_${r.link}_${i}`,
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
        if (!existing.sources.some(s => s.providerValue === r.providerValue && s.link === r.link)) {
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
    return Array.from(map.values()).sort((a, b) => {
      const relA =
        scoreSearchResult(a.title, queryStr) +
        Math.min(a.sources.length, 6) * 35 +
        (a.sources.some(s => s.providerValue === activeProviderValue) ? 25 : 0);
      const relB =
        scoreSearchResult(b.title, queryStr) +
        Math.min(b.sources.length, 6) * 35 +
        (b.sources.some(s => s.providerValue === activeProviderValue) ? 25 : 0);
      return relB - relA;
    });
  }, [filteredResults, sourceFilter, submittedQuery, query, activeProviderValue]);

  const baseTitleSuggestion = useMemo(
    () => (submittedQuery ? extractBaseSearchTitle(submittedQuery) : ''),
    [submittedQuery],
  );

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

  const adFree = useIsAdFree();
  const adsActive = ADS_ENABLED && !adFree;
  const inResultsView = Boolean(submittedQuery);
  type SearchFeedRow =
    | {kind: 'result'; key: string; item: GroupedSearchItem}
    | {kind: 'ad'; key: string};

  const unifiedFeedRows = useMemo<SearchFeedRow[]>(() => {
    if (!inResultsView || viewMode !== 'unified' || results.length === 0) return [];
    const out: SearchFeedRow[] = [];
    groupedResults.forEach((item, idx) => {
      out.push({kind: 'result', key: item.key, item});
      if (adsActive && (idx + 1) % 6 === 0 && idx < groupedResults.length - 1) {
        out.push({kind: 'ad', key: `search_ad_${idx}`});
      }
    });
    return out;
  }, [inResultsView, viewMode, results.length, groupedResults, adsActive]);

  const handleOpenSourceChooser = useCallback(
    (item: GroupedSearchItem) => {
      if (item.sources.length === 1) {
        handleOpenHit(item.sources[0]);
      } else {
        setSourceSheetItem(item);
      }
    },
    [handleOpenHit],
  );

  const searchListHeader = (
    <>
      {/* Autocomplete Suggestions while typing */}
      {!inResultsView && query.trim().length >= 2 ? (
        <View style={{marginTop: 14, gap: 6}}>
          {suggestLoading && suggestions.length === 0 ? (
            <View style={{paddingVertical: 14, alignItems: 'center'}}>
              <ActivityIndicator size="small" color={theme.muted} />
            </View>
          ) : null}
          {suggestions.slice(0, 6).map(s => (
            <Pressable
              key={s.id}
              onPress={() => void runSearch(s.title)}>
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
                    recyclingKey={s.poster}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    transition={0}
                    style={{width: 38, height: 54, borderRadius: 9, backgroundColor: theme.glassStrong}}
                  />
                ) : (
                  <View
                    style={{
                      width: 38,
                      height: 54,
                      borderRadius: 9,
                      backgroundColor: theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Search size={15} color={theme.muted} />
                  </View>
                )}
                <View style={{flex: 1, minWidth: 0}}>
                  <Text numberOfLines={1} style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                    {s.title}
                  </Text>
                  <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                    {[s.year, s.type === 'series' ? 'TV Series' : s.type === 'movie' ? 'Movie' : '', s.description]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.amberEnd} />
              </GlassSurface>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Active Search Results Header + Chips (Unified rows are virtualized directly in FlashList below) */}
      {inResultsView ? (
        <View style={{marginTop: 14}}>
          {isSearchingAny ? (
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12}}>
              <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '600'}}>
                Searching {providerStates.filter(p => p.isLoading).map(p => p.name).slice(0, 3).join(', ')}
                {providerStates.filter(p => p.isLoading).length > 3 ? '...' : ''}
              </Text>
            </View>
          ) : null}

          {baseTitleSuggestion ? (
            <Pressable
              onPress={() => void runSearch(baseTitleSuggestion)}
              style={{alignSelf: 'flex-start', marginBottom: 12}}>
              <GlassSurface
                radius={14}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderColor: theme.amberEnd,
                }}>
                <Search size={13} color={theme.amberEnd} />
                <Text style={{color: theme.text, fontSize: 12.5, fontWeight: '700'}}>
                  Search base title: “{baseTitleSuggestion}”
                </Text>
              </GlassSurface>
            </Pressable>
          ) : null}

          {results.length > 0 ? (
            <>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10}}>
                <Text style={{color: theme.text, fontSize: 16.5, fontWeight: '800'}}>
                  {groupedResults.length} {groupedResults.length === 1 ? 'title' : 'titles'}
                  {isSearchingAny ? ' (updating...)' : ''}
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: theme.glass,
                    borderRadius: 16,
                    padding: 3,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}>
                  {(['unified', 'rows'] as const).map(mode => {
                    const active = viewMode === mode;
                    return (
                      <Pressable
                        key={mode}
                        onPress={() => setViewMode(mode)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 13,
                          backgroundColor: active ? theme.navActiveBg : 'transparent',
                        }}>
                        <Text
                          style={{
                            color: active ? theme.navActiveText : theme.muted,
                            fontSize: 11.5,
                            fontWeight: '700',
                          }}>
                          {mode === 'unified' ? 'All Sources' : 'By Source'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {viewMode === 'unified' ? (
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
              ) : (
                <View style={{gap: 20, marginTop: 6}}>
                  {loadedWithHits.map(st => (
                    <View key={st.value}>
                      <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10}}>
                        <Text style={{color: theme.text, fontSize: 16, fontWeight: '800'}}>
                          {st.name}
                        </Text>
                        <Text style={{color: theme.muted, fontSize: 12, fontWeight: '600'}}>
                          {st.posts.length} results
                        </Text>
                      </View>
                      <FlatList
                        key={`search_rail_${st.value}`}
                        horizontal
                        data={
                          adsActive && st.posts.length >= 4
                            ? st.posts.flatMap((p, idx) =>
                                (idx + 1) % 4 === 0 && idx < 8 && idx < st.posts.length - 1
                                  ? [p, {__adKey: `sr_ad_${st.value}_${idx}`} as any]
                                  : [p],
                              )
                            : st.posts
                        }
                        keyExtractor={(post, idx) =>
                          '__adKey' in post ? (post as any).__adKey : `${st.value}_${post.link}_${idx}`
                        }
                        getItemLayout={(_, index) => ({length: 122, offset: 122 * index, index})}
                        removeClippedSubviews={false}
                        initialNumToRender={6}
                        maxToRenderPerBatch={6}
                        windowSize={5}
                        showsHorizontalScrollIndicator={false}
                        style={{marginHorizontal: -18}}
                        contentContainerStyle={{paddingHorizontal: 18, gap: 10}}
                        renderItem={({item: post}) => {
                          if ('__adKey' in post) return <NativePosterAdCard width={112} />;
                          return (
                            <PosterCard
                              width={112}
                              title={trTitleMap[post.title] || post.title}
                              image={post.image}
                              subtitle={post.year || post.tag}
                              rating={post.rating}
                              onPress={() => handleOpenHit(post)}
                            />
                          );
                        }}
                      />
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : !isSearchingAny ? (
            <GlassSurface radius={22} style={{padding: 20, alignItems: 'center', gap: 8, marginTop: 10}}>
              <AlertCircle size={26} color={theme.muted} />
              <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '800'}}>
                No results found for “{submittedQuery}”
              </Text>
              <Text style={{color: theme.muted, fontSize: 12.5, textAlign: 'center'}}>
                Try another spelling, a shorter title, or retry any failed sources below.
              </Text>
            </GlassSurface>
          ) : (
            <View style={{paddingVertical: 32, alignItems: 'center', gap: 10}}>
              <ActivityIndicator size="large" color={theme.amberEnd} />
              <Text style={{color: theme.muted, fontSize: 13}}>{t('searchingSources')}</Text>
            </View>
          )}
        </View>
      ) : query.trim() === '' ? (
        <>
          {recent.length > 0 ? (
            <View style={{marginTop: 22}}>
              <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 10}}>
                {t('recent')}
              </Text>
              <View style={{gap: 8}}>
                {recent.slice(0, 5).map(r => (
                  <Pressable key={r} onPress={() => void runSearch(r)}>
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
                    onPress={() => void runSearch(item.title)}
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
                      onPress={() => void runSearch(item.title)}
                    />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );

  const searchListFooter = (
    <>
      {inResultsView && failedStates.length > 0 ? (
        <GlassSurface radius={18} style={{marginTop: 18, padding: 14, gap: 10}}>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
            <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '700'}}>
              {failedStates.length} source{failedStates.length === 1 ? '' : 's'} failed
            </Text>
            <Pressable
              onPress={retryFailedProviders}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 14,
                backgroundColor: theme.amberEnd,
              }}>
              <RefreshCw size={13} color={theme.amberInk} />
              <Text style={{color: theme.amberInk, fontSize: 12, fontWeight: '800'}}>Retry</Text>
            </Pressable>
          </View>
          <Text numberOfLines={2} style={{color: theme.muted, fontSize: 11.5}}>
            {failedStates.map(f => `${f.name} (${f.error || 'Error'})`).join(' · ')}
          </Text>
        </GlassSurface>
      ) : null}

      {inResultsView && emptyStates.length > 0 ? (
        <View style={{marginTop: 14}}>
          <Pressable
            onPress={() => setShowEmptyProviders(v => !v)}
            style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8}}>
            <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>
              {emptyStates.length} source{emptyStates.length === 1 ? '' : 's'} with no matches
            </Text>
            {showEmptyProviders ? (
              <ChevronUp size={15} color={theme.muted} />
            ) : (
              <ChevronDown size={15} color={theme.muted} />
            )}
          </Pressable>
          {showEmptyProviders ? (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 4}}>
              {emptyStates.map(e => (
                <View
                  key={e.value}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 10,
                    backgroundColor: theme.glass,
                  }}>
                  <Text style={{color: theme.muted, fontSize: 11.5}}>{e.name}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <SectionAdCard variant="card" />
    </>
  );

  return (
    <AmbientCanvas>
      <View
        style={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 6,
        }}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16}}>
          {inResultsView ? (
            <Pressable
              onPress={exitResultsMode}
              hitSlop={10}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ArrowLeft size={19} color={theme.text} />
            </Pressable>
          ) : null}
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              color: theme.text,
              fontSize: inResultsView ? 26 : 34,
              fontWeight: '800',
              letterSpacing: -0.9,
            }}>
            {inResultsView ? `“${submittedQuery}”` : t('navSearch')}
          </Text>
          {inResultsView && isSearchingAny ? (
            <ActivityIndicator size="small" color={theme.amberEnd} />
          ) : null}
        </View>

        {/* Glass Search Pill */}
        <GlassSurface
          radius={26}
          style={{
            height: 52,
            paddingLeft: 16,
            paddingRight: 8,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
          }}>
          <Search size={20} color={theme.muted} />
          <TextInput
            value={query}
            onChangeText={txt => {
              suppressSuggestionsRef.current = false;
              setQuery(txt);
              if (!txt.trim() && submittedQuery) {
                exitResultsMode();
              }
            }}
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
              hitSlop={8}
              onPress={() => {
                setQuery('');
                setSuggestions([]);
                exitResultsMode();
              }}
              style={{padding: 6}}>
              <X size={18} color={theme.muted} />
            </Pressable>
          ) : null}
          {query.trim().length > 0 ? (
            <Pressable
              onPress={() => void runSearch(query)}
              style={{
                height: 36,
                paddingHorizontal: 12,
                borderRadius: 18,
                backgroundColor: theme.amberEnd,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}>
              <ArrowRight size={16} color={theme.amberInk} />
            </Pressable>
          ) : null}
        </GlassSurface>
      </View>

      <FlashList
        data={unifiedFeedRows}
        keyExtractor={row => row.key}
        getItemType={row => row.kind}
        extraData={adsActive ? 1 : 0}
        drawDistance={450}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingBottom: 130,
        }}
        ListHeaderComponent={searchListHeader}
        ListFooterComponent={searchListFooter}
        renderItem={({item: row}) => {
          if (row.kind === 'ad') return <SectionAdCard variant="card" />;
          const g = row.item;
          return (
            <SearchGroupRow
              item={g}
              displayTitle={trTitleMap[g.title] || g.title}
              sourcesLabel={t('sourcesAvailable')}
              textColor={theme.text}
              mutedColor={theme.muted}
              glassStrong={theme.glassStrong}
              accentSoft={theme.accentSoft}
              onPress={handleOpenSourceChooser}
              onOpenHit={handleOpenHit}
            />
          );
        }}
      />

      {/* Multi-Source Chooser Sheet */}
      <GlassSheet
        visible={Boolean(sourceSheetItem)}
        onClose={() => setSourceSheetItem(null)}
        title={sourceSheetItem ? trTitleMap[sourceSheetItem.title] || sourceSheetItem.title : t('chooseProvider')}
        subtitle={`${sourceSheetItem?.sources.length || 0} ${t('sourcesAvailable')}`}>
        <ScrollView style={{maxHeight: 360}} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{gap: 10}}>
            {sourceSheetItem?.sources.map((src, idx) => (
              <Pressable
                key={`${src.providerValue}_${src.link}_${idx}`}
                onPress={() => {
                  setSourceSheetItem(null);
                  handleOpenHit(src);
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
