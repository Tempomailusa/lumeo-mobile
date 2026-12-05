import React, {useState} from 'react';
import {Pressable, type PressableProps, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {isTV} from '../../engine/utils/isTv';

const AnimPressable = Animated.createAnimatedComponent(Pressable);

const EASE_PRESS = Easing.bezier(0.25, 0.1, 0.25, 1);
const LIQUID_SPRING = {damping: 22, stiffness: 460, mass: 0.45};

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const AnimatedPressable: React.FC<AnimatedPressableProps> = React.memo(
  ({scaleTo = 0.96, style, children, onPressIn, onPressOut, onFocus, onBlur, ...rest}) => {
    const scale = useSharedValue(1);
    const [tvFocused, setTvFocused] = useState(false);

    const animStyle = useAnimatedStyle(() => ({
      transform: [{scale: scale.value}],
    }));

    return (
      <AnimPressable
        hitSlop={4}
        onPressIn={e => {
          scale.value = withTiming(scaleTo, {duration: 48, easing: EASE_PRESS});
          onPressIn?.(e);
        }}
        onPressOut={e => {
          scale.value = withSpring(isTV && tvFocused ? 1.04 : 1, LIQUID_SPRING);
          onPressOut?.(e);
        }}
        onFocus={e => {
          if (isTV) {
            setTvFocused(true);
            scale.value = withSpring(1.04, LIQUID_SPRING);
          }
          onFocus?.(e);
        }}
        onBlur={e => {
          if (isTV) {
            setTvFocused(false);
            scale.value = withSpring(1, LIQUID_SPRING);
          }
          onBlur?.(e);
        }}
        style={[
          animStyle,
          style,
          isTV && tvFocused
            ? {
                borderWidth: 2,
                borderColor: '#F59E0B',
              }
            : null,
        ]}
        {...rest}>
        {children}
      </AnimPressable>
    );
  },
);
