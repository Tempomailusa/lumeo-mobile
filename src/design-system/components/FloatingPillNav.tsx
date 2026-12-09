import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Platform, Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Download, Home, Search, Settings} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useT} from '../../engine/i18n/i18nStore';
import type {UiKey} from '../../engine/i18n/translations';
import {beginUIInteraction, endUIInteraction} from '../../engine/performance/idleWork';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {useLumeoTheme, useThemeStore} from '../ThemeProvider';
import {NativeLiquidGlassView} from './NativeLiquidGlassView';

const TAB_META: Record<
  string,
  {key: UiKey; fallback: string; Icon: React.ComponentType<{size: number; color: string; strokeWidth?: number}>}
> = {
  HomeTab: {key: 'navHome', fallback: 'Home', Icon: Home},
  SearchTab: {key: 'navSearch', fallback: 'Search', Icon: Search},
  LibraryTab: {key: 'navLibrary', fallback: 'Library', Icon: Bookmark},
  DownloadsTab: {key: 'navDownloads', fallback: 'Downloads', Icon: Download},
  SettingsTab: {key: 'navSettings', fallback: 'Settings', Icon: Settings},
};

const NAV_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const SLOT_IDLE = 46;
const BAR_GAP = 6;
const BAR_PAD = 6;

interface AnimatedTabButtonProps {
  label: string;
  Icon: React.ComponentType<{size: number; color: string; strokeWidth?: number}>;
  isFocused: boolean;
  showLabels: boolean;
  activeWidth: number;
  idleBg: string;
  activeBg: string;
  activeColor: string;
  idleColor: string;
  onPress: () => void;
  immediate: boolean;
}

