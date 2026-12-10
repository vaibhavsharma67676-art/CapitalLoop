export interface PlayerColorPreset {
  id: string;
  name: string;
  hex: string;
  glow: string;
}

/**
 * Rich, dark, high-contrast ownership colors that stand out clearly
 * on both pure-white Light theme tiles and Deep Navy Dark theme tiles.
 */
export const PLAYER_COLOR_PRESETS: readonly PlayerColorPreset[] = [
  { id: 'emerald', name: 'Emerald', hex: '#047857', glow: 'rgba(4, 120, 87, 0.48)' },
  { id: 'crimson', name: 'Crimson', hex: '#DC2626', glow: 'rgba(220, 38, 38, 0.48)' },
  { id: 'royal', name: 'Royal Blue', hex: '#1D4ED8', glow: 'rgba(29, 78, 216, 0.48)' },
  { id: 'amber', name: 'Amber Gold', hex: '#B45309', glow: 'rgba(180, 83, 9, 0.48)' },
  { id: 'violet', name: 'Violet', hex: '#6D28D9', glow: 'rgba(109, 40, 217, 0.48)' },
  { id: 'magenta', name: 'Magenta', hex: '#BE185D', glow: 'rgba(190, 24, 93, 0.48)' },
  { id: 'orange', name: 'Burnt Orange', hex: '#C2410C', glow: 'rgba(194, 65, 12, 0.48)' },
  { id: 'teal', name: 'Deep Teal', hex: '#0F766E', glow: 'rgba(15, 118, 110, 0.48)' },
] as const;

export const TOKEN_EMOJI_OPTIONS: readonly string[] = [
  '😎',
  '🫅',
  '😸',
  '🍄',
  '🏵️',
  '🧭',
  '🗿',
  '🔔',
  '🧿',
  '🚩',
] as const;

export const DEFAULT_TOKEN_EMOJI = '😎';

export const FALLBACK_TOKEN_EMOJIS: readonly string[] = [...TOKEN_EMOJI_OPTIONS];

export const BOT_TOKEN_EMOJIS: readonly string[] = [
  '🤖',
  '🧠',
  '⚙️',
  '🛰️',
  '🔋',
  '🧲',
  '👾',
  '🖥️',
];

export const TOKEN_EMOJI_MAX_UNITS = 12;

const emojiControlOrMarkup = /[\u0000-\u001f\u007f-\u009f<>"'\\]/;

export function sanitizeTokenEmoji(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > TOKEN_EMOJI_MAX_UNITS) return null;
  if (emojiControlOrMarkup.test(trimmed)) return null;
  if (!/[^\u0000-\u00ff]/.test(trimmed)) return null;
  return trimmed;
}

export function resolveTokenEmoji(raw: string | null | undefined, fallbackIndex = 0): string {
  return sanitizeTokenEmoji(raw) ?? FALLBACK_TOKEN_EMOJIS[fallbackIndex % FALLBACK_TOKEN_EMOJIS.length]!;
}

export const DEFAULT_GROUP_COLORS = {
  brown: '#7C2D12',
  lightBlue: '#0369A1',
  pink: '#BE185D',
  orange: '#C2410C',
  red: '#B91C1C',
  yellow: '#A16207',
  green: '#15803D',
  darkBlue: '#1D4ED8',
} as const;
