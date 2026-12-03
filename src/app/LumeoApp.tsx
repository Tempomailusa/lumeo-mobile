import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {
  DefaultTheme,
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {enableFreeze, enableScreens} from 'react-native-screens';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';
import mobileAds from 'react-native-google-mobile-ads';
import {hasNativeAnimatedSplash, hideBootSplash} from '../engine/utils/bootSplash';
import '../global.css';

enableScreens(true);
enableFreeze(true);

import {LumeoThemeProvider, useLumeoTheme} from '../design-system/ThemeProvider';
import {FloatingPillNav} from '../design-system/components/FloatingPillNav';
import {LumeoSplashOverlay} from '../design-system/components/LumeoSplashOverlay';
import {ToastHost} from '../design-system/components/ToastHost';
import {appAnalytics} from '../engine/analytics/appAnalytics';
import {useDownloadStore} from '../engine/downloader/downloadStore';
import {checkFollowedShowsForUpdates} from '../engine/library/followedCheckService';
import {syncByeDpiSettings} from '../engine/network/byeDpiService';
import {syncDohSettings} from '../engine/network/dohService';
import {syncWarpSettings} from '../engine/network/warpService';
import {useMiniPlayerStore} from '../engine/player/playbackPrefsStore';
import {extensionManager} from '../engine/providers/extensionManager';
import type {EpisodeLink, Post} from '../engine/providers/types';
import {SandboxHost} from '../engine/sandbox/SandboxHost';
import {WafModal} from '../engine/sandbox/WafModal';
import {settingsStorage} from '../engine/storage/settingsStore';
import {ADS_ENABLED} from '../features/ads/adManager';

import {TitleDetailScreen} from '../features/details/TitleDetailScreen';
import {DownloadsScreen} from '../features/downloads/DownloadsScreen';
import {DownloadSettingsScreen} from '../features/downloads/DownloadSettingsScreen';
import {CatalogGridScreen} from '../features/home/CatalogGridScreen';
import {HomeScreen} from '../features/home/HomeScreen';
import {LibraryScreen} from '../features/library/LibraryScreen';
import {WelcomeScreen} from '../features/onboarding/WelcomeScreen';
import {MiniPlayerBar} from '../features/player/MiniPlayerBar';
import {PlayerScreen} from '../features/player/PlayerScreen';
import {ProfileLockModal} from '../features/profiles/ProfileLockModal';
import {ProviderManagerScreen} from '../features/providers/ProviderManagerScreen';
import {SourceSwitcherSheet} from '../features/providers/SourceSwitcherSheet';
import {SearchScreen} from '../features/search/SearchScreen';
import {SettingsScreen, type SettingsSubPage} from '../features/settings/SettingsScreen';

type RootStackParamList = {
  Welcome: undefined;
  Tabs: undefined;
  CatalogGrid: {title: string; filter: string; provider: string; posts?: Post[]};
  TitleDetail: {link: string; provider: string; poster?: string; title?: string};
  ProviderManager: undefined;
  DownloadSettings: undefined;
  Player: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    episodeTitle?: string;
    poster?: string;
    type: string;
    allEpisodes?: EpisodeLink[];
    initialPosition?: number;
  };
};

type SettingsStackParamList = {
  SettingsRoot: undefined;
  SettingsSub: {page: SettingsSubPage};
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();
const Tab = createBottomTabNavigator();
const navRef = createNavigationContainerRef<RootStackParamList>();

const SettingsStackNavigator: React.FC<{
  onOpenProviders: () => void;
  onOpenDownloadSettings: () => void;
  onOpenProfiles: () => void;
}> = React.memo(({onOpenProviders, onOpenDownloadSettings, onOpenProfiles}) => {
  const theme = useLumeoTheme();

  return (
    <SettingsStack.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'ios_from_right',
        gestureEnabled: true,
        contentStyle: {backgroundColor: theme.bg},
      }}>
      <SettingsStack.Screen name="SettingsRoot">
        {({navigation}) => (
          <SettingsScreen
            subPage="root"
            onNavigateSub={page => {
              if (page !== 'root') navigation.navigate('SettingsSub', {page});
            }}
            onOpenProviders={onOpenProviders}
            onOpenDownloadSettings={onOpenDownloadSettings}
            onOpenProfiles={onOpenProfiles}
          />
        )}
      </SettingsStack.Screen>
      <SettingsStack.Screen name="SettingsSub">
        {({route, navigation}) => (
          <SettingsScreen
            subPage={route.params.page}
            onNavigateSub={page => {
              if (page === 'root') navigation.goBack();
              else navigation.push('SettingsSub', {page});
            }}
            onBack={() => navigation.goBack()}
            onOpenProviders={onOpenProviders}
            onOpenDownloadSettings={onOpenDownloadSettings}
            onOpenProfiles={onOpenProfiles}
          />
        )}
      </SettingsStack.Screen>
    </SettingsStack.Navigator>
  );
});

