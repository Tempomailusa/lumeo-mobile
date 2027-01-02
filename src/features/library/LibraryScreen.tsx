import React, {useEffect, useState} from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Image} from 'expo-image';
import Animated, {Easing, FadeIn, FadeInDown} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Clock, Pin, Plus, Trash2, X} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {GlassToggle} from '../../design-system/components/GlassToggle';
import {PosterCard} from '../../design-system/components/PosterCard';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useT} from '../../engine/i18n/i18nStore';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {getCachedDiscoveryHome} from '../../engine/home/homePreloadService';
import {fetchTrendingTop10} from '../../engine/metadata/publicMetadata';
import {SectionAdCard} from '../ads/adManager';

interface LibraryScreenProps {
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onBrowseHome: () => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  onOpenTitle,
  onBrowseHome,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const insets = useSafeAreaInsets();
  const saved = useLibraryStore(s => s.saved);
  const collections = useLibraryStore(s => s.collections);
  const history = useLibraryStore(s => s.history);
  const isWatched = useLibraryStore(s => s.isWatched);
  const createCollection = useLibraryStore(s => s.createCollection);
  const togglePinCollection = useLibraryStore(s => s.togglePinCollection);
  const deleteCollection = useLibraryStore(s => s.deleteCollection);
  const clearHistory = useLibraryStore(s => s.clearHistory);

  const [tab, setTab] = useState<'all' | 'lists' | 'history'>('all');
  const [showNewCol, setShowNewCol] = useState(false);
  const [colName, setColName] = useState('');
  const [pinHome, setPinHome] = useState(true);
  const [stackPosters, setStackPosters] = useState<string[]>(() => {
    const cached = getCachedDiscoveryHome();
    return cached?.top10Movies
      ?.map(i => i.poster)
      .filter((u): u is string => Boolean(u))
      .slice(0, 3) ?? [];
  });

