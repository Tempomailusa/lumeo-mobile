import React, {useEffect} from 'react';
import {Pressable, Text, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Download, Home, Search, Settings} from 'lucide-react-native';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import {useLumeoTheme, useThemeStore} from '../ThemeProvider';
import {settingsStorage} from '../../engine/storage/settingsStore';

const TAB_META: Record<
  string,
  {label: string; Icon: React.ComponentType<{size: number; color: string}>}
> = {
  HomeTab: {label: 'Home', Icon: Home},
  SearchTab: {label: 'Search', Icon: Search},
  LibraryTab: {label: 'Library', Icon: Bookmark},
  DownloadsTab: {label: 'Downloads', Icon: Download},
  SettingsTab: {label: 'Settings', Icon: Settings},
};

const PILL_EASE = Easing.bezier(0.22, 1, 0.36, 1);

export const FloatingPillNav: React.FC<BottomTabBarProps> = React.memo(
  ({state, navigation}) => {
    const theme = useLumeoTheme();
    useThemeStore(s => s.uiRevision);
    const insets = useSafeAreaInsets();
    const hideDownloads = settingsStorage.isHideDownloadsTab();
    const showLabels = settingsStorage.isShowTabBarLabels();

    const visibleRoutes = state.routes.filter(
      r => !(hideDownloads && r.name === 'DownloadsTab'),
    );
    const activeRouteKey = state.routes[state.index]?.key;
    const activeVisualIndex = Math.max(
      0,
      visibleRoutes.findIndex(r => r.key === activeRouteKey),
    );

    const slotWidth = showLabels ? (visibleRoutes.length <= 4 ? 72 : 62) : 54;
    const capsuleX = useSharedValue(activeVisualIndex * slotWidth);

    useEffect(() => {
      capsuleX.value = withTiming(activeVisualIndex * slotWidth, {
        duration: 210,
        easing: PILL_EASE,
      });
    }, [activeVisualIndex, slotWidth, capsuleX]);

    const capsuleStyle = useAnimatedStyle(() => ({
      transform: [{translateX: capsuleX.value}],
    }));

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
            flexDirection: 'row',
            alignItems: 'center',
            padding: 5,
            borderRadius: 34,
            backgroundColor: theme.navBg,
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
            shadowColor: '#000',
            shadowOpacity: 0.34,
            shadowRadius: 16,
            shadowOffset: {width: 0, height: 8},
            elevation: 10,
          }}>
          {/* Fixed-geometry wrapper so single GPU pill glides with zero layout reflow */}
          <View style={{flexDirection: 'row', position: 'relative'}}>
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: slotWidth,
                  borderRadius: 26,
                  backgroundColor: theme.navActiveBg,
                },
                capsuleStyle,
              ]}
            />
            {visibleRoutes.map(route => {
              const isFocused = route.key === activeRouteKey;
              const meta = TAB_META[route.name] || {label: route.name, Icon: Home};
              const IconComponent = meta.Icon;

              return (
                <Pressable
                  key={route.key}
                  accessibilityRole="button"
                  accessibilityLabel={meta.label}
                  accessibilityState={isFocused ? {selected: true} : {}}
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
                  style={{
                    width: slotWidth,
                    height: showLabels ? 50 : 46,
                    borderRadius: 26,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: showLabels ? 2 : 0,
                  }}>
                  <IconComponent
                    size={showLabels ? 19 : 21}
                    color={isFocused ? theme.navActiveText : theme.muted}
                  />
                  {showLabels ? (
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={{
                        color: isFocused ? theme.navActiveText : theme.muted,
                        fontSize: 10,
                        fontWeight: isFocused ? '800' : '600',
                        letterSpacing: -0.1,
                      }}>
                      {meta.label}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    );
  },
);
