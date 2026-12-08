import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {G, Path} from 'react-native-svg';

const VIEWBOX_WIDTH = 64;
const VIEWBOX_HEIGHT = 68;
const ARC_CENTER_X = 31.5;
const ARC_CENTER_Y = 37.9;
const RETURN_DURATION = 340;

const SeekArcIcon = ({size, color, isForward}: {size: number; color: string; isForward: boolean}) => (
  <Svg
    width={size}
    height={(size * VIEWBOX_HEIGHT) / VIEWBOX_WIDTH}
    viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
    fill="none"
    stroke={color}
    strokeWidth={3}
    strokeLinecap="round"
    strokeLinejoin="round">
    <G transform={isForward ? undefined : 'translate(64 0) scale(-1 1)'}>
      <Path d="M30.1 12.52A25.5 25.5 0 1 0 54 26.03" />
      <Path d="m25 5.5 8 7-8 7m8.5-15L40 12l-6.5 7.5" />
    </G>
  </Svg>
);

const VegaSeekButton: React.FC<{
  direction: 'backward' | 'forward';
  seekSeconds: number;
  onPress: () => void;
  resetControlTimeout: () => void;
  size?: number;
  skipTime?: number;
  visible: boolean;
}> = ({direction, seekSeconds, onPress, resetControlTimeout, size = 54, skipTime = 0, visible}) => {
  const isForward = direction === 'forward';
  const prevSkipRef = useRef(0);
  const [displaySkip, setDisplaySkip] = useState(0);
  const settleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pressSkip, setPressSkip] = useState(0);
  const pressSkipRef = useRef(0);
  const pressResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeSkip = skipTime > 0 ? skipTime : pressSkip;

  const rotation = useSharedValue(0);
  const iconScale = useSharedValue(1);
  const labelScale = useSharedValue(1);
  const labelTravel = useSharedValue(0);
  const opacity = useSharedValue(visible ? 1 : 0);
  const travelDistance = size * 0.85 * (isForward ? 1 : -1);

  const returnHome = useCallback(() => {
    cancelAnimation(labelTravel);
    labelTravel.value = withTiming(0, {
      duration: RETURN_DURATION,
      easing: Easing.inOut(Easing.cubic),
    });
  }, [labelTravel]);

  const kick = useCallback(() => {
    cancelAnimation(rotation);
    cancelAnimation(iconScale);
    cancelAnimation(labelScale);
    cancelAnimation(labelTravel);

    rotation.value = withSequence(
      withTiming(isForward ? 32 : -32, {duration: 110, easing: Easing.out(Easing.quad)}),
      withSpring(0, {damping: 12, stiffness: 200}),
    );
    iconScale.value = withSequence(
      withTiming(0.9, {duration: 70}),
      withSpring(1, {damping: 10, stiffness: 260}),
    );
    labelScale.value = withSequence(
      withTiming(1.24, {duration: 90}),
      withSpring(1, {damping: 11, stiffness: 220}),
    );
    labelTravel.value = withTiming(travelDistance, {
      duration: 150,
      easing: Easing.out(Easing.cubic),
    });
  }, [iconScale, isForward, labelScale, labelTravel, rotation, travelDistance]);

  useEffect(() => {
    if (settleTimeoutRef.current) {
      clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = null;
    }
    if (activeSkip > 0) {
      setDisplaySkip(activeSkip);
      if (activeSkip !== prevSkipRef.current) kick();
    } else if (prevSkipRef.current > 0) {
      returnHome();
      settleTimeoutRef.current = setTimeout(() => setDisplaySkip(0), RETURN_DURATION);
    }
    prevSkipRef.current = activeSkip;
  }, [activeSkip, kick, returnHome]);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, {duration: 110});
      return;
    }
    const hide = withTiming(0, {duration: 240});
    opacity.value = displaySkip > 0 ? withDelay(RETURN_DURATION, hide) : hide;
  }, [displaySkip, opacity, visible]);

  useEffect(
    () => () => {
      if (settleTimeoutRef.current) clearTimeout(settleTimeoutRef.current);
      if (pressResetRef.current) clearTimeout(pressResetRef.current);
    },
    [],
  );

  const handlePress = useCallback(() => {
    pressSkipRef.current += seekSeconds;
    setPressSkip(pressSkipRef.current);
    if (pressResetRef.current) clearTimeout(pressResetRef.current);
    pressResetRef.current = setTimeout(() => {
      pressSkipRef.current = 0;
      setPressSkip(0);
      pressResetRef.current = null;
    }, 700);
    onPress();
    resetControlTimeout();
  }, [onPress, resetControlTimeout, seekSeconds]);

  const height = (size * VIEWBOX_HEIGHT) / VIEWBOX_WIDTH;
  const centerX = isForward ? ARC_CENTER_X : VIEWBOX_WIDTH - ARC_CENTER_X;
  const labelOffsetX = size * (centerX / VIEWBOX_WIDTH - 0.5);
  const labelOffsetY = height * (ARC_CENTER_Y / VIEWBOX_HEIGHT - 0.5);

  const wrapperStyle = useAnimatedStyle(() => ({opacity: opacity.value}));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${rotation.value}deg`}, {scale: iconScale.value}],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: labelOffsetX + labelTravel.value},
      {translateY: labelOffsetY},
      {scale: labelScale.value},
    ],
  }));

  const isActive = displaySkip > 0;
  const color = isActive ? '#FFFFFF' : 'rgba(255,255,255,0.82)';

  return (
    <Animated.View style={wrapperStyle}>
      <Pressable
        disabled={!visible}
        onPress={handlePress}
        hitSlop={14}
        style={({pressed}) => [
          {
            width: 62,
            height: 62,
            borderRadius: 31,
            backgroundColor: 'rgba(20, 22, 28, 0.36)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.32)',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOffset: {width: 0, height: 6},
            shadowOpacity: 0.36,
            shadowRadius: 14,
          },
          pressed && {transform: [{scale: 0.92}], backgroundColor: 'rgba(255,255,255,0.22)'},
        ]}>
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.14)']}
          locations={[0, 0.42, 1]}
          start={{x: 0.05, y: 0}}
          end={{x: 0.92, y: 1}}
          style={StyleSheet.absoluteFill}
        />
        <View style={{width: size, height, alignItems: 'center', justifyContent: 'center'}}>
          <Animated.View style={iconStyle}>
            <SeekArcIcon size={size} color={color} isForward={isForward} />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: -size,
                right: -size,
                alignItems: 'center',
                justifyContent: 'center',
              },
              labelStyle,
            ]}>
            <Text
              numberOfLines={1}
              style={{
                color,
                fontSize: Math.max(13, size * 0.36),
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
                includeFontPadding: false,
                textAlign: 'center',
              }}>
              {isActive ? `${isForward ? '+' : '-'}${Math.floor(displaySkip)}` : `${seekSeconds}`}
            </Text>
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
};

export const VegaSeekControls: React.FC<{
  seekSeconds: number;
  onPressRewind: () => void;
  onPressForward: () => void;
  resetControlTimeout: () => void;
  showControls: boolean;
  skipFeedbackLeft: number;
  skipFeedbackRight: number;
  size?: number;
}> = ({
  seekSeconds,
  onPressRewind,
  onPressForward,
  resetControlTimeout,
  showControls,
  skipFeedbackLeft,
  skipFeedbackRight,
  size = 36,
}) => (
  <View
    pointerEvents={showControls ? 'box-none' : 'none'}
    style={{
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      paddingBottom: 24,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 48,
      zIndex: 28,
    }}>
    <VegaSeekButton
      direction="backward"
      seekSeconds={seekSeconds}
      onPress={onPressRewind}
      resetControlTimeout={resetControlTimeout}
      size={size}
      skipTime={skipFeedbackLeft}
      visible={showControls || skipFeedbackLeft > 0}
    />
    {/* Spacer matching 84px Liquid Glass Play/Pause center disc */}
    <View style={{width: 90}} pointerEvents="none" />
    <VegaSeekButton
      direction="forward"
      seekSeconds={seekSeconds}
      onPress={onPressForward}
      resetControlTimeout={resetControlTimeout}
      size={size}
      skipTime={skipFeedbackRight}
      visible={showControls || skipFeedbackRight > 0}
    />
  </View>
);
