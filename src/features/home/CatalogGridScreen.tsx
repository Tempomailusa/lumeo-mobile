import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, Text, View} from 'react-native';
import {FlashList} from '@shopify/flash-list';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ArrowLeft} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {GlassChip} from '../../design-system/components/GlassChip';
import {PosterCard} from '../../design-system/components/PosterCard';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {Post} from '../../engine/providers/types';
import {ADS_ENABLED, SectionAdCard, useIsAdFree} from '../ads/adManager';

const FILTERS = ['All', 'Movies', 'Series', '4K', 'Top Rated'] as const;

type GridEntry =
  | {kind: 'post'; key: string; post: Post}
  | {kind: 'ad'; key: string};

interface CatalogGridScreenProps {
  title: string;
  filter: string;
  provider: string;
  initialPosts?: Post[];
  onBack: () => void;
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onSearchTitle?: (query: string) => void;
}

export const CatalogGridScreen: React.FC<CatalogGridScreenProps> = ({
  title,
  filter,
  provider,
  initialPosts = [],
  onBack,
  onOpenTitle,
  onSearchTitle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const isWatched = useLibraryStore(s => s.isWatched);
  const adFree = useIsAdFree();

  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const isVirtualList = provider.startsWith('__');

  useEffect(() => {
    if (isVirtualList) return;
    if (initialPosts.length > 0 && page === 1) return;
    if (!provider) return;
    setLoading(true);
    providerManager
      .getPosts({providerValue: provider, filter, page})
      .then(next => {
        setPosts(prev => (page === 1 ? next : [...prev, ...next]));
      })
      .finally(() => setLoading(false));
  }, [provider, filter, page, initialPosts.length, isVirtualList]);

  const filteredPosts = useMemo(() => {
    let list = [...posts];
    if (activeFilter === 'Top Rated') {
      list.sort((a, b) => (parseFloat(b.rating || '0') || 0) - (parseFloat(a.rating || '0') || 0));
    } else if (activeFilter === '4K') {
      list = list.filter(p => /4k|2160|uhd/i.test(`${p.title} ${p.tag || ''}`));
    } else if (activeFilter === 'Series') {
      list = list.filter(p => /season|series|s0|episode/i.test(`${p.title} ${p.tag || ''}`));
    } else if (activeFilter === 'Movies') {
      list = list.filter(p => !/season|s01|episode/i.test(`${p.title} ${p.tag || ''}`));
    }
    return list;
  }, [posts, activeFilter]);

  /** Insert a full-width Ad section after every 6 poster cards */
  const gridEntries = useMemo<GridEntry[]>(() => {
    const out: GridEntry[] = [];
    filteredPosts.forEach((post, idx) => {
      out.push({kind: 'post', key: `${post.link}_${idx}`, post});
      if (ADS_ENABLED && !adFree && (idx + 1) % 6 === 0 && idx < filteredPosts.length - 1) {
        out.push({kind: 'ad', key: `grid_ad_${idx}`});
      }
    });
    return out;
  }, [filteredPosts, adFree]);

  const handleEndReached = useCallback(() => {
    if (!isVirtualList && !loading && posts.length >= 10) setPage(p => p + 1);
  }, [isVirtualList, loading, posts.length]);

  const renderGridItem = useCallback(
    ({item}: {item: GridEntry}) => {
      if (item.kind === 'ad') {
        return (
          <View style={{width: '100%', paddingHorizontal: 4}}>
            <SectionAdCard variant="card" />
          </View>
        );
      }
      const post = item.post;
      return (
        <View style={{flex: 1, marginBottom: 14, alignItems: 'center'}}>
          <PosterCard
            width={108}
            title={post.title}
            image={post.image}
            rating={post.rating}
            subtitle={post.year}
            watched={isWatched(post.link)}
            onPress={() => {
              if ((post.provider || provider) === '__discovery__') {
                onSearchTitle?.(post.title);
              } else {
                onOpenTitle({
                  link: post.link,
                  provider: post.provider || provider,
                  poster: post.image,
                  title: post.title,
                });
              }
            }}
          />
        </View>
      );
    },
    [isWatched, onOpenTitle, onSearchTitle, provider],
  );

  return (
    <AmbientCanvas>
      <View
        style={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 18,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          marginBottom: 14,
        }}>
        <Pressable
          onPress={onBack}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <ArrowLeft size={20} color={theme.text} />
        </Pressable>
        <Text numberOfLines={1} style={{color: theme.text, fontSize: 28, fontWeight: '800', flex: 1}}>
          {title}
        </Text>
      </View>

      <View style={{height: 44, marginBottom: 14}}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{paddingHorizontal: 18, gap: 9}}>
          {FILTERS.map(f => (
            <GlassChip
              key={f}
              label={f}
              active={activeFilter === f}
              onPress={() => setActiveFilter(f)}
            />
          ))}
        </ScrollView>
      </View>

      <FlashList
        data={gridEntries}
        numColumns={3}
        keyExtractor={item => item.key}
        getItemType={item => item.kind}
        overrideItemLayout={(layout, item) => {
          if (item.kind === 'ad') {
            layout.span = 3;
          }
        }}
        extraData={`${filter}_${provider}_${filteredPosts.length}_${loading}_${adFree ? 1 : 0}`}
        removeClippedSubviews={false}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 110}}
        drawDistance={400}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          <View>
            {loading ? <ActivityIndicator size="small" color={theme.amberEnd} style={{marginTop: 14}} /> : null}
            <SectionAdCard variant="banner" />
          </View>
        }
        renderItem={renderGridItem}
      />
    </AmbientCanvas>
  );
};
