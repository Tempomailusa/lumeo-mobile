import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Dimensions, Text, View, type LayoutChangeEvent} from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import * as Brightness from 'expo-brightness';
import {VolumeManager} from 'react-native-volume-manager';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {ChevronsLeft, ChevronsRight, Sun, Volume1, Volume2, VolumeX, Zap} from 'lucide-react-native';
import {getPlayerVolumeLevels} from '../../../engine/player/playbackErrorRetry';
import {settingsStorage} from '../../../engine/storage/settingsStore';

const SWIPE_RANGE = 370;
const RIPPLE_FADE_DURATION = 380;
const INDICATOR_FADE_IN = 110;
const INDICATOR_FADE_OUT = 220;

const Ripple = React.memo(
  ({visible, isLeft, totalTime}: {visible: boolean; isLeft: boolean; totalTime: number}) => {
    const scale = useSharedValue(0.9);
    const opacity = useSharedValue(0);

    useEffect(() => {
      cancelAnimation(scale);
      cancelAnimation(opacity);
      if (visible) {
        scale.value = 0.9;
        opacity.value = 0;
        scale.value = withTiming(1, {duration: 180});
        opacity.value = withSequence(
          withTiming(0.28, {duration: 100}),
          withDelay(110, withTiming(0, {duration: 180})),
        );
      } else {
        scale.value = 0.9;
        opacity.value = 0;
      }
    }, [visible, totalTime, scale, opacity]);

    const rippleStyle = useAnimatedStyle(() => ({
      opacity: opacity.value,
      transform: [{scale: scale.value}],
    }));

    const contentStyle = useAnimatedStyle(() => ({
      opacity: Math.min(opacity.value * 3.2, 1),
      transform: [{scale: scale.value}],
    }));

    if (!visible) return null;

    return (
      <View
        pointerEvents="none"
        style={{position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40}}>
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: '-20%',
              left: isLeft ? '-48%' : undefined,
              right: isLeft ? undefined : '-48%',
              width: '90%',
              height: '140%',
              backgroundColor: 'rgba(255, 255, 255, 0.24)',
              borderRadius: 9999,
            },
            rippleStyle,
          ]}
        />
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: '50%',
              marginTop: -24,
              left: isLeft ? '22%' : undefined,
              right: isLeft ? undefined : '22%',
              marginLeft: isLeft ? -44 : 0,
              marginRight: isLeft ? 0 : -44,
              width: 112,
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
            },
            contentStyle,
          ]}>
          {isLeft ? <ChevronsLeft size={24} color="#FFFFFF" /> : null}
          {Number.isFinite(totalTime) && totalTime > 0 ? (
            <Text style={{color: '#FFFFFF', fontSize: 19, fontWeight: '800'}}>
              {isLeft ? '-' : '+'}
              {Math.floor(totalTime)}s
            </Text>
          ) : null}
          {!isLeft ? <ChevronsRight size={24} color="#FFFFFF" /> : null}
        </Animated.View>
      </View>
    );
  },
);

