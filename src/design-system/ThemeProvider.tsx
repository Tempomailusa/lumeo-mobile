import React, {createContext, useContext, useMemo} from 'react';
import {useColorScheme} from 'react-native';
import {create} from 'zustand';
import {DARK_PALETTE, LIGHT_PALETTE, type LumeoPalette, type ThemeMode} from './tokens';
import {appStorage} from '../engine/storage/mmkv';

interface ThemeState {
  mode: ThemeMode;
  accentHex: string | null;
  setMode: (mode: ThemeMode) => void;
  setAccentHex: (hex: string | null) => void;
}

const THEME_KEY = 'lumeo.theme.mode';
const ACCENT_KEY = 'lumeo.theme.accent';

export const useThemeStore = create<ThemeState>(set => ({
  mode: (appStorage.getString(THEME_KEY) as ThemeMode) || 'dark',
  accentHex: appStorage.getString(ACCENT_KEY) || null,
  setMode: mode => {
    appStorage.setString(THEME_KEY, mode);
    set({mode});
  },
  setAccentHex: accentHex => {
    if (accentHex) appStorage.setString(ACCENT_KEY, accentHex);
    else appStorage.delete(ACCENT_KEY);
    set({accentHex});
  },
}));

const ThemeContext = createContext<LumeoPalette>(DARK_PALETTE);

export const LumeoThemeProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const systemScheme = useColorScheme();
  const mode = useThemeStore(s => s.mode);
  const accentHex = useThemeStore(s => s.accentHex);

  const palette = useMemo<LumeoPalette>(() => {
    const resolved =
      mode === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : mode;
    const base = resolved === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
    if (!accentHex) return base;
    return {
      ...base,
      amberEnd: accentHex,
    };
  }, [mode, systemScheme, accentHex]);

  return <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>;
};

export const useLumeoTheme = () => useContext(ThemeContext);
