import React from 'react';
import {Pressable, type PressableProps, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const AnimPressable = Animated.createAnimatedComponent(Pressable);

const SPRING_IN = {damping: 20, stiffness: 380, mass: 0.6};
const SPRING_OUT = {damping: 18, stiffness: 300, mass: 0.65};

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const AnimatedPressable: React.FC<AnimatedPressableProps> = React.memo(
  ({scaleTo = 0.96, style, children, onPressIn, onPressOut, ...rest}) => {
    const scale = useSharedValue(1);

    const animStyle = useAnimatedStyle(() => ({
      transform: [{scale: scale.value}],
    }));

    return (
      <AnimPressable
        onPressIn={e => {
          scale.value = withSpring(scaleTo, SPRING_IN);
          onPressIn?.(e);
        }}
        onPressOut={e => {
          scale.value = withSpring(1, SPRING_OUT);
          onPressOut?.(e);
        }}
        style={[animStyle, style]}
        {...rest}>
        {children}
      </AnimPressable>
    );
  },
);
