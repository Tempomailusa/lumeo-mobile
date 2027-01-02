import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Dimensions, Pressable, Text, View} from 'react-native';
import {Image} from 'expo-image';
import {useIsFocused} from '@react-navigation/native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Easing,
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
import {Bookmark, Play} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useT} from '../../engine/i18n/i18nStore';
import {sanitizeDisplayTitle} from '../../engine/providers/sourceMatcher';
import {useLumeoTheme} from '../ThemeProvider';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {AnimatedPressable} from './AnimatedPressable';
import {AmberButton} from './AmberButton';
import {HeroDeckSkeleton} from './Skeleton';

const AnimatedExpoImage = Animated.createAnimatedComponent(Image);

const SCREEN_W = Dimensions.get('window').width;
const CARD_W = Math.min(284, Math.round(SCREEN_W * 0.74));
const CARD_H = Math.round(CARD_W * 1.42);
const EASE_CALM = Easing.bezier(0.22, 1, 0.36, 1);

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

interface DeckCardLayerProps {
  item: HeroDeckItem;
  itemIndex: number;
  count: number;
  activeIdxSV: SharedValue<number>;
  dragX: SharedValue<number>;
  isFront: boolean;
  borderColor: string;
  navActiveBg: string;
  navActiveText: string;
  showSave: boolean;
}

const DeckCardLayer: React.FC<DeckCardLayerProps> = React.memo(
  ({
    item,
    itemIndex,
    count,
    activeIdxSV,
    dragX,
    isFront,
    borderColor,
    navActiveBg,
    navActiveText,
    showSave,
  }) => {
    const {t} = useT();
    const cardStyle = useAnimatedStyle(() => {
      const slot = ((itemIndex - activeIdxSV.value) % count + count) % count;
      const p = interpolate(
        Math.abs(dragX.value),
        [0, 175],
        [0, 1],
        Extrapolation.CLAMP,
      );

      if (slot === 0) {
        const rot = dragX.value / 22;
        const opacity = interpolate(
          Math.abs(dragX.value),
          [0, CARD_W * 0.85, CARD_W * 1.32],
          [1, 0.94, 0.15],
          Extrapolation.CLAMP,
        );
        return {
          zIndex: 5,
          opacity,
          transform: [
            {translateX: dragX.value},
            {translateY: 0},
            {scale: 1},
            {rotateZ: `${rot}deg`},
          ],
        };
      }

      if (slot === 1) {
        return {
          zIndex: 4,
          opacity: interpolate(p, [0, 1], [0.68, 1], Extrapolation.CLAMP),
          transform: [
            {translateX: 0},
            {translateY: interpolate(p, [0, 1], [-16, 0], Extrapolation.CLAMP)},
            {scale: interpolate(p, [0, 1], [0.92, 1], Extrapolation.CLAMP)},
            {rotateZ: '0deg'},
          ],
        };
      }

      if (slot === 2) {
        return {
          zIndex: 3,
          opacity: interpolate(p, [0, 1], [0.4, 0.68], Extrapolation.CLAMP),
          transform: [
            {translateX: 0},
            {translateY: interpolate(p, [0, 1], [-30, -16], Extrapolation.CLAMP)},
            {scale: interpolate(p, [0, 1], [0.84, 0.92], Extrapolation.CLAMP)},
            {rotateZ: '0deg'},
          ],
        };
      }

      return {
        zIndex: 1,
        opacity: 0,
        transform: [
          {translateX: 0},
          {translateY: -34},
          {scale: 0.78},
          {rotateZ: '0deg'},
        ],
      };
    }, [itemIndex, count]);

    const imageParallaxStyle = useAnimatedStyle(() => {
      const slot = ((itemIndex - activeIdxSV.value) % count + count) % count;
      if (slot !== 0) {
        return {transform: [{translateX: 0}, {scale: 1.06}]};
      }
      return {
        transform: [{translateX: -dragX.value * 0.05}, {scale: 1.07}],
      };
    }, [itemIndex, count]);

    const overlayInfoStyle = useAnimatedStyle(() => {
      const slot = ((itemIndex - activeIdxSV.value) % count + count) % count;
      const p = interpolate(
        Math.abs(dragX.value),
        [0, 140],
        [0, 1],
        Extrapolation.CLAMP,
      );
      if (slot === 0) return {opacity: 1};
      if (slot === 1) return {opacity: p};
      return {opacity: 0};
    }, [itemIndex, count]);

    return (
      <Animated.View
        pointerEvents={isFront ? 'auto' : 'none'}
        style={[
          {
            position: 'absolute',
            width: CARD_W,
            height: CARD_H,
            borderRadius: 30,
            overflow: 'hidden',
            backgroundColor: '#16171E',
            borderWidth: 1,
            borderColor: isFront ? 'rgba(255,255,255,0.22)' : borderColor,
          },
          cardStyle,
        ]}>
        <Pressable onPress={item.onOpen} style={{flex: 1}}>
          {item.image ? (
            <AnimatedExpoImage
              source={{uri: item.image}}
              recyclingKey={item.image}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
              style={[{width: '100%', height: '100%'}, imageParallaxStyle]}
            />
          ) : null}

          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.42)', 'rgba(0,0,0,0.92)']}
            locations={[0.42, 0.72, 1]}
            style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
          />

          <Animated.View
            style={[
              {
                position: 'absolute',
                left: 16,
                right: 16,
                bottom: 18,
                alignItems: 'center',
              },
              overlayInfoStyle,
            ]}>
            <Text
              numberOfLines={2}
              style={{
                color: '#FFFFFF',
                fontSize: 25,
                fontWeight: '800',
                letterSpacing: -0.7,
                lineHeight: 28,
                textAlign: 'center',
                textTransform: 'uppercase',
              }}>
              {sanitizeDisplayTitle(item.title) || item.title}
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
              {item.subtitle}
            </Text>

            <View style={{flexDirection: 'row', gap: 10, alignItems: 'center'}}>
              <AmberButton
                label={t('watchNow')}
                height={44}
                onPress={item.onOpen}
                style={{paddingHorizontal: 26}}
                icon={<Play size={15} color={navActiveText} fill={navActiveText} />}
              />
              {showSave && item.onToggleSave ? (
                <AnimatedPressable
                  scaleTo={0.9}
                  accessibilityRole="button"
                  accessibilityLabel={item.saved ? t('saved') : t('save')}
                  onPress={() => {
                    if (settingsStorage.isHapticEnabled()) {
                      ReactNativeHapticFeedback.trigger('selection', {
                        enableVibrateFallback: true,
                        ignoreAndroidSystemSettings: false,
                      });
                    }
                    item.onToggleSave?.();
                  }}
                  style={{
                    height: 44,
                    paddingHorizontal: item.saved ? 14 : 0,
                    minWidth: item.saved ? 84 : 44,
                    borderRadius: 22,
                    backgroundColor: item.saved
                      ? navActiveBg
                      : 'rgba(255,255,255,0.2)',
                    borderWidth: 1,
                    borderColor: item.saved ? navActiveBg : 'rgba(255,255,255,0.32)',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 5,
                  }}>
                  {item.saved ? (
                    <>
                      <Bookmark size={16} color={navActiveText} fill={navActiveText} strokeWidth={2.2} />
                      <Text style={{color: navActiveText, fontSize: 12.5, fontWeight: '800'}}>
                        {t('saved')}
                      </Text>
                    </>
                  ) : (
                    <Bookmark size={18} color="#FFFFFF" strokeWidth={2.2} />
                  )}
                </AnimatedPressable>
              ) : null}
            </View>
          </Animated.View>
        </Pressable>
      </Animated.View>
    );
  },
);

