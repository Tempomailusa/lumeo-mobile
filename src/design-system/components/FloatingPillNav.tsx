import React, {useEffect, useMemo, useRef} from 'react';
import {Pressable, Text, useWindowDimensions, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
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
const ANIM_MS = 190;
const BAR_PAD = 5;
const BAR_GAP = 4;

interface TabSlotButtonProps {
  label: string;
  Icon: React.ComponentType<{size: number; color: string; strokeWidth?: number}>;
  isFocused: boolean;
  showLabels: boolean;
  slotWidth: number;
  slotHeight: number;
  activeColor: string;
  idleColor: string;
  onPress: () => void;
}

const TabSlotButton: React.FC<TabSlotButtonProps> = React.memo(
  ({
    label,
    Icon,
    isFocused,
    showLabels,
    slotWidth,
    slotHeight,
    activeColor,
    idleColor,
    onPress,
  }) => {
    const color = isFocused ? activeColor : idleColor;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={isFocused ? {selected: true} : {}}
        onPress={onPress}
        style={{
          width: slotWidth,
          height: slotHeight,
          borderRadius: slotHeight / 2,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 4,
          gap: showLabels ? 2 : 0,
          opacity: isFocused ? 1 : 0.78,
        }}>
        <Icon
          size={showLabels ? 19 : 21}
          color={color}
          strokeWidth={isFocused ? 2.35 : 1.9}
        />
        {showLabels ? (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={{
              color,
              fontSize: 10.5,
              fontWeight: isFocused ? '800' : '600',
              letterSpacing: -0.15,
              textAlign: 'center',
            }}>
            {label}
          </Text>
        ) : null}
      </Pressable>
    );
  },
);

export const FloatingPillNav: React.FC<BottomTabBarProps> = React.memo(
  ({state, navigation}) => {
    const theme = useLumeoTheme();
    useThemeStore(s => s.uiRevision);
    const {t} = useT();
    const insets = useSafeAreaInsets();
    const {width: winW} = useWindowDimensions();
    const hideDownloads = settingsStorage.isHideDownloadsTab();
    const showLabels = settingsStorage.isShowTabBarLabels();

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

    // Fixed uniform slot width across all tabs: 0 Yoga layout shifts, 0 conditional Text unmounts -> locked 60fps GPU slide
    const count = Math.max(1, visibleRoutes.length);
    const totalNavWidth = Math.min(winW - 28, count <= 4 ? 336 : 396);
    const slotWidth = Math.floor((totalNavWidth - BAR_PAD * 2 - BAR_GAP * (count - 1)) / count);
    const barContentW = BAR_PAD * 2 + slotWidth * count + BAR_GAP * (count - 1);
    const slotHeight = showLabels ? 48 : 44;
    const barHeight = slotHeight + BAR_PAD * 2;

    const targetX = BAR_PAD + activeVisualIndex * (slotWidth + BAR_GAP);
    const indX: SharedValue<number> = useSharedValue(targetX);

    useEffect(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        indX.value = targetX;
        return;
      }
      indX.value = withTiming(targetX, {duration: ANIM_MS, easing: EASE_BOTTOM_BAR});
    }, [targetX, indX]);

    const indAnimStyle = useAnimatedStyle(() => ({
      transform: [{translateX: indX.value}],
    }));

    const isDark = theme.mode === 'dark';
    const barBg = isDark ? 'rgba(24, 25, 31, 0.92)' : 'rgba(255, 255, 255, 0.95)';
    const barBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(22, 22, 28, 0.10)';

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
            width: barContentW,
            height: barHeight,
            padding: BAR_PAD,
            borderRadius: barHeight / 2,
            flexDirection: 'row',
            alignItems: 'center',
            gap: BAR_GAP,
            backgroundColor: barBg,
            borderWidth: 1,
            borderColor: barBorder,
            shadowColor: '#000',
            shadowOpacity: isDark ? 0.5 : 0.16,
            shadowRadius: 18,
            shadowOffset: {width: 0, height: 8},
            elevation: 14,
            position: 'relative',
          }}>
          <Animated.View
            pointerEvents="none"
            renderToHardwareTextureAndroid
            style={[
              {
                position: 'absolute',
                top: BAR_PAD,
                left: 0,
                width: slotWidth,
                height: slotHeight,
                borderRadius: slotHeight / 2,
                backgroundColor: theme.navActiveBg,
              },
              indAnimStyle,
            ]}
          />

          {visibleRoutes.map((route, idx) => {
            const isFocused = idx === activeVisualIndex;
            const meta = TAB_META[route.name] || {key: 'navHome' as UiKey, fallback: route.name, Icon: Home};
            const label = routeLabels[idx];

            return (
              <TabSlotButton
                key={route.key}
                label={label}
                Icon={meta.Icon}
                isFocused={isFocused}
                showLabels={showLabels}
                slotWidth={slotWidth}
                slotHeight={slotHeight}
                activeColor={theme.navActiveText}
                idleColor={theme.text}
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
        </View>
      </View>
    );
  },
);
