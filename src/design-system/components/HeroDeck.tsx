import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import {Bookmark, Check, Film, Play, Plus} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useLumeoTheme} from '../ThemeProvider';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {AnimatedPressable} from './AnimatedPressable';
import {AmberButton} from './AmberButton';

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
  scrollY?: SharedValue<number>;
  onActiveChange?: (index: number, item: HeroDeckItem) => void;
}

export const HeroDeck: React.FC<HeroDeckProps> = ({
  items,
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
  const activeIdxRef = useRef(safeIdx);
  activeIdxRef.current = safeIdx;

  useEffect(() => {
    if (items.length > 0 && onActiveChange) {
      onActiveChange(safeIdx, items[safeIdx]);
    }
  }, [safeIdx, items, onActiveChange]);

  const advanceBy = useCallback(
    (delta: number) => {
      if (items.length <= 1) return;
      setActiveIdx(prev => (prev + delta + items.length) % items.length);
      dragX.value = 0;
      isAnimating.value = false;
    },
    [items.length, dragX, isAnimating],
  );

  const triggerTurn = useCallback(
    (dir: 1 | -1 = 1) => {
      if (items.length <= 1 || isAnimating.value) return;
      isAnimating.value = true;
      const targetX = dir > 0 ? -(CARD_W + 120) : CARD_W + 120;
      dragX.value = withTiming(targetX, {duration: 280}, finished => {
        if (finished) {
          runOnJS(advanceBy)(dir);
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
        .activeOffsetX([-10, 10])
        .failOffsetY([-12, 12])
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
          const fling = Math.abs(e.velocityX) > 520 && Math.abs(e.translationX) > 28;
          const threshold = Math.abs(e.translationX) > 84 || fling;
          if (threshold) {
            isAnimating.value = true;
            const outDir = e.translationX < 0 ? -1 : 1;
            const targetX = outDir * (CARD_W + 140);
            dragX.value = withTiming(targetX, {duration: 240}, finished => {
              if (finished) {
                runOnJS(advanceBy)(outDir < 0 ? 1 : -1);
                runOnJS(setIsPaused)(false);
              }
            });
          } else {
            dragX.value = withSpring(0, {damping: 18, stiffness: 260});
            runOnJS(setIsPaused)(false);
          }
        }),
    [items.length, dragX, isAnimating, advanceBy],
  );

  // Front card (k = 0): follows finger drag + tilts + fades slightly at fly-out
  const frontCardStyle = useAnimatedStyle(() => {
    const rot = dragX.value / 24;
    const opacity = interpolate(
      Math.abs(dragX.value),
      [0, CARD_W * 0.9, CARD_W * 1.3],
      [1, 0.92, 0.25],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{translateX: dragX.value}, {rotateZ: `${rot}deg`}],
      opacity,
    };
  });

  // Card 1 behind: smoothly rises from behind (-16px, scale 0.92) -> front (0px, scale 1.0)
  const secondCardStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 180], [0, 1], Extrapolation.CLAMP);
    const ty = interpolate(p, [0, 1], [-16, 0], Extrapolation.CLAMP);
    const sc = interpolate(p, [0, 1], [0.92, 1.0], Extrapolation.CLAMP);
    return {
      transform: [{translateY: ty}, {scale: sc}],
    };
  });

  const secondDimStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 180], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [0, 1], [0.42, 0], Extrapolation.CLAMP),
    };
  });

  // Card 2 behind: rises from (-30px, scale 0.84) -> (-16px, scale 0.92)
  const thirdCardStyle = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(dragX.value), [0, 180], [0, 1], Extrapolation.CLAMP);
    const ty = interpolate(p, [0, 1], [-30, -16], Extrapolation.CLAMP);
    const sc = interpolate(p, [0, 1], [0.84, 0.92], Extrapolation.CLAMP);
    return {
      transform: [{translateY: ty}, {scale: sc}],
    };
  });

  // Scroll recession of the whole deck container
  const deckScrollStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const p = interpolate(scrollY.value, [0, 380], [0, 1], Extrapolation.CLAMP);
    return {
      transform: [
        {translateY: p * 38},
        {scale: interpolate(p, [0, 1], [1, 0.9], Extrapolation.CLAMP)},
      ],
      opacity: interpolate(p, [0, 1], [1, 0.45], Extrapolation.CLAMP),
    };
  });

  const progressBarStyle = useAnimatedStyle(() => ({
    width: `${Math.round(dotFill.value * 100)}%`,
  }));

  if (items.length === 0) {
    // Sleek stacked frosted placeholder deck instead of a single gray rectangle
    return (
      <View style={{marginTop: 34, alignItems: 'center'}}>
        <View style={{width: CARD_W, height: CARD_H, position: 'relative', alignItems: 'center'}}>
          {[2, 1, 0].map(layer => (
            <View
              key={layer}
              style={{
                position: 'absolute',
                width: CARD_W,
                height: CARD_H,
                borderRadius: 30,
                backgroundColor: layer === 0 ? theme.glassStrong : theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                borderTopColor: theme.topHighlight,
                transform: [
                  {translateY: layer === 2 ? -28 : layer === 1 ? -14 : 0},
                  {scale: layer === 2 ? 0.84 : layer === 1 ? 0.92 : 1},
                ],
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 24,
              }}>
              {layer === 0 ? (
                <View style={{alignItems: 'center', gap: 10}}>
                  <View
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 30,
                      backgroundColor: theme.glass,
                      borderWidth: 1,
                      borderColor: theme.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Film size={26} color={theme.text} />
                  </View>
                  <Text
                    style={{
                      color: theme.text,
                      fontSize: 20,
                      fontWeight: '800',
                      letterSpacing: -0.4,
                      textAlign: 'center',
                    }}>
                    Lumeo Cinema
                  </Text>
                  <Text
                    style={{
                      color: theme.muted,
                      fontSize: 13,
                      textAlign: 'center',
                      lineHeight: 19,
                    }}>
                    Connect a source in Provider Manager or pull to load trending movies.
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    );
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
                <Image
                  source={{uri: card0.image}}
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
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
                  dragX.value = 0;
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
