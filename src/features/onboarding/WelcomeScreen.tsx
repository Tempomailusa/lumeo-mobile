import React, {useEffect, useState} from 'react';
import {Image, Text, View} from 'react-native';
import Animated, {
  Easing,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AmberButton} from '../../design-system/components/AmberButton';
import {AnimatedPressable} from '../../design-system/components/AnimatedPressable';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {fetchTrendingTop10} from '../../engine/metadata/publicMetadata';
import {settingsStorage} from '../../engine/storage/settingsStore';

interface WelcomeScreenProps {
  onComplete: (openProviderSetup: boolean) => void;
}

const DriftingColumn: React.FC<{
  posters: string[];
  colIdx: number;
  borderColor: string;
  glassStrong: string;
}> = ({posters, colIdx, borderColor, glassStrong}) => {
  const drift = useSharedValue(colIdx % 2 === 0 ? -18 : 18);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(colIdx % 2 === 0 ? 18 : -18, {
        duration: 11000 + colIdx * 1200,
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
          width: 124,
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
                style={{width: '100%', height: '100%'}}
              />
            ) : null}
          </View>
        );
      })}
    </Animated.View>
  );
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({onComplete}) => {
  const theme = useLumeoTheme();
  const insets = useSafeAreaInsets();
  const [posters, setPosters] = useState<string[]>([]);

  useEffect(() => {
    fetchTrendingTop10('movie')
      .then(items => setPosters(items.map(i => i.poster).filter(Boolean) as string[]))
      .catch(() => {});
  }, []);

  const cols = [0, 1, 2, 3];

  return (
    <View style={{flex: 1, backgroundColor: theme.bg, overflow: 'hidden'}}>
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
          opacity: 0.72,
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
        locations={[0.3, 0.72]}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />

      {/* Animated bottom frosted sheet matching movie app.html */}
      <Animated.View
        entering={FadeInUp.duration(480).springify().damping(22)}
        style={{
          position: 'absolute',
          left: 14,
          right: 14,
          bottom: Math.max(16, insets.bottom + 10),
          paddingHorizontal: 22,
          paddingTop: 30,
          paddingBottom: 22,
          borderRadius: 36,
          backgroundColor: theme.sheet,
          borderWidth: 1,
          borderColor: theme.border,
          borderTopColor: theme.topHighlight,
          alignItems: 'center',
        }}>
        <Text
          style={{
            color: theme.text,
            fontSize: 30,
            fontWeight: '800',
            letterSpacing: -0.9,
            lineHeight: 33,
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
            paddingHorizontal: 6,
          }}>
          Add your provider sources, stream in crisp quality, cast to TV, or download to watch offline.
        </Text>

        <AmberButton
          label="Add Provider"
          height={52}
          style={{width: '100%'}}
          onPress={() => {
            settingsStorage.setCompletedOnboarding(true);
            onComplete(true);
          }}
        />

        <AnimatedPressable
          scaleTo={0.97}
          onPress={() => {
            settingsStorage.setCompletedOnboarding(true);
            onComplete(false);
          }}
          style={{
            width: '100%',
            height: 48,
            borderRadius: 24,
            marginTop: 10,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{color: theme.text, fontSize: 14.5, fontWeight: '700'}}>
            Skip for now
          </Text>
        </AnimatedPressable>
      </Animated.View>
    </View>
  );
};