const AnimatedTabButton: React.FC<AnimatedTabButtonProps> = React.memo(
  ({
    label,
    Icon,
    isFocused,
    showLabels,
    activeWidth,
    idleBg,
    activeBg,
    activeColor,
    idleColor,
    onPress,
    immediate,
  }) => {
    const progress = useSharedValue(isFocused ? 1 : 0);
    const pressScale = useSharedValue(1);

    useEffect(() => {
      const next = isFocused ? 1 : 0;
      if (immediate) {
        progress.value = next;
        return;
      }
      progress.value = withTiming(next, {duration: 165, easing: NAV_EASE});
    }, [isFocused, immediate, progress]);

    const expandedWidth = showLabels ? activeWidth : SLOT_IDLE;

    const pillStyle = useAnimatedStyle(() => {
      const p = progress.value;
      return {
        width: interpolate(p, [0, 1], [SLOT_IDLE, expandedWidth]),
        backgroundColor: interpolateColor(p, [0, 1], [idleBg, activeBg]),
        transform: [{scale: pressScale.value}],
      };
    }, [expandedWidth, idleBg, activeBg]);

    const idleIconStyle = useAnimatedStyle(() => ({
      opacity: 1 - progress.value,
    }));

    const activeIconStyle = useAnimatedStyle(() => ({
      opacity: progress.value,
    }));

    const labelStyle = useAnimatedStyle(() => ({
      opacity: interpolate(progress.value, [0.22, 0.9], [0, 1]),
      transform: [{translateX: interpolate(progress.value, [0, 1], [-8, 0])}],
    }));

    return (
      <Animated.View
        style={[
          {
            height: SLOT_IDLE,
            borderRadius: 23,
            overflow: 'hidden',
          },
          pillStyle,
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={isFocused ? {selected: true} : {}}
          hitSlop={4}
          onPressIn={() => {
            pressScale.value = withTiming(0.92, {duration: 45});
          }}
          onPressOut={() => {
            pressScale.value = withTiming(1, {duration: 130, easing: NAV_EASE});
          }}
          onPress={onPress}
          style={{
            width: expandedWidth,
            height: SLOT_IDLE,
            borderRadius: 23,
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: 12,
            paddingRight: 12,
            gap: 8,
          }}>
          <View style={{width: 22, height: 22, alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
            <Animated.View style={[{position: 'absolute'}, idleIconStyle]}>
              <Icon size={20} color={idleColor} strokeWidth={1.9} />
            </Animated.View>
            <Animated.View style={[{position: 'absolute'}, activeIconStyle]}>
              <Icon size={20} color={activeColor} strokeWidth={2.35} />
            </Animated.View>
          </View>
          {showLabels ? (
            <Animated.Text
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[
                {
                  flex: 1,
                  color: activeColor,
                  fontSize: 13,
                  fontWeight: '700',
                  letterSpacing: -0.2,
                },
                labelStyle,
              ]}>
              {label}
            </Animated.Text>
          ) : null}
        </Pressable>
      </Animated.View>
    );
  },
);

export const FloatingPillNav: React.FC<BottomTabBarProps> = React.memo(
  ({state, navigation}) => {
    const theme = useLumeoTheme();
    const uiRev = useThemeStore(s => s.uiRevision);
    const {t} = useT();
    const insets = useSafeAreaInsets();
    const {width: winW} = useWindowDimensions();
    const [hideDownloads, showLabels] = useMemo(() => {
      void uiRev;
      return [settingsStorage.isHideDownloadsTab(), settingsStorage.isShowTabBarLabels()];
    }, [uiRev]);

    const mountedRef = useRef(false);
    const [optimisticKey, setOptimisticKey] = useState<string | null>(null);

    const visibleRoutes = useMemo(
      () => state.routes.filter(r => !(hideDownloads && r.name === 'DownloadsTab')),
      [state.routes, hideDownloads],
    );

    const realActiveKey = state.routes[state.index]?.key;
    useEffect(() => {
      if (optimisticKey && optimisticKey === realActiveKey) {
        setOptimisticKey(null);
      }
    }, [optimisticKey, realActiveKey]);

    const effectiveKey = optimisticKey || realActiveKey;
    const activeVisualIndex = Math.max(
      0,
      visibleRoutes.findIndex(r => r.key === effectiveKey),
    );

    const routeLabels = useMemo(
      () =>
        visibleRoutes.map(r => {
          const meta = TAB_META[r.name];
          return meta ? t(meta.key, meta.fallback) : r.name;
        }),
      [visibleRoutes, t],
    );

    const activeSlotWidth = useMemo(() => {
      const idleCount = Math.max(1, visibleRoutes.length - 1);
      const maxAvailable = Math.max(96, winW - 32 - BAR_PAD * 2 - idleCount * SLOT_IDLE - idleCount * BAR_GAP);
      return Math.min(118, maxAvailable);
    }, [visibleRoutes.length, winW]);

    const totalNavWidth = useMemo(() => {
      const count = visibleRoutes.length;
      if (count <= 0) return BAR_PAD * 2 + SLOT_IDLE;
      const activeWidth = showLabels ? activeSlotWidth : SLOT_IDLE;
      return (
        BAR_PAD * 2 +
        (count - 1) * SLOT_IDLE +
        activeWidth +
        Math.max(0, count - 1) * BAR_GAP
      );
    }, [visibleRoutes.length, showLabels, activeSlotWidth]);

    const isImmediate = !mountedRef.current;
    useEffect(() => {
      mountedRef.current = true;
    }, []);

    const isDark = theme.mode === 'dark';
    const hasAndroidGlass = Platform.OS === 'android';
    const barBg = hasAndroidGlass
      ? 'transparent'
      : isDark
        ? 'rgba(20, 22, 29, 0.84)'
        : 'rgba(248, 250, 255, 0.86)';
    const barBorder = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.92)';
    const tabIdleBg = isDark ? 'rgba(255, 255, 255, 0.085)' : 'rgba(17, 19, 25, 0.065)';

    return (
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: Math.max(16, insets.bottom + 8),
          alignItems: 'center',
          zIndex: 40,
        }}>
        <View
          style={{
            width: totalNavWidth,
            height: 58,
            padding: BAR_PAD,
            borderRadius: 29,
            flexDirection: 'row',
            alignItems: 'center',
            gap: BAR_GAP,
            backgroundColor: barBg,
            borderWidth: hasAndroidGlass ? 0.75 : 1.25,
            borderColor: hasAndroidGlass
              ? isDark
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(255, 255, 255, 0.72)'
              : barBorder,
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.44)' : 'rgba(255, 255, 255, 1)',
            overflow: 'hidden',
            shadowColor: '#000',
            shadowOpacity: hasAndroidGlass ? (isDark ? 0.24 : 0.08) : isDark ? 0.56 : 0.16,
            shadowRadius: 22,
            shadowOffset: {width: 0, height: 10},
            elevation: hasAndroidGlass ? 3 : 16,
          }}>
          {/* Live Kyant0 AndroidLiquidGlass optical refraction + subtle blur on Android; crisp meniscus sheen fallback */}
          {hasAndroidGlass ? (
            <NativeLiquidGlassView
              pointerEvents="none"
              cornerRadius={29}
              blurRadius={5}
              refractionHeight={12}
              refractionAmount={15}
              dispersion
              darkMode={isDark}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <LinearGradient
            pointerEvents="none"
            colors={
              hasAndroidGlass
                ? isDark
                  ? ['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.01)', 'rgba(255,255,255,0.05)']
                  : ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0.08)', 'rgba(224,234,252,0.22)']
                : isDark
                  ? ['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.09)']
                  : ['rgba(255,255,255,0.94)', 'rgba(255,255,255,0.34)', 'rgba(224,234,252,0.58)']
            }
            start={{x: 0.08, y: 0}}
            end={{x: 0.92, y: 1}}
            style={StyleSheet.absoluteFill}
          />
          {visibleRoutes.map((route, idx) => {
            const isFocused = idx === activeVisualIndex;
            const isRealFocused = route.key === realActiveKey;
            const meta = TAB_META[route.name] || {key: 'navHome' as UiKey, fallback: route.name, Icon: Home};
            const label = routeLabels[idx];

            return (
              <AnimatedTabButton
                key={route.key}
                label={label}
                Icon={meta.Icon}
                isFocused={isFocused}
                showLabels={showLabels}
                activeWidth={activeSlotWidth}
                idleBg={tabIdleBg}
                activeBg={theme.navActiveBg}
                activeColor={theme.navActiveText}
                idleColor={theme.text}
                immediate={isImmediate}
                onPress={() => {
                  if (settingsStorage.isHapticEnabled()) {
                    ReactNativeHapticFeedback.trigger('selection', {
                      enableVibrateFallback: true,
                      ignoreAndroidSystemSettings: false,
                    });
                  }
                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!event.defaultPrevented) {
                    setOptimisticKey(route.key);
                    if (!isRealFocused) {
                      beginUIInteraction('nav:tab');
                      navigation.navigate(route.name);
                      setTimeout(() => endUIInteraction('nav:tab'), 180);
                    }
                  }
                }}
              />
            );
          })}
        </View>
      </View>
    );
  },
);
