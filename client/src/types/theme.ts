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
  mainBg: '#080F1F',
  surfaceBg: '#0D1730',
  boardBg: '#101A35',
  accentColor: '#3B82F6',
  buttonColor: '#2563EB',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};

export const LIGHT_THEME_PRESET: ThemeConfig = {
  mode: 'light',
  mainBg: '#F1F5FB',
  surfaceBg: '#ffffff',
  boardBg: '#DCE7F5',
  accentColor: '#2563EB',
  buttonColor: '#2563EB',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};
