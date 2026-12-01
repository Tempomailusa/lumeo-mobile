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

      {/* Center breathing Lumeo 4-point star emblem */}
      <Animated.View style={[StyleSheet.absoluteFill, coreStyle]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle cx="50" cy="50" r="19" fill="rgba(255,255,255,0.08)" />
          <Path
            d="M50 22 C52.8 40 60 47.2 78 50 C60 52.8 52.8 60 50 78 C47.2 60 40 52.8 22 50 C40 47.2 47.2 40 50 22 Z"
            fill="url(#lumeoArcGrad)"
          />
          <Circle cx="50" cy="50" r="4.5" fill="#FFFFFF" opacity="0.95" />
        </Svg>
      </Animated.View>
    </View>
  );
};