const ControlOverlay = React.memo(
  ({
    value,
    isVisible,
    isVolume,
    maximum = 1,
    accentColor = '#F59E0B',
  }: {
    value: number;
    isVisible: boolean;
    isVolume: boolean;
    maximum?: number;
    accentColor?: string;
  }) => {
    const opacity = useSharedValue(0);
    const [mounted, setMounted] = useState(isVisible);
    const unmountRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
      if (unmountRef.current) {
        clearTimeout(unmountRef.current);
        unmountRef.current = null;
      }
      cancelAnimation(opacity);
      if (isVisible) {
        setMounted(true);
        opacity.value = withTiming(1, {duration: INDICATOR_FADE_IN});
      } else {
        opacity.value = withTiming(0, {duration: INDICATOR_FADE_OUT});
        unmountRef.current = setTimeout(() => {
          setMounted(false);
          unmountRef.current = null;
        }, INDICATOR_FADE_OUT);
      }
    }, [isVisible, opacity]);

    useEffect(
      () => () => {
        if (unmountRef.current) clearTimeout(unmountRef.current);
      },
      [],
    );

    const fadeStyle = useAnimatedStyle(() => ({opacity: opacity.value}));

    if (!mounted) return null;

    const pct = Math.max(0, Math.min(1, value / Math.max(0.01, maximum))) * 100;

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: '50%',
            marginTop: -104,
            left: isVolume ? undefined : '7%',
            right: isVolume ? '7%' : undefined,
            backgroundColor: 'rgba(10, 11, 16, 0.72)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.16)',
            borderRadius: 20,
            width: 56,
            paddingHorizontal: 8,
            paddingVertical: 14,
            alignItems: 'center',
            zIndex: 60,
          },
          fadeStyle,
        ]}>
        <Text style={{color: '#FFFFFF', marginBottom: 9, fontSize: 12.5, fontWeight: '700'}}>
          {Math.round(value * 100)}%
        </Text>
        <View
          style={{
            width: 6,
            height: 118,
            borderRadius: 3,
            overflow: 'hidden',
            justifyContent: 'flex-end',
            backgroundColor: 'rgba(255,255,255,0.26)',
          }}>
          <View
            style={{
              width: '100%',
              height: `${Math.round(pct)}%`,
              borderRadius: 3,
              backgroundColor: isVolume && value > 1 ? accentColor : '#FFFFFF',
            }}
          />
        </View>
        <View style={{marginTop: 10}}>
          {isVolume ? (
            value <= 0.01 ? (
              <VolumeX size={20} color="#FFFFFF" />
            ) : value < 0.35 ? (
              <Volume1 size={20} color="#FFFFFF" />
            ) : (
              <Volume2 size={20} color="#FFFFFF" />
            )
          ) : (
            <Sun size={20} color="#FFFFFF" />
          )}
        </View>
      </Animated.View>
    );
  },
);

export interface VegaGesturesProps {
  maxVolume: number;
  onVolumeBoostChange: (boost: number) => void;
  forward: (sec?: number) => void;
  rewind: (sec?: number) => void;
  toggleControls: () => void;
  doubleTapTime?: number;
  rewindTime: number;
  showControls: boolean;
  seekButtonsEnabled?: boolean;
  seekEnabled?: boolean;
  disableSwipe: boolean;
  disableAll?: boolean;
  enable2xHold?: boolean;
  baseRate?: number;
  onPlaybackRateOverride: (rate: number | null) => void;
  clearControlTimeout: () => void;
  setControlTimeout: () => void;
  zoomScale: SharedValue<number>;
  zoomStartScale: SharedValue<number>;
  onSkipFeedback?: (side: 'left' | 'right', totalTime: number) => void;
  accentColor?: string;
}

