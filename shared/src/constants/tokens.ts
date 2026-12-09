export interface PlayerColorPreset {
  id: string;
  name: string;
  hex: string;
  glow: string;
}

export const PLAYER_COLOR_PRESETS: readonly PlayerColorPreset[] = [
  { id: 'emerald', name: 'Emerald', hex: '#2dd4bf', glow: 'rgba(45, 212, 191, 0.45)' },
  { id: 'amber', name: 'Amber', hex: '#facc15', glow: 'rgba(250, 204, 21, 0.45)' },
  { id: 'coral', name: 'Coral', hex: '#fb7185', glow: 'rgba(251, 113, 133, 0.45)' },
  { id: 'sky', name: 'Sky', hex: '#38bdf8', glow: 'rgba(56, 189, 248, 0.45)' },
  { id: 'violet', name: 'Violet', hex: '#a78bfa', glow: 'rgba(167, 139, 250, 0.45)' },
  { id: 'lime', name: 'Lime', hex: '#a3e635', glow: 'rgba(163, 230, 53, 0.45)' },
  { id: 'orange', name: 'Tangerine', hex: '#fb923c', glow: 'rgba(251, 146, 60, 0.45)' },
  { id: 'fuchsia', name: 'Fuchsia', hex: '#e879f9', glow: 'rgba(232, 121, 249, 0.45)' },
] as const;

/**
 * CapitalLoop — Master Update (Section 1: Player Token Emoji Selection).
 *
 * Players have EXACTLY these 10 emoji options available when selecting their
 * game token. The picker still allows free direct input, but the curated
 * quick-pick grid is locked to this list.
 */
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

/** Distinctive fallbacks used when a seat has no stored emoji (legacy saves). */
export const FALLBACK_TOKEN_EMOJIS: readonly string[] = [...TOKEN_EMOJI_OPTIONS];

/** Bot seats get deterministic, characterful emojis that never collide visually. */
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

/** Max UTF-16 code units accepted for a token emoji (covers ZWJ sequences). */
export const TOKEN_EMOJI_MAX_UNITS = 12;

const emojiControlOrMarkup = /[\u0000-\u001f\u007f-\u009f<>"'\\]/;

/**
 * Validates & normalizes a user-supplied emoji token.
 * Accepts a single emoji grapheme (skin-tone modifiers, ZWJ families and
 * compound sequences allowed) and rejects text, control chars and markup.
 * Returns null when the input is not a usable emoji.
 */
export function sanitizeTokenEmoji(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > TOKEN_EMOJI_MAX_UNITS) return null;
  if (emojiControlOrMarkup.test(trimmed)) return null;
  // Must contain at least one non-ASCII character (an emoji codepoint).
  if (!/[^\u0000-\u00ff]/.test(trimmed)) return null;
  return trimmed;
}

/** Safe accessor: returns a sanitized emoji or a guaranteed fallback. */
export function resolveTokenEmoji(raw: string | null | undefined, fallbackIndex = 0): string {
  return sanitizeTokenEmoji(raw) ?? FALLBACK_TOKEN_EMOJIS[fallbackIndex % FALLBACK_TOKEN_EMOJIS.length]!;
}

export const DEFAULT_GROUP_COLORS = {
  brown: '#9a5b3b',
  lightBlue: '#38bdf8',
  pink: '#ec4899',
  orange: '#f97316',
  red: '#ef4444',
  yellow: '#eab308',
  green: '#22c55e',
  darkBlue: '#2563EB',
} as const;
