import {NativeModules, Platform} from 'react-native';
import {settingsStorage} from '../storage/settingsStore';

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

export const isByeDpiSupported = () =>
  Platform.OS === 'android' && Boolean(ByeDpiModule);

export const toggleByeDpi = async (
  enabled: boolean,
  customArgs?: string,
): Promise<{running: boolean; port?: number}> => {
  settingsStorage.setByeDpiEnabled(enabled);
  if (!isByeDpiSupported()) return {running: false};
  if (enabled) {
    settingsStorage.setWarpEnabled(false);
    await WarpModule?.stopWarp?.().catch(() => {});
    const args = customArgs ?? settingsStorage.getByeDpiArgs();
    return ByeDpiModule.startByeDpi(args || DEFAULT_BYEDPI_ARGS);
  }
  return ByeDpiModule.stopByeDpi();
};

export const syncByeDpiSettings = async (): Promise<void> => {
  if (!isByeDpiSupported()) return;
  if (settingsStorage.isByeDpiEnabled()) {
    await ByeDpiModule.startByeDpi(
      settingsStorage.getByeDpiArgs() || DEFAULT_BYEDPI_ARGS,
    ).catch(() => {});
  } else {
    await ByeDpiModule.stopByeDpi().catch(() => {});
  }
};
