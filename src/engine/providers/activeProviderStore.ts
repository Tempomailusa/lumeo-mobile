import {create} from 'zustand';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';
import {useProfilesStore} from '../storage/profilesStore';
import {extensionStorage} from './extensionStorage';
import type {ProviderExtension} from './types';

const ACTIVE_PROVIDER_KEY = 'lumeo.activeProviderValue';
const DISABLED_PROVIDERS_KEY = 'lumeo.disabledProviders.v1';

interface ProviderStoreState {
  installed: ProviderExtension[];
  disabledValues: string[];
  activeValue: string | null;
  refresh: () => void;
  setActive: (value: string) => void;
  toggleDisabled: (value: string) => void;
  enableAll: () => void;
  getActiveProvider: () => ProviderExtension | undefined;
  getVisibleProviders: () => ProviderExtension[];
}

export const useProviderStore = create<ProviderStoreState>((set, get) => ({
  installed: extensionStorage.getInstalledProviders(),
  disabledValues: appStorage.getJson<string[]>(DISABLED_PROVIDERS_KEY) || [],
  activeValue: appStorage.getString(ACTIVE_PROVIDER_KEY) || null,

  refresh: () => {
    const installed = extensionStorage.getInstalledProviders();
    const disabled = get().disabledValues;
    const active = get().activeValue;
    const enabled = installed.filter(p => !p.disabled && !disabled.includes(p.value));
    const valid = enabled.some(p => p.value === active)
      ? active
      : enabled[0]?.value || null;
    if (valid) appStorage.setString(ACTIVE_PROVIDER_KEY, valid);
    set({installed, activeValue: valid});
  },

  setActive: value => {
    appStorage.setString(ACTIVE_PROVIDER_KEY, value);
    set({activeValue: value});
  },

  toggleDisabled: value => {
    const prev = get().disabledValues;
    const next = prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value];
    appStorage.setJson(DISABLED_PROVIDERS_KEY, next);
    set({disabledValues: next});
    get().refresh();
  },

  enableAll: () => {
    appStorage.setJson(DISABLED_PROVIDERS_KEY, []);
    set({disabledValues: []});
    get().refresh();
  },

  getVisibleProviders: () => {
    const hideAdult = settingsStorage.isHideAdultProviders();
    const isKids = useProfilesStore.getState().getActiveProfile().isKids;
    const disabled = get().disabledValues;
    return get().installed.filter(p => {
      if (p.disabled || disabled.includes(p.value)) return false;
      if ((hideAdult || isKids) && p.adult) return false;
      return true;
    });
  },

  getActiveProvider: () => {
    const visible = get().getVisibleProviders();
    const active = get().activeValue;
    return visible.find(p => p.value === active) || visible[0];
  },
}));
