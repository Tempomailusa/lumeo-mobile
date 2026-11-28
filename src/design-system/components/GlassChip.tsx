import React from 'react';
import {Pressable, Text} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassChipProps {
  label: string;
  active?: boolean;
  onPress: () => void;
}

export const GlassChip: React.FC<GlassChipProps> = ({label, active = false, onPress}) => {
  const theme = useLumeoTheme();

  if (active) {
    return (
      <Pressable onPress={onPress}>
        <LinearGradient
          colors={[theme.amberStart, theme.amberEnd]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{
            height: 40,
            paddingHorizontal: 20,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{color: theme.amberInk, fontSize: 14, fontWeight: '800'}}>
            {label}
          </Text>
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => ({
        height: 40,
        paddingHorizontal: 20,
        borderRadius: 20,
        backgroundColor: theme.glass,
        borderWidth: 1,
        borderColor: theme.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.78 : 1,
      })}>
      <Text style={{color: theme.text, fontSize: 14, fontWeight: '600'}}>{label}</Text>
    </Pressable>
  );
};
