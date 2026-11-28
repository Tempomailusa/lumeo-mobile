import React from 'react';
import {Image, Pressable, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Pause, Play, X} from 'lucide-react-native';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useMiniPlayerStore} from '../../engine/player/playbackPrefsStore';

interface MiniPlayerBarProps {
  onExpand: () => void;
}

export const MiniPlayerBar: React.FC<MiniPlayerBarProps> = ({onExpand}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const {active, togglePaused, dismiss} = useMiniPlayerStore();

  if (!active) return null;

  const pct =
    active.duration > 0
      ? Math.min(100, Math.round((active.position / active.duration) * 100))
      : 0;

  return (
    <Pressable
      onPress={onExpand}
      style={{
        position: 'absolute',
        left: 14,
        right: 14,
        bottom: Math.max(82, insets.bottom + 72),
        borderRadius: 22,
        backgroundColor: theme.sheet,
        borderWidth: 1,
        borderColor: theme.border,
        overflow: 'hidden',
        zIndex: 35,
        shadowColor: '#000',
        shadowOpacity: 0.4,
        shadowRadius: 16,
        elevation: 12,
      }}>
      <View style={{flexDirection: 'row', alignItems: 'center', padding: 8, gap: 10}}>
        {active.poster ? (
          <Image
            source={{uri: active.poster}}
            style={{width: 42, height: 42, borderRadius: 12}}
          />
        ) : null}
        <View style={{flex: 1}}>
          <Text numberOfLines={1} style={{color: theme.text, fontSize: 13.5, fontWeight: '700'}}>
            {active.title}
          </Text>
          <Text numberOfLines={1} style={{color: theme.muted, fontSize: 11.5}}>
            {active.subtitle || 'Tap to resume player'}
          </Text>
        </View>
        <Pressable
          onPress={togglePaused}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: theme.amberEnd,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {active.paused ? (
            <Play size={16} color={theme.amberInk} fill={theme.amberInk} />
          ) : (
            <Pause size={16} color={theme.amberInk} fill={theme.amberInk} />
          )}
        </Pressable>
        <Pressable
          onPress={dismiss}
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: theme.glass,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <X size={16} color={theme.text} />
        </Pressable>
      </View>
      <View style={{height: 3, backgroundColor: theme.glassStrong}}>
        <View style={{height: '100%', width: `${pct}%`, backgroundColor: theme.amberEnd}} />
      </View>
    </Pressable>
  );
};
