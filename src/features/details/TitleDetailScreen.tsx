import React, {useCallback, useEffect, useMemo, useState} from 'react';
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
import Animated, {FadeInDown} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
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
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {RadioPickerSheet} from '../../design-system/components/RadioPickerSheet';
import {ShimmerBox} from '../../design-system/components/Skeleton';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useDownloadStore} from '../../engine/downloader/downloadStore';
import {
  useAutoTranslatedMap,
  useAutoTranslatedText,
  useT,
} from '../../engine/i18n/i18nStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {fetchTitleExtras} from '../../engine/metadata/publicMetadata';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {providerManager} from '../../engine/providers/providerManager';
import type {EpisodeLink, LinkGroup, MediaInfo} from '../../engine/providers/types';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {maybeShowDownloadInterstitial} from '../ads/adManager';

const fmtDurationShort = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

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
    initialPosition?: number;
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
    history,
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
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeLink[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [trailerYoutubeId, setTrailerYoutubeId] = useState<string | undefined>();
  const [localizedExtraTitle, setLocalizedExtraTitle] = useState<string | undefined>();
  const [localizedExtraDesc, setLocalizedExtraDesc] = useState<string | undefined>();
  const {t} = useT();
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
            if (extra.title) setLocalizedExtraTitle(extra.title);
            if (extra.description) setLocalizedExtraDesc(extra.description);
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

  const rawDisplayTitle = localizedExtraTitle || info?.title || fallbackTitle || 'Loading...';
  const displayTitle = useAutoTranslatedText(rawDisplayTitle, 'title');
  const displaySynopsis = useAutoTranslatedText(
    localizedExtraDesc || info?.synopsis || '',
    'content',
  );
  const displayPoster = info?.poster || info?.image || poster;
  const saved = isSaved(link);
  const followed = isFollowed(link);
  const watched = isWatched(link);

  const listForTitle =
    episodes.length > 0
      ? episodes
      : activeGroup?.directLinks?.map(d => ({
          title: d.title,
          link: d.link,
          description: d.description,
          image: d.image,
          skip: d.skip,
        })) || [];

  const epTrMap = useAutoTranslatedMap(
    useMemo(() => listForTitle.slice(0, 45).map(e => e.title), [listForTitle]),
    'content',
  );
  const tagTrMap = useAutoTranslatedMap(info?.tags?.slice(0, 5) || [], 'content');

  const titleHistory = history.find(
    h => h.link === link && !h.watched && (h.position || 0) > 5,
  );
  const matchedResumeEp = titleHistory
    ? listForTitle.find(ep => ep.link === (titleHistory.episodeLink || titleHistory.link))
    : undefined;
  const isResumable = Boolean(titleHistory && (titleHistory.position || 0) > 5);

  const primaryCtaLabel = loading
    ? 'Loading...'
    : isResumable
      ? matchedResumeEp && listForTitle.length > 1
        ? `Resume · ${matchedResumeEp.title}`
        : `Resume · ${fmtDurationShort(titleHistory?.position || 0)}`
      : listForTitle.length > 1
        ? t('playEpisode1')
        : t('play');

  const handlePlayPrimary = () => {
    const first =
      matchedResumeEp ||
      episodes[0] ||
      activeGroup?.directLinks?.[0] ||
      info?.linkList?.[0]?.directLinks?.[0];
    if (!first) {
      showToast(loading || loadingEpisodes ? 'Still loading streams...' : 'No playable links found for this option');
      return;
    }
    const listToPass =
      listForTitle.length > 0
        ? listForTitle
        : [first];
    onPlay({
      infoLink: link,
      episodeLink: first.link,
      provider,
      title: displayTitle,
      episodeTitle: listToPass.length > 1 ? first.title : undefined,
      poster: displayPoster,
      type: info?.type || 'movie',
      allEpisodes: listToPass,
      initialPosition:
        titleHistory && (titleHistory.episodeLink || titleHistory.link) === first.link
          ? titleHistory.position
          : 0,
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
      if (settingsStorage.isExternalDownloader()) {
        await Linking.openURL(chosen.link);
        showToast('Opened stream in external downloader');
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
          searchQuery: rawDisplayTitle,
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

  const dynamicAccent = settingsStorage.isDynamicTitleAccent();

  // Only show dropdown when there are multiple Seasons / Quality groups (servers stay inside PlayerScreen)
  const linkGroups = info?.linkList || [];
  const hasMultipleGroups = linkGroups.length > 1;
  const dropdownOptions = linkGroups.map((g, i) => ({
    label: g.title || (info?.type === 'series' ? `Season ${i + 1}` : `Option ${i + 1}`),
    value: i,
    description: g.quality || undefined,
  }));

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: 130}}>
        {/* Top Blurred Poster Stage */}
        <View style={{height: 410, position: 'relative'}}>
          {displayPoster ? (
            <Image
              source={{uri: displayPoster}}
              blurRadius={dynamicAccent ? 14 : 10}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
              style={{position: 'absolute', width: '100%', height: '100%', opacity: dynamicAccent ? 0.68 : 0.48}}
            />
          ) : null}
          <LinearGradient
            colors={[dynamicAccent ? `${theme.amberStart}28` : 'transparent', theme.bg]}
            locations={[0.35, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />

          <View
            style={{
              paddingTop: insets.top + 10,
              paddingHorizontal: 18,
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}>
            <AnimatedPressable
              scaleTo={0.92}
              onPress={onBack}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                backgroundColor: 'rgba(0,0,0,0.48)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.16)',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ArrowLeft size={20} color="#FFF" />
            </AnimatedPressable>
            <AnimatedPressable
              scaleTo={0.94}
              onPress={() => {
                markWatched(link, !watched, displayTitle, displayPoster, provider);
                showToast(!watched ? 'Marked as watched' : 'Marked as unwatched');
              }}
              style={{
                height: 42,
                paddingHorizontal: 14,
                borderRadius: 21,
                backgroundColor: watched ? theme.navActiveBg : 'rgba(0,0,0,0.48)',
                borderWidth: 1,
                borderColor: watched ? 'transparent' : 'rgba(255,255,255,0.16)',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <Check size={16} color={watched ? theme.navActiveText : '#FFF'} />
              <Text style={{color: watched ? theme.navActiveText : '#FFF', fontWeight: '700', fontSize: 12.5}}>
                {watched ? 'Watched' : 'Mark Watched'}
              </Text>
            </AnimatedPressable>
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
                borderColor: theme.topHighlight,
                shadowColor: '#000',
                shadowOpacity: 0.45,
                shadowRadius: 20,
                shadowOffset: {width: 0, height: 10},
                elevation: 10,
              }}>
              <Image source={{uri: displayPoster}} style={{width: '100%', height: '100%'}} />
            </View>
          ) : null}
        </View>

        <View style={{paddingHorizontal: 18, marginTop: -24}}>
          <Text style={{color: theme.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8}}>
            {displayTitle}
          </Text>

          {/* Meta Row */}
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
                <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>
                  {tagTrMap[tag] || tag}
                </Text>
              </View>
            ))}
          </View>

          {/* Primary Play / Resume + Download CTA */}
          <View style={{flexDirection: 'row', gap: 10}}>
            <AmberButton
              label={primaryCtaLabel}
              height={54}
              style={{flex: 1}}
              icon={<Play size={18} color={theme.amberInk} fill={theme.amberInk} />}
              onPress={handlePlayPrimary}
            />
            <AnimatedPressable
              scaleTo={0.93}
              onPress={() => episodes[0] && void handleDownloadEpisode(episodes[0])}
              style={{
                width: 54,
                height: 54,
                borderRadius: 27,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                borderTopColor: theme.topHighlight,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Download size={20} color={theme.text} />
            </AnimatedPressable>
          </View>

          {/* 4 Quick Actions matching movie app.html */}
          <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 20}}>
            {[
              {
                label: followed ? t('following') : t('follow'),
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
                label: t('trailer'),
                Icon: Film,
                active: Boolean(trailerYoutubeId || info?.trailerUrl),
                onPress: () => {
                  if (trailerYoutubeId) {
                    void Linking.openURL(`https://www.youtube.com/watch?v=${trailerYoutubeId}`);
                  } else if (info?.trailerUrl) {
                    void Linking.openURL(info.trailerUrl);
                  } else {
                    void Linking.openURL(
                      `https://www.youtube.com/results?search_query=${encodeURIComponent(rawDisplayTitle + ' trailer')}`,
                    );
                  }
                },
              },
              {
                label: t('switchSource'),
                Icon: RefreshCw,
                active: false,
                onPress: () => void handleSwitchProvider(),
              },
              {
                label: saved ? t('saved') : t('save'),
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
              <AnimatedPressable
                key={act.label}
                scaleTo={0.94}
                onPress={act.onPress}
                onLongPress={act.onLongPress}
                style={{alignItems: 'center', gap: 7, flex: 1}}>
                <View
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 18,
                    backgroundColor: act.active ? theme.navActiveBg : theme.glass,
                    borderWidth: 1,
                    borderColor: act.active ? 'transparent' : theme.border,
                    borderTopColor: act.active ? 'transparent' : theme.topHighlight,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <act.Icon
                    size={20}
                    color={act.active ? theme.navActiveText : theme.text}
                    fill={
                      act.active && (act.Icon === Bookmark || act.Icon === Bell)
                        ? theme.navActiveText
                        : 'transparent'
                    }
                  />
                </View>
                <Text style={{color: act.active ? theme.text : theme.muted, fontSize: 12, fontWeight: '600'}}>
                  {act.label}
                </Text>
              </AnimatedPressable>
            ))}
          </View>

          {loading ? (
            <View style={{marginTop: 20, gap: 10}}>
              <ShimmerBox width="95%" height={14} borderRadius={7} />
              <ShimmerBox width="80%" height={14} borderRadius={7} />
              <ShimmerBox width="55%" height={14} borderRadius={7} />
            </View>
          ) : displaySynopsis ? (
            <Text style={{color: theme.muted, fontSize: 14.5, lineHeight: 22, marginTop: 18}}>
              {displaySynopsis}
            </Text>
          ) : null}

          {/* Organized Dropdown for Seasons / Quality Versions (Servers stay ONLY inside Player) */}
          {hasMultipleGroups ? (
            <View style={{marginTop: 22}}>
              <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 8}}>
                {info?.type === 'series' ? 'Season' : 'Quality / Version'}
              </Text>
              <AnimatedPressable
                scaleTo={0.98}
                onPress={() => setShowGroupPicker(true)}>
                <GlassSurface
                  radius={20}
                  style={{
                    height: 48,
                    paddingHorizontal: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}>
                  <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700', flex: 1}}>
                    {activeGroup?.title || `Option ${selectedGroupIdx + 1}`}
                  </Text>
                  <ChevronDown size={18} color={theme.muted} />
                </GlassSurface>
              </AnimatedPressable>
            </View>
          ) : null}

          {/* Episodes List */}
          {loadingEpisodes ? (
            <View style={{marginTop: 20, gap: 10}}>
              <ShimmerBox width="100%" height={60} borderRadius={18} />
              <ShimmerBox width="100%" height={60} borderRadius={18} />
            </View>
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
                      borderWidth: 1,
                      borderColor: theme.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}>
                    <Download size={14} color={theme.text} />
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
                      borderWidth: 1,
                      borderColor: theme.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                    }}>
                    <CheckCheck size={14} color={theme.text} />
                    <Text style={{color: theme.text, fontSize: 11.5, fontWeight: '700'}}>
                      Mark All
                    </Text>
                  </Pressable>
                </View>
              </View>

              {episodes.map((ep, idx) => {
                const epWatched = isWatched(ep.link);
                const epHist = history.find(h => (h.episodeLink || h.link) === ep.link && !h.watched && (h.position || 0) > 5);
                const epPct = epHist && epHist.duration > 0 ? Math.min(100, Math.round((epHist.position / epHist.duration) * 100)) : 0;
                return (
                  <AnimatedPressable
                    key={`${ep.link}_${idx}`}
                    scaleTo={0.98}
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
                        initialPosition: epHist?.position || 0,
                      })
                    }>
                      <GlassSurface
                        radius={18}
                        style={{
                          padding: 12,
                          gap: 8,
                        }}>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                          <View
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 18,
                              backgroundColor: epWatched ? theme.navActiveBg : theme.glassStrong,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            {epWatched ? (
                              <Check size={16} color={theme.navActiveText} />
                            ) : (
                              <Play size={15} color={theme.text} />
                            )}
                          </View>
                          <View style={{flex: 1}}>
                            <Text numberOfLines={2} style={{color: theme.text, fontSize: 14, fontWeight: '700'}}>
                              {epTrMap[ep.title] || ep.title}
                            </Text>
                            {epHist ? (
                              <Text style={{color: theme.amberEnd, fontSize: 11, fontWeight: '700', marginTop: 2}}>
                                {t('resume')} · {fmtDurationShort(epHist.position)}
                              </Text>
                            ) : null}
                          </View>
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
                        </View>
                        {epPct > 0 ? (
                          <View style={{height: 3, borderRadius: 2, backgroundColor: theme.glassStrong, overflow: 'hidden'}}>
                            <View style={{height: '100%', width: `${epPct}%`, backgroundColor: theme.amberEnd}} />
                          </View>
                        ) : null}
                      </GlassSurface>
                    </AnimatedPressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Dropdown Picker Sheet for Seasons / Quality Versions */}
      <RadioPickerSheet
        visible={showGroupPicker}
        title={info?.type === 'series' ? 'Select Season' : 'Select Quality / Version'}
        options={dropdownOptions}
        selectedValue={selectedGroupIdx}
        onSelect={setSelectedGroupIdx}
        onClose={() => setShowGroupPicker(false)}
      />

      {/* Switch Source Modal */}
      <Modal visible={showSwitchModal} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setShowSwitchModal(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end'}}>
          <View
            style={{
              backgroundColor: theme.sheet,
              borderTopLeftRadius: 30,
              borderTopRightRadius: 30,
              borderTopWidth: 1,
              borderColor: theme.topHighlight,
              padding: 20,
              paddingBottom: Math.max(24, insets.bottom + 14),
              maxHeight: '75%',
            }}>
            <View style={{width: 44, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center', marginBottom: 14}} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14}}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
                <Layers size={18} color={theme.text} />
                <Text numberOfLines={1} style={{color: theme.text, fontSize: 18, fontWeight: '800', flex: 1}}>
                  Switch Source
                </Text>
              </View>
              <Pressable onPress={() => setShowSwitchModal(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            {loadingSwitch ? (
              <ActivityIndicator size="large" color={theme.text} style={{marginVertical: 28}} />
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
                        <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700', marginTop: 3}}>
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
      <Modal visible={showCollectionModal} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setShowCollectionModal(false)}>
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
                    {inCol ? <Check size={18} color={theme.text} /> : null}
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
