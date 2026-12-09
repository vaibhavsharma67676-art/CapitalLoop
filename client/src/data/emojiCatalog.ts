/**
 * CapitalLoop — Token Emoji Catalog.
 *
 * Per the master update spec (Section 1), players have EXACTLY 10 emoji
 * token options. The picker is intentionally simple and curated — no
 * sprawling emoji dictionary, no free-text fallback that diverges between
 * clients. The 10 master-listed emojis are the canonical selection.
 *
 * `QUICK_PICK_EMOJIS` is the curated grid shown by default.
 * `ALL_EMOJIS` is the same list (used by the search field — when the query
 * matches nothing we still surface the 10 master options).
 * `EMOJI_CATEGORIES` keeps the existing EmojiPicker import surface working
 * with a single "Tokens" category.
 */

import { TOKEN_EMOJI_OPTIONS } from '@capitalloop/shared';

export const QUICK_PICK_EMOJIS: readonly string[] = TOKEN_EMOJI_OPTIONS;

export const ALL_EMOJIS: readonly string[] = TOKEN_EMOJI_OPTIONS;

export interface EmojiCategory {
  id: string;
  label: string;
  emojis: readonly string[];
}

export const EMOJI_CATEGORIES: readonly EmojiCategory[] = [
  {
    id: 'tokens',
    label: 'Tokens',
    emojis: TOKEN_EMOJI_OPTIONS,
  },
];

/** Lightweight keyword index so the search field can still match by name. */
const EMOJI_KEYWORDS: Record<string, string> = {
  '😎': 'cool sunglasses smile face',
  '🫅': 'royal queen prince crown person',
  '😸': 'cat grin happy animal',
  '🍄': 'mushroom toadstool fungus',
  '🏵️': 'rosette flower medal',
  '🧭': 'compass navigate direction',
  '🗿': 'moai statue stone head',
  '🔔': 'bell ring chime alert',
  '🧿': 'nazar amulet eye protect',
  '🚩': 'flag red triangle',
};

export function emojiKeyword(emoji: string): string {
  return EMOJI_KEYWORDS[emoji] ?? '';
}
