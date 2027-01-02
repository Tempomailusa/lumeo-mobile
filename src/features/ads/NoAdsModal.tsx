import React from 'react';
import {Modal, Pressable, ScrollView, Text, View} from 'react-native';
import {Check, Crown, RefreshCw, Sparkles, Video, X} from 'lucide-react-native';
import {GlassSurface} from '../../design-system/components/GlassSurface';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {useBillingStore, type PlayBillingPlan} from '../../engine/billing/billingStore';
import {unlockShortAdFreePass} from './adManager';

const PLAN_DETAILS: Record<
  string,
  {title: string; subtitle: string; badge?: string; suffix: string}
> = {
  monthly: {
    title: 'Monthly No-Ads',
    subtitle: 'Cancel anytime in Google Play',
    suffix: '/month',
  },
  yearly: {
    title: 'Yearly No-Ads',
    subtitle: 'Best value — save ~41% vs monthly',
    badge: 'BEST VALUE',
    suffix: '/year',
  },
  lifetime: {
    title: 'Lifetime No-Ads',
    subtitle: 'Pay once, ad-free forever',
    badge: 'ONE-TIME',
    suffix: ' once',
  },
};

export const NoAdsModal: React.FC = () => {
  const theme = useLumeoTheme();
  const visible = useBillingStore(s => s.modalVisible);
  const plans = useBillingStore(s => s.plans);
  const purchasingPlan = useBillingStore(s => s.purchasingPlan);
  const isProAdFree = useBillingStore(s => s.isProAdFree);
  const close = useBillingStore(s => s.closeNoAdsModal);
  const purchasePlan = useBillingStore(s => s.purchasePlan);
  const refreshEntitlements = useBillingStore(s => s.refreshEntitlements);

  const handleBuy = async (plan: PlayBillingPlan) => {
    const res = await purchasePlan(plan);
    if (res.message) showToast(res.message);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}>
      <Pressable
        onPress={close}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.74)',
          justifyContent: 'center',
          padding: 18,
        }}>
        <Pressable onPress={e => e.stopPropagation()}>
          <GlassSurface
            strong
            radius={28}
            style={{
              backgroundColor: theme.sheet,
              padding: 20,
              borderWidth: 1,
              borderColor: theme.topHighlight,
              maxHeight: '88%',
            }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 12,
              }}>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: theme.accentSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Crown size={20} color={theme.amberEnd} />
                </View>
                <View>
                  <Text style={{color: theme.text, fontSize: 19, fontWeight: '800'}}>
                    Lumeo Ad-Free Pass
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12}}>
                    Pure cinema with zero banners or popups
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={close}
                hitSlop={10}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: theme.glassStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <X size={17} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{gap: 10}}>
              <GlassSurface radius={18} style={{padding: 12, gap: 6}}>
                {[
                  '100% removes Banners, Download Interstitials & App Open Ads',
                  'Unlocked across reinstalls with your Google Play account',
                  'Instant activation — no sign-up required',
                ].map(line => (
                  <View key={line} style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                    <Check size={14} color={theme.amberEnd} />
                    <Text style={{color: theme.text, fontSize: 12.5, flex: 1}}>{line}</Text>
                  </View>
                ))}
              </GlassSurface>

              {isProAdFree ? (
                <GlassSurface
                  radius={20}
                  style={{
                    padding: 16,
                    alignItems: 'center',
                    gap: 6,
                    borderColor: theme.amberEnd,
                    borderWidth: 1,
                  }}>
                  <Sparkles size={22} color={theme.amberEnd} />
                  <Text style={{color: theme.text, fontSize: 16, fontWeight: '800'}}>
                    Your Ad-Free Pass is Active
                  </Text>
                  <Text style={{color: theme.muted, fontSize: 12.5, textAlign: 'center'}}>
                    All ads are disabled on this device.
                  </Text>
                </GlassSurface>
              ) : (
                plans.map(plan => {
                  const meta = PLAN_DETAILS[plan.basePlanId] || {
                    title: plan.title,
                    subtitle: '',
                    suffix: '',
                  };
                  const highlighted = plan.basePlanId === 'yearly';
                  const busy = purchasingPlan === plan.basePlanId;
                  return (
                    <Pressable
                      key={`${plan.productId}_${plan.basePlanId}`}
                      disabled={Boolean(purchasingPlan)}
                      onPress={() => void handleBuy(plan)}>
                      <GlassSurface
                        radius={20}
                        style={{
                          padding: 14,
                          borderWidth: 1.2,
                          borderColor: highlighted ? theme.amberEnd : theme.border,
                          backgroundColor: highlighted ? theme.accentSoft : theme.glass,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}>
                        <View style={{flex: 1}}>
                          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                            <Text style={{color: theme.text, fontSize: 15.5, fontWeight: '800'}}>
                              {meta.title}
                            </Text>
                            {meta.badge ? (
                              <View
                                style={{
                                  paddingHorizontal: 7,
                                  paddingVertical: 2,
                                  borderRadius: 7,
                                  backgroundColor: theme.amberEnd,
                                }}>
                                <Text style={{color: theme.amberInk, fontSize: 9.5, fontWeight: '900'}}>
                                  {meta.badge}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={{color: theme.muted, fontSize: 12, marginTop: 2}}>
                            {meta.subtitle}
                          </Text>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 14,
                            backgroundColor: highlighted ? theme.amberEnd : theme.navActiveBg,
                          }}>
                          <Text
                            style={{
                              color: highlighted ? theme.amberInk : theme.navActiveText,
                              fontSize: 13.5,
                              fontWeight: '900',
                            }}>
                            {busy ? '...' : `${plan.formattedPrice}${meta.suffix}`}
                          </Text>
                        </View>
                      </GlassSurface>
                    </Pressable>
                  );
                })
              )}

              {/* Short 30-Min Rewarded Pass Option */}
              {!isProAdFree ? (
                <Pressable
                  onPress={async () => {
                    const earned = await unlockShortAdFreePass();
                    if (earned) {
                      showToast('30 minutes Ad-Free unlocked!');
                      close();
                    } else {
                      showToast('Rewarded ad not ready right now, try again shortly');
                    }
                  }}
                  style={{
                    marginTop: 4,
                    padding: 13,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.glassStrong,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                  }}>
                  <Video size={16} color={theme.amberEnd} />
                  <Text style={{color: theme.text, fontSize: 13.5, fontWeight: '800'}}>
                    Or Watch 1 Short Ad → 30 Min Ad-Free
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={async () => {
                  const active = await refreshEntitlements();
                  showToast(active ? 'Subscription restored!' : 'No active Play purchase found');
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingVertical: 8,
                }}>
                <RefreshCw size={13} color={theme.muted} />
                <Text style={{color: theme.muted, fontSize: 12.5, fontWeight: '700'}}>
                  Restore Google Play Purchases
                </Text>
              </Pressable>
            </ScrollView>
          </GlassSurface>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
