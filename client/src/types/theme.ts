import { DEFAULT_GROUP_COLORS, type ColorGroup } from '@capitalloop/shared';

export type ThemeMode = 'dark' | 'light';

export interface ThemeConfig {
  mode: ThemeMode;
  mainBg: string;
  surfaceBg: string;
  boardBg: string;
  accentColor: string;
  buttonColor: string;
  groupColors: Record<ColorGroup, string>;
}

export const DARK_THEME_PRESET: ThemeConfig = {
  mode: 'dark',
  mainBg: '#090B18',
  surfaceBg: '#10152B',
  boardBg: '#0B0F24',
  accentColor: '#925CFF',
  buttonColor: '#5427A8',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};

export const LIGHT_THEME_PRESET: ThemeConfig = {
  mode: 'light',
  mainBg: '#f3f1fb',
  surfaceBg: '#ffffff',
  boardBg: '#ece8f6',
  accentColor: '#5427A8',
  buttonColor: '#5427A8',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};
