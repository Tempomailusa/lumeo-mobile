import React, {useEffect} from 'react';
import {Pressable} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {useLumeoTheme} from '../ThemeProvider';

interface GlassToggleProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  activeTrackColor?: string;
  activeThumbColor?: string;
}

export const GlassToggle: React.FC<GlassToggleProps> = ({
  value,
  onValueChange,
  disabled,
  activeTrackColor,
  activeThumbColor,
}) => {
  const theme = useLumeoTheme();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(value ? 1 : 0, {
      damping: 18,
      stiffness: 260,
      mass: 0.75,
    });
  }, [value, progress]);

  const trackOffColor = theme.mode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(22,22,28,0.14)';
  const trackOnColor =
    activeTrackColor ||
    (theme.accentName === 'White' && theme.mode === 'dark' ? '#FFFFFF' : theme.amberEnd);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [trackOffColor, trackOnColor]),
  }));

  const resolvedActiveThumb =
    activeThumbColor ||
    (theme.accentName === 'White' && theme.mode === 'dark' ? '#111217' : '#FFFFFF');

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{translateX: progress.value * 20}],
    backgroundColor: progress.value > 0.5 ? resolvedActiveThumb : '#FFFFFF',
  }));

  return (
    <Pressable
      hitSlop={8}
      disabled={disabled}
      style={{opacity: disabled ? 0.48 : 1}}
      accessibilityRole="switch"
      accessibilityState={{checked: value, disabled: Boolean(disabled)}}
      onPress={() => {
        if (disabled) return;
        if (settingsStorage.isHapticEnabled()) {
          ReactNativeHapticFeedback.trigger('selection', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        }
        onValueChange(!value);
      }}>
      <Animated.View
        style={[
          {
            width: 50,
            height: 30,
            borderRadius: 15,
            padding: 3,
            borderWidth: 1,
            borderColor: value ? 'transparent' : theme.border,
            justifyContent: 'center',
          },
          trackStyle,
        ]}>
        <Animated.View
          style={[
            {
              width: 22,
              height: 22,
              borderRadius: 11,
              shadowColor: '#000',
              shadowOpacity: 0.3,
              shadowRadius: 4,
              shadowOffset: {width: 0, height: 2},
              elevation: 3,
            },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
};
