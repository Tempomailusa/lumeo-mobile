import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AppState, Linking, StatusBar, Text, View} from 'react-native';
import {Bookmark, Download, Home, Radio, Search, Settings} from 'lucide-react-native';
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

enableScreens(true);
enableFreeze(true);

import {LumeoThemeProvider, useLumeoTheme} from '../design-system/ThemeProvider';
import {FloatingPillNav} from '../design-system/components/FloatingPillNav';
import {LumeoSplashOverlay} from '../design-system/components/LumeoSplashOverlay';
import {showToast, ToastHost} from '../design-system/components/ToastHost';
import {appAnalytics} from '../engine/analytics/appAnalytics';
import {useDownloadStore} from '../engine/downloader/downloadStore';
import {checkFollowedShowsForUpdates} from '../engine/library/followedCheckService';
import {initializeNetworkStack} from '../engine/network/networkReady';
import {useMiniPlayerStore} from '../engine/player/playbackPrefsStore';
import {useProviderStore} from '../engine/providers/activeProviderStore';
import {extensionManager} from '../engine/providers/extensionManager';
import {extensionStorage} from '../engine/providers/extensionStorage';
import type {EpisodeLink, Post, Stream} from '../engine/providers/types';
import {
  consumePendingDeepLink,
  parseLumeoDeepLink,
  savePendingDeepLink,
  type ParsedLumeoDeepLink,
} from '../engine/sharing/deepLinkService';
import {useWatchTogetherStore} from '../engine/watchTogether/watchTogetherService';
import {SandboxHost} from '../engine/sandbox/SandboxHost';
import {WafModal} from '../engine/sandbox/WafModal';
import {settingsStorage} from '../engine/storage/settingsStore';
import {isTV} from '../engine/utils/isTv';
import {
  ADS_ENABLED,
  maybeShowActionInterstitial,
  maybeShowAppOpenAd,
  warmupAllAdFormats,
} from '../features/ads/adManager';
import {NoAdsModal} from '../features/ads/NoAdsModal';
import {useBillingStore} from '../engine/billing/billingStore';
import {AnimatedPressable} from '../design-system/components/AnimatedPressable';
import {HomeScreen} from '../features/home/HomeScreen';
import {WelcomeScreen} from '../features/onboarding/WelcomeScreen';
import {MiniPlayerBar} from '../features/player/MiniPlayerBar';
import {ProfileLockModal} from '../features/profiles/ProfileLockModal';
import {SourceSwitcherSheet} from '../features/providers/SourceSwitcherSheet';
import type {SettingsSubPage} from '../features/settings/SettingsScreen';

function makeLazyScreen<P extends object>(loader: () => React.ComponentType<P>): React.FC<P> {
  let Cached: React.ComponentType<P> | null = null;
  return function LazyScreenWrapper(props: P) {
    if (!Cached) {
      Cached = loader();
    }
    const Comp = Cached;
    return <Comp {...props} />;
  };
}

const LiveTvScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/livetv/LiveTvScreen').LiveTvScreen>
>(() => require('../features/livetv/LiveTvScreen').LiveTvScreen);
const TitleDetailScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/details/TitleDetailScreen').TitleDetailScreen>
>(() => require('../features/details/TitleDetailScreen').TitleDetailScreen);
const DownloadsScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/downloads/DownloadsScreen').DownloadsScreen>
>(() => require('../features/downloads/DownloadsScreen').DownloadsScreen);
const DownloadSettingsScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/downloads/DownloadSettingsScreen').DownloadSettingsScreen>
>(() => require('../features/downloads/DownloadSettingsScreen').DownloadSettingsScreen);
const CatalogGridScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/home/CatalogGridScreen').CatalogGridScreen>
>(() => require('../features/home/CatalogGridScreen').CatalogGridScreen);
const LibraryScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/library/LibraryScreen').LibraryScreen>
>(() => require('../features/library/LibraryScreen').LibraryScreen);
const PlayerScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/player/PlayerScreen').PlayerScreen>
>(() => require('../features/player/PlayerScreen').PlayerScreen);
const ProviderManagerScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/providers/ProviderManagerScreen').ProviderManagerScreen>
>(() => require('../features/providers/ProviderManagerScreen').ProviderManagerScreen);
const SearchScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/search/SearchScreen').SearchScreen>
>(() => require('../features/search/SearchScreen').SearchScreen);
const SettingsScreen = makeLazyScreen<
  React.ComponentProps<typeof import('../features/settings/SettingsScreen').SettingsScreen>