export const HeroDeck: React.FC<HeroDeckProps> = React.memo(
  ({items, onActiveChange}) => {
    const theme = useLumeoTheme();
    const isFocused = useIsFocused();
    const deckItems = useMemo(() => items.slice(0, 6), [items]);
    const count = deckItems.length;

    const [activeIdx, setActiveIdx] = useState(0);
    const [isPaused, setIsPaused] = useState(false);

    const activeIdxSV = useSharedValue(0);
    const dragX = useSharedValue(0);
    const dotFill = useSharedValue(0);
    const isAnimating = useSharedValue(false);

    const safeIdx = count > 0 ? activeIdx % count : 0;
    const firstItemId = deckItems[0]?.id;

    // Reset index smoothly if data source reloads
    useEffect(() => {
      activeIdxSV.value = 0;
      dragX.value = 0;
      isAnimating.value = false;
      setActiveIdx(0);
    }, [count, firstItemId, activeIdxSV, dragX, isAnimating]);

    useEffect(() => {
      if (count > 0 && onActiveChange) {
        onActiveChange(safeIdx, deckItems[safeIdx]);
      }
    }, [safeIdx, count, deckItems, onActiveChange]);

    const triggerTurn = useCallback(
      (dir: 1 | -1 = 1) => {
        if (count <= 1 || isAnimating.value) return;
        isAnimating.value = true;
        const targetX = dir > 0 ? -(CARD_W + 135) : CARD_W + 135;
        dragX.value = withTiming(
          targetX,
          {duration: 280, easing: EASE_CALM},
          finished => {
            'worklet';
            if (finished) {
              const next = (activeIdxSV.value + dir + count) % count;
              activeIdxSV.value = next;
              dragX.value = 0;
              isAnimating.value = false;
              runOnJS(setActiveIdx)(next);
            } else {
              isAnimating.value = false;
            }
          },
        );
      },
      [count, isAnimating, dragX, activeIdxSV],
    );

    // Auto-advance timer & dot bar
    useEffect(() => {
      if (count <= 1 || isPaused || !isFocused) {
        dotFill.value = 0;
        return;
      }
      dotFill.value = 0;
      dotFill.value = withTiming(1, {duration: 5000});
      const timer = setTimeout(() => {
        triggerTurn(1);
      }, 5000);
      return () => clearTimeout(timer);
    }, [safeIdx, count, isPaused, isFocused, dotFill, triggerTurn]);

    const panGesture = useMemo(
      () =>
        Gesture.Pan()
          .activeOffsetX([-8, 8])
          .failOffsetY([-14, 14])
          .onBegin(() => {
            runOnJS(setIsPaused)(true);
          })
          .onUpdate(e => {
            if (isAnimating.value || count <= 1) return;
            dragX.value = e.translationX;
          })
          .onEnd(e => {
            if (isAnimating.value || count <= 1) {
              runOnJS(setIsPaused)(false);
              return;
            }
            const fling =
              Math.abs(e.velocityX) > 450 && Math.abs(e.translationX) > 22;
            const threshold = Math.abs(e.translationX) > 74 || fling;
            if (threshold) {
              isAnimating.value = true;
              const outDir = e.translationX < 0 ? -1 : 1;
              const step = outDir < 0 ? 1 : -1;
              const targetX = outDir * (CARD_W + 140);
              dragX.value = withTiming(
                targetX,
                {duration: 210, easing: EASE_CALM},
                finished => {
                  'worklet';
                  if (finished) {
                    const next = (activeIdxSV.value + step + count) % count;
                    activeIdxSV.value = next;
                    dragX.value = 0;
                    isAnimating.value = false;
                    runOnJS(setActiveIdx)(next);
                  } else {
                    isAnimating.value = false;
                  }
                  runOnJS(setIsPaused)(false);
                },
              );
            } else {
              dragX.value = withSpring(0, {
                damping: 18,
                stiffness: 300,
                mass: 0.7,
              });
              runOnJS(setIsPaused)(false);
            }
          })
          .onFinalize(() => {
            runOnJS(setIsPaused)(false);
          }),
      [count, dragX, isAnimating, activeIdxSV],
    );

    const progressBarStyle = useAnimatedStyle(() => ({
      transform: [{scaleX: Math.max(0.02, dotFill.value)}],
    }));

    if (count === 0) {
      return <HeroDeckSkeleton />;
    }

    const showSave = settingsStorage.isShowHeroBookmark();

    return (
      <View style={{marginTop: 32, alignItems: 'center'}}>
        <GestureDetector gesture={panGesture}>
          <View style={{width: CARD_W, height: CARD_H, position: 'relative'}}>
            {deckItems.map((item, idx) => {
              const slot = (idx - safeIdx + count) % count;
              // Only mount the 3 visible stack layers to avoid 6 parallel decoded posters & 18 Reanimated worklets.
              if (count > 3 && slot > 2) return null;
              return (
                <DeckCardLayer
                  key={item.id}
                  item={item}
                  itemIndex={idx}
                  count={count}
                  activeIdxSV={activeIdxSV}
                  dragX={dragX}
                  isFront={idx === safeIdx}
                  borderColor={theme.border}
                  navActiveBg={theme.navActiveBg}
                  navActiveText={theme.navActiveText}
                  showSave={showSave}
                />
              );
            })}
          </View>
        </GestureDetector>

        {count > 1 ? (
          <View
            style={{
              flexDirection: 'row',
              gap: 6,
              marginTop: 18,
              alignItems: 'center',
            }}>
            {deckItems.map((item, i) => {
              const active = i === safeIdx;
              return (
                <Pressable
                  key={item.id}
                  hitSlop={8}
                  onPress={() => {
                    if (i === safeIdx || isAnimating.value) return;
                    activeIdxSV.value = i;
                    dragX.value = 0;
                    setActiveIdx(i);
                  }}
                  style={{
                    width: active ? 30 : 6,
                    height: 6,
                    borderRadius: 6,
                    backgroundColor: theme.border,
                    overflow: 'hidden',
                  }}>
                  {active ? (
                    <Animated.View
                      style={[
                        {
                          width: 30,
                          height: '100%',
                          backgroundColor: theme.text,
                          transformOrigin: 'left',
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
      </View>
    );
  },
);
