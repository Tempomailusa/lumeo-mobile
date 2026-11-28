import React, {useState} from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Clock, Pin, Plus, Trash2, X} from 'lucide-react-native';
import {AmbientCanvas} from '../../design-system/components/AmbientCanvas';
import {AmberButton} from '../../design-system/components/AmberButton';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {PosterCard} from '../../design-system/components/PosterCard';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useLibraryStore} from '../../engine/library/libraryStore';
import {NonIntrusiveBanner} from '../ads/adManager';

interface LibraryScreenProps {
  onOpenTitle: (params: {link: string; provider: string; poster?: string; title?: string}) => void;
  onBrowseHome: () => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({
  onOpenTitle,
  onBrowseHome,
}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const {
    saved,
    collections,
    history,
    isWatched,
    createCollection,
    togglePinCollection,
    deleteCollection,
    clearHistory,
  } = useLibraryStore();

  const [tab, setTab] = useState<'all' | 'lists' | 'history'>('all');
  const [showNewCol, setShowNewCol] = useState(false);
  const [colName, setColName] = useState('');
  const [pinHome, setPinHome] = useState(true);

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
          paddingBottom: 130,
        }}>
        <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16}}>
          <Text style={{color: theme.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.9}}>
            Library
          </Text>
          <Pressable
            onPress={() => setShowNewCol(true)}
            style={{
              height: 38,
              paddingHorizontal: 14,
              borderRadius: 19,
              backgroundColor: theme.glassStrong,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Plus size={16} color={theme.amberEnd} />
            <Text style={{color: theme.text, fontSize: 13, fontWeight: '700'}}>New list</Text>
          </Pressable>
        </View>

        {/* Segmented Control matching movie app.html */}
        <GlassSurface radius={24} style={{flexDirection: 'row', padding: 4, gap: 4}}>
          {[
            {id: 'all' as const, label: `Saved (${saved.length})`},
            {id: 'lists' as const, label: `Lists (${collections.length})`},
            {id: 'history' as const, label: `History (${history.length})`},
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
                  backgroundColor: on ? theme.text : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text
                  style={{
                    color: on ? theme.bg : theme.muted,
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
            <View style={{alignItems: 'center', marginTop: 64, paddingHorizontal: 20}}>
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: theme.amberEnd,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 18,
                }}>
                <Bookmark size={28} color={theme.amberInk} />
              </View>
              <Text style={{color: theme.text, fontSize: 24, fontWeight: '800'}}>
                Nothing saved yet
              </Text>
              <Text style={{color: theme.muted, fontSize: 14.5, textAlign: 'center', marginTop: 8, marginBottom: 22}}>
                Tap Save on any movie or series and it will appear right here.
              </Text>
              <AmberButton label="Browse new titles" onPress={onBrowseHome} />
            </View>
          ) : (
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20}}>
              {saved.map(item => (
                <View key={item.link} style={{width: '31%'}}>
                  <PosterCard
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
                Tap "+ New list" to create custom playlists and pin them to Home.
              </Text>
            ) : (
              collections.map(c => (
                <GlassSurface key={c.id} radius={22} style={{padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12}}>
                  <View style={{flex: 1}}>
                    <Text style={{color: theme.text, fontSize: 16, fontWeight: '700'}}>{c.name}</Text>
                    <Text style={{color: theme.muted, fontSize: 12.5}}>
                      {c.itemLinks.length} items {c.pinnedToHome ? '· Pinned to Home' : ''}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => togglePinCollection(c.id)}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: c.pinnedToHome ? theme.amberEnd : theme.glassStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Pin size={16} color={c.pinnedToHome ? theme.amberInk : theme.text} />
                  </Pressable>
                  <Pressable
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
                  </Pressable>
                </GlassSurface>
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
                  Clear History
                </Text>
              </Pressable>
            ) : null}
            {history.length === 0 ? (
              <Text style={{color: theme.muted, fontSize: 14, textAlign: 'center', marginTop: 32}}>
                Your watch timeline will appear here as you play titles.
              </Text>
            ) : (
              history.map((h, i) => (
                <Pressable
                  key={`${h.link}_${i}`}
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
                      <Image source={{uri: h.poster}} style={{width: 48, height: 68, borderRadius: 12}} />
                    ) : null}
                    <View style={{flex: 1}}>
                      <Text numberOfLines={1} style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
                        {h.title}
                      </Text>
                      <Text numberOfLines={1} style={{color: theme.muted, fontSize: 12}}>
                        {h.episodeTitle || 'Movie'} · {h.watched ? 'Watched' : `${Math.round((h.position / Math.max(1, h.duration)) * 100)}%`}
                      </Text>
                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4}}>
                        <Clock size={12} color={theme.muted} />
                        <Text style={{color: theme.muted, fontSize: 11}}>
                          {new Date(h.updatedAt).toLocaleDateString()}
                        </Text>
                      </View>
                    </View>
                  </GlassSurface>
                </Pressable>
              ))
            )}
          </View>
        )}

        <NonIntrusiveBanner />
      </ScrollView>

      <Modal visible={showNewCol} transparent animationType="fade" onRequestClose={() => setShowNewCol(false)}>
        <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'center', padding: 20}}>
          <GlassSurface strong radius={26} style={{backgroundColor: theme.sheet, padding: 20, gap: 14}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
              <Text style={{color: theme.text, fontSize: 20, fontWeight: '800'}}>New Collection</Text>
              <Pressable onPress={() => setShowNewCol(false)}>
                <X size={20} color={theme.text} />
              </Pressable>
            </View>
            <TextInput
              value={colName}
              onChangeText={setColName}
              placeholder="e.g. Weekend Watch, Family"
              placeholderTextColor={theme.muted}
              style={{
                height: 48,
                borderRadius: 16,
                paddingHorizontal: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                color: theme.text,
              }}
            />
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Text style={{color: theme.text, fontWeight: '700'}}>Pin to Home screen</Text>
              <Switch value={pinHome} onValueChange={setPinHome} />
            </View>
            <AmberButton label="Create Playlist" onPress={handleCreate} />
          </GlassSurface>
        </View>
      </Modal>
    </AmbientCanvas>
  );
};
