import React from 'react';
import {Text} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useLumeoTheme} from '../ThemeProvider';
import {AnimatedPressable} from './AnimatedPressable';

interface GlassChipProps {
  label: string;
  active?: boolean;
  onPress: () => void;
}

export const GlassChip: React.FC<GlassChipProps> = ({label, active = false, onPress}) => {
  const theme = useLumeoTheme();

  if (active) {
    return (
      <AnimatedPressable onPress={onPress} scaleTo={0.95}>
        <LinearGradient
          colors={[theme.amberStart, theme.amberEnd]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{
            height: 38,
            paddingHorizontal: 18,
            borderRadius: 19,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{color: theme.amberInk, fontSize: 13.5, fontWeight: '800', letterSpacing: -0.1}}>
            {label}
          </Text>
        </LinearGradient>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      scaleTo={0.95}
      style={{
        height: 38,
        paddingHorizontal: 18,
        borderRadius: 19,
        backgroundColor: theme.glass,
        borderWidth: 1,
        borderColor: theme.border,
        borderTopColor: theme.topHighlight,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '600'}}>{label}</Text>
    </AnimatedPressable>
  );
};
