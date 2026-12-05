import {NativeModules, Platform} from 'react-native';
import {settingsStorage} from '../storage/settingsStore';
import {runWithNetworkLock} from './networkReady';

const {ByeDpiModule, WarpModule} = NativeModules;

export const DEFAULT_BYEDPI_ARGS = '--split 1 --disorder 1 --auto=torst';

export const BYEDPI_PRESETS = [
  {
    id: 'split_disorder',
    name: 'Split & Disorder',
    args: '--split 1 --disorder 1 --auto=torst',
    description: 'Recommended for all networks and CDNs',
  },
  {
    id: 'disorder',
    name: 'Disorder Only',
    args: '--disorder 1 --auto=torst',
    description: 'Reorders first byte to bypass SNI inspection',
  },
  {
    id: 'split',
    name: 'Split Only',
    args: '--split 1',
    description: 'Splits TLS handshake into 2 segments',
  },
  {
    id: 'fake_oob',
    name: 'Fake Packet (OOB)',
    args: '-s 1 -q 1 -Y',
    description: 'Aggressive bypass for strict firewalls',
  },
] as const;

export interface ByeDpiStatus {
  running: boolean;
  port?: number;
}

export const isByeDpiSupported = (): boolean =>
  Platform.OS === 'android' && Boolean(ByeDpiModule);

export const getByeDpiStatus = async (): Promise<ByeDpiStatus> => {
  if (!isByeDpiSupported()) return {running: false};
  return ByeDpiModule.getStatus();
};

export const restartByeDpi = (customArgs?: string): Promise<ByeDpiStatus> =>
  runWithNetworkLock(async () => {
    if (!isByeDpiSupported()) return {running: false};
    await ByeDpiModule.stopByeDpi().catch(() => {});
    const args = customArgs ?? settingsStorage.getByeDpiArgs();
    return ByeDpiModule.startByeDpi(args || DEFAULT_BYEDPI_ARGS);
  });

export const toggleByeDpi = (
  enabled: boolean,
  customArgs?: string,
): Promise<ByeDpiStatus> =>
  runWithNetworkLock(async () => {
    settingsStorage.setByeDpiEnabled(enabled);
    if (!isByeDpiSupported()) return {running: false};
    if (enabled) {
      settingsStorage.setWarpEnabled(false);
      await WarpModule?.stopWarp?.().catch(() => {});
      const args = customArgs ?? settingsStorage.getByeDpiArgs();
      try {
        return await ByeDpiModule.startByeDpi(args || DEFAULT_BYEDPI_ARGS);
      } catch (err) {
        settingsStorage.setByeDpiEnabled(false);
        throw err;
      }
    }
    return ByeDpiModule.stopByeDpi();
  });

export const syncByeDpiSettings = async (): Promise<void> => {
  if (!isByeDpiSupported()) return;
  await runWithNetworkLock(async () => {
    if (settingsStorage.isByeDpiEnabled()) {
      settingsStorage.setWarpEnabled(false);
      await WarpModule?.stopWarp?.().catch(() => {});
      await ByeDpiModule.startByeDpi(
        settingsStorage.getByeDpiArgs() || DEFAULT_BYEDPI_ARGS,
      ).catch(() => {});
    } else {
      await ByeDpiModule.stopByeDpi().catch(() => {});
    }
  });
};
