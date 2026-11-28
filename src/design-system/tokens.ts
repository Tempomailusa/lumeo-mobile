export type ThemeMode = 'dark' | 'light' | 'system';

export type AccentName =
  | 'White'
  | 'Blue'
  | 'Lavender'
  | 'Mint'
  | 'Coral'
  | 'Slate'
  | 'Amber';

export interface AccentPreset {
  name: AccentName;
  start: string;
  end: string;
  ink: string;
  softBg: string;
}

export const ACCENT_PRESETS: Record<AccentName, AccentPreset> = {
  White: {
    name: 'White',
    start: '#FFFFFF',
    end: '#DCE0EB',
    ink: '#101116',
    softBg: 'rgba(255, 255, 255, 0.14)',
  },
  Blue: {
    name: 'Blue',
    start: '#7CC4FF',
    end: '#3D7BFF',
    ink: '#04122B',
    softBg: 'rgba(61, 123, 255, 0.16)',
  },
  Lavender: {
    name: 'Lavender',
    start: '#D9C2FF',
    end: '#9A7BFF',
    ink: '#170B33',
    softBg: 'rgba(154, 123, 255, 0.16)',
  },
  Mint: {
    name: 'Mint',
    start: '#8FF5C8',
    end: '#1FC99A',
    ink: '#022118',
    softBg: 'rgba(31, 201, 154, 0.16)',
  },
  Coral: {
    name: 'Coral',
    start: '#FF9A7A',
    end: '#FF4D3D',
    ink: '#2B0804',
    softBg: 'rgba(255, 77, 61, 0.16)',
  },
  Slate: {
    name: 'Slate',
    start: '#D7D9DF',
    end: '#9A9EA9',
    ink: '#111217',
    softBg: 'rgba(154, 158, 169, 0.18)',
  },
  Amber: {
    name: 'Amber',
    start: '#FFDD4A',
    end: '#FF9A1F',
    ink: '#1B1303',
    softBg: 'rgba(255, 181, 46, 0.16)',
  },
};

export interface LumeoPalette {
  mode: 'dark' | 'light';
  accentName: AccentName;
  bg: string;
  glow1: string;
  glow2: string;
  text: string;
  muted: string;
  glass: string;
  glassStrong: string;
  border: string;
  topHighlight: string;
  sheet: string;
  navBg: string;
  navActiveBg: string;
  navActiveText: string;
  accentSoft: string;
  amberStart: string;
  amberEnd: string;
  amberInk: string;
  star: string;
  danger: string;
  success: string;
}

export const DARK_PALETTE: LumeoPalette = {
  mode: 'dark',
  accentName: 'White',
  bg: '#0B0C10',
  glow1: 'rgba(110, 52, 65, 0.48)',
  glow2: 'rgba(23, 48, 58, 0.56)',
  text: '#FFFFFF',
  muted: 'rgba(255, 255, 255, 0.64)',
  glass: 'rgba(255, 255, 255, 0.08)',
  glassStrong: 'rgba(255, 255, 255, 0.14)',
  border: 'rgba(255, 255, 255, 0.13)',
  topHighlight: 'rgba(255, 255, 255, 0.22)',
  sheet: 'rgba(22, 19, 27, 0.96)',
  navBg: 'rgba(24, 24, 30, 0.88)',
  navActiveBg: '#FFFFFF',
  navActiveText: '#111217',
  accentSoft: 'rgba(255, 255, 255, 0.14)',
  amberStart: '#FFFFFF',
  amberEnd: '#DCE0EB',
  amberInk: '#101116',
  star: '#FBBF24',
  danger: '#FF5C6C',
  success: '#34D399',
};

export const LIGHT_PALETTE: LumeoPalette = {
  mode: 'light',
  accentName: 'White',
  bg: '#ECEEF3',
  glow1: 'rgba(245, 200, 210, 0.85)',
  glow2: 'rgba(207, 226, 234, 0.85)',
  text: '#16161C',
  muted: 'rgba(22, 22, 28, 0.58)',
  glass: 'rgba(255, 255, 255, 0.72)',
  glassStrong: 'rgba(255, 255, 255, 0.92)',
  border: 'rgba(22, 22, 28, 0.10)',
  topHighlight: 'rgba(255, 255, 255, 0.98)',
  sheet: 'rgba(255, 255, 255, 0.96)',
  navBg: 'rgba(255, 255, 255, 0.90)',
  navActiveBg: '#16161C',
  navActiveText: '#FFFFFF',
  accentSoft: 'rgba(22, 22, 28, 0.09)',
  amberStart: '#23252E',
  amberEnd: '#14151B',
  amberInk: '#FFFFFF',
  star: '#F59E0B',
  danger: '#E11D48',
  success: '#059669',
};

export const RADIUS = {
  poster: 18,
  card: 24,
  sheet: 32,
  pill: 999,
};
