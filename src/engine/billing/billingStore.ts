import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';
import {create} from 'zustand';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';

export const PLAY_SUBSCRIPTION_ID = 'lumeo_noads';
export const PLAY_LIFETIME_ID = 'lumeo_noads_lifetime';

export interface PlayBillingPlan {
  productId: string;
  productType: 'subs' | 'inapp';
  basePlanId: string;
  offerToken: string;
  title: string;
  formattedPrice: string;
  billingPeriod: string;
}

const DEFAULT_FALLBACK_PLANS: PlayBillingPlan[] = [
  {
    productId: PLAY_SUBSCRIPTION_ID,
    productType: 'subs',
    basePlanId: 'monthly',
    offerToken: '',
    title: 'Lumeo No-Ads Monthly',
    formattedPrice: '₹99',
    billingPeriod: 'P1M',
  },
  {
    productId: PLAY_SUBSCRIPTION_ID,
    productType: 'subs',
    basePlanId: 'yearly',
    offerToken: '',
    title: 'Lumeo No-Ads Yearly',
    formattedPrice: '₹699',
    billingPeriod: 'P1Y',
  },
  {
    productId: PLAY_LIFETIME_ID,
    productType: 'inapp',
    basePlanId: 'lifetime',
    offerToken: '',
    title: 'Lumeo No-Ads Lifetime',
    formattedPrice: '₹1,499',
    billingPeriod: 'LIFETIME',
  },
];

const PRO_PURCHASED_KEY = 'lumeo.proNoAdsPurchased.v1';
const PRO_PRODUCTS_KEY = 'lumeo.proProducts.v1';
const {PlayBillingModule} = NativeModules;

interface BillingStoreState {
  isProAdFree: boolean;
  ownedProductIds: string[];
  plans: PlayBillingPlan[];
  loadingPlans: boolean;
  purchasingPlan: string | null;
  adFreeUntil: number;
  modalVisible: boolean;
  openNoAdsModal: () => void;
  closeNoAdsModal: () => void;
  loadPlansAndSyncEntitlements: () => Promise<void>;
  refreshEntitlements: () => Promise<boolean>;
  purchasePlan: (plan: PlayBillingPlan) => Promise<{ok: boolean; message?: string}>;
  grantRewardedPass: (durationMs?: number) => void;
  hasAnyAdFree: () => boolean;
}

let listenerMounted = false;

export const useBillingStore = create<BillingStoreState>((set, get) => {
  if (!listenerMounted && Platform.OS === 'android') {
    listenerMounted = true;
    DeviceEventEmitter.addListener(
      'LumeoBillingUpdated',
      (payload?: {adFree?: boolean; productIds?: string[]}) => {
        const active = Boolean(payload?.adFree);
        const productIds = Array.isArray(payload?.productIds) ? payload.productIds : [];
        appStorage.setBool(PRO_PURCHASED_KEY, active);
        appStorage.setJson(PRO_PRODUCTS_KEY, productIds);
        set({isProAdFree: active, ownedProductIds: productIds});
      },
    );
  }

  return {
    isProAdFree: appStorage.getBool(PRO_PURCHASED_KEY, false),
    ownedProductIds: appStorage.getJson<string[]>(PRO_PRODUCTS_KEY) || [],
    plans: DEFAULT_FALLBACK_PLANS,
    loadingPlans: false,
    purchasingPlan: null,
    adFreeUntil: settingsStorage.getAdFreeUntil(),
    modalVisible: false,

    openNoAdsModal: () => {
      set({modalVisible: true});
      void get().loadPlansAndSyncEntitlements();
    },

    closeNoAdsModal: () => set({modalVisible: false}),

    hasAnyAdFree: () => get().isProAdFree || Date.now() < get().adFreeUntil,

    grantRewardedPass: (durationMs = 24 * 60 * 60 * 1000) => {
      const nextUntil = Date.now() + durationMs;
      settingsStorage.setAdFreeUntil(nextUntil);
      set({adFreeUntil: nextUntil});
    },

    refreshEntitlements: async () => {
      if (Platform.OS !== 'android' || !PlayBillingModule?.queryActiveEntitlements) {
        return get().isProAdFree;
      }
      try {
        const res = await PlayBillingModule.queryActiveEntitlements();
        const active = Boolean(res?.adFree);
        const productIds = Array.isArray(res?.productIds) ? res.productIds : [];
        appStorage.setBool(PRO_PURCHASED_KEY, active);
        appStorage.setJson(PRO_PRODUCTS_KEY, productIds);
        set({isProAdFree: active, ownedProductIds: productIds});
        return active;
      } catch {
        return get().isProAdFree;
      }
    },

    loadPlansAndSyncEntitlements: async () => {
      if (Platform.OS !== 'android' || !PlayBillingModule) return;
      set({loadingPlans: true});
      try {
        const [offerings] = await Promise.all([
          PlayBillingModule.fetchOfferings?.().catch(() => null),
          get().refreshEntitlements(),
        ]);
        const livePlans = Array.isArray(offerings?.plans)
          ? (offerings.plans as PlayBillingPlan[])
          : [];
        if (livePlans.length > 0) {
          // Merge live localized Play prices over defaults while preserving clear plan order
          const merged = DEFAULT_FALLBACK_PLANS.map(def => {
            const match = livePlans.find(
              lp =>
                lp.productId === def.productId &&
                (def.productType === 'inapp' || lp.basePlanId === def.basePlanId),
            );
            return match ? {...def, ...match} : def;
          });
          set({plans: merged});
        }
      } finally {
        set({loadingPlans: false});
      }
    },

    purchasePlan: async plan => {
      if (Platform.OS !== 'android' || !PlayBillingModule?.purchasePlan) {
        return {ok: false, message: 'Google Play Billing is only available in Android Play Store builds.'};
      }
      set({purchasingPlan: plan.basePlanId});
      try {
        // Ensure product details are loaded in native client before launching billing flow
        if (!plan.offerToken && plan.productType === 'subs') {
          await get().loadPlansAndSyncEntitlements();
          const refreshed = get().plans.find(
            p => p.productId === plan.productId && p.basePlanId === plan.basePlanId,
          );
          if (refreshed) plan = refreshed;
        }
        const res = await PlayBillingModule.purchasePlan(
          plan.productId,
          plan.productType,
          plan.basePlanId,
          plan.offerToken,
        );
        if (res?.purchased) {
          const ids = Array.isArray(res.productIds) ? res.productIds : [plan.productId];
          appStorage.setBool(PRO_PURCHASED_KEY, true);
          appStorage.setJson(PRO_PRODUCTS_KEY, ids);
          set({isProAdFree: true, ownedProductIds: ids, modalVisible: false});
          return {ok: true, message: 'Lumeo Ad-Free activated'};
        }
        if (res?.pending) {
          return {ok: false, message: 'Purchase pending confirmation from Google Play'};
        }
        return {ok: false, message: 'Purchase did not complete'};
      } catch (e: any) {
        if (e?.code === 'USER_CANCELED') {
          return {ok: false, message: 'Purchase cancelled'};
        }
        return {ok: false, message: e?.message || 'Google Play purchase failed'};
      } finally {
        set({purchasingPlan: null});
      }
    },
  };
});
