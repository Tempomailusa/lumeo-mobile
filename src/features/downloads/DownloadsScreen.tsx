import React, {useMemo, useState} from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import Animated, {Easing, FadeIn} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Film,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useDownloadStore, type DownloadTaskItem} from '../../engine/downloader/downloadStore';
import {useT} from '../../engine/i18n/i18nStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {SectionAdCard} from '../ads/adManager';

const fmtBytes = (b: number) => {
  if (!b || b <= 0) return '0 MB';
  const mb = b / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
};

interface DownloadGroup {
  id: string;
  title: string;
  poster: string;
  isSeries: boolean;
  totalBytes: number;
  items: DownloadTaskItem[];
}

interface DownloadsScreenProps {
  onOpenSettings: () => void;
  onPlayOffline: (item: DownloadTaskItem) => void;
}

export const DownloadsScreen: React.FC<DownloadsScreenProps> = ({
  onOpenSettings,
  onPlayOffline,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();
  const {width: winW} = useWindowDimensions();
  const {
    items,
    pauseItem,
    resumeItem,
    removeItem,
    movePriority,
    cleanWatchedDownloads,
    getStorageBreakdown,
  } = useDownloadStore();
  const watchedLinks = useLibraryStore(s => s.watchedLinks);

  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [epSearch, setEpSearch] = useState('');

  const breakdown = useMemo(() => {
    void items;
    return getStorageBreakdown();
  }, [getStorageBreakdown, items]);
  const activeQueue = useMemo(
    () =>
      items
        .filter(i => i.status !== 'completed')
        .sort((a, b) => a.priority - b.priority),
    [items],
  );

  // Organize completed downloads into Vega-style Movie & Series Library Cards
  const completedGroups = useMemo<DownloadGroup[]>(() => {
    const completed = items.filter(i => i.status === 'completed');
    const map = new Map<string, DownloadGroup>();
    for (const item of completed) {
      const groupTitle = (item.seriesTitle || item.title).trim();
      const key = `${item.kind}_${groupTitle.toLowerCase()}`;
      const existing = map.get(key);
      const size = item.totalBytes || item.downloadedBytes || 0;
      if (existing) {
        existing.items.push(item);
        existing.totalBytes += size;
        if (!existing.poster && item.poster) existing.poster = item.poster;
      } else {
        map.set(key, {
          id: key,
          title: groupTitle,
          poster: item.poster,
          isSeries: Boolean(item.seriesTitle || item.kind === 'series'),
          totalBytes: size,
          items: [item],
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.items[0]?.createdAt || 0) - (a.items[0]?.createdAt || 0),
    );
  }, [items]);

  const activeGroup = useMemo(
    () => completedGroups.find(g => g.id === openGroupId) || null,
    [completedGroups, openGroupId],
  );

  const cardWidth = Math.floor((winW - 36 - 20) / 3);

  return (
    <AmbientCanvas>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 18,
          paddingBottom: 132,
        }}>
        <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16}}>
          <Text style={{color: theme.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.9}}>
            {t('downloadsTitle')}
          </Text>
          <View style={{flexDirection: 'row', gap: 8}}>
            <AnimatedPressable
              scaleTo={0.94}
              onPress={async () => {
                const count = await cleanWatchedDownloads(watchedLinks);
                showToast(
                  count > 0
                    ? `Cleaned ${count} watched download${count > 1 ? 's' : ''}`
                    : 'No watched downloads to clean',
                );
              }}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                borderTopColor: theme.topHighlight,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Sparkles size={17} color={theme.text} />
            </AnimatedPressable>
            <AnimatedPressable
              scaleTo={0.94}
              onPress={onOpenSettings}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                borderTopColor: theme.topHighlight,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <SlidersHorizontal size={17} color={theme.text} />
            </AnimatedPressable>
          </View>
        </View>

        {/* Storage Breakdown Card */}
        <GlassSurface radius={24} style={{padding: 16}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
            <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
              {fmtBytes(breakdown.totalBytes)} {t('usedLabel')}
            </Text>
            <Text style={{color: theme.muted, fontSize: 14}}>
              {items.length} {t('itemsCount')}
            </Text>
          </View>
          <View style={{height: 7, borderRadius: 4, backgroundColor: theme.glassStrong, marginTop: 12, overflow: 'hidden', flexDirection: 'row'}}>
            <View
              style={{
                height: '100%',
                width: `${breakdown.totalBytes ? Math.round((breakdown.moviesBytes / breakdown.totalBytes) * 100) : 0}%`,
                backgroundColor: theme.amberEnd,
              }}
            />
            <View
              style={{
                height: '100%',
                width: `${breakdown.totalBytes ? Math.round((breakdown.seriesBytes / breakdown.totalBytes) * 100) : 0}%`,
                backgroundColor: '#38BDF8',
              }}
            />
          </View>
          <View style={{flexDirection: 'row', gap: 14, marginTop: 10}}>
            <Text style={{color: theme.muted, fontSize: 12}}>
              {t('movies')}: {fmtBytes(breakdown.moviesBytes)}
            </Text>
            <Text style={{color: theme.muted, fontSize: 12}}>
              {t('series')}: {fmtBytes(breakdown.seriesBytes)}
            </Text>
          </View>
        </GlassSurface>

        {/* Active / Paused Queue Section */}
        {activeQueue.length > 0 ? (
          <View style={{marginTop: 22, gap: 10}}>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginLeft: 4}}>
              {t('yourDownloadsQueue')} ({activeQueue.length})
            </Text>
            {activeQueue.map((d, idx) => {
              const pct = Math.round(d.progress || 0);
              const speedMb = d.speedBps > 0 ? ` · ${(d.speedBps / (1024 * 1024)).toFixed(1)} MB/s` : '';
              return (
                <GlassSurface
                  key={d.id}
                  radius={22}
                  style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 14,
                      overflow: 'hidden',
                      backgroundColor: theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {d.poster ? (
                      <Image
                        source={{uri: d.poster}}
                        recyclingKey={d.poster}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        transition={0}
                        style={{width: '100%', height: '100%'}}
                      />
                    ) : (
                      <Film size={20} color={theme.muted} />
                    )}
                  </View>

                  <View style={{flex: 1, minWidth: 0}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                      {d.title}
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 11.5, marginTop: 2}}>
                      {d.status === 'failed'
                        ? d.error || 'Failed'
                        : `${pct}% · ${fmtBytes(d.downloadedBytes)}${d.totalBytes > 0 ? ` / ${fmtBytes(d.totalBytes)}` : ''}${d.status === 'downloading' ? speedMb : ` · ${d.status}`}`}
                    </Text>
                    <View style={{height: 4, borderRadius: 2, backgroundColor: theme.glassStrong, marginTop: 7, overflow: 'hidden'}}>
                      <View style={{height: '100%', width: `${pct}%`, backgroundColor: d.status === 'failed' ? theme.danger : theme.amberEnd}} />
                    </View>
                  </View>

                  {d.status === 'queued' ? (
                    <View style={{flexDirection: 'row', gap: 4}}>
                      {idx > 0 ? (
                        <Pressable
                          onPress={() => movePriority(d.id, 'up')}
                          style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                          <ArrowUp size={14} color={theme.text} />
                        </Pressable>
                      ) : null}
                      {idx < activeQueue.length - 1 ? (
                        <Pressable
                          onPress={() => movePriority(d.id, 'down')}
                          style={{width: 32, height: 32, borderRadius: 16, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                          <ArrowDown size={14} color={theme.text} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <AnimatedPressable
                    scaleTo={0.94}
                    onPress={() => {
                      if (d.status === 'downloading') {
                        pauseItem(d.id);
                        showToast('Download paused');
                      } else {
                        resumeItem(d.id);
                        showToast('Resuming download...');
                      }
                    }}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: d.status === 'downloading' ? theme.glassStrong : theme.navActiveBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {d.status === 'downloading' ? (
                      <Pause size={16} color={theme.text} />
                    ) : d.status === 'failed' ? (
                      <RefreshCw size={16} color={theme.navActiveText} />
                    ) : (
                      <Play size={16} color={theme.navActiveText} fill={theme.navActiveText} />
                    )}
                  </AnimatedPressable>

                  <AnimatedPressable
                    scaleTo={0.94}
                    onPress={() => void removeItem(d.id)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Trash2 size={16} color={theme.danger} />
                  </AnimatedPressable>
                </GlassSurface>
              );
            })}
          </View>
        ) : null}

        {/* Vega-Style Completed Downloads Cards Grid */}
        {completedGroups.length > 0 ? (
          <View style={{marginTop: 24}}>
            <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginBottom: 12, marginLeft: 4}}>
              Offline Library ({completedGroups.length})
            </Text>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
              {completedGroups.map(group => {
                const isMulti = group.items.length > 1 || group.isSeries;
                return (
                  <AnimatedPressable
                    key={group.id}
                    scaleTo={0.97}
                    onPress={() => {
                      if (isMulti) {
                        setEpSearch('');
                        setOpenGroupId(group.id);
                      } else {
                        onPlayOffline(group.items[0]);
                      }
                    }}
                    style={{width: cardWidth}}>
                    <View
                      style={{
                        width: cardWidth,
                        height: Math.round(cardWidth * 1.48),
                        borderRadius: 18,
                        overflow: 'hidden',
                        backgroundColor: theme.glass,
                        borderWidth: 1,
                        borderColor: theme.border,
                        borderTopColor: theme.topHighlight,
                        position: 'relative',
                      }}>
                      {group.poster ? (
                        <Image
                          source={{uri: group.poster}}
                          recyclingKey={group.poster}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={0}
                          style={{width: '100%', height: '100%'}}
                        />
                      ) : (
                        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                          <Film size={28} color={theme.muted} />
                        </View>
                      )}

                      {/* Top Quality / Episode Count Pill */}
                      <View
                        style={{
                          position: 'absolute',
                          top: 6,
                          left: 6,
                          right: 6,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}>
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 9,
                            backgroundColor: 'rgba(11,11,15,0.82)',
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                          }}>
                          {isMulti ? (
                            <>
                              <Layers size={10} color={theme.amberEnd} />
                              <Text style={{color: '#FFF', fontSize: 10, fontWeight: '800'}}>
                                {group.items.length} Ep
                              </Text>
                            </>
                          ) : (
                            <Text style={{color: '#FFF', fontSize: 10, fontWeight: '800'}}>
                              {group.items[0]?.quality || 'HD'}
                            </Text>
                          )}
                        </View>

                        {!isMulti ? (
                          <Pressable
                            hitSlop={6}
                            onPress={e => {
                              e.stopPropagation();
                              void removeItem(group.items[0].id);
                              showToast('Download removed');
                            }}
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              backgroundColor: 'rgba(11,11,15,0.82)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Trash2 size={11} color="#F87171" />
                          </Pressable>
                        ) : null}
                      </View>

                      {/* Bottom Size + Offline Play Badge */}
                      <View
                        style={{
                          position: 'absolute',
                          left: 6,
                          right: 6,
                          bottom: 6,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}>
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 9,
                            backgroundColor: 'rgba(11,11,15,0.82)',
                          }}>
                          <Text style={{color: '#FFF', fontSize: 10, fontWeight: '700'}}>
                            {fmtBytes(group.totalBytes)}
                          </Text>
                        </View>
                        <View
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 13,
                            backgroundColor: theme.amberEnd,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          {isMulti ? (
                            <Check size={13} color="#111" strokeWidth={3} />
                          ) : (
                            <Play size={12} color="#111" fill="#111" />
                          )}
                        </View>
                      </View>
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: theme.text,
                        fontSize: 12.5,
                        fontWeight: '700',
                        marginTop: 6,
                        paddingHorizontal: 2,
                      }}>
                      {group.title}
                    </Text>
                    {!isMulti && group.items[0]?.galleryFolder ? (
                      <Text
                        numberOfLines={1}
                        style={{
                          color: theme.muted,
                          fontSize: 10.5,
                          fontWeight: '600',
                          marginTop: 2,
                          paddingHorizontal: 2,
                        }}>
                        Saved to Gallery · {group.items[0].galleryFolder}
                      </Text>
                    ) : null}
                  </AnimatedPressable>
                );
              })}
            </View>
          </View>
        ) : activeQueue.length === 0 ? (
          <View style={{alignItems: 'center', marginTop: 52}}>
            <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4}}>
              {t('noDownloads')}
            </Text>
            <Text style={{color: theme.muted, fontSize: 14, marginTop: 6}}>
              {t('noDownloadsSub')}
            </Text>
          </View>
        ) : null}

        <View style={{marginTop: 18}}>
          <SectionAdCard variant="card" />
        </View>
      </ScrollView>

      {/* Series Downloaded Episodes Detail Sheet (Vega DownloadedDetails parity) */}
      <Modal
        visible={Boolean(activeGroup)}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => setOpenGroupId(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{flex: 1}}>
          <Pressable
            onPress={() => setOpenGroupId(null)}
            style={{
              flex: 1,
              backgroundColor: 'rgba(0,0,0,0.74)',
              justifyContent: 'flex-end',
            }}>
          <Animated.View
            entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
            <Pressable
              onPress={e => e.stopPropagation()}
              style={{
                backgroundColor: theme.sheet,
                borderTopLeftRadius: 30,
                borderTopRightRadius: 30,
                borderTopWidth: 1,
                borderColor: theme.topHighlight,
                padding: 20,
                paddingBottom: Math.max(24, insets.bottom + 14),
                maxHeight: '82%',
                gap: 14,
              }}>
              <View style={{width: 44, height: 5, borderRadius: 3, backgroundColor: theme.border, alignSelf: 'center'}} />
              {activeGroup ? (
                <>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
                    {activeGroup.poster ? (
                      <Image
                        source={{uri: activeGroup.poster}}
                        recyclingKey={activeGroup.poster}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        transition={0}
                        style={{width: 52, height: 76, borderRadius: 12}}
                      />
                    ) : null}
                    <View style={{flex: 1}}>
                      <Text numberOfLines={2} style={{color: theme.text, fontSize: 18, fontWeight: '800'}}>
                        {activeGroup.title}
                      </Text>
                      <Text style={{color: theme.muted, fontSize: 12.5, marginTop: 2}}>
                        {activeGroup.items.length} {t('episodes')} · {fmtBytes(activeGroup.totalBytes)}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setOpenGroupId(null)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 16,
                        backgroundColor: theme.glassStrong,
                      }}>
                      <Text style={{color: theme.text, fontSize: 13, fontWeight: '700'}}>
                        {t('close')}
                      </Text>
                    </Pressable>
                  </View>

                  {activeGroup.items.length > 3 ? (
                    <GlassSurface
                      radius={16}
                      style={{height: 42, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8}}>
                      <Search size={15} color={theme.muted} />
                      <TextInput
                        value={epSearch}
                        onChangeText={setEpSearch}
                        placeholder="Find episode..."
                        placeholderTextColor={theme.muted}
                        style={{flex: 1, color: theme.text, fontSize: 15, fontWeight: '600'}}
                      />
                    </GlassSurface>
                  ) : null}

                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 10, paddingBottom: 10}}>
                    {activeGroup.items
                      .filter(ep =>
                        !epSearch.trim() ||
                        ep.title.toLowerCase().includes(epSearch.trim().toLowerCase()),
                      )
                      .map(ep => {
                        const epName = ep.seriesTitle
                          ? ep.title.replace(`${ep.seriesTitle} - `, '')
                          : ep.title;
                        return (
                          <GlassSurface
                            key={ep.id}
                            radius={20}
                            style={{flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12}}>
                            <AnimatedPressable
                              scaleTo={0.94}
                              onPress={() => {
                                setOpenGroupId(null);
                                onPlayOffline(ep);
                              }}
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                                backgroundColor: theme.navActiveBg,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}>
                              <Play size={16} color={theme.navActiveText} fill={theme.navActiveText} />
                            </AnimatedPressable>
                            <View style={{flex: 1, minWidth: 0}}>
                              <Text numberOfLines={1} style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
                                {epName}
                              </Text>
                              <Text style={{color: theme.muted, fontSize: 12}}>
                                {ep.quality} · {fmtBytes(ep.totalBytes || ep.downloadedBytes)}
                              </Text>
                            </View>
                            <AnimatedPressable
                              scaleTo={0.94}
                              onPress={() => void removeItem(ep.id)}
                              style={{
                                width: 38,
                                height: 38,
                                borderRadius: 19,
                                backgroundColor: theme.glassStrong,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}>
                              <Trash2 size={16} color={theme.danger} />
                            </AnimatedPressable>
                          </GlassSurface>
                        );
                      })}
                  </ScrollView>
                </>
              ) : null}
            </Pressable>
          </Animated.View>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </AmbientCanvas>
  );
};
