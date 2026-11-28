import {create} from 'zustand';
import {appStorage} from '../storage/mmkv';
import {settingsStorage} from '../storage/settingsStore';
import {useProfilesStore} from '../storage/profilesStore';
import {extensionStorage} from './extensionStorage';
import type {ProviderExtension} from './types';

const ACTIVE_PROVIDER_KEY = 'lumeo.activeProviderValue';

interface ProviderStoreState {
  installed: ProviderExtension[];
  activeValue: string | null;
  refresh: () => void;
  setActive: (value: string) => void;
  getActiveProvider: () => ProviderExtension | undefined;
  getVisibleProviders: () => ProviderExtension[];
}

export const useProviderStore = create<ProviderStoreState>((set, get) => ({
  installed: extensionStorage.getInstalledProviders(),
  activeValue: appStorage.getString(ACTIVE_PROVIDER_KEY) || null,

  refresh: () => {
    const installed = extensionStorage.getInstalledProviders();
    const active = get().activeValue;
    const valid = installed.some(p => p.value === active)
      ? active
      : installed[0]?.value || null;
    if (valid) appStorage.setString(ACTIVE_PROVIDER_KEY, valid);
    set({installed, activeValue: valid});
  },

  setActive: value => {
    appStorage.setString(ACTIVE_PROVIDER_KEY, value);
    set({activeValue: value});
  },

  getVisibleProviders: () => {
    const hideAdult = settingsStorage.isHideAdultProviders();
    const isKids = useProfilesStore.getState().getActiveProfile().isKids;
    return get().installed.filter(p => {
      if (p.disabled) return false;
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
