import {NativeModules, Platform} from 'react-native';
import {settingsStorage} from '../storage/settingsStore';

const {WarpModule, ByeDpiModule} = NativeModules;

export const isWarpSupported = () =>
  Platform.OS === 'android' && Boolean(WarpModule);

export const toggleWarp = async (
  enabled: boolean,
): Promise<{running: boolean; port?: number}> => {
  settingsStorage.setWarpEnabled(enabled);
  if (!isWarpSupported()) return {running: false};
  if (enabled) {
    settingsStorage.setByeDpiEnabled(false);
    await ByeDpiModule?.stopByeDpi?.().catch(() => {});
    return WarpModule.startWarp();
  }
  return WarpModule.stopWarp();
};

export const syncWarpSettings = async (): Promise<void> => {
  if (!isWarpSupported()) return;
  if (settingsStorage.isWarpEnabled()) {
    await WarpModule.startWarp().catch(() => {});
  } else {
    await WarpModule.stopWarp().catch(() => {});
  }
};
