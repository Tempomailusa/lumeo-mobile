import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Download, Home, Search, Settings} from 'lucide-react-native';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useT} from '../../engine/i18n/i18nStore';
import type {UiKey} from '../../engine/i18n/translations';
import {settingsStorage} from '../../engine/storage/settingsStore';
import {useLumeoTheme, useThemeStore} from '../ThemeProvider';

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

const EASE_BOTTOM_BAR = Easing.bezier(0.22, 1, 0.36, 1);
const ANIM_MS = 230;
const SLOT_IDLE = 46;
const BAR_GAP = 6;
const BAR_PAD = 6;

interface AnimatedTabButtonProps {
  label: string;
  Icon: React.ComponentType<{size: number; color: string; strokeWidth?: number}>;
  isFocused: boolean;
  showLabels: boolean;
  targetWidth: number;
  idleBg: string;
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
    targetWidth,
    idleBg,
    activeColor,
    idleColor,
    onPress,
    immediate,
  }) => {
    const widthSV = useSharedValue(targetWidth);
    const labelSV = useSharedValue(isFocused && showLabels ? 1 : 0);

    useEffect(() => {
      if (immediate) {
        widthSV.value = targetWidth;
        labelSV.value = isFocused && showLabels ? 1 : 0;
        return;
      }
      widthSV.value = withTiming(targetWidth, {
        duration: ANIM_MS,
        easing: EASE_BOTTOM_BAR,
      });
      if (isFocused && showLabels) {
        labelSV.value = withDelay(
          75,
          withTiming(1, {duration: 280, easing: EASE_BOTTOM_BAR}),
        );
      } else {
        labelSV.value = withTiming(0, {duration: 140, easing: Easing.out(Easing.quad)});
      }
    }, [targetWidth, isFocused, showLabels, immediate, widthSV, labelSV]);

    const btnAnimStyle = useAnimatedStyle(() => ({
      width: widthSV.value,
    }));

    const labelAnimStyle = useAnimatedStyle(() => ({
      opacity: labelSV.value,
      transform: [{translateX: interpolate(labelSV.value, [0, 1], [-6, 0])}],
    }));

    const showActiveText = isFocused && showLabels;

    return (
      <Animated.View
        style={[
          {
            height: SLOT_IDLE,
            borderRadius: 23,
            overflow: 'hidden',
            backgroundColor: isFocused ? 'transparent' : idleBg,
          },
          btnAnimStyle,
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={isFocused ? {selected: true} : {}}
          onPress={onPress}
          style={{
            width: '100%',
            height: SLOT_IDLE,
            borderRadius: 23,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: showActiveText ? 'flex-start' : 'center',
            paddingHorizontal: showActiveText ? 15 : 0,
            gap: showActiveText ? 8 : 0,
          }}>
          <View style={{width: 22, height: 22, alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
            <Icon
              size={20}
              color={isFocused ? activeColor : idleColor}
              strokeWidth={isFocused ? 2.3 : 1.9}
            />
          </View>
          {showActiveText ? (
            <Animated.Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                {
                  color: activeColor,
                  fontSize: 13.5,
                  fontWeight: '700',
                  letterSpacing: -0.2,
                  flexShrink: 0,
                },
                labelAnimStyle,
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
    useThemeStore(s => s.uiRevision);
    const {t, lang} = useT();
    const insets = useSafeAreaInsets();
    const hideDownloads = settingsStorage.isHideDownloadsTab();
    const showLabels = settingsStorage.isShowTabBarLabels();

    const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});
    const mountedRef = useRef(false);

    const visibleRoutes = useMemo(
      () =>
        state.routes.filter(r => !(hideDownloads && r.name === 'DownloadsTab')),
      [state.routes, hideDownloads],
    );

    const activeKey = state.routes[state.index]?.key;
    const activeVisualIndex = Math.max(
      0,
      visibleRoutes.findIndex(r => r.key === activeKey),
    );

    const routeLabels = useMemo(
      () =>
        visibleRoutes.map(r => {
          const meta = TAB_META[r.name];
          return meta ? t(meta.key, meta.fallback) : r.name;
        }),
      [visibleRoutes, t],
    );

    const targetWidths = useMemo(
      () =>
        visibleRoutes.map((r, idx) => {
          if (!showLabels || idx !== activeVisualIndex) return SLOT_IDLE;
          const lbl = routeLabels[idx] || '';
          const measured =
            labelWidths[`${lang}:${r.name}:${lbl}`] ??
            Math.max(38, Math.ceil(lbl.length * 8.6));
          return Math.round(15 + 22 + 8 + measured + 16);
        }),
      [visibleRoutes, showLabels, activeVisualIndex, routeLabels, labelWidths, lang],
    );

    const offsets = useMemo(() => {
      let x = BAR_PAD;
      return targetWidths.map(w => {
        const left = x;
        x += w + BAR_GAP;
        return left;
      });
    }, [targetWidths]);

    const totalNavWidth = useMemo(() => {
      const sumW = targetWidths.reduce((a, b) => a + b, 0);
      return BAR_PAD * 2 + sumW + Math.max(0, targetWidths.length - 1) * BAR_GAP;
    }, [targetWidths]);

    const indX: SharedValue<number> = useSharedValue(offsets[activeVisualIndex] ?? BAR_PAD);
    const indW: SharedValue<number> = useSharedValue(targetWidths[activeVisualIndex] ?? SLOT_IDLE);
    const navW: SharedValue<number> = useSharedValue(totalNavWidth);

    const isImmediate = !mountedRef.current;

    useEffect(() => {
      const tx = offsets[activeVisualIndex] ?? BAR_PAD;
      const tw = targetWidths[activeVisualIndex] ?? SLOT_IDLE;
      if (!mountedRef.current) {
        mountedRef.current = true;
        indX.value = tx;
        indW.value = tw;
        navW.value = totalNavWidth;
        return;
      }
      indX.value = withTiming(tx, {duration: ANIM_MS, easing: EASE_BOTTOM_BAR});
      indW.value = withTiming(tw, {duration: ANIM_MS, easing: EASE_BOTTOM_BAR});
      navW.value = withTiming(totalNavWidth, {duration: ANIM_MS, easing: EASE_BOTTOM_BAR});
    }, [activeVisualIndex, offsets, targetWidths, totalNavWidth, indX, indW, navW]);

    const barAnimStyle = useAnimatedStyle(() => ({
      width: navW.value,
    }));

    const indAnimStyle = useAnimatedStyle(() => ({
      width: indW.value,
      transform: [{translateX: indX.value}],
    }));

    const isDark = theme.mode === 'dark';
    const barBg = isDark ? 'rgba(28, 28, 33, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    const barBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(22, 22, 28, 0.10)';
    const tabIdleBg = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(22, 22, 28, 0.06)';

    return (
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: Math.max(18, insets.bottom + 8),
          alignItems: 'center',
          zIndex: 40,
        }}>
        {/* Hidden one-time label width measurer for exact indicator sizing in any language */}
        <View
          pointerEvents="none"
          style={{position: 'absolute', opacity: 0, left: -9999, top: 0}}>
          {visibleRoutes.map((r, idx) => {
            const lbl = routeLabels[idx];
            return (
              <Text
                key={`m_${lang}_${r.name}_${lbl}`}
                allowFontScaling={false}
                style={{fontSize: 13.5, fontWeight: '700', letterSpacing: -0.2}}
                onLayout={e => {
                  const w = Math.ceil(e.nativeEvent.layout.width);
                  const k = `${lang}:${r.name}:${lbl}`;
                  if (w > 0 && labelWidths[k] !== w) {
                    setLabelWidths(prev => ({...prev, [k]: w}));
                  }
                }}>
                {lbl}
              </Text>
            );
          })}
        </View>

        <Animated.View
          style={[
            {
              height: 58,
              padding: BAR_PAD,
              borderRadius: 29,
              flexDirection: 'row',
              alignItems: 'center',
              gap: BAR_GAP,
              backgroundColor: barBg,
              borderWidth: 1,
              borderColor: barBorder,
              shadowColor: '#000',
              shadowOpacity: isDark ? 0.55 : 0.18,
              shadowRadius: 20,
              shadowOffset: {width: 0, height: 10},
              elevation: 14,
              position: 'relative',
            },
            barAnimStyle,
          ]}>
          {/* Sliding active pill indicator matching bottom baar.html */}
          <Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: BAR_PAD,
                left: 0,
                height: SLOT_IDLE,
                borderRadius: 23,
                backgroundColor: theme.navActiveBg,
                shadowColor: '#000',
                shadowOpacity: 0.35,
                shadowRadius: 10,
                shadowOffset: {width: 0, height: 4},
                elevation: 4,
              },
              indAnimStyle,
            ]}
          />

          {visibleRoutes.map((route, idx) => {
            const isFocused = idx === activeVisualIndex;
            const meta = TAB_META[route.name] || {key: 'navHome' as UiKey, fallback: route.name, Icon: Home};
            const label = routeLabels[idx];

            return (
              <AnimatedTabButton
                key={route.key}
                label={label}
                Icon={meta.Icon}
                isFocused={isFocused}
                showLabels={showLabels}
                targetWidth={targetWidths[idx]}
                idleBg={tabIdleBg}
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
                  if (!isFocused && !event.defaultPrevented) {
                    navigation.navigate(route.name);
                  }
                }}
              />
            );
          })}
        </Animated.View>
      </View>
    );
  },
);
