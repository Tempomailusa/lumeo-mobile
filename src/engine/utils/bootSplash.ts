import {NativeModules, Platform} from 'react-native';
import BootSplash from 'react-native-bootsplash';

interface AnimatedSplashNativeModule {
  installed?: boolean;
  hide?: (fade: boolean) => Promise<boolean>;
}

export function hasNativeAnimatedSplash(): boolean {
  if (Platform.OS !== 'android') return false;
  const mod = (NativeModules as {AnimatedSplash?: AnimatedSplashNativeModule})?.AnimatedSplash;
  return Boolean(mod?.installed);
}

export async function hideBootSplash(options?: {fade?: boolean}): Promise<void> {
  const fade = Boolean(options?.fade);
  const animatedSplash =
    Platform.OS === 'android'
      ? (NativeModules as {AnimatedSplash?: AnimatedSplashNativeModule})?.AnimatedSplash
      : undefined;

  await Promise.all([
    BootSplash.hide({fade}).catch(() => {}),
    animatedSplash?.hide ? animatedSplash.hide(fade).catch(() => false) : Promise.resolve(false),
  ]);
}
