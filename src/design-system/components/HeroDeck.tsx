import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Dimensions, Image, Pressable, Text, View} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {Check, Play, Plus} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useLumeoTheme} from '../ThemeProvider';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {AnimatedPressable} from './AnimatedPressable';
import {AmberButton} from './AmberButton';
import {HeroDeckSkeleton} from './Skeleton';

const SCREEN_W = Dimensions.get('window').width;
const CARD_W = Math.min(286, Math.round(SCREEN_W * 0.74));
const CARD_H = Math.round(CARD_W * 1.42);

export interface HeroDeckItem {
  id: string;
  title: string;
  image?: string;
  subtitle: string;
  saved?: boolean;
  onOpen: () => void;
  onToggleSave?: () => void;
}

interface HeroDeckProps {
  items: HeroDeckItem[];
  loading?: boolean;
  scrollY?: SharedValue<number>;
  onActiveChange?: (index: number, item: HeroDeckItem) => void;
}

export const HeroDeck: React.FC<HeroDeckProps> = ({
  items,
  loading = false,
  scrollY,
  onActiveChange,
}) => {
  const theme = useLumeoTheme();
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const dragX = useSharedValue(0);
  const dotFill = useSharedValue(0);
  const isAnimating = useSharedValue(false);

  const safeIdx = items.length > 0 ? activeIdx % items.length : 0;

  // Synchronously reset dragX in the exact React commit where safeIdx swaps
  // so there is zero 1-frame snapback jump between card 1 rising up and card 0 swapping.
  useLayoutEffect(() => {
    dragX.value = 0;
    isAnimating.value = false;
  }, [safeIdx, dragX, isAnimating]);

  useEffect(() => {
    if (items.length > 0 && onActiveChange) {
      onActiveChange(safeIdx, items[safeIdx]);
    }
  }, [safeIdx, items, onActiveChange]);

  const advanceBy = useCallback(
    (delta: number) => {
      if (items.length <= 1) return;
      setActiveIdx(prev => (prev + delta + items.length) % items.length);
    },
    [items.length],
  );

  const triggerTurn = useCallback(
    (dir: 1 | -1 = 1) => {
      if (items.length <= 1 || isAnimating.value) return;
      isAnimating.value = true;
      const targetX = dir > 0 ? -(CARD_W + 130) : CARD_W + 130;
      dragX.value = withTiming(targetX, {duration: 280}, finished => {
        if (finished) {
          runOnJS(advanceBy)(dir);
        } else {
          isAnimating.value = false;
        }
      });
    },
    [items.length, isAnimating, dragX, advanceBy],
  );

  // Auto-advance progress dot + 5s turn timer
  useEffect(() => {
    if (items.length <= 1 || isPaused) {
      dotFill.value = 0;
      return;
    }
    dotFill.value = 0;
    dotFill.value = withTiming(1, {duration: 5000});
    const timer = setTimeout(() => {
      triggerTurn(1);
    }, 5000);
    return () => clearTimeout(timer);
  }, [safeIdx, items.length, isPaused, dotFill, triggerTurn]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .failOffsetY([-14, 14])
        .onBegin(() => {
          runOnJS(setIsPaused)(true);
        })
        .onUpdate(e => {
          if (isAnimating.value || items.length <= 1) return;
          dragX.value = e.translationX;
        })
        .onEnd(e => {
          if (isAnimating.value || items.length <= 1) {
            runOnJS(setIsPaused)(false);
            return;
          }
          const fling = Math.abs(e.velocityX) > 480 && Math.abs(e.translationX) > 24;
          const threshold = Math.abs(e.translationX) > 78 || fling;
          if (threshold) {
            isAnimating.value = true;
            const outDir = e.translationX < 0 ? -1 : 1;
            const targetX = outDir * (CARD_W + 135);
            dragX.value = withTiming(targetX, {duration: 220}, finished => {
              if (finished) {
                runOnJS(advanceBy)(outDir < 0 ? 1 : -1);
              } else {
                isAnimating.value = false;
              }
              runOnJS(setIsPaused)(false);
            });
          } else {
            dragX.value = withSpring(0, {damping: 18, stiffness: 280});
            runOnJS(setIsPaused)(false);
          }
        })
        .onFinalize(() => {
          runOnJS(setIsPaused)(false);
        }),
    [items.length, dragX, isAnimating, advanceBy],
  );

  // Front card (k = 0): smooth translateX + rotateZ tilt + scale
  const frontCardStyle = useAnimatedStyle(() => {
    const rot = dragX.value / 24;
    const opacity = interpolate(
      Math.abs(dragX.value),
      [0, CARD_W * 0.85, CARD_W * 1.28],
      [1, 0.94, 0.25],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{translateX: dragX.value}, {rotateZ: `${rot}deg`}],
      opacity,
    };
  });

  // Parallax on front card poster matching movie app.html (-dx * 0.05, scale 1.07)
  const frontImageStyle = useAnimatedStyle(() => ({
    transform: [{translateX: -dragX.value * 0.05}, {scale: 1.07}],
  }));

  // Card 1 behind: smoothly slides UP from (-16px, scale 0.92) -> (0px, scale 1.0)
  const secondCardStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 175], [0, 1], Extrapolation.CLAMP);
    return {
      transform: [
        {translateY: interpolate(p, [0, 1], [-16, 0], Extrapolation.CLAMP)},
        {scale: interpolate(p, [0, 1], [0.92, 1.0], Extrapolation.CLAMP)},
      ],
    };
  });

  const secondDimStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 175], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [0, 1], [0.4, 0], Extrapolation.CLAMP),
    };
  });

  // Card 2 behind: rises from (-30px, scale 0.84) -> (-16px, scale 0.92)
  const thirdCardStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 175], [0, 1], Extrapolation.CLAMP);
    return {
      transform: [
        {translateY: interpolate(p, [0, 1], [-30, -16], Extrapolation.CLAMP)},
        {scale: interpolate(p, [0, 1], [0.84, 0.92], Extrapolation.CLAMP)},
      ],
    };
  });

  // Scroll recession of entire deck container
  const deckScrollStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const p = interpolate(scrollY.value, [0, 380], [0, 1], Extrapolation.CLAMP);
    return {
      transform: [
        {translateY: p * 36},
        {scale: interpolate(p, [0, 1], [1, 0.9], Extrapolation.CLAMP)},
      ],
      opacity: interpolate(p, [0, 1], [1, 0.45], Extrapolation.CLAMP),
    };
  });

  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${Math.round(dotFill.value * 100)}%`,
  }));

  if (items.length === 0) {
    return <HeroDeckSkeleton />;
  }

  const card0 = items[safeIdx];
  const card1 = items.length > 1 ? items[(safeIdx + 1) % items.length] : null;
  const card2 = items.length > 2 ? items[(safeIdx + 2) % items.length] : null;

  return (
    <Animated.View style={[{marginTop: 34, alignItems: 'center'}, deckScrollStyle]}>
      <GestureDetector gesture={panGesture}>
        <View style={{width: CARD_W, height: CARD_H, position: 'relative'}}>
          {/* Layer 2 (Furthest back) */}
          {card2 ? (
            <Animated.View
              key={`slot2_${card2.id}`}
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  width: CARD_W,
                  height: CARD_H,
                  borderRadius: 30,
                  overflow: 'hidden',
                  backgroundColor: '#16171E',
                  borderWidth: 1,
                  borderColor: theme.border,
                  zIndex: 1,
                },
                thirdCardStyle,
              ]}>
              {card2.image ? (
                <Image
                  source={{uri: card2.image}}
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
                />
              ) : null}
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(0,0,0,0.62)',
                }}
              />
            </Animated.View>
          ) : null}

          {/* Layer 1 (Directly behind — slides UP into front on drag/turn) */}
          {card1 ? (
            <Animated.View
              key={`slot1_${card1.id}`}
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  width: CARD_W,
                  height: CARD_H,
                  borderRadius: 30,
                  overflow: 'hidden',
                  backgroundColor: '#16171E',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.18)',
                  shadowColor: '#000',
                  shadowOpacity: 0.45,
                  shadowRadius: 24,
                  shadowOffset: {width: 0, height: 14},
                  elevation: 10,
                  zIndex: 2,
                },
                secondCardStyle,
              ]}>
              {card1.image ? (
                <Image
                  source={{uri: card1.image}}
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
                />
              ) : null}
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: '#000',
                  },
                  secondDimStyle,
                ]}
              />
            </Animated.View>
          ) : null}

          {/* Layer 0 (Front Interactive Card) */}
          <Animated.View
            key={`slot0_${card0.id}`}
            style={[
              {
                position: 'absolute',
                width: CARD_W,
                height: CARD_H,
                borderRadius: 30,
                overflow: 'hidden',
                backgroundColor: '#171820',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.22)',
                shadowColor: '#000',
                shadowOpacity: 0.55,
                shadowRadius: 28,
                shadowOffset: {width: 0, height: 18},
                elevation: 14,
                zIndex: 5,
              },
              frontCardStyle,
            ]}>
            <Pressable onPress={card0.onOpen} style={{flex: 1}}>
              {card0.image ? (
                <Animated.Image
                  source={{uri: card0.image}}
                  resizeMode="cover"
                  style={[{width: '100%', height: '100%'}, frontImageStyle]}
                />
              ) : null}
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.92)']}
                locations={[0.42, 0.72, 1]}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  bottom: 16,
                  alignItems: 'center',
                }}>
                <Text
                  numberOfLines={2}
                  style={{
                    color: '#FFFFFF',
                    fontSize: 23,
                    fontWeight: '800',
                    letterSpacing: -0.6,
                    lineHeight: 26,
                    textAlign: 'center',
                  }}>
                  {card0.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: 'rgba(255,255,255,0.78)',
                    fontSize: 12.5,
                    fontWeight: '600',
                    marginTop: 5,
                    marginBottom: 13,
                  }}>
                  {card0.subtitle}
                </Text>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                  <AmberButton
                    label="Watch Now"
                    height={44}
                    icon={<Play size={15} color={theme.amberInk} fill={theme.amberInk} />}
                    onPress={card0.onOpen}
                  />
                  {card0.onToggleSave ? (
                    <AnimatedPressable
                      scaleTo={0.92}
                      onPress={() => {
                        if (settingsStorage.isHapticEnabled()) {
                          ReactNativeHapticFeedback.trigger('impactLight');
                        }
                        card0.onToggleSave?.();
                      }}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        backgroundColor: 'rgba(255,255,255,0.18)',
                        borderWidth: 1,
                        borderColor: 'rgba(255,255,255,0.24)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      {card0.saved ? (
                        <Check size={18} color="#FFFFFF" strokeWidth={2.6} />
                      ) : (
                        <Plus size={18} color="#FFFFFF" strokeWidth={2.4} />
                      )}
                    </AnimatedPressable>
                  ) : null}
                </View>
              </View>
            </Pressable>
          </Animated.View>
        </View>
      </GestureDetector>

      {/* Progress Dots */}
      {items.length > 1 ? (
        <View style={{flexDirection: 'row', gap: 6, marginTop: 18, alignItems: 'center'}}>
          {items.map((_, i) => {
            const active = i === safeIdx;
            return (
              <Pressable
                key={i}
                hitSlop={8}
                onPress={() => {
                  setIsPaused(false);
                  setActiveIdx(i);
                }}
                style={{
                  height: 6,
                  width: active ? 30 : 6,
                  borderRadius: 6,
                  backgroundColor: theme.border,
                  overflow: 'hidden',
                }}>
                {active ? (
                  <Animated.View
                    style={[
                      {
                        height: '100%',
                        backgroundColor: theme.text,
                        borderRadius: 6,
                      },
                      progressBarStyle,
                    ]}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Animated.View>
  );
};
