import React, {useEffect, useRef, useState} from 'react';
import {
  Image,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {
  AdEventType,
  AppOpenAd,
  BannerAd,
  BannerAdSize,
  InterstitialAd,
  NativeAd,
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {Crown, ExternalLink, Sparkles} from 'lucide-react-native';
import {IS_PLAY_STORE_BUILD} from '../../config/appInfo';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useBillingStore} from '../../engine/billing/billingStore';
import {isTV} from '../../engine/utils/isTv';

/**
 * Active on mobile builds (Play Store & GitHub APK) unless explicitly disabled.
 * Always disabled on Android TV.
 */
export const ADS_ENABLED =
  !isTV &&
  process.env.EXPO_PUBLIC_ADS_ENABLED !== 'false';

const APP_SESSION_STARTED_AT = Date.now();
const SESSION_INTERSTITIAL_WARMUP_MS = 35 * 1000;
const INTERSTITIAL_COOLDOWN_MS = 4 * 60 * 1000;
const APP_OPEN_COOLDOWN_MS = 20 * 60 * 1000;
export const REWARDED_AD_FREE_DURATION_MS = 30 * 60 * 1000;

let lastInterstitialShownAt = 0;
let lastAppOpenShownAt = 0;
let transitionActionCount = 0;

let preloadedAppOpen: AppOpenAd | null = null;
let appOpenReady = false;

let preloadedInterstitial: InterstitialAd | null = null;
let interstitialReady = false;
let interstitialErrorStreak = 0;

// Shared lightweight pool of preloaded AdMob Native Ads so scrolling stays 60fps
const MAX_NATIVE_POOL = 3;
const nativePool: NativeAd[] = [];
const nativePoolWaiters: Array<(ad: NativeAd | null) => void> = [];
let nativeLoading = false;
let nativeFailStreak = 0;

export const AD_UNITS = {
  banner: __DEV__
    ? TestIds.BANNER
    : process.env.EXPO_PUBLIC_ADMOB_BANNER_ID ||
      'ca-app-pub-8041889196861713/6422171484',
  interstitial: __DEV__
    ? TestIds.INTERSTITIAL
    : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID ||
      'ca-app-pub-8041889196861713/6968966390',
  rewarded: __DEV__
    ? TestIds.REWARDED
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID ||
      'ca-app-pub-8041889196861713/1555811433',
  appOpen: __DEV__
    ? TestIds.APP_OPEN
    : process.env.EXPO_PUBLIC_ADMOB_APP_OPEN_ID ||
      'ca-app-pub-8041889196861713/9020414667',
  native: __DEV__
    ? TestIds.NATIVE
    : process.env.EXPO_PUBLIC_ADMOB_NATIVE_ID ||
      'ca-app-pub-8041889196861713/3563005593',
};

export const isAdFreeActive = (): boolean => {
  if (!ADS_ENABLED) return true;
  return useBillingStore.getState().hasAnyAdFree();
};

export const useIsAdFree = (): boolean => {
  const isProAdFree = useBillingStore(s => s.isProAdFree);
  const adFreeUntil = useBillingStore(s => s.adFreeUntil);
  if (!ADS_ENABLED) return true;
  return isProAdFree || Date.now() < adFreeUntil;
};

/** Background Native Ad preloader (1 request at a time, zero main-thread stutter) */
export const warmupNativeAdPool = (): void => {
  if (!ADS_ENABLED || isAdFreeActive() || nativeLoading) return;
  if (nativePool.length >= MAX_NATIVE_POOL && nativePoolWaiters.length === 0) return;
  nativeLoading = true;
  NativeAd.createForAdRequest(AD_UNITS.native, {
    startVideoMuted: true,
  })
    .then(ad => {
      nativeFailStreak = 0;
      nativeLoading = false;
      const waiter = nativePoolWaiters.shift();
      if (waiter) {
        waiter(ad);
      } else if (nativePool.length < MAX_NATIVE_POOL) {
        nativePool.push(ad);
      } else {
        ad.destroy();
      }
      if (nativePool.length < MAX_NATIVE_POOL || nativePoolWaiters.length > 0) {
        setTimeout(warmupNativeAdPool, 650);
      }
    })
    .catch(() => {
      nativeLoading = false;
      nativeFailStreak = Math.min(4, nativeFailStreak + 1);
      const waiter = nativePoolWaiters.shift();
      if (waiter) waiter(null);
      if (nativePoolWaiters.length > 0) {
        setTimeout(warmupNativeAdPool, 4000 * nativeFailStreak);
      }
    });
};

function acquireNativeAd(cb: (ad: NativeAd | null) => void): () => void {
  if (!ADS_ENABLED || isAdFreeActive()) {
    cb(null);
    return () => {};
  }
  const cached = nativePool.shift();
  if (cached) {
    cb(cached);
    setTimeout(warmupNativeAdPool, 500);
    return () => {
      try {
        cached.destroy();
      } catch {}
    };
  }

  let cancelled = false;
  let assignedAd: NativeAd | null = null;
  const wrapped = (ad: NativeAd | null) => {
    if (cancelled) {
      if (ad) {
        if (nativePool.length < MAX_NATIVE_POOL) nativePool.push(ad);
        else ad.destroy();
      }
      return;
    }
    assignedAd = ad;
    cb(ad);
  };
  nativePoolWaiters.push(wrapped);
  warmupNativeAdPool();

  return () => {
    cancelled = true;
    const idx = nativePoolWaiters.indexOf(wrapped);
    if (idx !== -1) nativePoolWaiters.splice(idx, 1);
    if (assignedAd) {
      try {
        assignedAd.destroy();
      } catch {}
    }
  };
}

/** Preloads Interstitial Ad silently in background for instant, zero-lag transitions */
export const preloadInterstitialAd = (): void => {
  if (!ADS_ENABLED || isAdFreeActive() || preloadedInterstitial) return;
  try {
    const ad = InterstitialAd.createForAdRequest(AD_UNITS.interstitial);
    ad.addAdEventListener(AdEventType.LOADED, () => {
      interstitialReady = true;
      interstitialErrorStreak = 0;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      interstitialReady = false;
      preloadedInterstitial = null;
      setTimeout(preloadInterstitialAd, 2500);
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      interstitialReady = false;
      preloadedInterstitial = null;
      interstitialErrorStreak = Math.min(4, interstitialErrorStreak + 1);
      setTimeout(preloadInterstitialAd, 6000 * interstitialErrorStreak);
    });
    preloadedInterstitial = ad;
    ad.load();
  } catch {}
};

/** Preloads App Open Ad lazily AFTER splash settles so cold start stays instant */
export const preloadAppOpenAd = (): void => {
  if (!ADS_ENABLED || isAdFreeActive() || preloadedAppOpen) return;
  try {
    const ad = AppOpenAd.createForAdRequest(AD_UNITS.appOpen);
    ad.addAdEventListener(AdEventType.LOADED, () => {
      appOpenReady = true;
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      appOpenReady = false;
      preloadedAppOpen = null;
      setTimeout(preloadAppOpenAd, 2500);
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      appOpenReady = false;
      preloadedAppOpen = null;
    });
    preloadedAppOpen = ad;
    ad.load();
  } catch {}
};

/** Call once after AdMob SDK initializes post-splash */
export const warmupAllAdFormats = (): void => {
  if (!ADS_ENABLED || isAdFreeActive()) return;
  preloadAppOpenAd();
  setTimeout(preloadInterstitialAd, 800);
  setTimeout(warmupNativeAdPool, 1400);
};

/** Shows App Open Ad strictly on background -> foreground resume (never during cold launch or inside player) */
export const maybeShowAppOpenAd = (): void => {
  if (!ADS_ENABLED || isAdFreeActive()) return;
  if (Date.now() - lastAppOpenShownAt < APP_OPEN_COOLDOWN_MS) return;
  if (preloadedAppOpen && appOpenReady) {
    try {
      lastAppOpenShownAt = Date.now();
      appOpenReady = false;
      preloadedAppOpen.show().catch(() => {});
    } catch {}
  } else {
    preloadAppOpenAd();
  }
};

/**
 * Balanced non-intrusive Interstitial Ad at natural breaks:
 * - Never triggers mid-video playback or during cold startup warmup.
 * - Frequency-capped (4 min minimum between interstitials).
 * - Only shows if already preloaded so users never wait on loading spinners.
 */
export const maybeShowActionInterstitial = (
  reason: 'download' | 'title_open' | 'play_start' | 'livetv_start',
): void => {
  if (!ADS_ENABLED || isAdFreeActive()) return;
  const now = Date.now();
  if (now - APP_SESSION_STARTED_AT < SESSION_INTERSTITIAL_WARMUP_MS) {
    preloadInterstitialAd();
    return;
  }

  transitionActionCount += 1;
  const shouldTriggerForCount =
    reason === 'download' ||
    reason === 'livetv_start' ||
    transitionActionCount % 3 === 0;

  if (!shouldTriggerForCount) {
    preloadInterstitialAd();
    return;
  }
  if (now - lastInterstitialShownAt < INTERSTITIAL_COOLDOWN_MS) {
    preloadInterstitialAd();
    return;
  }

  if (preloadedInterstitial && interstitialReady) {
    try {
      lastInterstitialShownAt = now;
      interstitialReady = false;
      preloadedInterstitial.show().catch(() => {});
      return;
    } catch {}
  }
  preloadInterstitialAd();
};

export const maybeShowDownloadInterstitial = (): void => {
  maybeShowActionInterstitial('download');
};

/** Short 30-Minute Ad-Free Pass unlocked by watching 1 rewarded video ad */
export const unlockShortAdFreePass = (): Promise<boolean> => {
  if (!ADS_ENABLED) return Promise.resolve(false);
  return new Promise(resolve => {
    try {
      const rewarded = RewardedAd.createForAdRequest(AD_UNITS.rewarded);
      let earned = false;
      const u1 = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
        rewarded.show().catch(() => resolve(false));
      });
      const u2 = rewarded.addAdEventListener(
        RewardedAdEventType.EARNED_REWARD,
        () => {
          earned = true;
          useBillingStore
            .getState()
            .grantRewardedPass(REWARDED_AD_FREE_DURATION_MS);
        },
      );
      const u3 = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
        u1();
        u2();
        u3();
        u4();
        resolve(earned);
      });
      const u4 = rewarded.addAdEventListener(AdEventType.ERROR, () => {
        u1();
        u2();
        u3();
        u4();
        resolve(false);
      });
      rewarded.load();
    } catch {
      resolve(false);
    }
  });
};