interface TabsNavigatorProps {
  searchSeed: string;
  onOpenTitle: (p: {link: string; provider: string; poster?: string; title?: string}) => void;
  onOpenSources: () => void;
  onOpenProfiles: () => void;
  onSearchTitle: (query: string) => void;
}

const TabsNavigator: React.FC<TabsNavigatorProps> = React.memo(
  ({searchSeed, onOpenTitle, onOpenSources, onOpenProfiles, onSearchTitle}) => {
    const theme = useLumeoTheme();
    const renderTabBar = useCallback(
      (props: BottomTabBarProps) => <FloatingPillNav {...props} />,
      [],
    );

    return (
      <>
        <Tab.Navigator
          tabBar={renderTabBar}
          screenOptions={{
            headerShown: false,
            lazy: true,
            freezeOnBlur: false,
            animation: 'none',
            sceneStyle: {backgroundColor: theme.bg},
          }}>
          <Tab.Screen name="HomeTab">
            {() => (
              <HomeScreen
                onOpenTitle={onOpenTitle}
                onOpenGrid={params => navRef.navigate('CatalogGrid', params)}
                onOpenSources={onOpenSources}
                onOpenProfiles={onOpenProfiles}
                onOpenProviders={() => navRef.navigate('ProviderManager')}
                onSearchTitle={onSearchTitle}
                onPlayLocal={params => navRef.navigate('Player', params)}
                onResume={entry =>
                  navRef.navigate('Player', {
                    infoLink: entry.link,
                    episodeLink: entry.episodeLink || entry.link,
                    provider: entry.provider,
                    title: entry.title,
                    episodeTitle: entry.episodeTitle,
                    poster: entry.poster,
                    type: entry.type || 'movie',
                    initialPosition: entry.position,
                  })
                }
              />
            )}
          </Tab.Screen>
          <Tab.Screen name="SearchTab">
            {() => <SearchScreen initialQuery={searchSeed} onOpenTitle={onOpenTitle} />}
          </Tab.Screen>
          <Tab.Screen name="LibraryTab">
            {() => (
              <LibraryScreen
                onOpenTitle={onOpenTitle}
                onBrowseHome={() => (navRef as any).navigate('Tabs', {screen: 'HomeTab'})}
              />
            )}
          </Tab.Screen>
          <Tab.Screen name="DownloadsTab">
            {() => (
              <DownloadsScreen
                onOpenSettings={() => navRef.navigate('DownloadSettings')}
                onPlayOffline={item => {
                  const rawUri = item.filePath || '';
                  const localUri =
                    rawUri.startsWith('file://') || rawUri.startsWith('content://')
                      ? rawUri
                      : rawUri
                        ? `file://${rawUri}`
                        : item.link;
                  const epTitle = item.seriesTitle
                    ? item.title.replace(`${item.seriesTitle} - `, '')
                    : undefined;
                  navRef.navigate('Player', {
                    infoLink: item.link,
                    episodeLink: localUri,
                    provider: 'local',
                    title: item.seriesTitle || item.title,
                    episodeTitle: epTitle,
                    poster: item.poster,
                    type: item.kind,
                  });
                }}
              />
            )}
          </Tab.Screen>
          <Tab.Screen name="SettingsTab">
            {() => (
              <SettingsStackNavigator
                onOpenProviders={() => navRef.navigate('ProviderManager')}
                onOpenDownloadSettings={() => navRef.navigate('DownloadSettings')}
                onOpenProfiles={onOpenProfiles}
              />
            )}
          </Tab.Screen>
        </Tab.Navigator>

        <MiniPlayerBar
          onExpand={() => {
            const m = useMiniPlayerStore.getState().active;
            if (!m) return;
            useMiniPlayerStore.getState().dismiss();
            navRef.navigate('Player', {
              infoLink: m.infoLink,
              episodeLink: m.episodeLink || m.infoLink,
              provider: m.providerValue,
              title: m.title,
              episodeTitle: m.subtitle,
              poster: m.poster,
              type: m.type || 'movie',
              allEpisodes: m.allEpisodes,
              initialPosition: m.position,
            });
          }}
        />
      </>
    );
  },
);

