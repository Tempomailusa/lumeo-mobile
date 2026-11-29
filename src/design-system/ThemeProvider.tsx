import React, {createContext, useContext, useMemo} from 'react';
import {useColorScheme} from 'react-native';
import {create} from 'zustand';
import {
  ACCENT_PRESETS,
  DARK_PALETTE,
  LIGHT_PALETTE,
  type AccentName,
  type LumeoPalette,
  type ThemeMode,
} from './tokens';
import {appStorage} from '../engine/storage/mmkv';

interface ThemeState {
  mode: ThemeMode;
  accentName: AccentName;
  accentHex: string | null;
  uiRevision: number;
  setMode: (mode: ThemeMode) => void;
  setAccentName: (name: AccentName) => void;
  setAccentHex: (hex: string | null) => void;
  bumpUiRevision: () => void;
}

const THEME_KEY = 'lumeo.theme.mode';
const ACCENT_NAME_KEY = 'lumeo.theme.accentName.v2';
const ACCENT_KEY = 'lumeo.theme.accent';

const savedAccentName = appStorage.getString(ACCENT_NAME_KEY) as AccentName | undefined;

export const useThemeStore = create<ThemeState>(set => ({
  mode: (appStorage.getString(THEME_KEY) as ThemeMode) || 'dark',
  accentName:
    savedAccentName && savedAccentName in ACCENT_PRESETS ? savedAccentName : 'White',
  accentHex: appStorage.getString(ACCENT_KEY) || null,
  uiRevision: 0,
  setMode: mode => {
    appStorage.setString(THEME_KEY, mode);
    set({mode});
  },
  setAccentName: accentName => {
    appStorage.setString(ACCENT_NAME_KEY, accentName);
    appStorage.delete(ACCENT_KEY);
    set({accentName, accentHex: null});
  },
  setAccentHex: accentHex => {
    if (accentHex) appStorage.setString(ACCENT_KEY, accentHex);
    else appStorage.delete(ACCENT_KEY);
    set({accentHex});
  },
  bumpUiRevision: () => set(s => ({uiRevision: s.uiRevision + 1})),
}));

const ThemeContext = createContext<LumeoPalette>(DARK_PALETTE);

export const LumeoThemeProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const systemScheme = useColorScheme();
  const mode = useThemeStore(s => s.mode);
  const accentName = useThemeStore(s => s.accentName);
  const accentHex = useThemeStore(s => s.accentHex);

  const palette = useMemo<LumeoPalette>(() => {
    const resolved =
      mode === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : mode;
    const base = resolved === 'light' ? LIGHT_PALETTE : DARK_PALETTE;

    if (accentHex) {
      return {
        ...base,
        accentName,
        amberStart: accentHex,
        amberEnd: accentHex,
        accentSoft: `${accentHex}26`,
      };
    }

    if (accentName === 'White') {
      return base;
    }

    const preset = ACCENT_PRESETS[accentName] || ACCENT_PRESETS.White;
    return {
      ...base,
      accentName: preset.name,
      amberStart: preset.start,
      amberEnd: preset.end,
      amberInk: preset.ink,
      accentSoft: preset.softBg,
    };
  }, [mode, systemScheme, accentName, accentHex]);

  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
};

export const useLumeoTheme = () => useContext(ThemeContext);