export const unlock24HourAdFreePass = unlockShortAdFreePass;

const RemoveAdsPill: React.FC<{compact?: boolean}> = React.memo(({compact}) => {
  const theme = useLumeoTheme();
  const openNoAdsModal = useBillingStore(s => s.openNoAdsModal);
  if (!IS_PLAY_STORE_BUILD && !ADS_ENABLED) return null;
  return (
    <Pressable
      onPress={openNoAdsModal}
      hitSlop={6}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: compact ? 8 : 11,
        paddingVertical: compact ? 3 : 4,
        borderRadius: 999,
        backgroundColor: theme.glassStrong,
        borderWidth: 1,
        borderColor: theme.border,
      }}>
      <Crown size={11} color={theme.amberEnd} />
      <Text
        numberOfLines={1}
        style={{
          color: theme.muted,
          fontSize: compact ? 10 : 11,
          fontWeight: '700',
        }}>
        Remove Ads
      </Text>
    </Pressable>
  );
});

/**
 * Portrait Native Ad Card styled identically to PosterCard (`width=116, aspectRatio 2:3`)
 * so horizontal rails can insert an Ad card after every 3-4 titles with zero layout shift.
 */
export const NativePosterAdCard: React.FC<{width?: number}> = React.memo(
  ({width = 116}) => {
    const theme = useLumeoTheme();
    const adFree = useIsAdFree();
    const openNoAdsModal = useBillingStore(s => s.openNoAdsModal);
    const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);

    useEffect(() => {
      if (!ADS_ENABLED || adFree) return;
      return acquireNativeAd(ad => setNativeAd(ad));
    }, [adFree]);

    if (!ADS_ENABLED || adFree) return null;

    const cardHeight = Math.round(width * 1.5);

    if (!nativeAd) {
      // Clean Liquid Glass Upgrade fallback card inside rail (keeps rail geometry 100% consistent)
      return (
        <Pressable
          onPress={openNoAdsModal}
          style={{
            width,
            minWidth: width,
            maxWidth: width,
            flexShrink: 0,
          }}>
          <View
            style={{
              width,
              height: cardHeight,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: theme.border,
              borderTopColor: theme.topHighlight,
              backgroundColor: theme.glassStrong,
              padding: 10,
              justifyContent: 'space-between',
            }}>
            <View
              style={{
                alignSelf: 'flex-start',
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 6,
                backgroundColor: theme.accentSoft,
              }}>
              <Text
                style={{
                  color: theme.amberEnd,
                  fontSize: 9.5,
                  fontWeight: '900',
                }}>
                AD-FREE
              </Text>
            </View>
            <View style={{alignItems: 'center', gap: 6}}>
              <Crown size={26} color={theme.amberEnd} />
              <Text
                numberOfLines={2}
                style={{
                  color: theme.text,
                  fontSize: 12.5,
                  fontWeight: '800',
                  textAlign: 'center',
                }}>
                Watch Ad-Free
              </Text>
            </View>
            <View
              style={{
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: theme.amberEnd,
                alignItems: 'center',
              }}>
              <Text
                style={{
                  color: theme.amberInk,
                  fontSize: 10.5,
                  fontWeight: '900',
                }}>
                No-Ads Pass
              </Text>
            </View>
          </View>
          <Text
            numberOfLines={1}
            style={{
              color: theme.text,
              fontSize: 13.5,
              fontWeight: '700',
              marginTop: 8,
              width,
            }}>
            Lumeo Pass
          </Text>
          <Text
            numberOfLines={1}
            style={{color: theme.muted, fontSize: 12, marginTop: 1, width}}>
            Remove Ads
          </Text>
        </Pressable>
      );
    }

    return (
      <View
        style={{
          width,
          minWidth: width,
          maxWidth: width,
          flexShrink: 0,
        }}>
        <NativeAdView
          nativeAd={nativeAd}
          style={{
            width,
            height: cardHeight,
            borderRadius: 18,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
            backgroundColor: theme.glassStrong,
            padding: 8,
            justifyContent: 'space-between',
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <View
              style={{
                paddingHorizontal: 5,
                paddingVertical: 2,
                borderRadius: 5,
                backgroundColor: theme.amberEnd,
              }}>
              <Text
                style={{
                  color: theme.amberInk,
                  fontSize: 9,
                  fontWeight: '900',
                }}>
                AD
              </Text>
            </View>
            {nativeAd.icon?.url ? (
              <NativeAsset assetType={NativeAssetType.ICON}>
                <Image
                  source={{uri: nativeAd.icon.url}}
                  style={{width: 22, height: 22, borderRadius: 6}}
                />
              </NativeAsset>
            ) : null}
          </View>

          <View
            style={{
              width: '100%',
              height: 68,
              borderRadius: 10,
              overflow: 'hidden',
              backgroundColor: 'rgba(0,0,0,0.35)',
            }}>
            <NativeMediaView
              resizeMode="cover"
              style={{width: '100%', height: '100%'}}
            />
          </View>

          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            <Text
              numberOfLines={1}
              style={{
                width: '100%',
                textAlign: 'center',
                paddingVertical: 5,
                paddingHorizontal: 6,
                borderRadius: 10,
                overflow: 'hidden',
                backgroundColor: theme.amberEnd,
                color: theme.amberInk,
                fontSize: 10.5,
                fontWeight: '900',
              }}>
              {nativeAd.callToAction || 'Open'}
            </Text>
          </NativeAsset>
        </NativeAdView>

        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              color: theme.text,
              fontSize: 13.5,
              fontWeight: '700',
              marginTop: 8,
              width,
            }}>
            {nativeAd.headline}
          </Text>
        </NativeAsset>
        <Pressable onPress={openNoAdsModal} hitSlop={4}>
          <Text
            numberOfLines={1}
            style={{color: theme.muted, fontSize: 11.5, marginTop: 1, width}}>
            Sponsored · Remove Ads
          </Text>
        </Pressable>
      </View>
    );
  },
);

