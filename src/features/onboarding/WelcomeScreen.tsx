import React, {useEffect, useState} from 'react';
import {Image, Pressable, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AmberButton} from '../../design-system/components/AmberButton';
import {useLumeoTheme} from '../../design-system/ThemeProvider';
import {fetchTrendingTop10, type PublicMetaItem} from '../../engine/metadata/publicMetadata';
import {settingsStorage} from '../../engine/storage/settingsStore';

interface WelcomeScreenProps {
  onComplete: (openProviderSetup: boolean) => void;
}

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
      {/* Tilted poster collage */}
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
          <View
            key={colIdx}
            style={{
              width: 124,
              gap: 12,
              marginTop: colIdx % 2 === 1 ? 48 : -12,
            }}>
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
                    backgroundColor: theme.glassStrong,
                    borderWidth: 1,
                    borderColor: theme.border,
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
          </View>
        ))}
      </View>

      <LinearGradient
        pointerEvents="none"
        colors={['transparent', theme.bg]}
        locations={[0.32, 0.72]}
        style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0}}
      />

      {/* Bottom frosted card matching movie app.html */}
      <View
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
          alignItems: 'center',
        }}>
        <Text
          style={{
            color: theme.text,
            fontSize: 30,
            fontWeight: '800',
            letterSpacing: -0.8,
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
          label="Add Provider Source"
          height={54}
          style={{width: '100%'}}
          onPress={() => {
            settingsStorage.setCompletedOnboarding(true);
            onComplete(true);
          }}
        />

        <Pressable
          onPress={() => {
            settingsStorage.setCompletedOnboarding(true);
            onComplete(false);
          }}
          style={{
            width: '100%',
            height: 50,
            borderRadius: 25,
            marginTop: 10,
            backgroundColor: theme.glass,
            borderWidth: 1,
            borderColor: theme.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{color: theme.text, fontSize: 15, fontWeight: '700'}}>
            Browse as guest
          </Text>
        </Pressable>
      </View>
    </View>
  );
};