export const VegaGestures: React.FC<VegaGesturesProps> = ({
  maxVolume,
  onVolumeBoostChange,
  forward,
  rewind,
  toggleControls,
  doubleTapTime = 200,
  rewindTime = 10,
  showControls,
  seekButtonsEnabled = true,
  seekEnabled = true,
  disableSwipe,
  disableAll = false,
  enable2xHold = true,
  onPlaybackRateOverride,
  clearControlTimeout,
  setControlTimeout,
  zoomScale,
  zoomStartScale,
  onSkipFeedback,
  accentColor = '#F59E0B',
}) => {
  const [rippleVisible, setRippleVisible] = useState(false);
  const [isLeftRipple, setIsLeftRipple] = useState(false);
  const [totalSkipTime, setTotalSkipTime] = useState(0);
  const [displayVolume, setDisplayVolume] = useState(0.5);
  const [displayBrightness, setDisplayBrightness] = useState(0.5);
  const [isVolumeVisible, setIsVolumeVisible] = useState(false);
  const [isBrightnessVisible, setIsBrightnessVisible] = useState(false);
  const [is2xToastVisible, setIs2xToastVisible] = useState(false);

  const screenWidth = useMemo(() => Dimensions.get('window').width, []);
  const gestureWidth = useSharedValue(0);
  const gestureHeight = useSharedValue(0);
  const panStartSafe = useSharedValue(true);

  // Sync SharedValues populated once on mount — zero async race inside Pan handlers
  const volumeValue = useSharedValue(0.5);
  const brightnessValue = useSharedValue(0.5);
  const startVolume = useSharedValue(0.5);
  const startBrightness = useSharedValue(0.5);
  const activeSwipeSide = useSharedValue<'none' | 'left' | 'right'>('none');
  const isPanActive = useSharedValue(false);
  const is2xActiveShared = useSharedValue(false);

  const tapActionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rippleHideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPosRef = useRef<{x: number; y: number} | null>(null);
  const is2xActiveRef = useRef(false);
  const isDoubleTapRef = useRef(false);
  const currentSideRef = useRef<'left' | 'right' | null>(null);
  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef(0);
  const lastSystemVolume = useRef<number | null>(null);

  const start2x = useCallback(() => {
    if (disableAll || !enable2xHold || showControls || isPanActive.value) return;
    if (settingsStorage.isHapticEnabled()) {
      try {
        ReactNativeHapticFeedback.trigger('impactMedium', {
          enableVibrateFallback: true,
          ignoreAndroidSystemSettings: false,
        });
      } catch {}
    }
    is2xActiveRef.current = true;
    is2xActiveShared.value = true;
    onPlaybackRateOverride(2);
    setIs2xToastVisible(true);
  }, [disableAll, enable2xHold, showControls, isPanActive, is2xActiveShared, onPlaybackRateOverride]);

  const cancel2x = useCallback(() => {
    if (longPressTimeoutRef.current) {
      clearTimeout(longPressTimeoutRef.current);
      longPressTimeoutRef.current = null;
    }
    touchStartPosRef.current = null;
    is2xActiveShared.value = false;
    if (is2xActiveRef.current) {
      is2xActiveRef.current = false;
      onPlaybackRateOverride(null);
      setIs2xToastVisible(false);
    }
  }, [is2xActiveShared, onPlaybackRateOverride]);

  const handleTouchDown = useCallback(
    (x: number, y: number) => {
      if (disableAll || !enable2xHold || showControls) return;
      const h = gestureHeight.value;
      if (y < 56 || (h > 0 && y > h - 48)) return;
      cancel2x();
      touchStartPosRef.current = {x, y};
      longPressTimeoutRef.current = setTimeout(() => {
        start2x();
      }, 420);
    },
    [disableAll, enable2xHold, showControls, gestureHeight, cancel2x, start2x],
  );

  const handleTouchMove = useCallback(
    (x: number, y: number) => {
      if (is2xActiveRef.current || !touchStartPosRef.current) return;
      const dx = Math.abs(x - touchStartPosRef.current.x);
      const dy = Math.abs(y - touchStartPosRef.current.y);
      if (dx > 8 || dy > 8) {
        cancel2x();
      }
    },
    [cancel2x],
  );

  const resetTapState = useCallback(() => {
    isDoubleTapRef.current = false;
    currentSideRef.current = null;
    tapCountRef.current = 0;
    lastTapTimeRef.current = 0;
    if (skipTimeoutRef.current) {
      clearTimeout(skipTimeoutRef.current);
      skipTimeoutRef.current = null;
    }
  }, []);

  const handleSkipCommit = useCallback(() => {
    const side = currentSideRef.current;
    try {
      const count = Math.max(1, tapCountRef.current - 1);
      const skipTime = Number(rewindTime) * count;
      if (Number.isFinite(skipTime) && skipTime > 0) {
        if (side === 'left') rewind(skipTime);
        else if (side === 'right') forward(skipTime);
      }
    } finally {
      resetTapState();
      onSkipFeedback?.(side ?? 'right', 0);
      if (rippleHideRef.current) clearTimeout(rippleHideRef.current);
      rippleHideRef.current = setTimeout(() => {
        setRippleVisible(false);
        setTotalSkipTime(0);
        rippleHideRef.current = null;
      }, RIPPLE_FADE_DURATION);
      setControlTimeout();
    }
  }, [rewindTime, rewind, forward, resetTapState, onSkipFeedback, setControlTimeout]);

  const handleTap = useCallback(
    (side: 'left' | 'right') => {
      if (disableAll) return;
      if (!seekEnabled) {
        if (tapActionTimeout.current) clearTimeout(tapActionTimeout.current);
        tapActionTimeout.current = setTimeout(() => {
          toggleControls();
        }, doubleTapTime);
        return;
      }
      clearControlTimeout();
      const now = Date.now();
      if (now - lastTapTimeRef.current > 500) {
        resetTapState();
      }

      if (!isDoubleTapRef.current) {
        isDoubleTapRef.current = true;
        currentSideRef.current = side;
        tapCountRef.current = 1;
        lastTapTimeRef.current = now;

        tapActionTimeout.current = setTimeout(() => {
          toggleControls();
          resetTapState();
        }, doubleTapTime);
      } else {
        if (tapActionTimeout.current) {
          clearTimeout(tapActionTimeout.current);
          tapActionTimeout.current = null;
        }
        if (currentSideRef.current === side) {
          tapCountRef.current += 1;
          lastTapTimeRef.current = now;
          const newSkipTime = Number(rewindTime) * Math.max(1, tapCountRef.current - 1);

          if (seekButtonsEnabled && showControls) {
            onSkipFeedback?.(side, newSkipTime);
          } else {
            if (seekButtonsEnabled) onSkipFeedback?.(side, newSkipTime);
            if (rippleHideRef.current) {
              clearTimeout(rippleHideRef.current);
              rippleHideRef.current = null;
            }
            setTotalSkipTime(newSkipTime);
            setIsLeftRipple(side === 'left');
            setRippleVisible(true);
          }

          if (skipTimeoutRef.current) clearTimeout(skipTimeoutRef.current);
          skipTimeoutRef.current = setTimeout(handleSkipCommit, 340);
        } else {
          resetTapState();
          isDoubleTapRef.current = true;
          currentSideRef.current = side;
          tapCountRef.current = 1;
          lastTapTimeRef.current = now;
          tapActionTimeout.current = setTimeout(() => {
            resetTapState();
          }, doubleTapTime);
        }
      }
    },
    [
      disableAll,
      seekEnabled,
      clearControlTimeout,
      resetTapState,
      toggleControls,
      doubleTapTime,
      rewindTime,
      seekButtonsEnabled,
      showControls,
      onSkipFeedback,
      handleSkipCommit,
    ],
  );

  const updateSystemVolume = useCallback(
    (newVolume: number) => {
      const {level, system, boost} = getPlayerVolumeLevels(newVolume, maxVolume);
      if (lastSystemVolume.current !== system) {
        lastSystemVolume.current = system;
        VolumeManager.setVolume(system, {showUI: false}).catch(() => {});
      }
      onVolumeBoostChange(boost);
      setDisplayVolume(level);
    },
    [maxVolume, onVolumeBoostChange],
  );

  const updateSystemBrightness = useCallback((newBrightness: number) => {
    const clamped = Math.max(0.01, Math.min(1, newBrightness));
    Brightness.setBrightnessAsync(clamped).catch(() => {});
    setDisplayBrightness(clamped);
  }, []);

  useEffect(() => {
    if (volumeValue.value > maxVolume) {
      volumeValue.value = maxVolume;
      updateSystemVolume(maxVolume);
    }
  }, [maxVolume, updateSystemVolume, volumeValue]);

  useEffect(() => {
    const listener = VolumeManager.addVolumeListener(({volume: system}) => {
      if (isPanActive.value) return;
      lastSystemVolume.current = system;
      if (system >= 1 && volumeValue.value > 1) return;
      volumeValue.value = system;
      setDisplayVolume(system);
      onVolumeBoostChange(1);
    });
    return () => listener.remove();
  }, [isPanActive, onVolumeBoostChange, volumeValue]);

  // Seed Brightness & Volume once on mount; restore system brightness cleanly on unmount
  useEffect(() => {
    let mounted = true;
    Promise.all([
      VolumeManager.getVolume().catch(() => ({volume: 0.5})),
      Brightness.getBrightnessAsync().catch(() => 0.5),
    ]).then(([volRes, curBright]) => {
      if (!mounted) return;
      const v = typeof volRes === 'number' ? volRes : volRes?.volume ?? 0.5;
      const safeVol = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
      const safeBright = Number.isFinite(curBright) ? Math.max(0.01, Math.min(1, curBright)) : 0.5;
      volumeValue.value = safeVol;
      lastSystemVolume.current = safeVol;
      brightnessValue.value = safeBright;
      setDisplayVolume(safeVol);
      setDisplayBrightness(safeBright);
    });

    return () => {
      mounted = false;
      Brightness.restoreSystemBrightnessAsync?.().catch(() => {});
    };
  }, [brightnessValue, volumeValue]);

  useEffect(() => {
    return () => {
      if (skipTimeoutRef.current) clearTimeout(skipTimeoutRef.current);
      if (rippleHideRef.current) clearTimeout(rippleHideRef.current);
      if (tapActionTimeout.current) clearTimeout(tapActionTimeout.current);
      if (longPressTimeoutRef.current) clearTimeout(longPressTimeoutRef.current);
    };
  }, []);

  const showSideOverlay = useCallback((side: 'left' | 'right') => {
    if (side === 'left') {
      setIsVolumeVisible(false);
      setIsBrightnessVisible(true);
    } else {
      setIsBrightnessVisible(false);
      setIsVolumeVisible(true);
    }
  }, []);

  const hideSideOverlays = useCallback(() => {
    setIsVolumeVisible(false);
    setIsBrightnessVisible(false);
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disableAll)
        .maxPointers(1)
        .minDistance(10)
        .activeOffsetY([-12, 12])
        .failOffsetX([-24, 24])
        .onTouchesDown(event => {
          'worklet';
          isPanActive.value = false;
          is2xActiveShared.value = false;
          if (event.allTouches && event.allTouches.length > 0) {
            const tx = event.allTouches[0].x;
            const ty = event.allTouches[0].y;
            const gh = gestureHeight.value;
            // Deadzone around top status bar pull-down & bottom system gesture bar
            panStartSafe.value = !(ty < 56 || (gh > 0 && ty > gh - 48));
            if (panStartSafe.value) {
              runOnJS(handleTouchDown)(tx, ty);
            }
          } else {
            panStartSafe.value = true;
          }
        })
        .onTouchesMove(event => {
          'worklet';
          if (event.allTouches && event.allTouches.length > 0) {
            runOnJS(handleTouchMove)(event.allTouches[0].x, event.allTouches[0].y);
          }
        })
        .onTouchesUp(() => {
          'worklet';
          runOnJS(cancel2x)();
        })
        .onTouchesCancelled(() => {
          'worklet';
          runOnJS(cancel2x)();
        })
        .onStart(event => {
          'worklet';
          const gh = gestureHeight.value;
          const outOfSafeZone =
            !panStartSafe.value ||
            event.y < 56 ||
            (gh > 0 && event.y > gh - 48);
          if (disableSwipe || is2xActiveShared.value || outOfSafeZone) {
            activeSwipeSide.value = 'none';
            return;
          }
          isPanActive.value = true;
          runOnJS(cancel2x)();
          const w = gestureWidth.value || screenWidth;
          const side: 'left' | 'right' = event.x < w / 2 ? 'left' : 'right';
          activeSwipeSide.value = side;
          if (side === 'left') {
            startBrightness.value = brightnessValue.value;
          } else {
            startVolume.value = volumeValue.value;
          }
          runOnJS(showSideOverlay)(side);
        })
        .onUpdate(event => {
          'worklet';
          if (disableSwipe || is2xActiveShared.value || !isPanActive.value) return;
          const side = activeSwipeSide.value;
          if (side === 'none') return;
          const change = -event.translationY / SWIPE_RANGE;
          if (side === 'left') {
            const nextB = Math.max(0.01, Math.min(1, startBrightness.value + change));
            brightnessValue.value = nextB;
            runOnJS(updateSystemBrightness)(nextB);
          } else {
            const nextV = Math.max(0, Math.min(maxVolume, startVolume.value + change));
            volumeValue.value = nextV;
            runOnJS(updateSystemVolume)(nextV);
          }
        })
        .onFinalize(() => {
          'worklet';
          isPanActive.value = false;
          activeSwipeSide.value = 'none';
          is2xActiveShared.value = false;
          runOnJS(cancel2x)();
          runOnJS(hideSideOverlays)();
        }),
      [
        disableAll,
        disableSwipe,
        screenWidth,
        gestureWidth,
        gestureHeight,
        panStartSafe,
        isPanActive,
        is2xActiveShared,
      activeSwipeSide,
      startBrightness,
      brightnessValue,
      startVolume,
      volumeValue,
      maxVolume,
      handleTouchDown,
      handleTouchMove,
      cancel2x,
      showSideOverlay,
      updateSystemBrightness,
      updateSystemVolume,
      hideSideOverlays,
    ],
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .enabled(!disableAll)
        .onStart(() => {
          'worklet';
          zoomStartScale.value = zoomScale.value;
          runOnJS(clearControlTimeout)();
        })
        .onUpdate(e => {
          'worklet';
          zoomScale.value = Math.max(1, Math.min(3, zoomStartScale.value * e.scale));
        })
        .onFinalize(() => {
          'worklet';
          zoomStartScale.value = zoomScale.value;
          runOnJS(setControlTimeout)();
        }),
    [disableAll, zoomScale, zoomStartScale, clearControlTimeout, setControlTimeout],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .enabled(!disableAll)
        .maxDuration(250)
        .maxDistance(14)
        .onEnd((event, success) => {
          'worklet';
          if (success && !is2xActiveShared.value) {
            const w = gestureWidth.value || screenWidth;
            const side: 'left' | 'right' = event.x < w / 2 ? 'left' : 'right';
            runOnJS(handleTap)(side);
          }
        }),
    [disableAll, is2xActiveShared, gestureWidth, screenWidth, handleTap],
  );

  const composedGesture = useMemo(
    () => Gesture.Simultaneous(pinchGesture, panGesture, tapGesture),
    [pinchGesture, panGesture, tapGesture],
  );

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      gestureWidth.value = e.nativeEvent.layout.width;
      gestureHeight.value = e.nativeEvent.layout.height;
    },
    [gestureWidth, gestureHeight],
  );

  return (
    <>
      <GestureDetector gesture={composedGesture}>
        <View
          onLayout={handleLayout}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 15,
          }}
        />
      </GestureDetector>

      <View
        pointerEvents="none"
        style={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 45}}>
        <Ripple visible={rippleVisible && isLeftRipple} isLeft={true} totalTime={totalSkipTime} />
        <Ripple visible={rippleVisible && !isLeftRipple} isLeft={false} totalTime={totalSkipTime} />

        {is2xToastVisible ? (
          <View
            style={{
              position: 'absolute',
              top: 28,
              alignSelf: 'center',
              backgroundColor: 'rgba(0,0,0,0.68)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.2)',
              paddingHorizontal: 16,
              paddingVertical: 8,
              borderRadius: 999,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}>
            <Zap size={15} color={accentColor} fill={accentColor} />
            <Text style={{color: '#FFFFFF', fontSize: 14.5, fontWeight: '800'}}>2× speed</Text>
          </View>
        ) : null}

        <ControlOverlay
          value={displayVolume}
          maximum={maxVolume}
          isVisible={isVolumeVisible}
          isVolume={true}
          accentColor={accentColor}
        />
        <ControlOverlay
          value={displayBrightness}
          maximum={1}
          isVisible={isBrightnessVisible}
          isVolume={false}
          accentColor={accentColor}
        />
      </View>
    </>
  );
};