/**
 * Rich Section / Feed Ad Card:
 * - 'card': Native Advanced horizontal glass card OR Medium Rectangle / Inline Adaptive Banner inside Liquid Glass frame.
 * - 'banner': Compact Anchored/Inline Adaptive Banner with persistent Remove Ads pill (never vanishes completely if banner fails to fill!).
 */
export const SectionAdCard: React.FC<{
  variant?: 'card' | 'banner' | 'rect';
  slotKey?: string;
}> = React.memo(({variant = 'card'}) => {
  const theme = useLumeoTheme();
  const adFree = useIsAdFree();
  const openNoAdsModal = useBillingStore(s => s.openNoAdsModal);
  const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [bannerRetryKey, setBannerRetryKey] = useState(0);
  const retryCountRef = useRef(0);
  const [containerWidth, setContainerWidth] = useState(320);

  useEffect(() => {
    if (!ADS_ENABLED || adFree || variant !== 'card') return;
    return acquireNativeAd(ad => setNativeAd(ad));
  }, [adFree, variant]);

  useEffect(() => {
    if (!bannerFailed || retryCountRef.current >= 2) return;
    const t = setTimeout(() => {
      retryCountRef.current += 1;
      setBannerFailed(false);
      setBannerRetryKey(k => k + 1);
    }, 10_000 * (retryCountRef.current + 1));
    return () => clearTimeout(t);
  }, [bannerFailed]);

  if (!ADS_ENABLED || adFree) return null;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 200 && Math.abs(w - containerWidth) > 8) {
      setContainerWidth(w);
    }
  };

  if (variant === 'card' && nativeAd) {
    return (
      <View onLayout={onLayout} style={{marginVertical: 14, gap: 6}}>
        <NativeAdView
          nativeAd={nativeAd}
          style={{
            borderRadius: 22,
            backgroundColor: theme.glassStrong,
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
            padding: 12,
            gap: 10,
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <View
                style={{
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                  borderRadius: 6,
                  backgroundColor: theme.amberEnd,
                }}>
                <Text
                  style={{
                    color: theme.amberInk,
                    fontSize: 9.5,
                    fontWeight: '900',
                  }}>
                  AD
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={{color: theme.muted, fontSize: 11, fontWeight: '700'}}>
                {nativeAd.advertiser || 'Sponsored'}
              </Text>
            </View>
            <RemoveAdsPill compact />
          </View>

          <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
            {nativeAd.icon?.url ? (
              <NativeAsset assetType={NativeAssetType.ICON}>
                <Image
                  source={{uri: nativeAd.icon.url}}
                  style={{width: 52, height: 52, borderRadius: 14}}
                />
              </NativeAsset>
            ) : (
              <View
                style={{
                  width: 84,
                  height: 54,
                  borderRadius: 12,
                  overflow: 'hidden',
                  backgroundColor: 'rgba(0,0,0,0.35)',
                }}>
                <NativeMediaView
                  resizeMode="cover"
                  style={{width: '100%', height: '100%'}}
                />
              </View>
            )}

            <View style={{flex: 1, gap: 2}}>
              <NativeAsset assetType={NativeAssetType.HEADLINE}>
                <Text
                  numberOfLines={1}
                  style={{color: theme.text, fontSize: 15, fontWeight: '800'}}>
                  {nativeAd.headline}
                </Text>
              </NativeAsset>
              {nativeAd.body ? (
                <NativeAsset assetType={NativeAssetType.BODY}>
                  <Text
                    numberOfLines={2}
                    style={{
                      color: theme.muted,
                      fontSize: 12,
                      lineHeight: 16,
                    }}>
                    {nativeAd.body}
                  </Text>
                </NativeAsset>
              ) : null}
            </View>

            <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
              <View
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 14,
                  backgroundColor: theme.amberEnd,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.amberInk,
                    fontSize: 12,
                    fontWeight: '900',
                  }}>
                  {nativeAd.callToAction || 'Visit'}
                </Text>
                <ExternalLink size={12} color={theme.amberInk} />
              </View>
            </NativeAsset>
          </View>
        </NativeAdView>
      </View>
    );
  }

  const chosenSize =
    variant === 'rect'
      ? BannerAdSize.MEDIUM_RECTANGLE
      : variant === 'card'
        ? BannerAdSize.LARGE_BANNER
        : BannerAdSize.ANCHORED_ADAPTIVE_BANNER;

  return (
    <View
      onLayout={onLayout}
      style={{
        marginVertical: 12,
        alignItems: 'center',
      }}>
      {!bannerFailed ? (
        <View
          style={{
            width: '100%',
            borderRadius: 20,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
            paddingVertical: 8,
            paddingHorizontal: 8,
            alignItems: 'center',
            gap: 6,
          }}>
          <View
            style={{
              width: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 4,
            }}>
            <Text
              style={{
                color: theme.muted,
                fontSize: 10,
                fontWeight: '800',
                letterSpacing: 0.6,
              }}>
              SPONSORED
            </Text>
            <RemoveAdsPill compact />
          </View>
          <BannerAd
            key={`banner_${variant}_${bannerRetryKey}`}
            unitId={AD_UNITS.banner}
            size={chosenSize}
            onAdFailedToLoad={() => setBannerFailed(true)}
          />
        </View>
      ) : (
        /* Persistent Remove Ads bar so user NEVER sees the Remove Ads CTA vanish on temporary no-fill */
        <Pressable
          onPress={openNoAdsModal}
          style={{
            width: '100%',
            borderRadius: 18,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            paddingHorizontal: 14,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1}}>
            <Sparkles size={15} color={theme.amberEnd} />
            <Text
              numberOfLines={1}
              style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>
              Ad-free cinema & zero interruptions
            </Text>
          </View>
          <RemoveAdsPill compact />
        </Pressable>
      )}
    </View>
  );
});

export const NonIntrusiveBanner: React.FC = () => (
  <SectionAdCard variant="banner" />
);