const LumeoShell: React.FC = () => {
  const theme = useLumeoTheme();
  const nativeSplashActive = useMemo(() => hasNativeAnimatedSplash(), []);
  const [showSplash, setShowSplash] = useState(() => !nativeSplashActive);
  const [showSources, setShowSources] = useState(false);
  const [showProfiles, setShowProfiles] = useState(false);
  const [searchSeed, setSearchSeed] = useState('');
  const [TrailerModalComp, setTrailerModalComp] = useState<React.ComponentType | null>(null);
  const idleModRef = React.useRef<typeof import('../engine/performance/idleWork') | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const navSub = () => {
      navRef.navigate('ProviderManager');
    };
    void import('./navigationBridge').then(m => {
      m.registerProviderNavigator(navSub);
    });
    void import('../engine/performance/idleWork').then(m => {
      idleModRef.current = m;
    });
    void import('../design-system/components/TrailerPlayerModal').then(m => {
      if (!cancelled) setTrailerModalComp(() => m.TrailerPlayerModal);
    });

    if (nativeSplashActive) {
      // Wait cleanly for initial Home/Hero preload while native splash animates at 60fps on Android UI thread
      void import('../engine/home/homePreloadService')
        .then(m => m.waitForInitialHomePreload(1650))
        .catch(() => undefined)
        .finally(() => {
          if (cancelled) return;
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (cancelled) return;
              void hideBootSplash({fade: true}).finally(() => {
                if (cancelled) return;
                setTimeout(() => {
                  void checkFollowedShowsForUpdates(false);
                  if (ADS_ENABLED) {
                    mobileAds().initialize().catch(() => {});
                  }
                }, 250);
              });
            });
          });
        });
    }

    return () => {
      cancelled = true;
      void import('./navigationBridge').then(m => m.registerProviderNavigator(null));
    };
  }, [nativeSplashActive]);

  const openTitle = useCallback(
    (params: {link: string; provider: string; poster?: string; title?: string}) => {
      navRef.navigate('TitleDetail', params);
    },
    [],
  );

  const openSearchWith = useCallback((query: string) => {
    setSearchSeed(query);
    (navRef as any).navigate('Tabs', {screen: 'SearchTab'});
  }, []);

  const openSources = useCallback(() => setShowSources(true), []);
  const openProfiles = useCallback(() => setShowProfiles(true), []);

  const navTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: theme.mode === 'dark',
      colors: {
        ...DefaultTheme.colors,
        primary: theme.text,
        background: theme.bg,
        card: theme.bg,
        text: theme.text,
        border: theme.border,
        notification: theme.amberEnd,
      },
    }),
    [theme],
  );

  const initialRoute: keyof RootStackParamList =
    settingsStorage.hasCompletedOnboarding() ? 'Tabs' : 'Welcome';

  return (
    <>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        translucent
        backgroundColor="transparent"
      />
      <NavigationContainer
        ref={navRef}
        theme={navTheme}
        onStateChange={() => {
          try {
            const current = navRef.getCurrentRoute();
            if (current?.name) {
              appAnalytics.trackScreen(current.name);
            }
          } catch {}
        }}>
        <RootStack.Navigator
          initialRouteName={initialRoute}
          screenListeners={{
            transitionStart: e => idleModRef.current?.navigationWorkListeners.transitionStart(e),
            transitionEnd: e => idleModRef.current?.navigationWorkListeners.transitionEnd(e),
          }}
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            animationDuration: 220,
            freezeOnBlur: true,
            contentStyle: {backgroundColor: theme.bg},
          }}>
          <RootStack.Screen name="Welcome">
            {({navigation}) => (
              <WelcomeScreen
                onComplete={openSetup => {
                  navigation.replace('Tabs');
                  if (openSetup) {
                    setTimeout(() => navRef.navigate('ProviderManager'), 180);
                  }
                }}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="Tabs">
            {() => (
              <TabsNavigator
                searchSeed={searchSeed}
                onOpenTitle={openTitle}
                onOpenSources={openSources}
                onOpenProfiles={openProfiles}
                onSearchTitle={openSearchWith}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="CatalogGrid">
            {({route, navigation}) => (
              <CatalogGridScreen
                title={route.params.title}
                filter={route.params.filter}
                provider={route.params.provider}
                initialPosts={route.params.posts}
                onBack={() => navigation.goBack()}
                onOpenTitle={openTitle}
                onSearchTitle={query => {
                  navigation.goBack();
                  openSearchWith(query);
                }}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="TitleDetail">
            {({route, navigation}) => (
              <TitleDetailScreen
                link={route.params.link}
                provider={route.params.provider}
                poster={route.params.poster}
                fallbackTitle={route.params.title}
                onBack={() => navigation.goBack()}
                onOpenOtherTitle={params => navigation.replace('TitleDetail', params)}
                onPlay={p => navigation.navigate('Player', p)}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="ProviderManager">
            {({navigation}) => <ProviderManagerScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>
          <RootStack.Screen name="DownloadSettings">
            {({navigation}) => <DownloadSettingsScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>
          <RootStack.Screen
            name="Player"
            options={{
              animation: 'fade',
              orientation: 'landscape',
              statusBarHidden: true,
              navigationBarHidden: true,
            }}>
            {({route, navigation}) => (
              <PlayerScreen
                {...route.params}
                onMinimize={() => navigation.goBack()}
                onBack={() => {
                  useMiniPlayerStore.getState().dismiss();
                  navigation.goBack();
                }}
                onSwitchEpisode={ep =>
                  navigation.replace('Player', {
                    ...route.params,
                    episodeLink: ep.link,
                    episodeTitle: ep.title,
                    initialPosition: 0,
                  })
                }
              />
            )}
          </RootStack.Screen>
        </RootStack.Navigator>
      </NavigationContainer>

      <SourceSwitcherSheet
        visible={showSources}
        onClose={() => setShowSources(false)}
        onOpenManager={() => navRef.navigate('ProviderManager')}
      />
      <ProfileLockModal visible={showProfiles} onClose={() => setShowProfiles(false)} />
      <WafModal />
      <SandboxHost />
      {TrailerModalComp ? <TrailerModalComp /> : null}
      <ToastHost />
      {showSplash ? (
        <LumeoSplashOverlay
          onReady={() => {
            void hideBootSplash({fade: false});
          }}
          onFinish={() => {
            setShowSplash(false);
            setTimeout(() => {
              void checkFollowedShowsForUpdates(false);
              if (ADS_ENABLED) {
                mobileAds().initialize().catch(() => {});
              }
            }, 150);
          }}
        />
      ) : null}
    </>
  );
};

export default function LumeoApp() {
  useEffect(() => {
    appAnalytics.init();
    // Kick off Home preload & provider auto-update right on launch (native splash keeps frame 0 silky smooth)
    const preloadTimer = setTimeout(() => {
      void import('../engine/home/homePreloadService').then(m => m.startInitialHomePreload());
    }, 40);
    const networkTimer = setTimeout(() => {
      void (async () => {
        await syncDohSettings();
        if (settingsStorage.isWarpEnabled()) {
          await syncWarpSettings();
        } else {
          await syncByeDpiSettings();
        }
        extensionManager.startAutoUpdateLoop();
      })();
    }, 80);
    const unsubNet = useDownloadStore.getState().initNetworkWatcher();
    return () => {
      clearTimeout(preloadTimer);
      clearTimeout(networkTimer);
      extensionManager.stopAutoUpdateLoop();
      unsubNet();
    };
  }, []);

  return (
    <SafeAreaProvider style={{backgroundColor: '#0B0C10'}}>
      <GestureHandlerRootView style={{flex: 1, backgroundColor: '#0B0C10'}}>
        <LumeoThemeProvider>
          <LumeoShell />
        </LumeoThemeProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
