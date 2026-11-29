import React from 'react';
import {Image, Pressable, ScrollView, Text, View} from 'react-native';
import Animated, {FadeInDown} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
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

const fmtBytes = (b: number) => {
  if (!b) return '0 MB';
  const mb = b / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
};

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

  const breakdown = getStorageBreakdown();
  const sorted = [...items].sort((a, b) => a.priority - b.priority);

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
              scaleTo={0.92}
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
              scaleTo={0.92}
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
              {fmtBytes(breakdown.totalBytes)} used
            </Text>
            <Text style={{color: theme.muted, fontSize: 14}}>
              {items.length} item{items.length === 1 ? '' : 's'}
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
              Movies: {fmtBytes(breakdown.moviesBytes)}
            </Text>
            <Text style={{color: theme.muted, fontSize: 12}}>
              Series: {fmtBytes(breakdown.seriesBytes)}
            </Text>
          </View>
        </GlassSurface>

        <Text style={{color: theme.muted, fontSize: 13, fontWeight: '700', marginTop: 22, marginBottom: 10, marginLeft: 4}}>
          Your downloads & queue
        </Text>

        {sorted.length === 0 ? (
          <Animated.View entering={FadeInDown.duration(320)} style={{alignItems: 'center', marginTop: 48}}>
            <Text style={{color: theme.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4}}>No downloads</Text>
            <Text style={{color: theme.muted, fontSize: 14, marginTop: 6}}>
              Downloaded titles play offline anytime.
            </Text>
          </Animated.View>
        ) : (
          <View style={{gap: 10}}>
            {sorted.map((d, idx) => (
              <Animated.View key={d.id} entering={FadeInDown.delay(idx * 35).duration(280)}>
                <GlassSurface
                  radius={24}
                  style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                  <View
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 15,
                      overflow: 'hidden',
                      backgroundColor: theme.glassStrong,
                    }}>
                    {d.poster ? (
                      <Image source={{uri: d.poster}} style={{width: '100%', height: '100%'}} />
                    ) : null}
                  </View>

                  <View style={{flex: 1}}>
                    <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                      {d.title}
                    </Text>
                    <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                      {d.status === 'completed'
                        ? `${d.quality} · ${fmtBytes(d.totalBytes)}`
                        : d.status === 'failed'
                          ? d.error || 'Failed'
                          : `${Math.round(d.progress)}% · ${d.status}`}
                    </Text>
                    {d.status !== 'completed' ? (
                      <View style={{height: 4, borderRadius: 2, backgroundColor: theme.glassStrong, marginTop: 8, overflow: 'hidden'}}>
                        <View style={{height: '100%', width: `${d.progress}%`, backgroundColor: theme.amberEnd}} />
                      </View>
                    ) : null}
                  </View>

                  {d.status === 'queued' ? (
                    <View style={{flexDirection: 'row', gap: 4}}>
                      {idx > 0 ? (
                        <Pressable
                          onPress={() => movePriority(d.id, 'up')}
                          style={{width: 34, height: 34, borderRadius: 17, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                          <ArrowUp size={15} color={theme.text} />
                        </Pressable>
                      ) : null}
                      {idx < sorted.length - 1 ? (
                        <Pressable
                          onPress={() => movePriority(d.id, 'down')}
                          style={{width: 34, height: 34, borderRadius: 17, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                          <ArrowDown size={15} color={theme.text} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  {d.status === 'completed' ? (
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => onPlayOffline(d)}
                      style={{width: 40, height: 40, borderRadius: 20, backgroundColor: theme.navActiveBg, alignItems: 'center', justifyContent: 'center'}}>
                      <Play size={16} color={theme.navActiveText} fill={theme.navActiveText} />
                    </AnimatedPressable>
                  ) : (
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => (d.status === 'downloading' ? pauseItem(d.id) : resumeItem(d.id))}
                      style={{width: 40, height: 40, borderRadius: 20, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                      {d.status === 'downloading' ? (
                        <Pause size={17} color={theme.text} />
                      ) : (
                        <Play size={17} color={theme.text} />
                      )}
                    </AnimatedPressable>
                  )}

                  <AnimatedPressable
                    scaleTo={0.92}
                    onPress={() => void removeItem(d.id)}
                    style={{width: 40, height: 40, borderRadius: 20, backgroundColor: theme.glassStrong, alignItems: 'center', justifyContent: 'center'}}>
                    <Trash2 size={17} color={theme.danger} />
                  </AnimatedPressable>
                </GlassSurface>
              </Animated.View>
            ))}
          </View>
        )}
      </ScrollView>
    </AmbientCanvas>
  );
};
