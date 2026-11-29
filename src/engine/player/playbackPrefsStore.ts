import {create} from 'zustand';
import {appStorage} from '../storage/mmkv';

export type VideoFitMode = 'contain' | 'cover' | 'stretch';
export type PlayerOrientPref = 'auto' | 'landscape' | 'portrait';

interface TitlePlayerPrefs {
  fitMode?: VideoFitMode;
  orientation?: PlayerOrientPref;
  subtitleOffsetSec?: number;
}

const PREFS_MAP_KEY = 'lumeo.titlePlayerPrefs.v1';

export const getTitlePlayerPrefs = (titleKey: string): TitlePlayerPrefs => {
  const all = appStorage.getJson<Record<string, TitlePlayerPrefs>>(PREFS_MAP_KEY) || {};
  return all[titleKey] || {};
};

export const saveTitlePlayerPrefs = (
  titleKey: string,
  patch: Partial<TitlePlayerPrefs>,
): void => {
  const all = appStorage.getJson<Record<string, TitlePlayerPrefs>>(PREFS_MAP_KEY) || {};
  all[titleKey] = {...(all[titleKey] || {}), ...patch};
  appStorage.setJson(PREFS_MAP_KEY, all);
};

export interface MiniPlayerPayload {
  title: string;
  subtitle?: string;
  poster?: string;
  streamUrl: string;
  headers?: Record<string, string>;
  providerValue: string;
  infoLink: string;
  episodeLink?: string;
  type?: string;
  allEpisodes?: any[];
  position: number;
  duration: number;
  paused: boolean;
}

interface MiniPlayerState {
  active: MiniPlayerPayload | null;
  setActive: (payload: MiniPlayerPayload | null) => void;
  updatePosition: (position: number, duration: number) => void;
  togglePaused: () => void;
  dismiss: () => void;
}

export const useMiniPlayerStore = create<MiniPlayerState>(set => ({
  active: null,
  setActive: active => set({active}),
  updatePosition: (position, duration) =>
    set(s => (s.active ? {active: {...s.active, position, duration}} : s)),
  togglePaused: () =>
    set(s => (s.active ? {active: {...s.active, paused: !s.active.paused}} : s)),
  dismiss: () => set({active: null}),
}));
