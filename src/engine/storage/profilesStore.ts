import {create} from 'zustand';
import {appStorage} from './mmkv';

export interface LumeoProfile {
  id: string;
  name: string;
  isKids: boolean;
  avatarColor: string;
  pinHash?: string;
}

const PROFILES_KEY = 'lumeo.profiles.v1';
const ACTIVE_PROFILE_KEY = 'lumeo.activeProfileId';
const BIOMETRIC_LOCK_KEY = 'lumeo.biometricLock';

const DEFAULT_PROFILES: LumeoProfile[] = [
  {id: 'main', name: 'Main', isKids: false, avatarColor: '#E4E7F0'},
  {id: 'kids', name: 'Kids', isKids: true, avatarColor: '#38BDF8'},
];

const simplePinHash = (pin: string): string => {
  let h = 2166136261;
  for (let i = 0; i < pin.length; i++) {
    h ^= pin.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
};

interface ProfileStoreState {
  profiles: LumeoProfile[];
  activeProfileId: string;
  biometricEnabled: boolean;
  unlockedSession: boolean;
  getActiveProfile: () => LumeoProfile;
  switchProfile: (id: string, pin?: string) => boolean;
  addProfile: (name: string, isKids: boolean, pin?: string) => LumeoProfile;
  updateProfile: (
    id: string,
    patch: {name?: string; isKids?: boolean; avatarColor?: string},
  ) => void;
  removeProfile: (id: string) => void;
  setProfilePin: (id: string, pin?: string) => void;
  verifyPin: (id: string, pin: string) => boolean;
  setBiometricEnabled: (enabled: boolean) => void;
  unlockSession: () => void;
  lockSession: () => void;
}

const initialProfiles =
  appStorage.getJson<LumeoProfile[]>(PROFILES_KEY) || DEFAULT_PROFILES;

export const useProfilesStore = create<ProfileStoreState>((set, get) => ({
  profiles: initialProfiles,
  activeProfileId: appStorage.getString(ACTIVE_PROFILE_KEY) || 'main',
  biometricEnabled: appStorage.getBool(BIOMETRIC_LOCK_KEY, false),
  unlockedSession: false,

  getActiveProfile: () => {
    const {profiles, activeProfileId} = get();
    return profiles.find(p => p.id === activeProfileId) || profiles[0];
  },

  verifyPin: (id, pin) => {
    const profile = get().profiles.find(p => p.id === id);
    if (!profile?.pinHash) return true;
    return profile.pinHash === simplePinHash(pin);
  },

  switchProfile: (id, pin) => {
    const profile = get().profiles.find(p => p.id === id);
    if (!profile) return false;
    if (profile.pinHash && (!pin || profile.pinHash !== simplePinHash(pin))) {
      return false;
    }
    appStorage.setString(ACTIVE_PROFILE_KEY, id);
    set({activeProfileId: id, unlockedSession: true});
    return true;
  },

  addProfile: (name, isKids, pin) => {
    const colors = ['#FF9A1F', '#38BDF8', '#A78BFA', '#34D399', '#F472B6'];
    const next: LumeoProfile = {
      id: `p_${Date.now()}`,
      name: name.trim() || 'Guest',
      isKids,
      avatarColor: colors[get().profiles.length % colors.length],
      ...(pin ? {pinHash: simplePinHash(pin)} : {}),
    };
    const updated = [...get().profiles, next];
    appStorage.setJson(PROFILES_KEY, updated);
    set({profiles: updated});
    return next;
  },

  updateProfile: (id, patch) => {
    const updated = get().profiles.map(p => {
      if (p.id !== id) return p;
      return {
        ...p,
        name: patch.name?.trim() || p.name,
        isKids: p.id === 'main' ? false : patch.isKids ?? p.isKids,
        avatarColor: patch.avatarColor || p.avatarColor,
      };
    });
    appStorage.setJson(PROFILES_KEY, updated);
    set({profiles: updated});
  },

  removeProfile: id => {
    if (id === 'main') return;
    const updated = get().profiles.filter(p => p.id !== id);
    appStorage.setJson(PROFILES_KEY, updated);
    const activeProfileId =
      get().activeProfileId === id ? 'main' : get().activeProfileId;
    appStorage.setString(ACTIVE_PROFILE_KEY, activeProfileId);
    set({profiles: updated, activeProfileId});
  },

  setProfilePin: (id, pin) => {
    const updated = get().profiles.map(p =>
      p.id === id ? {...p, pinHash: pin ? simplePinHash(pin) : undefined} : p,
    );
    appStorage.setJson(PROFILES_KEY, updated);
    set({profiles: updated});
  },

  setBiometricEnabled: enabled => {
    appStorage.setBool(BIOMETRIC_LOCK_KEY, enabled);
    set({biometricEnabled: enabled});
  },

  unlockSession: () => set({unlockedSession: true}),
  lockSession: () => set({unlockedSession: false}),
}));
