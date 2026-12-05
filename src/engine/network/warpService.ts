import {NativeModules, Platform, ToastAndroid} from 'react-native';
import {settingsStorage} from '../storage/settingsStore';
import {runWithNetworkLock} from './networkReady';

const {WarpModule, ByeDpiModule} = NativeModules;

export interface WarpStatus {
  running: boolean;
  port?: number;
  transport?: string;
}

export const isWarpSupported = (): boolean =>
  Platform.OS === 'android' && Boolean(WarpModule);

export const getWarpStatus = async (): Promise<WarpStatus> => {
  if (!isWarpSupported()) return {running: false};
  return WarpModule.getStatus();
};

export const toggleWarp = (enabled: boolean): Promise<WarpStatus> =>
  runWithNetworkLock(async () => {
    settingsStorage.setWarpEnabled(enabled);
    if (!isWarpSupported()) return {running: false};
    if (enabled) {
      settingsStorage.setByeDpiEnabled(false);
      await ByeDpiModule?.stopByeDpi?.().catch(() => {});
      try {
        return await WarpModule.startWarp();
      } catch (err) {
        settingsStorage.setWarpEnabled(false);
        throw err;
      }
    }
    return WarpModule.stopWarp();
  });

export const syncWarpSettings = async (): Promise<void> => {
  if (!isWarpSupported()) return;
  await runWithNetworkLock(async () => {
    if (settingsStorage.isWarpEnabled()) {
      settingsStorage.setByeDpiEnabled(false);
      await ByeDpiModule?.stopByeDpi?.().catch(() => {});
      try {
        await WarpModule.startWarp();
      } catch (e) {
        console.warn('[Lumeo WARP] Startup warning:', e);
        ToastAndroid.show('Failed to start WARP.', ToastAndroid.SHORT);
      }
    } else {
      await WarpModule.stopWarp().catch(() => {});
    }
  });
};
