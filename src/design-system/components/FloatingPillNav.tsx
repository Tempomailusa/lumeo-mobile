import React from 'react';
import {Pressable, Text, View} from 'react-native';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Bookmark, Download, Home, Search, Settings} from 'lucide-react-native';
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

export const FloatingPillNav: React.FC<BottomTabBarProps> = React.memo(
  ({state, navigation}) => {
    const theme = useLumeoTheme();
    useThemeStore(s => s.uiRevision);
    const insets = useSafeAreaInsets();
    const hideDownloads = settingsStorage.isHideDownloadsTab();
    const showLabels = settingsStorage.isShowTabBarLabels();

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
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            padding: 6,
            borderRadius: 40,
            backgroundColor: theme.navBg,
            borderWidth: 1,
            borderColor: theme.border,
            shadowColor: '#000',
            shadowOpacity: 0.45,
            shadowRadius: 20,
            shadowOffset: {width: 0, height: 10},
            elevation: 14,
          }}>
          {state.routes.map((route, index) => {
            if (hideDownloads && route.name === 'DownloadsTab') return null;
            const isFocused = state.index === index;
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
                  height: 46,
                  minWidth: 46,
                  borderRadius: 23,
                  paddingHorizontal: isFocused && showLabels ? 18 : 0,
                  backgroundColor: isFocused ? theme.navActiveBg : theme.glass,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                }}>
                <IconComponent
                  size={20}
                  color={isFocused ? theme.navActiveText : theme.text}
                />
                {isFocused && showLabels ? (
                  <Text
                    numberOfLines={1}
                    style={{
                      color: theme.navActiveText,
                      fontSize: 13.5,
                      fontWeight: '700',
                    }}>
                    {meta.label}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  },
);
