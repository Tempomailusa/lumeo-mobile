import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  CheckCheck,
  Download,
  Film,
  Layers,
  Play,
  RefreshCw,
  Star,
  X,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {GlassChip} from '../../design-system/components/GlassChip';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {fetchTitleExtras} from '../../engine/metadata/publicMetadata';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {EpisodeLink, LinkGroup, MediaInfo} from '../../engine/providers/types';
import {maybeShowDownloadInterstitial} from '../ads/adManager';

interface TitleDetailScreenProps {
  link: string;
  provider: string;
  poster?: string;
  fallbackTitle?: string;
  onBack: () => void;
  onPlay: (params: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    episodeTitle?: string;
    poster?: string;
    type: string;
    allEpisodes?: EpisodeLink[];
  }) => void;
  onOpenOtherTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
}

export const TitleDetailScreen: React.FC<TitleDetailScreenProps> = ({
  link,
  provider,
  poster,
  fallbackTitle,
  onBack,
  onPlay,
  onOpenOtherTitle,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const getVisibleProviders = useProviderStore(s => s.getVisibleProviders);

  const {
    isSaved,
    toggleSaved,
    isFollowed,
    toggleFollow,
    isWatched,
    markWatched,
    markBulkWatched,
    collections,
    toggleItemInCollection,
  } = useLibraryStore();
  const enqueueDownload = useDownloadStore(s => s.enqueue);

  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);
  const [episodes, setEpisodes] = useState<EpisodeLink[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [trailerYoutubeId, setTrailerYoutubeId] = useState<string | undefined>();
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [altMatches, setAltMatches] = useState<Array<{title: string; link: string; poster: string; provider: string; providerName: string}>>([]);
  const [loadingSwitch, setLoadingSwitch] = useState(false);
  const [showCollectionModal, setShowCollectionModal] = useState(false);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    try {
      const data = await providerManager.getMetaData({
        providerValue: provider,
        link,
      });
      setInfo(data);
      if (data.imdbId) {
        const mediaKind = data.type === 'series' ? 'series' : 'movie';
        fetchTitleExtras(data.imdbId, mediaKind)
          .then(extra => {
            if (extra.trailerYoutubeId) setTrailerYoutubeId(extra.trailerYoutubeId);
          })
          .catch(() => {});
      }
    } catch (e: any) {
      showToast(e?.message || 'Could not load title info');
    } finally {
      setLoading(false);
    }
  }, [provider, link]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const activeGroup: LinkGroup | undefined = info?.linkList?.[selectedGroupIdx];

  useEffect(() => {
    if (!activeGroup) {
      setEpisodes([]);
      return;
    }
    if (activeGroup.directLinks?.length) {
      setEpisodes(
        activeGroup.directLinks.map(d => ({
          title: d.title,
          link: d.link,
          description: d.description,
          image: d.image,
          skip: d.skip,
        })),
      );
      return;
    }
    if (activeGroup.episodesLink) {
      setLoadingEpisodes(true);
      providerManager
        .getEpisodeLinks({providerValue: provider, url: activeGroup.episodesLink})
        .then(setEpisodes)
        .catch(() => setEpisodes([]))
        .finally(() => setLoadingEpisodes(false));
    } else {
      setEpisodes([]);
    }
  }, [activeGroup, provider]);

  const displayTitle = info?.title || fallbackTitle || 'Loading...';
  const displayPoster = info?.poster || info?.image || poster;
  const saved = isSaved(link);
  const followed = isFollowed(link);
  const watched = isWatched(link);

  const handlePlayPrimary = () => {
    const first = episodes[0];
    if (!first) {
      showToast('No playable links found for this version');
      return;
    }
    onPlay({
      infoLink: link,
      episodeLink: first.link,
      provider,
      title: displayTitle,
      episodeTitle: episodes.length > 1 ? first.title : undefined,
      poster: displayPoster,
      type: info?.type || 'movie',
      allEpisodes: episodes,
    });
  };

  const handleDownloadEpisode = async (ep: EpisodeLink) => {
    try {
      showToast('Resolving download stream...');
      const streams = await providerManager.getStreams({
        providerValue: provider,
        link: ep.link,
        type: info?.type || 'movie',
        isDownload: true,
      });
      const chosen = streams[0];
      if (!chosen?.link) {
        showToast('No downloadable stream available');
        return;
      }
      enqueueDownload({
        id: `${provider}_${ep.link}`,
        title: episodes.length > 1 ? `${displayTitle} - ${ep.title}` : displayTitle,
        seriesTitle: episodes.length > 1 ? displayTitle : undefined,
        poster: displayPoster || '',
        provider,
        link: ep.link,
        streamUrl: chosen.link,
        streamType: chosen.type || 'mp4',
        quality: chosen.quality || 'HD',
        kind: info?.type === 'series' ? 'series' : 'movie',
        headers: chosen.headers,
      });
      maybeShowDownloadInterstitial();
      showToast('Added to Downloads queue');
    } catch (e: any) {
      showToast(e?.message || 'Download failed to start');
    }
  };

  const handleSwitchProvider = async () => {
    setShowSwitchModal(true);
    setLoadingSwitch(true);
    setAltMatches([]);
    const list: typeof altMatches = [];
    const others = getVisibleProviders().filter(p => p.value !== provider);
    await Promise.allSettled(
      others.map(async p => {
        const hits = await providerManager.getSearchPosts({
          providerValue: p.value,
          searchQuery: displayTitle,
          page: 1,
        });
        hits.slice(0, 2).forEach(h =>
          list.push({
            title: h.title,
            link: h.link,
            poster: h.image,
            provider: p.value,
            providerName: p.display_name,
          }),
        );
      }),
    );
    setAltMatches(list);
    setLoadingSwitch(false);
  };

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: 130}}>
        {/* Top Poster Backdrop */}
        <View style={{height: 410, position: 'relative'}}>
          {displayPoster ? (
            <Image
              source={{uri: displayPoster}}
              blurRadius={20}
              resizeMode="cover"
              style={{position: 'absolute', width: '100%', height: '100%', opacity: 0.65}}
            />
          ) : null}
          <LinearGradient
            colors={['transparent', theme.bg]}
            locations={[0.4, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />

          {/* Top Bar */}
          <View
            style={{
              paddingTop: insets.top + 10,
              paddingHorizontal: 18,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}>
            <Pressable
              onPress={onBack}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: 'rgba(0,0,0,0.45)',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ArrowLeft size={20} color="#FFF" />
            </Pressable>
            <Pressable
              onPress={() => {
                markWatched(link, !watched, displayTitle, displayPoster, provider);
                showToast(!watched ? 'Marked as watched' : 'Marked as unwatched');
              }}
              style={{
                height: 42,
                paddingHorizontal: 14,
                borderRadius: 21,
                backgroundColor: watched ? theme.amberEnd : 'rgba(0,0,0,0.45)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <Check size={16} color={watched ? theme.amberInk : '#FFF'} />
              <Text style={{color: watched ? theme.amberInk : '#FFF', fontWeight: '700', fontSize: 12.5}}>
                {watched ? 'Watched' : 'Mark Watched'}
              </Text>
            </Pressable>
          </View>

          {displayPoster ? (
            <View
              style={{
                alignSelf: 'center',
                marginTop: 18,
                width: 170,
                aspectRatio: 2 / 3,
                borderRadius: 24,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: theme.border,
              }}>
              <Image source={{uri: displayPoster}} style={{width: '100%', height: '100%'}} />
            </View>
          ) : null}
        </View>

        <View style={{paddingHorizontal: 18, marginTop: -24}}>
          <Text style={{color: theme.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8}}>
            {displayTitle}
          </Text>

          {/* Meta row */}
          <View style={{flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginVertical: 12}}>
            {info?.rating ? (
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                <Star size={14} color={theme.star} fill={theme.star} />
                <Text style={{color: theme.text, fontWeight: '700', fontSize: 13.5}}>{info.rating}</Text>
              </View>
            ) : null}
            <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '600'}}>
              {info?.type?.toUpperCase() || 'TITLE'}
            </Text>
            {info?.tags?.slice(0, 3).map(tag => (
              <View
                key={tag}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  borderRadius: 8,
                  backgroundColor: theme.glassStrong,
                }}>
                <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>{tag}</Text>
              </View>
            ))}
          </View>

          {/* Primary Play + Download CTA */}
          <View style={{flexDirection: 'row', gap: 10}}>
            <AmberButton
              label={loading ? 'Loading...' : episodes.length > 1 ? 'Play Episode 1' : 'Play Movie'}
              height={54}
              style={{flex: 1}}
              icon={<Play size={18} color={theme.amberInk} fill={theme.amberInk} />}
              onPress={handlePlayPrimary}
            />
            <Pressable
              onPress={() => episodes[0] && void handleDownloadEpisode(episodes[0])}
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Download size={20} color={theme.text} />
            </Pressable>
          </View>

          {/* 4 Action Buttons matching movie app.html */}
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 20}}>
            {[
              {
                label: followed ? 'Following' : 'Follow',
                Icon: Bell,
                active: followed,
                onPress: () => {
                  const nowFol = toggleFollow(
                    {link, title: displayTitle, poster: displayPoster || '', provider},
                    episodes.length,
                  );
                  showToast(nowFol ? 'You will get episode updates' : 'Unfollowed');
                },
              },
              {
                label: 'Trailer',
                Icon: Film,
                active: Boolean(trailerYoutubeId || info?.trailerUrl),
                onPress: () => {
                  if (trailerYoutubeId) {
                    void Linking.openURL(`https://www.youtube.com/watch?v=${trailerYoutubeId}`);
                  } else if (info?.trailerUrl) {
                    void Linking.openURL(info.trailerUrl);
                  } else {
                    void Linking.openURL(
                      `https://www.youtube.com/results?search_query=${encodeURIComponent(displayTitle + ' trailer')}`,
                    );
                  }
                },
              },
              {
                label: 'Switch Source',
                Icon: RefreshCw,
                active: false,
                onPress: () => void handleSwitchProvider(),
              },
              {
                label: saved ? 'Saved' : 'Save',
                Icon: Bookmark,
                active: saved,
                onPress: () => {
                  const nowSaved = toggleSaved({
                    link,
                    title: displayTitle,
                    poster: displayPoster || '',
                    provider,
                    type: info?.type,
                    rating: info?.rating,
                  });
                  showToast(nowSaved ? 'Saved to Library' : 'Removed from Library');
                },
                onLongPress: () => setShowCollectionModal(true),
              },
            ].map(act => (
              <Pressable
                key={act.label}
                onPress={act.onPress}
                onLongPress={act.onLongPress}
                style={{alignItems: 'center', gap: 7, flex: 1}}>
                <View
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 18,
                    backgroundColor: act.active ? theme.amberEnd : theme.glass,
                    borderWidth: 1,
                    borderColor: act.active ? 'transparent' : theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <act.Icon size={20} color={act.active ? theme.amberInk : theme.text} />
                </View>
                <Text style={{color: act.active ? theme.text : theme.muted, fontSize: 12, fontWeight: '600'}}>
                  {act.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {info?.synopsis ? (
            <Text style={{color: theme.muted, fontSize: 14.5, lineHeight: 22, marginTop: 18}}>
              {info.synopsis}
            </Text>
          ) : null}

          {/* Version / Quality / Season Chips */}
          {info?.linkList && info.linkList.length > 0 ? (
            <View style={{marginTop: 22}}>
              <Text style={{color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 10}}>
                Version / Seasons
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{marginHorizontal: -18}}
                contentContainerStyle={{paddingHorizontal: 18, gap: 9}}>
                {info.linkList.map((grp, i) => (
                  <GlassChip
                    key={`${grp.title}_${i}`}
                    label={grp.title || `Source ${i + 1}`}
                    active={i === selectedGroupIdx}
                    onPress={() => setSelectedGroupIdx(i)}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Episodes List with Bulk Mark Watched + Download Remaining */}
          {loadingEpisodes ? (
            <ActivityIndicator size="small" color={theme.amberEnd} style={{marginTop: 20}} />
          ) : episodes.length > 1 ? (
            <View style={{marginTop: 20, gap: 10}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Text style={{color: theme.text, fontSize: 17, fontWeight: '700'}}>
                  Episodes ({episodes.length})
                </Text>
                <View style={{flexDirection: 'row', gap: 8}}>
                  <Pressable
                    onPress={async () => {
                      const remaining = episodes.filter(e => !isWatched(e.link));
                      if (remaining.length === 0) {
                        showToast('All episodes already watched');
                        return;
                      }
                      showToast(`Queueing ${remaining.length} episodes...`);
                      for (const ep of remaining) {
                        await handleDownloadEpisode(ep);
                      }
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: theme.glass,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}>
                    <Download size={14} color={theme.amberEnd} />
                    <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                      Download All
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      markBulkWatched(
                        episodes.map(e => e.link),
                        true,
                      );
                      showToast('Marked season watched');
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: theme.glass,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}>
                    <CheckCheck size={14} color={theme.amberEnd} />
                    <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                      Mark All
                    </Text>
                  </Pressable>
                </View>
              </View>

              {episodes.map((ep, idx) => {
                const epWatched = isWatched(ep.link);
                return (
                  <Pressable
                    key={`${ep.link}_${idx}`}
                    onPress={() =>
                      onPlay({
                        infoLink: link,
                        episodeLink: ep.link,
                        provider,
                        title: displayTitle,
                        episodeTitle: ep.title,
                        poster: ep.image || displayPoster,
                        type: info?.type || 'series',
                        allEpisodes: episodes,
                      })
                    }>
                    <GlassSurface
                      radius={18}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        padding: 12,
                        gap: 12,
                      }}>
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: epWatched ? theme.amberEnd : theme.glassStrong,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        {epWatched ? (
                          <Check size={16} color={theme.amberInk} />
                        ) : (
                          <Play size={15} color={theme.text} />
                        )}
                      </View>
                      <Text numberOfLines={2} style={{color: theme.text, fontSize: 14, fontWeight: '700', flex: 1}}>
                        {ep.title}
                      </Text>
                      <Pressable
                        onPress={() => void handleDownloadEpisode(ep)}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 18,
                          backgroundColor: theme.glassStrong,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Download size={16} color={theme.text} />
                      </Pressable>
                    </GlassSurface>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Switch Source Modal */}
      <Modal visible={showSwitchModal} transparent animationType="slide" onRequestClose={() => setShowSwitchModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              padding: 20,
              maxHeight: '75%',
            }}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <Layers size={18} color={theme.amberEnd} />
                <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>
                  Switch Source for "{displayTitle}"
                </Text>
              </View>
              <Pressable onPress={() => setShowSwitchModal(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            {loadingSwitch ? (
              <ActivityIndicator size="large" color={theme.amberEnd} style={{marginVertical: 28}} />
            ) : altMatches.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 14, marginBottom: 20}}>
                No matches found on other installed providers.
              </Text>
            ) : (
              <ScrollView contentContainerStyle={{gap: 10, paddingBottom: 20}}>
                {altMatches.map((m, idx) => (
                  <Pressable
                    key={`${m.provider}_${idx}`}
                    onPress={() => {
                      setShowSwitchModal(false);
                      onOpenOtherTitle({
                        link: m.link,
                        provider: m.provider,
                        poster: m.poster,
                        title: m.title,
                      });
                    }}>
                    <GlassSurface radius={18} style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                      {m.poster ? (
                        <Image source={{uri: m.poster}} style={{width: 44, height: 64, borderRadius: 10}} />
                      ) : null}
                      <View style={{flex: 1}}>
                        <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                          {m.title}
                        </Text>
                        <Text style={{color: theme.amberEnd, fontSize: 12.5, fontWeight: '700', marginTop: 3}}>
                          {m.providerName}
                        </Text>
                      </View>
                    </GlassSurface>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Add to Collection Modal */}
      <Modal visible={showCollectionModal} transparent animationType="fade" onRequestClose={() => setShowCollectionModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
          <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 12}}>
            <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>Add to Collection</Text>
            {collections.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 13.5}}>
                Create a custom collection from the Library tab first.
              </Text>
            ) : (
              collections.map(col => {
                const inCol = col.itemLinks.includes(link);
                return (
                  <Pressable
                    key={col.id}
                    onPress={() => {
                      if (!saved) {
                        toggleSaved({
                          link,
                          title: displayTitle,
                          poster: displayPoster || '',
                          provider,
                        });
                      }
                      toggleItemInCollection(col.id, link);
                    }}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: theme.glass,
                    }}>
                    <Text style={{color: theme.text, fontWeight: '700'}}>{col.name}</Text>
                    {inCol ? <Check size={18} color={theme.amberEnd} /> : null}
                  </Pressable>
                );
              })
            )}
            <AmberButton label="Done" height={44} onPress={() => setShowCollectionModal(false)} />
          </GlassSurface>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
