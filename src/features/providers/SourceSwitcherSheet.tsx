import React from 'react';
import {Image, Pressable, Text, View} from 'react-native';
import {Plus} from 'lucide-react-native';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {showToast} from '../../design-system/components/ToastHost';

interface SourceSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  onOpenManager: () => void;
}

const TILE_HUES = ['#D97706', '#2563EB', '#059669', '#DC2626', '#7C3AED', '#0D9488'];

export const SourceSwitcherSheet: React.FC<SourceSwitcherSheetProps> = ({
  visible,
  onClose,
  onOpenManager,
}) => {
  const theme = useLumeoTheme();
  const {activeValue, setActive, getVisibleProviders} = useProviderStore();
  const providers = getVisibleProviders();

  return (
    <GlassSheet
      visible={visible}
      onClose={onClose}
      title="Choose source"
      subtitle="Titles and downloads come from the provider you pick.">
      {providers.length === 0 ? (
        <View style={{alignItems: 'center', paddingVertical: 18}}>
          <Text style={{color: theme.muted, fontSize: 14, marginBottom: 14}}>
            No providers installed yet. Add a source URL to fetch providers.
          </Text>
          <Pressable
            onPress={() => {
              onClose();
              onOpenManager();
            }}
            style={{
              height: 46,
              paddingHorizontal: 24,
              borderRadius: 23,
              backgroundColor: theme.amberEnd,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}>
            <Plus size={18} color={theme.amberInk} />
            <Text style={{color: theme.amberInk, fontWeight: '800', fontSize: 14.5}}>
              Open Provider Manager
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
          {providers.map((p, idx) => {
            const on = p.value === activeValue;
            return (
              <Pressable
                key={`${p.source?.author}:${p.value}`}
                onPress={() => {
                  setActive(p.value);
                  onClose();
                  showToast(`Source: ${p.display_name}`);
                }}
                style={{
                  width: '31%',
                  height: 78,
                  borderRadius: 20,
                  backgroundColor: on ? 'rgba(255,181,46,0.14)' : theme.glass,
                  borderWidth: on ? 2 : 1,
                  borderColor: on ? '#FFB52E' : theme.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                  gap: 6,
                }}>
                {p.icon ? (
                  <Image
                    source={{uri: p.icon}}
                    style={{width: 30, height: 30, borderRadius: 9}}
                  />
                ) : (
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 9,
                      backgroundColor: TILE_HUES[idx % TILE_HUES.length],
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{color: '#FFF', fontWeight: '800', fontSize: 14}}>
                      {p.display_name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                )}
                <Text
                  numberOfLines={1}
                  style={{color: theme.text, fontSize: 12.5, fontWeight: '700'}}>
                  {p.display_name}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => {
              onClose();
              onOpenManager();
            }}
            style={{
              width: '31%',
              height: 78,
              borderRadius: 20,
              backgroundColor: theme.glassStrong,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}>
            <Plus size={22} color={theme.amberEnd} />
            <Text style={{color: theme.text, fontSize: 12, fontWeight: '700'}}>
              Manage
            </Text>
          </Pressable>
        </View>
      )}
    </GlassSheet>
  );
};
