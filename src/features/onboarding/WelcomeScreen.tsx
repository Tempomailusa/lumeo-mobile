import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInRight,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ArrowLeft, ArrowRight, Layers, PlayCircle, Sparkles} from 'lucide-react-native';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {HowItWorksGuideCard} from '../../design-system/components/HowItWorksGuideCard';
import {showToast} from '../../design-system/components/ToastHost';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {fetchTrendingTop10} from '../../engine/metadata/publicMetadata';
import {extensionManager} from '../../engine/providers/extensionManager';
import {settingsStorage} from '../../engine/storage/settingsStore';

interface WelcomeScreenProps {
  onComplete: (openProviderSetup: boolean) => void;
}

const DriftingColumn: React.FC<{
  posters: string[];
  colIdx: number;
  borderColor: string;
  glassStrong: string;
}> = React.memo(({posters, colIdx, borderColor, glassStrong}) => {
  const drift = useSharedValue(colIdx % 2 === 0 ? -16 : 16);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(colIdx % 2 === 0 ? 16 : -16, {
        duration: 12000 + colIdx * 1400,
        easing: Easing.inOut(Easing.sin),
      }),
      -1,
      true,
    );
  }, [colIdx, drift]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{translateY: drift.value}],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 122,
          gap: 12,
          marginTop: colIdx % 2 === 1 ? 42 : -10,
        },
        animStyle,
      ]}>
      {[0, 1, 2].map(rowIdx => {
        const uri = posters[(colIdx * 3 + rowIdx) % Math.max(1, posters.length)];
        return (
          <View
            key={rowIdx}
            style={{
              width: '100%',
              aspectRatio: 2 / 3,
              borderRadius: 20,
              overflow: 'hidden',
              backgroundColor: glassStrong,
              borderWidth: 1,
              borderColor,
            }}>
            {uri ? (
              <Image
                source={{uri}}
                resizeMode="cover"
                resizeMethod="resize"
                fadeDuration={0}
                style={{width: '100%', height: '100%'}}
              />
            ) : null}
          </View>
        );
      })}
    </Animated.View>
  );
});

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({onComplete}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const [posters, setPosters] = useState<string[]>([]);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sourceInput, setSourceInput] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    fetchTrendingTop10('movie')
      .then(items => setPosters(items.map(i => i.poster).filter(Boolean) as string[]))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 3 && !syncing) {
        setStep(2);
        return true;
      }
      if (step === 2 && !syncing) {
        setStep(1);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step, syncing]);

  const handleFinishWithSource = async () => {
    const clean = sourceInput.trim();
    if (!clean) return;
    setSyncing(true);
    try {
      const {source, providers} = await extensionManager.addAndSyncSource(clean);
      const activeCount = providers.filter(p => !p.disabled).length;
      showToast(`Connected ${source.author} (${activeCount} active providers)`);
      settingsStorage.setCompletedOnboarding(true);
      onComplete(true);
    } catch (e: any) {
      showToast(e?.message || 'Could not load provider source');
    } finally {
      setSyncing(false);
    }
  };

  const cols = [0, 1, 2, 3];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{flex: 1, backgroundColor: theme.bg, overflow: 'hidden'}}>
      {/* Tilted drifting poster collage matching movie app.html */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: -50,
          top: -60,
          width: 560,
          flexDirection: 'row',
          gap: 12,
          transform: [{rotate: '-13deg'}],
          opacity: step === 1 ? 0.72 : 0.34,
        }}>
        {cols.map(colIdx => (
          <DriftingColumn
            key={colIdx}
            posters={posters}
            colIdx={colIdx}
            borderColor={theme.border}
            glassStrong={theme.glassStrong}
          />
        ))}
      </View>

      <LinearGradient
        pointerEvents="none"
        colors={['transparent', theme.bg]}
        locations={[0.25, 0.74]}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />

      {/* Top Step Bar */}
      <View
        style={{
          paddingTop: insets.top + 14,
          paddingHorizontal: 20,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 10,
        }}>
        {step > 1 ? (
          <AnimatedPressable
            scaleTo={0.92}
            onPress={() => setStep(step === 3 ? 2 : 1)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: theme.sheet,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ArrowLeft size={18} color={theme.text} />
          </AnimatedPressable>
        ) : (
          <View style={{width: 40}} />
        )}

        {/* 3-Step Progress Pills */}
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
          {[1, 2, 3].map(n => (
            <View
              key={n}
              style={{
                width: step === n ? 28 : 8,
                height: 6,
                borderRadius: 3,
                backgroundColor: step === n ? theme.text : theme.border,
              }}
            />
          ))}
        </View>

        <Pressable
          hitSlop={10}
          onPress={() => {
            if (step === 2) {
              setStep(3);
              return;
            }
            settingsStorage.setCompletedOnboarding(true);
            onComplete(false);
          }}>
          <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '700'}}>
            Skip
          </Text>
        </Pressable>
      </View>

      {/* Step Content (Non-absolute ScrollView inside KeyboardAvoidingView so Step 2 stays visible above Android keyboard) */}
      <ScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={{flex: 1}}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'flex-end',
          paddingHorizontal: 14,
          paddingTop: 16,
          paddingBottom: Math.max(16, insets.bottom + 12),
        }}>
        <Animated.View
          entering={FadeInUp.duration(360)}
          style={{
            paddingHorizontal: 22,
            paddingTop: 26,
            paddingBottom: 22,
            borderRadius: 34,
            backgroundColor: theme.sheet,
            borderWidth: 1,
            borderColor: theme.border,
            borderTopColor: theme.topHighlight,
          }}>
        {step === 1 ? (
          <Animated.View entering={FadeIn.duration(220)} style={{alignItems: 'center'}}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                marginBottom: 14,
              }}>
              <Sparkles size={13} color={theme.text} />
              <Text style={{color: theme.muted, fontSize: 12, fontWeight: '700'}}>
                STEP 1 OF 3 · WELCOME TO LUMEO
              </Text>
            </View>

            <Text
              style={{
                color: theme.text,
                fontSize: 30,
                fontWeight: '800',
                letterSpacing: -0.9,
                lineHeight: 34,
                textAlign: 'center',
              }}>
              Every source.{'\n'}One place to watch.
            </Text>
            <Text
              style={{
                color: theme.muted,
                fontSize: 14.5,
                lineHeight: 21,
                textAlign: 'center',
                marginTop: 12,
                marginBottom: 24,
                paddingHorizontal: 4,
              }}>
              Add community provider extensions, stream directly in landscape HD, save shows offline, or cast straight to TV.
            </Text>

            <AmberButton
              label="Continue"
              height={52}
              style={{width: '100%'}}
              icon={<ArrowRight size={18} color={theme.amberInk} />}
              onPress={() => setStep(2)}
            />
          </Animated.View>
        ) : step === 2 ? (
          <Animated.View entering={FadeInRight.duration(240)} style={{gap: 12}}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
              }}>
              <PlayCircle size={13} color={theme.amberEnd} />
              <Text style={{color: theme.muted, fontSize: 12, fontWeight: '700'}}>
                STEP 2 OF 3 · HOW LUMEO WORKS
              </Text>
            </View>

            <Text
              style={{
                color: theme.text,
                fontSize: 22,
                fontWeight: '800',
                letterSpacing: -0.6,
                textAlign: 'center',
              }}>
              Quick Walkthrough Guide
            </Text>

            <HowItWorksGuideCard />

            <AmberButton
              label="Continue to Add Source"
              height={50}
              style={{width: '100%', marginTop: 2}}
              icon={<ArrowRight size={17} color={theme.amberInk} />}
              onPress={() => setStep(3)}
            />

            <AnimatedPressable
              scaleTo={0.97}
              onPress={() => setStep(3)}
              style={{
                width: '100%',
                height: 44,
                borderRadius: 22,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{color: theme.muted, fontSize: 13.5, fontWeight: '700'}}>
                Skip Guide · Go to Provider Setup
              </Text>
            </AnimatedPressable>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInRight.duration(240)}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 14,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                marginBottom: 14,
              }}>
              <Layers size={13} color={theme.text} />
              <Text style={{color: theme.muted, fontSize: 12, fontWeight: '700'}}>
                STEP 3 OF 3 · CONNECT SOURCE
              </Text>
            </View>

            <Text
              style={{
                color: theme.text,
                fontSize: 26,
                fontWeight: '800',
                letterSpacing: -0.7,
                lineHeight: 30,
                textAlign: 'center',
              }}>
              Add your first source
            </Text>
            <Text
              style={{
                color: theme.muted,
                fontSize: 14,
                lineHeight: 20,
                textAlign: 'center',
                marginTop: 8,
                marginBottom: 18,
              }}>
              Enter a source name like "lumeo" to fetch active providers, then install whichever libraries you watch.
            </Text>

            <TextInput
              value={sourceInput}
              onChangeText={setSourceInput}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => void handleFinishWithSource()}
              placeholder="Enter name (e.g. lumeo)"
              placeholderTextColor={theme.muted}
              style={{
                height: 50,
                borderRadius: 18,
                paddingHorizontal: 16,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                color: theme.text,
                fontSize: 16,
                fontWeight: '600',
                marginBottom: 12,
              }}
            />

            <AmberButton
              label={syncing ? 'Connecting...' : 'Add Provider'}
              height={52}
              style={{width: '100%'}}
              disabled={syncing || !sourceInput.trim()}
              icon={syncing ? <ActivityIndicator size="small" color={theme.amberInk} /> : undefined}
              onPress={() => void handleFinishWithSource()}
            />

            <AnimatedPressable
              scaleTo={0.97}
              onPress={() => {
                settingsStorage.setCompletedOnboarding(true);
                onComplete(false);
              }}
              style={{
                width: '100%',
                height: 46,
                borderRadius: 23,
                marginTop: 10,
                backgroundColor: theme.glass,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text style={{color: theme.text, fontSize: 14, fontWeight: '700'}}>
                Explore app first
              </Text>
            </AnimatedPressable>
          </Animated.View>
        )}
      </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
