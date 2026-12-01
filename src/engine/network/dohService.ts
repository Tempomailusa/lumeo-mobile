import {NativeModules, Platform} from 'react-native';
import {settingsStorage, type DohPreset} from '../storage/settingsStore';

const {DohModule} = NativeModules;

export const DOH_PRESETS: Record<
  DohPreset,
  {label: string; url: string; ips: string[]}
> = {
  off: {label: 'System DNS (Off)', url: '', ips: []},
  cloudflare: {
    label: 'Cloudflare (1.1.1.1)',
    url: 'https://cloudflare-dns.com/dns-query',
    ips: ['1.1.1.1', '1.0.0.1'],
  },
  google: {
    label: 'Google (8.8.8.8)',
    url: 'https://dns.google/dns-query',
    ips: ['8.8.8.8', '8.8.4.4'],
  },
  quad9: {
    label: 'Quad9 (9.9.9.9)',
    url: 'https://dns.quad9.net/dns-query',
    ips: ['9.9.9.9', '149.112.112.112'],
  },
  adguard: {
    label: 'AdGuard DNS',
    url: 'https://dns.adguard-dns.com/dns-query',
    ips: ['94.140.14.14', '94.140.15.15'],
  },
};

export const syncDohSettings = async (): Promise<void> => {
  if (Platform.OS !== 'android' || !DohModule) return;
  const preset = settingsStorage.getDohPreset();
  const cfg = DOH_PRESETS[preset];
  try {
    if (preset === 'off' || !cfg?.url) {
      await DohModule.setEnabled?.(false);
    } else {
      await DohModule.setEnabled?.(true);
      await DohModule.setProvider?.(preset);
    }
  } catch (e) {
    console.warn('[Lumeo DoH] Sync warning:', e);
  }
};

export const setDohPreset = async (preset: DohPreset): Promise<void> => {
  settingsStorage.setDohPreset(preset);
  await syncDohSettings();
};
