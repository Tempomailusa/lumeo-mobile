import React from 'react';
import {Text, type ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {useLumeoTheme} from '../ThemeProvider';
import {AnimatedPressable} from './AnimatedPressable';

interface AmberButtonProps {
  label: string;
  icon?: React.ReactNode;
  onPress: () => void;
  height?: number;
  style?: ViewStyle;
  disabled?: boolean;
}

export const AmberButton: React.FC<AmberButtonProps> = ({
  label,
  icon,
  onPress,
  height = 50,
  style,
  disabled = false,
}) => {
  const theme = useLumeoTheme();

  return (
    <AnimatedPressable
      disabled={disabled}
      scaleTo={0.96}
      onPress={() => {
        if (settingsStorage.isHapticEnabled()) {
          ReactNativeHapticFeedback.trigger('impactLight', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        }
        onPress();
      }}
      style={[{opacity: disabled ? 0.5 : 1}, style]}>
      <LinearGradient
        colors={[theme.amberStart, theme.amberEnd]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={{
          height,
          borderRadius: height / 2,
          paddingHorizontal: 24,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: {width: 0, height: 6},
          elevation: 6,
        }}>
        {icon}
        <Text
          numberOfLines={1}
          style={{
            color: theme.amberInk,
            fontSize: 15,
            fontWeight: '800',
            letterSpacing: -0.2,
          }}>
          {label}
        </Text>
      </LinearGradient>
    </AnimatedPressable>
  );
};
