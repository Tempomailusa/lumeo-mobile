import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {
  AdEventType,
  AppOpenAd,
  BannerAd,
  BannerAdSize,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {Crown} from 'lucide-react-native';
import {IS_PLAY_STORE_BUILD} from '../../config/appInfo';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useBillingStore} from '../../engine/billing/billingStore';
import {isTV} from '../../engine/utils/isTv';

/** Active in Play Store production builds or when EXPO_PUBLIC_ADS_ENABLED=true; always disabled on TV or when explicitly false */
export const ADS_ENABLED =
  !isTV &&
  process.env.EXPO_PUBLIC_ADS_ENABLED !== 'false' &&
  (process.env.EXPO_PUBLIC_ADS_ENABLED === 'true' || IS_PLAY_STORE_BUILD);

const INTERSTITIAL_COOLDOWN_MS = 12 * 60 * 1000;
const APP_OPEN_COOLDOWN_MS = 4 * 60 * 60 * 1000;

let lastInterstitialShownAt = 0;
let lastAppOpenShownAt = 0;
let preloadedAppOpen: AppOpenAd | null = null;
let appOpenReady = false;

export const AD_UNITS = {
  banner: __DEV__
    ? TestIds.BANNER
    : process.env.EXPO_PUBLIC_ADMOB_BANNER_ID || 'ca-app-pub-8041889196861713/6422171484',
  interstitial: __DEV__
    ? TestIds.INTERSTITIAL
    : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID || 'ca-app-pub-8041889196861713/6968966390',
  rewarded: __DEV__
    ? TestIds.REWARDED
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID || 'ca-app-pub-8041889196861713/1555811433',
  appOpen: __DEV__
    ? TestIds.APP_OPEN
    : process.env.EXPO_PUBLIC_ADMOB_APP_OPEN_ID || 'ca-app-pub-8041889196861713/9020414667',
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
      setTimeout(preloadAppOpenAd, 2000);
    });
    ad.addAdEventListener(AdEventType.ERROR, () => {
      appOpenReady = false;
      preloadedAppOpen = null;
    });
    preloadedAppOpen = ad;
    ad.load();
  } catch {}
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

/** Never triggers during playback. Frequency-capped to max 1 per 12 minutes on download start. */
export const maybeShowDownloadInterstitial = (): void => {
  if (!ADS_ENABLED || isAdFreeActive()) return;
  if (Date.now() - lastInterstitialShownAt < INTERSTITIAL_COOLDOWN_MS) return;
  try {
    const ad = InterstitialAd.createForAdRequest(AD_UNITS.interstitial);
    const unsub = ad.addAdEventListener(AdEventType.LOADED, () => {
      lastInterstitialShownAt = Date.now();
      ad.show().catch(() => {});
      unsub();
    });
    ad.load();
  } catch {}
};

/** Optional 24-hour Ad-Free Pass unlocked by watching 1 rewarded ad */
export const unlock24HourAdFreePass = (): Promise<boolean> => {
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
          useBillingStore.getState().grantRewardedPass(24 * 60 * 60 * 1000);
        },
      );
      const u3 = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
        u1();
        u2();
        u3();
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

export const NonIntrusiveBanner: React.FC = () => {
  const theme = useLumeoTheme();
  const adFree = useIsAdFree();
  const openNoAdsModal = useBillingStore(s => s.openNoAdsModal);
  const [adFailed, setAdFailed] = React.useState(false);

  if (!ADS_ENABLED || adFree || adFailed) return null;

  return (
    <View style={{alignItems: 'center', marginVertical: 12, gap: 5}}>
      <BannerAd
        unitId={AD_UNITS.banner}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => setAdFailed(true)}
      />
      <Pressable
        onPress={openNoAdsModal}
        hitSlop={6}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 10,
          paddingVertical: 3,
          borderRadius: 999,
          backgroundColor: theme.glass,
          borderWidth: 1,
          borderColor: theme.border,
        }}>
        <Crown size={11} color={theme.amberEnd} />
        <Text style={{color: theme.muted, fontSize: 11, fontWeight: '700'}}>
          Remove Ads
        </Text>
      </Pressable>
    </View>
  );
};
