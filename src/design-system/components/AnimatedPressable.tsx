import React from 'react';
import {Pressable, type PressableProps, type StyleProp, type ViewStyle} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const AnimPressable = Animated.createAnimatedComponent(Pressable);

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export const AnimatedPressable: React.FC<AnimatedPressableProps> = ({
  scaleTo = 0.96,
  style,
  children,
  onPressIn,
  onPressOut,
  ...rest
}) => {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
    opacity: opacity.value,
  }));

  return (
    <AnimPressable
      onPressIn={e => {
        scale.value = withSpring(scaleTo, {damping: 18, stiffness: 320, mass: 0.7});
        opacity.value = withSpring(0.88, {damping: 20, stiffness: 320});
        onPressIn?.(e);
      }}
      onPressOut={e => {
        scale.value = withSpring(1, {damping: 16, stiffness: 260, mass: 0.7});
        opacity.value = withSpring(1, {damping: 20, stiffness: 260});
        onPressOut?.(e);
      }}
      style={[animStyle, style]}
      {...rest}>
      {children}
    </AnimPressable>
  );
};