>(() => require('../features/settings/SettingsScreen').SettingsScreen);

type RootStackParamList = {
  Welcome: undefined;
  Tabs: undefined;
  CatalogGrid: {title: string; filter: string; provider: string; posts?: Post[]};
  TitleDetail: {link: string; provider: string; poster?: string; title?: string};
  LiveTv: undefined;
  LiveTvSettings: undefined;
  ProviderManager: undefined;
  DownloadSettings: undefined;
  SettingsSub: {page: SettingsSubPage};
  Player: {
    infoLink: string;
    episodeLink: string;
    provider: string;
    title: string;
    episodeTitle?: string;
    poster?: string;
    type: string;
    isLive?: boolean;
    directStream?: Stream;
    allEpisodes?: EpisodeLink[];
    initialPosition?: number;
  };
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const navRef = createNavigationContainerRef<RootStackParamList>();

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
    const [tvTab, setTvTab] = useState<'HomeTab' | 'SearchTab' | 'LibraryTab' | 'DownloadsTab' | 'SettingsTab'>('HomeTab');
    const renderTabBar = useCallback(
      (props: BottomTabBarProps) => (isTV ? null : <FloatingPillNav {...props} />),
      [],
    );
    const handleOpenGrid = useCallback(
      (params: {title: string; filter: string; provider: string; posts?: any[]}) =>
        navRef.navigate('CatalogGrid', params),
      [],
    );
    const handleOpenProviders = useCallback(() => navRef.navigate('ProviderManager'), []);
    const handleOpenLiveTv = useCallback(() => {
      maybeShowActionInterstitial('livetv_start');
      navRef.navigate('LiveTv');
    }, []);
    const handlePlayLocal = useCallback(
      (params: {infoLink: string; episodeLink: string; provider: string; title: string; type: string}) =>
        navRef.navigate('Player', params),
      [],
    );
    const handleResume = useCallback(
      (entry: any) =>
        navRef.navigate('Player', {
          infoLink: entry.link,
          episodeLink: entry.episodeLink || entry.link,
          provider: entry.provider,
          title: entry.title,
          episodeTitle: entry.episodeTitle,
          poster: entry.poster,
          type: entry.type || 'movie',
          initialPosition: entry.position,
        }),
      [],
    );
    const handleBrowseHome = useCallback(
      () => (navRef as any).navigate('Tabs', {screen: 'HomeTab'}),
      [],
    );
    const handleOpenDownloadSettings = useCallback(() => navRef.navigate('DownloadSettings'), []);
    const handleOpenSettingsSub = useCallback((page: SettingsSubPage) => {
      if (page !== 'root') navRef.navigate('SettingsSub', {page});
    }, []);
    const handlePlayOffline = useCallback((item: any) => {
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
    }, []);

    return (
      <View style={{flex: 1, flexDirection: isTV ? 'row' : 'column'}}>
        {isTV ? (
          <View
            style={{
              width: 94,
              backgroundColor: theme.sheet,
              borderRightWidth: 1,
              borderColor: theme.border,
              paddingVertical: 28,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 14,
            }}>
            {[
              {id: 'HomeTab' as const, label: 'Home', Icon: Home, action: () => {setTvTab('HomeTab'); (navRef as any).navigate('Tabs', {screen: 'HomeTab'});}},
              {id: 'SearchTab' as const, label: 'Search', Icon: Search, action: () => {setTvTab('SearchTab'); (navRef as any).navigate('Tabs', {screen: 'SearchTab'});}},
              {id: 'LiveTv' as const, label: 'Live TV', Icon: Radio, action: () => navRef.navigate('LiveTv')},
              {id: 'LibraryTab' as const, label: 'Library', Icon: Bookmark, action: () => {setTvTab('LibraryTab'); (navRef as any).navigate('Tabs', {screen: 'LibraryTab'});}},
              {id: 'DownloadsTab' as const, label: 'Downloads', Icon: Download, action: () => {setTvTab('DownloadsTab'); (navRef as any).navigate('Tabs', {screen: 'DownloadsTab'});}},
              {id: 'SettingsTab' as const, label: 'Settings', Icon: Settings, action: () => {setTvTab('SettingsTab'); (navRef as any).navigate('Tabs', {screen: 'SettingsTab'});}},
            ].map((item, idx) => {
              const active = tvTab === item.id;
              return (
                <AnimatedPressable
                  key={item.id}
                  hasTVPreferredFocus={idx === 0}
                  onPress={item.action}
                  style={{
                    width: 74,
                    paddingVertical: 10,
                    borderRadius: 16,
                    backgroundColor: active ? theme.amberEnd : theme.glass,
                    alignItems: 'center',
                    gap: 4,
                  }}>
                  <item.Icon size={20} color={active ? theme.amberInk : theme.text} />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: active ? theme.amberInk : theme.muted,
                      fontSize: 10.5,
                      fontWeight: '700',
                    }}>
                    {item.label}
                  </Text>
                </AnimatedPressable>
              );
            })}
          </View>
        ) : null}
        <View style={{flex: 1}}>
          <Tab.Navigator
            tabBar={renderTabBar}
            screenOptions={{
              headerShown: false,
              lazy: true,
              freezeOnBlur: true,
              animation: 'fade',
              transitionSpec: {
                animation: 'timing',
                config: {duration: 130},
              },
              sceneStyle: {backgroundColor: theme.bg},
            }}>
            <Tab.Screen name="HomeTab">
              {() => (
                <HomeScreen
                  onOpenTitle={onOpenTitle}
                  onOpenGrid={handleOpenGrid}
                  onOpenSources={onOpenSources}
                  onOpenProfiles={onOpenProfiles}
                  onOpenProviders={handleOpenProviders}
                  onOpenLiveTv={handleOpenLiveTv}
                  onSearchTitle={onSearchTitle}
                  onPlayLocal={handlePlayLocal}
                  onResume={handleResume}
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
                  onBrowseHome={handleBrowseHome}
                />
              )}
            </Tab.Screen>
            <Tab.Screen name="DownloadsTab">
              {() => (
                <DownloadsScreen
                  onOpenSettings={handleOpenDownloadSettings}
                  onPlayOffline={handlePlayOffline}
                />
              )}
            </Tab.Screen>
            <Tab.Screen name="SettingsTab">
              {() => (
                <SettingsScreen
                  subPage="root"
                  onNavigateSub={handleOpenSettingsSub}
                  onOpenProviders={handleOpenProviders}
                  onOpenDownloadSettings={handleOpenDownloadSettings}
                  onOpenProfiles={onOpenProfiles}
                />
              )}
            </Tab.Screen>
          </Tab.Navigator>
        </View>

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
      </View>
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
                  void useBillingStore.getState().refreshEntitlements();
                  if (ADS_ENABLED) {
                    mobileAds()
                      .initialize()
                      .then(() => warmupAllAdFormats())
                      .catch(() => {});
                  }
                }, 250);
              });
            });
          });
        });
    }

    let lastAppState = AppState.currentState;
    const appStateSub = AppState.addEventListener('change', nextState => {
      if (lastAppState === 'background' && nextState === 'active') {
        const currentRoute = navRef.isReady() ? navRef.getCurrentRoute()?.name : undefined;
        if (currentRoute !== 'Player') {
          maybeShowAppOpenAd();
        }
      }
      lastAppState = nextState;
    });

    return () => {
      cancelled = true;
      appStateSub.remove();
      void import('./navigationBridge').then(m => m.registerProviderNavigator(null));
    };
  }, [nativeSplashActive]);

  const openTitle = useCallback(
    (params: {link: string; provider: string; poster?: string; title?: string}) => {
      maybeShowActionInterstitial('title_open');
      navRef.navigate('TitleDetail', params);
    },
    [],
  );

  const openSearchWith = useCallback((query: string) => {
    setSearchSeed(query);
    (navRef as any).navigate('Tabs', {screen: 'SearchTab'});
  }, []);

  const ensureProviderInstalled = useCallback(async (providerValue: string): Promise<boolean> => {
    if (!providerValue) return false;
    const installed = useProviderStore.getState().installed;
    if (installed.some(p => p.value === providerValue)) {
      useProviderStore.getState().setActive(providerValue);
      return true;
    }
    for (const src of extensionStorage.getSources()) {
      const cached = extensionStorage.getAvailableProviders(src.author);
      const match = cached.find(p => p.value === providerValue && !p.disabled);
      if (match) {
        try {
          await extensionManager.installProvider(match);
          useProviderStore.getState().refresh();
          useProviderStore.getState().setActive(providerValue);
          return true;
        } catch {}
      }
    }
    return false;
  }, []);

  const dispatchParsedDeepLink = useCallback(
    async (parsed: ParsedLumeoDeepLink) => {
      if (!navRef.isReady()) return;

      if (parsed.kind === 'add_source') {
        try {
          const {source} = await extensionManager.addAndSyncSource(parsed.url);
          useProviderStore.getState().refresh();
          showToast(`Connected source: ${source.author}`);
          navRef.navigate('ProviderManager');
        } catch {
          showToast('Could not connect shared source');
        }
        return;
      }

      if (parsed.kind === 'title') {
        const ready = await ensureProviderInstalled(parsed.provider);
        if (ready || useProviderStore.getState().installed.some(p => p.value === parsed.provider)) {
          navRef.navigate('TitleDetail', {
            link: parsed.link,
            provider: parsed.provider,
            title: parsed.title,
            poster: parsed.poster,
          });
          return;
        }
        if (parsed.title && useProviderStore.getState().installed.length > 0) {
          showToast(`Searching your sources for "${parsed.title}"`);
          openSearchWith(parsed.title);
        } else {
          showToast('Install a source to open the shared title');
          navRef.navigate('ProviderManager');
        }
        return;
      }

      if (parsed.kind === 'watch') {
        if (parsed.provider) {
          await ensureProviderInstalled(parsed.provider);
        }
        showToast('Joining Watch Party...');
        const joinRes = await useWatchTogetherStore.getState().joinGuestParty({
          room: parsed.room,
          code: parsed.code,
          fallbackMedia: {
            provider: parsed.provider,
            infoLink: parsed.link,
            episodeLink: parsed.episodeLink || parsed.link,
            title: parsed.title || 'Watch Party',
            episodeTitle: parsed.episodeTitle,
            poster: parsed.poster,
            type: parsed.type || 'movie',
          },
        });
        if (!joinRes.ok) {
          showToast(joinRes.error || 'Watch Party expired or host is offline');
          return;
        }
        const liveState = useWatchTogetherStore.getState().remoteState;
        const targetInfo = parsed.link || liveState?.infoLink;
        const targetEp = parsed.episodeLink || liveState?.episodeLink || targetInfo;
        const targetProvider = parsed.provider || liveState?.provider || '';
        if (targetInfo && targetEp && targetProvider) {
          navRef.navigate('Player', {
            infoLink: targetInfo,
            episodeLink: targetEp,
            provider: targetProvider,
            title: parsed.title || liveState?.title || 'Watch Party',
            episodeTitle: parsed.episodeTitle || liveState?.episodeTitle,
            poster: parsed.poster || liveState?.poster,
            type: parsed.type || liveState?.type || 'movie',
          });
        } else {
          showToast('Joined Watch Party! Waiting for host stream...');
        }
      }
    },
    [ensureProviderInstalled, openSearchWith],
  );

  const handleIncomingUrl = useCallback(
    (rawUrl?: string | null) => {
      if (!rawUrl) return;
      const parsed = parseLumeoDeepLink(rawUrl);
      if (!parsed) return;
      if (!settingsStorage.hasCompletedOnboarding()) {
        savePendingDeepLink(rawUrl);
        showToast('Complete quick setup to open your shared title');
        return;
      }
      setTimeout(() => {
        void dispatchParsedDeepLink(parsed);
      }, 260);
    },
    [dispatchParsedDeepLink],
  );

  useEffect(() => {
    void Linking.getInitialURL()
      .then(initialUrl => {
        if (initialUrl) handleIncomingUrl(initialUrl);
      })
      .catch(() => {});

    const sub = Linking.addEventListener('url', ({url}) => {
      handleIncomingUrl(url);
    });
    return () => sub.remove();
  }, [handleIncomingUrl]);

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
            animation: 'ios_from_right',
            animationDuration: 185,
            gestureEnabled: true,
            freezeOnBlur: true,
            contentStyle: {backgroundColor: theme.bg},
          }}>
          <RootStack.Screen name="Welcome">
            {({navigation}) => (
              <WelcomeScreen
                onComplete={openSetup => {
                  navigation.replace('Tabs');
                  const pending = consumePendingDeepLink();
                  if (pending) {
                    setTimeout(() => {
                      void dispatchParsedDeepLink(pending);
                    }, openSetup ? 900 : 320);
                  } else if (openSetup) {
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
          <RootStack.Screen name="LiveTv">
            {({navigation}) => (
              <LiveTvScreen
                onBack={() => navigation.goBack()}
                onOpenSettings={() => navigation.navigate('LiveTvSettings')}
                onWatchChannel={params => navigation.navigate('Player', params)}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="LiveTvSettings">
            {({navigation}) => (
              <SettingsScreen
                subPage="livetv"
                onNavigateSub={page => {
                  if (page === 'root') navigation.goBack();
                }}
                onBack={() => navigation.goBack()}
                onOpenProviders={() => navigation.navigate('ProviderManager')}
                onOpenDownloadSettings={() => navigation.navigate('DownloadSettings')}
                onOpenProfiles={openProfiles}
              />
            )}
          </RootStack.Screen>
          <RootStack.Screen name="ProviderManager">
            {({navigation}) => <ProviderManagerScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>
          <RootStack.Screen name="DownloadSettings">
            {({navigation}) => <DownloadSettingsScreen onBack={() => navigation.goBack()} />}
          </RootStack.Screen>
          <RootStack.Screen name="SettingsSub">
            {({route, navigation}) => (
              <SettingsScreen
                subPage={route.params.page}
                onNavigateSub={page => {
                  if (page === 'root') navigation.goBack();
                  else navigation.push('SettingsSub', {page});
                }}
                onBack={() => navigation.goBack()}
                onOpenProviders={() => navigation.navigate('ProviderManager')}
                onOpenDownloadSettings={() => navigation.navigate('DownloadSettings')}
                onOpenProfiles={openProfiles}
              />
            )}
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
      <NoAdsModal />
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
              void useBillingStore.getState().refreshEntitlements();
              if (ADS_ENABLED) {
                mobileAds()
                  .initialize()
                  .then(() => warmupAllAdFormats())
                  .catch(() => {});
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
    // Initialize DoH + WARP/ByeDPI immediately so cold-start preloads never leak via ISP DNS
    const networkReady = initializeNetworkStack();
    void import('../engine/home/homePreloadService').then(m => m.startInitialHomePreload());
    // Warm non-active modules when JS thread goes idle AFTER first home render settles
    const warmTimers = [
      setTimeout(() => {
        try {
          require('../features/search/SearchScreen');
          require('../features/library/LibraryScreen');
          require('../features/downloads/DownloadsScreen');
          require('../features/settings/SettingsScreen');
        } catch {}
      }, 900),
      setTimeout(() => {
        try {
          require('../features/details/TitleDetailScreen');
          require('../features/player/PlayerScreen');
          require('../features/livetv/LiveTvScreen');
        } catch {}
      }, 1500),
    ];
    void networkReady.finally(() => {
      extensionManager.startAutoUpdateLoop();
    });
    const unsubNet = useDownloadStore.getState().initNetworkWatcher();
    return () => {
      warmTimers.forEach(clearTimeout);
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
