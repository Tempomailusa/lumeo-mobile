import React, {useEffect} from 'react';
import {StyleSheet, View} from 'react-native';
import Svg, {Circle, Defs, LinearGradient as SvgGradient, Path, Stop} from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

interface LumeoStreamLoaderProps {
  size?: number;
  accentColor?: string;
}

/**
 * Custom Lumeo optical-lens stream loader SVG with dual counter-rotating
 * aperture arcs and a breathing prism core.
 */
export const LumeoStreamLoader: React.FC<LumeoStreamLoaderProps> = ({
  size = 96,
  accentColor = '#FFFFFF',
}) => {
  const outerSpin = useSharedValue(0);
  const innerSpin = useSharedValue(0);
  const pulse = useSharedValue(0.94);

  useEffect(() => {
    outerSpin.value = withRepeat(
      withTiming(360, {duration: 1500, easing: Easing.linear}),
      -1,
      false,
    );
    innerSpin.value = withRepeat(
      withTiming(-360, {duration: 2400, easing: Easing.linear}),
      -1,
      false,
    );
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.06, {duration: 900, easing: Easing.inOut(Easing.ease)}),
        withTiming(0.94, {duration: 900, easing: Easing.inOut(Easing.ease)}),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(outerSpin);
      cancelAnimation(innerSpin);
      cancelAnimation(pulse);
    };
  }, [outerSpin, innerSpin, pulse]);

  const outerStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${outerSpin.value}deg`}],
  }));

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${innerSpin.value}deg`}],
  }));

  const coreStyle = useAnimatedStyle(() => ({
    transform: [{scale: pulse.value}],
  }));

  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
      {/* Outer luminous orbital arc */}
      <Animated.View style={[StyleSheet.absoluteFill, outerStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Defs>
            <SvgGradient id="lumeoArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={accentColor} stopOpacity="1" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.15" />
            </SvgGradient>
          </Defs>
          <Circle
            cx="50"
            cy="50"
            r="43"
            fill="rgba(255,255,255,0.04)"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="2.5"
          />
          <Circle
            cx="50"
            cy="50"
            r="43"
            fill="none"
            stroke="url(#lumeoArcGrad)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="110 170"
          />
        </Svg>
      </Animated.View>

      {/* Inner counter-rotating optical shutter ring */}
      <Animated.View style={[StyleSheet.absoluteFill, innerStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle
            cx="50"
            cy="50"
            r="30"
            fill="none"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="34 28"
          />
        </Svg>
      </Animated.View>

      {/* Center breathing optical play prism */}
      <Animated.View style={[StyleSheet.absoluteFill, coreStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle cx="50" cy="50" r="18" fill="rgba(255,255,255,0.1)" />
          <Path
            d="M44.5 40.8 C44.5 39.2 46.2 38.2 47.6 39.0 L61.2 47.2 C62.5 48.0 62.5 49.9 61.2 50.7 L47.6 58.9 C46.2 59.7 44.5 58.7 44.5 57.1 Z"
            fill="#FFFFFF"
          />
        </Svg>
      </Animated.View>
    </View>
  );
};
