import React, {useEffect} from 'react';
import {Dimensions, ScrollView, View, type ViewStyle} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {useLumeoTheme} from '../ThemeProvider';
import {RADIUS} from '../tokens';

const SCREEN_W = Dimensions.get('window').width;
const CARD_W = Math.min(286, Math.round(SCREEN_W * 0.74));
const CARD_H = Math.round(CARD_W * 1.42);

interface ShimmerBoxProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

const useSharedShimmerStyle = () => {
  const pulse = useSharedValue(0.5);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.88, {duration: 750, easing: Easing.inOut(Easing.sin)}),
        withTiming(0.42, {duration: 750, easing: Easing.inOut(Easing.sin)}),
      ),
      -1,
      false,
    );
  }, [pulse]);
  return useAnimatedStyle(() => ({opacity: pulse.value}));
};

export const ShimmerBox: React.FC<ShimmerBoxProps> = React.memo(
  ({width, height, borderRadius = 16, style}) => {
    const theme = useLumeoTheme();
    return (
      <View
        style={[
          {
            width,
            height,
            borderRadius,
            backgroundColor: theme.glassStrong,
          },
          style,
        ]}
      />
    );
  },
);

export const HeroDeckSkeleton: React.FC = () => {
  const theme = useLumeoTheme();
  const pulseStyle = useSharedShimmerStyle();
  return (
    <Animated.View style={[{marginTop: 34, alignItems: 'center'}, pulseStyle]}>
      <View style={{width: CARD_W, height: CARD_H, position: 'relative', alignItems: 'center'}}>
        <View
          style={{
            position: 'absolute',
            width: CARD_W,
            height: CARD_H,
            borderRadius: 30,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            transform: [{translateY: -28}, {scale: 0.84}],
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: CARD_W,
            height: CARD_H,
            borderRadius: 30,
            backgroundColor: theme.glassStrong,
            borderWidth: 1,
            borderColor: theme.border,
            transform: [{translateY: -15}, {scale: 0.92}],
          }}
        />
        <ShimmerBox width={CARD_W} height={CARD_H} borderRadius={30} />
      </View>
    </Animated.View>
  );
};

export const PosterRailSkeleton: React.FC<{titleWidth?: number}> = ({titleWidth = 130}) => {
  const pulseStyle = useSharedShimmerStyle();
  return (
    <Animated.View style={[{marginTop: 28}, pulseStyle]}>
      <ShimmerBox width={titleWidth} height={22} borderRadius={10} style={{marginBottom: 14}} />
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        style={{marginHorizontal: -18}}
        contentContainerStyle={{paddingHorizontal: 18, gap: 13}}>
        {[0, 1, 2, 3, 4].map(i => (
          <View key={i} style={{width: 116, gap: 8}}>
            <ShimmerBox width={116} height={174} borderRadius={RADIUS.poster} />
            <ShimmerBox width={92} height={13} borderRadius={6} />
            <ShimmerBox width={54} height={11} borderRadius={6} />
          </View>
        ))}
      </ScrollView>
    </Animated.View>
  );
};
