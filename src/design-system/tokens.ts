export type ThemeMode = 'dark' | 'light' | 'system';

export interface LumeoPalette {
  mode: 'dark' | 'light';
  bg: string;
  glow1: string;
  glow2: string;
  text: string;
  muted: string;
  glass: string;
  glassStrong: string;
  border: string;
  sheet: string;
  navBg: string;
  navActiveBg: string;
  navActiveText: string;
  amberStart: string;
  amberEnd: string;
  amberInk: string;
  star: string;
  danger: string;
  success: string;
}

export const DARK_PALETTE: LumeoPalette = {
  mode: 'dark',
  bg: '#0B0C10',
  glow1: 'rgba(110, 52, 65, 0.55)',
  glow2: 'rgba(23, 48, 58, 0.65)',
  text: '#FFFFFF',
  muted: 'rgba(255, 255, 255, 0.64)',
  glass: 'rgba(255, 255, 255, 0.08)',
  glassStrong: 'rgba(255, 255, 255, 0.14)',
  border: 'rgba(255, 255, 255, 0.13)',
  sheet: 'rgba(23, 19, 27, 0.96)',
  navBg: 'rgba(28, 28, 33, 0.88)',
  navActiveBg: '#FFFFFF',
  navActiveText: '#111111',
  amberStart: '#FFDD4A',
  amberEnd: '#FF9A1F',
  amberInk: '#1B1303',
  star: '#FFC93C',
  danger: '#FF5C6C',
  success: '#34D399',
};

export const LIGHT_PALETTE: LumeoPalette = {
  mode: 'light',
  bg: '#ECEEF3',
  glow1: 'rgba(245, 200, 210, 0.85)',
  glow2: 'rgba(207, 226, 234, 0.85)',
  text: '#16161C',
  muted: 'rgba(22, 22, 28, 0.60)',
  glass: 'rgba(255, 255, 255, 0.72)',
  glassStrong: 'rgba(255, 255, 255, 0.92)',
  border: 'rgba(22, 22, 28, 0.10)',
  sheet: 'rgba(255, 255, 255, 0.96)',
  navBg: 'rgba(255, 255, 255, 0.88)',
  navActiveBg: '#16161C',
  navActiveText: '#FFFFFF',
  amberStart: '#FFDD4A',
  amberEnd: '#FF9A1F',
  amberInk: '#1B1303',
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
