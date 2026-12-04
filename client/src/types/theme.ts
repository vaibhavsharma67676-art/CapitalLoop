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
  mainBg: '#0b0f1c',
  surfaceBg: '#141a2e',
  boardBg: '#0f1526',
  accentColor: '#6366f1',
  buttonColor: '#4f46e5',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};

export const LIGHT_THEME_PRESET: ThemeConfig = {
  mode: 'light',
  mainBg: '#f2f4f9',
  surfaceBg: '#ffffff',
  boardBg: '#e7ecf5',
  accentColor: '#4f46e5',
  buttonColor: '#4338ca',
  groupColors: { ...DEFAULT_GROUP_COLORS },
};
