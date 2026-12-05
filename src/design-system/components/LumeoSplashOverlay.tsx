import React, {useEffect} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

const STAR_PATH =
  'M50 4 C55 35 65 45 96 50 C65 55 55 65 50 96 C45 65 35 55 4 50 C35 45 45 35 50 4 Z';

const EASE_OUT_EXPO = Easing.bezier(0.16, 1, 0.3, 1);

interface LumeoSplashOverlayProps {
  onReady?: () => void;
  onFinish: () => void;
}

const WORDMARK_GLYPHS = [
  {key: 'L', width: 22, viewBox: '4 6 24 34', d: 'M8 10 V34 H24'},
  {key: 'u', width: 24, viewBox: '28 6 24 34', d: 'M32 16 V27 A8 8 0 0 0 48 27 V16'},
  {
    key: 'm',
    width: 34,
    viewBox: '53 6 34 34',
    d: 'M57 34 V16 M57 22 A7 7 0 0 1 70 22 V34 M70 22 A7 7 0 0 1 83 22 V34',
  },
  {key: 'e', width: 28, viewBox: '88 6 28 34', d: 'M92 25 H111 A9.5 9.5 0 1 0 108.5 31.5'},
  {key: 'o', width: 27, viewBox: '116 6 27 34', isCircle: true},
] as const;

