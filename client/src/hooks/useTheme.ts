import type { ColorGroup } from '@capitalloop/shared';
import { useCallback, useEffect, useState } from 'react';
import { loadThemeConfig, saveThemeConfig } from '../services/sessionStorage';
import {
  DARK_THEME_PRESET,
  LIGHT_THEME_PRESET,
  type ThemeConfig,
  type ThemeMode,
} from '../types/theme';

const STUDIO_LIGHT_PRESET: ThemeConfig = {
  ...LIGHT_THEME_PRESET,
  mode: 'light',
  mainBg: '#F8F9FA',
  surfaceBg: '#FFFFFF',
  boardBg: '#FFFFFF',
  accentColor: '#FF5A36',
  buttonColor: '#FF5A36',
};

const STUDIO_DARK_PRESET: ThemeConfig = {
  ...DARK_THEME_PRESET,
  mode: 'dark',
  mainBg: '#0B0F17',
  surfaceBg: '#131926',
  boardBg: '#101622',
  accentColor: '#FF5A36',
  buttonColor: '#FF5A36',
};

const LEGACY_COLORS = new Set([
  '#000000',
  '#080d1e',
  '#080f1f',
  '#0b0f1c',
  '#0f1216',
  '#0f172a',
  '#111827',
  '#131b2e',
  '#1e293b',
  '#2563eb',
  '#3b82f6',
  '#4f46e5',
  '#6366f1',
  '#b45309',
  '#d97706',
  '#f1ead9',
  '#f2f4f9',
  '#fbf7ef',
]);

function normalizeHex(hex?: string): string {
  return (hex ?? '').trim().toLowerCase();
}

function getPresetForMode(mode: ThemeMode): ThemeConfig {
  return mode === 'dark' ? STUDIO_DARK_PRESET : STUDIO_LIGHT_PRESET;
}

function hexToRgba(hex: string, alpha: number): string | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = Number.parseInt(clean[0]! + clean[0]!, 16);
    const g = Number.parseInt(clean[1]! + clean[1]!, 16);
    const b = Number.parseInt(clean[2]! + clean[2]!, 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return null;
}

function applyThemeToDocument(theme: ThemeConfig): void {
  const root = document.documentElement;
  const preset = getPresetForMode(theme.mode);
  root.setAttribute('data-theme', theme.mode);

  // Only inject inline CSS variable overrides when user customized away from preset.
  // Otherwise remove inline properties so tokens.css gradients & theme tokens work cleanly.
  if (normalizeHex(theme.mainBg) !== normalizeHex(preset.mainBg)) {
    root.style.setProperty('--bg-main', theme.mainBg);
  } else {
    root.style.removeProperty('--bg-main');
  }

  if (normalizeHex(theme.surfaceBg) !== normalizeHex(preset.surfaceBg)) {
    const glassAlpha = theme.mode === 'light' ? 0.94 : 0.9;
    const translucentSurface = hexToRgba(theme.surfaceBg, glassAlpha);
    root.style.setProperty('--bg-surface', translucentSurface ?? theme.surfaceBg);
    root.style.setProperty('--bg-surface-solid', theme.surfaceBg);
  } else {
    root.style.removeProperty('--bg-surface');
    root.style.removeProperty('--bg-surface-solid');
  }

  if (normalizeHex(theme.boardBg) !== normalizeHex(preset.boardBg)) {
    root.style.setProperty('--bg-board', theme.boardBg);
  } else {
    root.style.removeProperty('--bg-board');
  }

  if (normalizeHex(theme.accentColor) !== normalizeHex(preset.accentColor)) {
    root.style.setProperty('--accent', theme.accentColor);
  } else {
    root.style.removeProperty('--accent');
  }

  if (normalizeHex(theme.buttonColor) !== normalizeHex(preset.buttonColor)) {
    root.style.setProperty('--btn-primary', theme.buttonColor);
    root.style.setProperty('--btn-primary-solid', theme.buttonColor);
  } else {
    root.style.removeProperty('--btn-primary');
    root.style.removeProperty('--btn-primary-solid');
  }

  for (const [group, hex] of Object.entries(theme.groupColors)) {
    root.style.setProperty(`--group-${group}`, hex);
  }

  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.content = theme.mainBg;
  }
}

function resolveInitialTheme(): ThemeConfig {
  const saved = loadThemeConfig();
  if (!saved) return STUDIO_LIGHT_PRESET;

  const mode: ThemeMode = saved.mode === 'dark' ? 'dark' : 'light';
  const preset = getPresetForMode(mode);

  const isLegacyCached =
    LEGACY_COLORS.has(normalizeHex(saved.mainBg)) ||
    LEGACY_COLORS.has(normalizeHex(saved.buttonColor)) ||
    LEGACY_COLORS.has(normalizeHex(saved.accentColor));

  if (isLegacyCached) {
    return {
      ...preset,
      groupColors: { ...preset.groupColors, ...(saved.groupColors ?? {}) },
    };
  }

  return {
    ...preset,
    ...saved,
    mode,
    groupColors: { ...preset.groupColors, ...(saved.groupColors ?? {}) },
  };
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeConfig>(resolveInitialTheme);

  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemeConfig(theme);
  }, [theme]);

  const setMode = useCallback((mode: ThemeMode) => {
    setTheme((prev) => {
      const preset = getPresetForMode(mode);
      return {
        ...preset,
        groupColors: prev.groupColors,
      };
    });
  }, []);

  const toggleMode = useCallback(() => {
    setTheme((prev) => {
      const nextMode: ThemeMode = prev.mode === 'dark' ? 'light' : 'dark';
      const preset = getPresetForMode(nextMode);
      return {
        ...preset,
        groupColors: prev.groupColors,
      };
    });
  }, []);

  const updateField = useCallback(
    (field: 'mainBg' | 'surfaceBg' | 'boardBg' | 'accentColor' | 'buttonColor', value: string) => {
      setTheme((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const updateGroupColor = useCallback((group: ColorGroup, value: string) => {
    setTheme((prev) => ({
      ...prev,
      groupColors: { ...prev.groupColors, [group]: value },
    }));
  }, []);

  const resetTheme = useCallback(() => {
    setTheme((prev) => getPresetForMode(prev.mode));
  }, []);

  return {
    theme,
    setMode,
    toggleMode,
    updateField,
    updateGroupColor,
    resetTheme,
  };
}
