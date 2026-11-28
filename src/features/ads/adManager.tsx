import React from 'react';
import {View} from 'react-native';
import {
  BannerAd,
  BannerAdSize,
  InterstitialAd,
  RewardedAd,
  AdEventType,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import {settingsStorage} from '../../engine/storage/settingsStore';

/** Global kill-switch: ads remain off (including test ads) until EXPO_PUBLIC_ADS_ENABLED=true */
export const ADS_ENABLED = process.env.EXPO_PUBLIC_ADS_ENABLED === 'true';

const INTERSTITIAL_COOLDOWN_MS = 12 * 60 * 1000;
let lastInterstitialShownAt = 0;

export const AD_UNITS = {
  banner: __DEV__
    ? TestIds.BANNER
    : process.env.EXPO_PUBLIC_ADMOB_BANNER_ID || TestIds.BANNER,
  interstitial: __DEV__
    ? TestIds.INTERSTITIAL
    : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID || TestIds.INTERSTITIAL,
  rewarded: __DEV__
    ? TestIds.REWARDED
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID || TestIds.REWARDED,
};

export const isAdFreeActive = (): boolean =>
  !ADS_ENABLED || Date.now() < settingsStorage.getAdFreeUntil();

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
          settingsStorage.setAdFreeUntil(Date.now() + 24 * 60 * 60 * 1000);
        },
      );
      const u3 = rewarded.addAdEventListener(AdEventType.CLOSED, () => {
        u1();
        u2();
        u3();
        resolve(earned);
      });
      rewarded.load();
    } catch {
      resolve(false);
    }
  });
};

export const NonIntrusiveBanner: React.FC = () => {
  if (!ADS_ENABLED || isAdFreeActive()) return null;
  return (
    <View style={{alignItems: 'center', marginVertical: 10}}>
      <BannerAd
        unitId={AD_UNITS.banner}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
      />
    </View>
  );
};
