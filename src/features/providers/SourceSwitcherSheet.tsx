import React from 'react';
import {Image, Text, View} from 'react-native';
import {Plus} from 'lucide-react-native';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {GlassSheet} from '../../design-system/components/GlassSheet';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useT} from '../../engine/i18n/i18nStore';
import {useProviderStore} from '../../engine/providers/activeProviderStore';
import {showToast} from '../../design-system/components/ToastHost';

interface SourceSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  onOpenManager: () => void;
}

const TILE_HUES = ['#3B82F6', '#8B5CF6', '#10B981', '#F43F5E', '#6366F1', '#14B8A6'];

export const SourceSwitcherSheet: React.FC<SourceSwitcherSheetProps> = ({
  visible,
  onClose,
  onOpenManager,
}) => {
  const theme = useLumeoTheme();
  const {t} = useT();
  const {activeValue, setActive, getVisibleProviders} = useProviderStore();
  const providers = getVisibleProviders();

  return (
    <GlassSheet
      visible={visible}
      onClose={onClose}
      title={t('chooseSource')}
      subtitle={t('providerManagerSub')}>
      {providers.length === 0 ? (
        <View style={{alignItems: 'center', paddingVertical: 18}}>
          <Text style={{color: theme.muted, fontSize: 14, marginBottom: 14, textAlign: 'center'}}>
            {t('noProvidersInstalled')}
          </Text>
          <AnimatedPressable
            scaleTo={0.95}
            onPress={() => {
              onClose();
              onOpenManager();
            }}
            style={{
              height: 46,
              paddingHorizontal: 24,
              borderRadius: 23,
              backgroundColor: theme.navActiveBg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}>
            <Plus size={18} color={theme.navActiveText} />
            <Text style={{color: theme.navActiveText, fontWeight: '800', fontSize: 14.5}}>
              {t('providerManager')}
            </Text>
          </AnimatedPressable>
        </View>
      ) : (
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
          {providers.map((p, idx) => {
            const on = p.value === activeValue;
            return (
              <AnimatedPressable
                key={`${p.source?.author}:${p.value}`}
                scaleTo={0.94}
                onPress={() => {
                  onClose();
                  showToast(`Source: ${p.display_name}`);
                  setTimeout(() => {
                    setActive(p.value);
                  }, 95);
                }}
                style={{
                  width: '31%',
                  height: 78,
                  borderRadius: 20,
                  backgroundColor: on ? theme.accentSoft : theme.glass,
                  borderWidth: on ? 1.5 : 1,
                  borderColor: on ? theme.amberEnd : theme.border,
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
                  style={{
                    color: theme.text,
                    fontSize: 12.5,
                    fontWeight: '700',
                  }}>
                  {p.display_name}
                </Text>
              </AnimatedPressable>
            );
          })}

          <AnimatedPressable
            scaleTo={0.94}
            onPress={() => {
              onClose();
              onOpenManager();
            }}
            style={{
              width: '31%',
              height: 78,
              borderRadius: 20,
              backgroundColor: theme.glass,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}>
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: theme.glassStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Plus size={16} color={theme.text} />
            </View>
            <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>
              Manage
            </Text>
          </AnimatedPressable>
        </View>
      )}
    </GlassSheet>
  );
};