  useEffect(() => {
    if (saved.length > 0 || stackPosters.length >= 3) return;
    let cancelled = false;
    fetchTrendingTop10('movie')
      .then(items => {
        if (cancelled) return;
        const urls = items.map(i => i.poster).filter((u): u is string => Boolean(u)).slice(0, 3);
        if (urls.length > 0) setStackPosters(urls);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [saved.length, stackPosters.length]);

  const handleCreate = () => {
    if (!colName.trim()) return;
    createCollection(colName, pinHome);
    setColName('');
    setShowNewCol(false);
    showToast('Collection created');
  };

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
            {t('navLibrary')}
          </Text>
          <AnimatedPressable
            scaleTo={0.94}
            onPress={() => setShowNewCol(true)}
            style={{
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 19,
              backgroundColor: theme.glassStrong,
              borderWidth: 1,
              borderColor: theme.topHighlight,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Plus size={16} color={theme.text} />
            <Text style={{color: theme.text, fontSize: 13, fontWeight: '700'}}>{t('newCollection')}</Text>
          </AnimatedPressable>
        </View>

        {/* Segmented Control matching movie app.html */}
        <GlassSurface radius={24} style={{flexDirection: 'row', padding: 4, gap: 4}}>
          {[
            {id: 'all' as const, label: `${t('saved')} (${saved.length})`},
            {id: 'lists' as const, label: `${t('listsTab')} (${collections.length})`},
            {id: 'history' as const, label: `${t('history')} (${history.length})`},
          ].map(item => {
            const on = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 20,
                  backgroundColor: on ? theme.navActiveBg : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text
                  style={{
                    color: on ? theme.navActiveText : theme.muted,
                    fontWeight: '700',
                    fontSize: 13.5,
                  }}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </GlassSurface>

        {tab === 'all' ? (
          saved.length === 0 ? (
            <Animated.View entering={FadeInDown.duration(340)} style={{alignItems: 'center', marginTop: 54, paddingHorizontal: 20}}>
              {/* Fanned 3-card empty stack with real movie posters */}
              <View style={{width: 240, height: 170, position: 'relative', marginBottom: 22, alignItems: 'center'}}>
                <View
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: 18,
                    width: 96,
                    height: 142,
                    borderRadius: 16,
                    overflow: 'hidden',
                    backgroundColor: theme.glass,
                    borderWidth: 1,
                    borderColor: theme.border,
                    transform: [{rotate: '-11deg'}],
                    opacity: 0.72,
                  }}>
                  {stackPosters[1] ? (
                    <Image source={{uri: stackPosters[1]}} contentFit="cover" cachePolicy="memory-disk" style={{width: '100%', height: '100%', opacity: 0.72}} />
                  ) : null}
                </View>
                <View
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: 18,
                    width: 96,
                    height: 142,
                    borderRadius: 16,
                    overflow: 'hidden',
                    backgroundColor: theme.glass,
                    borderWidth: 1,
                    borderColor: theme.border,
                    transform: [{rotate: '11deg'}],
                    opacity: 0.72,
                  }}>
                  {stackPosters[2] ? (
                    <Image source={{uri: stackPosters[2]}} contentFit="cover" cachePolicy="memory-disk" style={{width: '100%', height: '100%', opacity: 0.72}} />
                  ) : null}
                </View>
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    width: 102,
                    height: 150,
                    borderRadius: 18,
                    overflow: 'hidden',
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.topHighlight,
                    zIndex: 2,
                  }}>
                  {stackPosters[0] ? (
                    <Image source={{uri: stackPosters[0]}} contentFit="cover" cachePolicy="memory-disk" style={{width: '100%', height: '100%', opacity: 0.88}} />
                  ) : null}
                </View>
                <View
                  style={{
                    position: 'absolute',
                    bottom: -4,
                    width: 52,
                    height: 52,
                    borderRadius: 26,
                    backgroundColor: theme.navActiveBg,
                    borderWidth: 4,
                    borderColor: theme.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 4,
                  }}>
                  <Bookmark size={22} color={theme.navActiveText} />
                </View>
              </View>
              <Text style={{color: theme.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5}}>
                {t('nothingHereYet')}
              </Text>
              <Text style={{color: theme.muted, fontSize: 14.5, textAlign: 'center', marginTop: 8, marginBottom: 22, lineHeight: 20}}>
                {t('tapSaveHint')}
              </Text>
              <AmberButton label={t('browseHome')} onPress={onBrowseHome} />
            </Animated.View>
          ) : (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20}}>
              {saved.map((item, idx) => (
                <View key={item.link} style={{width: '31%'}}>
                  <PosterCard
                    index={idx}
                    width={106}
                    title={item.title}
                    image={item.poster}
                    rating={item.rating}
                    watched={isWatched(item.link)}
                    onPress={() =>
                      onOpenTitle({
                        link: item.link,
                        provider: item.provider,
                        poster: item.poster,
                        title: item.title,
                      })
                    }
                  />
                </View>
              ))}
            </View>
          )
        ) : tab === 'lists' ? (
          <View style={{marginTop: 20, gap: 12}}>
            {collections.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 32}}>
                {t('newListHint')}
              </Text>
            ) : (
              collections.map(c => (
                <View key={c.id}>
                  <GlassSurface radius={22} style={{padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12}}>
                    <View style={{flex: 1}}>
                      <Text style={{color: theme.text, fontSize: 16, fontWeight: '700'}}>{c.name}</Text>
                      <Text style={{color: theme.muted, fontSize: 12.5}}>
                        {c.itemLinks.length} {t('itemsCount')} {c.pinnedToHome ? `· ${t('pinnedToHome')}` : ''}
                      </Text>
                    </View>
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => togglePinCollection(c.id)}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        backgroundColor: c.pinnedToHome ? theme.navActiveBg : theme.glassStrong,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Pin size={16} color={c.pinnedToHome ? theme.navActiveText : theme.text} />
                    </AnimatedPressable>
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => deleteCollection(c.id)}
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
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={{marginTop: 20, gap: 10}}>
            {history.length > 0 ? (
              <Pressable
                onPress={clearHistory}
                style={{alignSelf: 'flex-end', marginBottom: 4}}>
                <Text style={{color: theme.danger, fontSize: 13, fontWeight: '700'}}>
                  {t('clearHistory')}
                </Text>
              </Pressable>
            ) : null}
            {history.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 32}}>
                {t('historyEmptyHint')}
              </Text>
            ) : (
              history.map((h, i) => (
                <View key={`${h.link}_${i}`}>
                  <AnimatedPressable
                    scaleTo={0.98}
                    onPress={() =>
                      onOpenTitle({
                        link: h.link,
                        provider: h.provider,
                        poster: h.poster,
                        title: h.title,
                      })
                    }>
                    <GlassSurface radius={20} style={{flexDirection: 'row', alignItems: 'center', padding: 10, gap: 12}}>
                      {h.poster ? (
                        <Image
                          source={{uri: h.poster}}
                          recyclingKey={h.poster}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          transition={0}
                          style={{width: 48, height: 68, borderRadius: 12}}
                        />
                      ) : null}
                      <View style={{flex: 1}}>
                        <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                          {h.title}
                        </Text>
                        <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                          {h.episodeTitle || t('movies')} · {h.watched ? t('watched') : `${Math.round((h.position / Math.max(1, h.duration)) * 100)}%`}
                        </Text>
                        <View style={{flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4}}>
                          <Clock size={12} color={theme.muted} />
                          <Text style={{color: theme.muted, fontSize: 11}}>
                            {new Date(h.updatedAt).toLocaleDateString()}
                          </Text>
                        </View>
                      </View>
                    </GlassSurface>
                  </AnimatedPressable>
                </View>
              ))
            )}
          </View>
        )}

        <SectionAdCard variant="card" />
      </ScrollView>

      <Modal visible={showNewCol} transparent animationType="none" statusBarTranslucent onRequestClose={() => setShowNewCol(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{flex: 1}}>
          <Animated.View
            entering={FadeIn.duration(180)}
            style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
            <Animated.View entering={FadeIn.duration(180).easing(Easing.bezier(0.32, 0.72, 0, 1))}>
              <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 14}}>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                  <Text style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>{t('newCollection')}</Text>
                  <Pressable onPress={() => setShowNewCol(false)}>
                    <X size={20} color={theme.text} />
                  </Pressable>
                </View>
                <TextInput
                  value={colName}
                  onChangeText={setColName}
                  placeholder={t('listNamePlaceholder')}
                  placeholderTextColor={theme.muted}
                  style={{
                    height: 48,
                    borderRadius: 16,
                    paddingHorizontal: 14,
                    backgroundColor: theme.glass,
                    borderWidth: 1,
                    borderColor: theme.border,
                    color: theme.text,
                    fontSize: 16,
                  }}
                />
                <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                  <Text style={{color: theme.text, fontWeight: '700'}}>{t('pinnedToHome')}</Text>
                  <GlassToggle value={pinHome} onValueChange={setPinHome} />
                </View>
                <AmberButton label={t('createList')} onPress={handleCreate} />
              </GlassSurface>
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </AmbientCanvas>
  );
};