export const LumeoSplashOverlay: React.FC<LumeoSplashOverlayProps> = ({onReady, onFinish}) => {
  const overlayOpacity = useSharedValue(1);
  const readyNotifiedRef = React.useRef(false);
  const sequenceStartedRef = React.useRef(false);

  const glowOpacity = useSharedValue(0.32);
  const glowScale = useSharedValue(1);

  const starOpacity = useSharedValue(1);
  // Start at scale 1 / rot 0 matching the static Android 12+ BootSplash star, then bloom smoothly
  const starScale = useSharedValue(1);
  const starRot = useSharedValue(0);

  const ringOpacity = useSharedValue(0);
  const ringScale = useSharedValue(1);

  const shineOpacity = useSharedValue(0);

  const sp1Scale = useSharedValue(0);
  const sp2Scale = useSharedValue(0);
  const sp3Scale = useSharedValue(0);

  const letterL = useSharedValue(0);
  const letterU = useSharedValue(0);
  const letterM = useSharedValue(0);
  const letterE = useSharedValue(0);
  const letterO = useSharedValue(0);

  const dismissedRef = React.useRef(false);
  const [dismissing, setDismissing] = React.useState(false);

  const dismiss = React.useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setDismissing(true);
    overlayOpacity.value = withTiming(
      0,
      {duration: 210, easing: Easing.out(Easing.cubic)},
      finished => {
        if (finished) runOnJS(onFinish)();
      },
    );
  }, [onFinish, overlayOpacity]);

  const startSplashSequence = React.useCallback(() => {
    if (sequenceStartedRef.current) return;
    sequenceStartedRef.current = true;

    glowOpacity.value = withTiming(1, {duration: 540});
    glowScale.value = withRepeat(
      withSequence(
        withTiming(1.08, {duration: 1100, easing: Easing.inOut(Easing.ease)}),
        withTiming(1.0, {duration: 1100, easing: Easing.inOut(Easing.ease)}),
      ),
      -1,
    );

    starScale.value = withSequence(
      withTiming(1.12, {duration: 280, easing: EASE_OUT_EXPO}),
      withTiming(1, {duration: 460, easing: EASE_OUT_EXPO}),
    );
    starRot.value = withSequence(
      withTiming(12, {duration: 240, easing: Easing.out(Easing.cubic)}),
      withTiming(0, {duration: 520, easing: EASE_OUT_EXPO}),
    );

    ringOpacity.value = withDelay(
      140,
      withSequence(
        withTiming(0.72, {duration: 140}),
        withTiming(0, {duration: 720, easing: Easing.out(Easing.cubic)}),
      ),
    );
    ringScale.value = withDelay(140, withTiming(4.6, {duration: 860, easing: Easing.out(Easing.cubic)}));

    shineOpacity.value = withDelay(
      460,
      withSequence(
        withTiming(0.36, {duration: 180, easing: Easing.out(Easing.cubic)}),
        withTiming(0, {duration: 380, easing: Easing.inOut(Easing.ease)}),
      ),
    );

    sp1Scale.value = withDelay(320, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    sp2Scale.value = withDelay(400, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    sp3Scale.value = withDelay(480, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));

    letterL.value = withDelay(240, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    letterU.value = withDelay(300, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    letterM.value = withDelay(360, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    letterE.value = withDelay(420, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));
    letterO.value = withDelay(480, withTiming(1, {duration: 320, easing: EASE_OUT_EXPO}));

    const t0 = Date.now();
    const preloadWait = import('../../engine/home/homePreloadService')
      .then(m => m.waitForInitialHomePreload(900))
      .catch(() => undefined);

    void preloadWait.then(() => {
      const elapsed = Date.now() - t0;
      const minAnimMs = elapsed < 60 ? 640 : 960;
      const remaining = Math.max(0, minAnimMs - elapsed);
      setTimeout(dismiss, remaining);
    });
  }, [
    dismiss,
    glowOpacity,
    glowScale,
    letterE,
    letterL,
    letterM,
    letterO,
    letterU,
    ringOpacity,
    ringScale,
    shineOpacity,
    sp1Scale,
    sp2Scale,
    sp3Scale,
    starRot,
    starScale,
  ]);

  useEffect(() => {
    const startFallback = setTimeout(() => {
      onReady?.();
      startSplashSequence();
    }, 280);
    const hardFallback = setTimeout(dismiss, 2400);
    return () => {
      clearTimeout(startFallback);
      clearTimeout(hardFallback);
    };
  }, [dismiss, onReady, startSplashSequence]);

  const rootStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{scale: glowScale.value}],
  }));

  const starStyle = useAnimatedStyle(() => ({
    opacity: starOpacity.value,
    transform: [{scale: starScale.value}, {rotate: `${starRot.value}deg`}],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{scale: ringScale.value}],
  }));

  const shineStyle = useAnimatedStyle(() => ({
    opacity: shineOpacity.value,
  }));

  const sp1Style = useAnimatedStyle(() => ({
    opacity: sp1Scale.value * 0.85,
    transform: [{scale: sp1Scale.value}],
  }));
  const sp2Style = useAnimatedStyle(() => ({
    opacity: sp2Scale.value * 0.72,
    transform: [{scale: sp2Scale.value}],
  }));
  const sp3Style = useAnimatedStyle(() => ({
    opacity: sp3Scale.value * 0.65,
    transform: [{scale: sp3Scale.value}],
  }));

  const styleL = useAnimatedStyle(() => ({
    opacity: letterL.value,
    transform: [{translateY: (1 - letterL.value) * 14}, {scale: 0.78 + 0.22 * letterL.value}],
  }));
  const styleU = useAnimatedStyle(() => ({
    opacity: letterU.value,
    transform: [{translateY: (1 - letterU.value) * 14}, {scale: 0.78 + 0.22 * letterU.value}],
  }));
  const styleM = useAnimatedStyle(() => ({
    opacity: letterM.value,
    transform: [{translateY: (1 - letterM.value) * 14}, {scale: 0.78 + 0.22 * letterM.value}],
  }));
  const styleE = useAnimatedStyle(() => ({
    opacity: letterE.value,
    transform: [{translateY: (1 - letterE.value) * 14}, {scale: 0.78 + 0.22 * letterE.value}],
  }));
  const styleO = useAnimatedStyle(() => ({
    opacity: letterO.value,
    transform: [{translateY: (1 - letterO.value) * 14}, {scale: 0.78 + 0.22 * letterO.value}],
  }));
  const letterStyles = [styleL, styleU, styleM, styleE, styleO];

  return (
    <Animated.View
      pointerEvents={dismissing ? 'none' : 'auto'}
      onLayout={() => {
        if (readyNotifiedRef.current) return;
        readyNotifiedRef.current = true;
        requestAnimationFrame(() => {
          onReady?.();
          startSplashSequence();
        });
      }}
      style={[styles.root, rootStyle]}>
      <Pressable onPress={dismiss} style={styles.stage}>
        {/* Ambient corner glows matching logo animation template */}
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(23,48,58,0.85)', 'rgba(11,12,16,0)']}
          start={{x: 0, y: 0}}
          end={{x: 0.65, y: 0.55}}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(11,12,16,0)', 'rgba(110,52,65,0.6)']}
          start={{x: 0.35, y: 0.45}}
          end={{x: 1, y: 1}}
          style={StyleSheet.absoluteFill}
        />

        {/* Breathing Golden Glow Halo */}
        <Animated.View pointerEvents="none" style={[styles.glowWrap, glowStyle]}>
          <Svg width={380} height={380} viewBox="0 0 100 100">
            <Defs>
              <RadialGradient id="haloGrad">
                <Stop offset="0" stopColor="#FFB52E" stopOpacity="0.34" />
                <Stop offset="0.62" stopColor="#FFB52E" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx="50" cy="50" r="50" fill="url(#haloGrad)" />
          </Svg>
        </Animated.View>

        {/* Center Star Mark + Pulse Ring + Shine + Accent Micro Stars */}
        <View style={styles.markWrap}>
          <Animated.View pointerEvents="none" style={[styles.centerAbs, ringStyle]}>
            <Svg width={132} height={132} viewBox="0 0 100 100">
              <Circle cx="50" cy="50" r="14" fill="none" stroke="#FFB52E" strokeWidth="1.2" />
            </Svg>
          </Animated.View>

          <Animated.View style={starStyle}>
            <Svg width={132} height={132} viewBox="0 0 100 100">
              <Defs>
                <SvgLinearGradient id="amStar" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor="#FFE45C" />
                  <Stop offset="0.55" stopColor="#FFB52E" />
                  <Stop offset="1" stopColor="#FF8F1F" />
                </SvgLinearGradient>
                <Mask id="starMask">
                  <Rect width="100" height="100" fill="#fff" />
                  <Path
                    d="M43 39 L43 61 L62 50 Z"
                    fill="#000"
                    stroke="#000"
                    strokeWidth="4"
                    strokeLinejoin="round"
                  />
                </Mask>
              </Defs>
              <Path d={STAR_PATH} fill="url(#amStar)" mask="url(#starMask)" />
            </Svg>

            {/* Exact Star-Silhouette Inner Light Shimmer (never overflows edges) */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shineStyle]}>
              <Svg width={132} height={132} viewBox="0 0 100 100">
                <Defs>
                  <SvgLinearGradient id="shineGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.85" />
                    <Stop offset="0.55" stopColor="#FFF7D6" stopOpacity="0.25" />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
                  </SvgLinearGradient>
                  <Mask id="shineMask">
                    <Rect width="100" height="100" fill="#fff" />
                    <Path
                      d="M43 39 L43 61 L62 50 Z"
                      fill="#000"
                      stroke="#000"
                      strokeWidth="4"
                      strokeLinejoin="round"
                    />
                  </Mask>
                </Defs>
                <Path d={STAR_PATH} fill="url(#shineGrad)" mask="url(#shineMask)" />
              </Svg>
            </Animated.View>
          </Animated.View>

          <Animated.View style={[{position: 'absolute', top: -6, right: -12}, sp1Style]}>
            <Svg width={22} height={22} viewBox="0 0 100 100">
              <Path d={STAR_PATH} fill="#FFD84D" />
            </Svg>
          </Animated.View>
          <Animated.View style={[{position: 'absolute', top: 68, left: -24}, sp2Style]}>
            <Svg width={15} height={15} viewBox="0 0 100 100">
              <Path d={STAR_PATH} fill="#FFD84D" />
            </Svg>
          </Animated.View>
          <Animated.View style={[{position: 'absolute', bottom: -14, right: 6}, sp3Style]}>
            <Svg width={12} height={12} viewBox="0 0 100 100">
              <Path d={STAR_PATH} fill="#FFD84D" />
            </Svg>
          </Animated.View>
        </View>

        {/* Reliable GPU-Animated "L u m e o" Wordmark */}
        <View style={styles.wordmarkRow}>
          {WORDMARK_GLYPHS.map((glyph, idx) => (
            <Animated.View key={glyph.key} style={letterStyles[idx]}>
              <Svg width={Math.round(glyph.width * 1.2)} height={41} viewBox={glyph.viewBox}>
                {'isCircle' in glyph ? (
                  <Circle
                    cx="129"
                    cy="25"
                    r="9.5"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={5.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <Path
                    d={glyph.d}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={5.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </Svg>
            </Animated.View>
          ))}
        </View>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 9999,
    backgroundColor: '#0b0c10',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
    paddingBottom: 24,
  },
  glowWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markWrap: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerAbs: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
