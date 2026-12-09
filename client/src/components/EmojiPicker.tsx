import { useDeferredValue, useMemo, useState } from 'react';
import { TOKEN_EMOJI_OPTIONS } from '@capitalloop/shared';
import { ALL_EMOJIS, EMOJI_CATEGORIES, QUICK_PICK_EMOJIS, emojiKeyword } from '../data/emojiCatalog';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
  /** Emojis already used by other players in this room. */
  takenEmojis?: ReadonlySet<string>;
}

const CATEGORY_ICONS: Record<string, string> = {
  tokens: '😎',
};

/**
 * CapitalLoop token picker — Section 1 master spec.
 *
 * Players have EXACTLY these 10 emoji options when selecting their game
 * token: 😎 🫅 😸 🍄 🏵️ 🧭 🗿 🔔 🧿 🚩.
 *
 * The currently selected emoji is visually distinguished (ring + check).
 * Free direct paste is still supported as a graceful escape hatch for
 * accessibility, but the curated grid is the canonical selection surface.
 */
export function EmojiPicker({ selected, onSelect, takenEmojis }: EmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState<string>('tokens');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const searchResults = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (q.length === 0) return null;
    return ALL_EMOJIS.filter(
      (emoji) =>
        emoji.includes(q) ||
        emojiKeyword(emoji).includes(q) ||
        emoji.codePointAt(0)?.toString(16).includes(q),
    ).slice(0, 120);
  }, [deferredQuery]);

  const activeList = useMemo(() => {
    const category = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
    return category?.emojis ?? [];
  }, [activeCategory]);

  const list = searchResults ?? activeList;

  return (
    <div className="emoji-picker" role="group" aria-label="Choose your emoji token">
      <div className="emoji-picker-input-row">
        <input
          type="text"
          className="emoji-picker-input"
          placeholder="Search tokens…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search token emojis"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
        />
        <span
          className="emoji-picker-selected"
          aria-hidden="true"
          style={query ? undefined : { opacity: 0.35 }}
        >
          {query ? query.slice(0, 8) : selected}
        </span>
      </div>

      {/* Curated 10-option grid (master spec). Always visible so the player
          sees the canonical selection even while searching. */}
      <div className="emoji-quick-row emoji-master-grid" aria-label="CapitalLoop token options">
        {QUICK_PICK_EMOJIS.map((emoji) => {
          const taken = takenEmojis?.has(emoji);
          const isSelected = selected === emoji;
          return (
            <button
              key={`quick-${emoji}`}
              type="button"
              className={`emoji-cell ${isSelected ? 'selected' : ''} ${taken ? 'taken' : ''}`}
              onClick={() => onSelect(emoji)}
              disabled={taken}
              title={taken ? 'Already picked by another player' : `Pick ${emoji}`}
              aria-label={taken ? `${emoji} already taken` : `Pick ${emoji}`}
              aria-pressed={isSelected}
            >
              <span className="emoji-glyph">{emoji}</span>
              {isSelected && <span className="emoji-check" aria-hidden="true">✓</span>}
            </button>
          );
        })}
      </div>

      {!searchResults && EMOJI_CATEGORIES.length > 1 && (
        <div className="emoji-category-tabs" role="tablist" aria-label="Emoji categories">
          {EMOJI_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === category.id}
              className={`emoji-category-tab ${activeCategory === category.id ? 'active' : ''}`}
              onClick={() => setActiveCategory(category.id)}
              title={category.label}
            >
              <span aria-hidden="true">{CATEGORY_ICONS[category.id]}</span>
              <span className="emoji-category-label">{category.label}</span>
            </button>
          ))}
        </div>
      )}

      {searchResults && (
        <div className="emoji-grid" role="listbox" aria-label="Search results">
          {list.map((emoji) => {
            const taken = takenEmojis?.has(emoji);
            return (
              <button
                key={emoji}
                type="button"
                className={`emoji-cell ${selected === emoji ? 'selected' : ''} ${taken ? 'taken' : ''}`}
                onClick={() => onSelect(emoji)}
                disabled={taken}
                title={taken ? 'Already picked by another player' : emoji}
                aria-label={taken ? `${emoji} already taken` : `Pick ${emoji}`}
              >
                {emoji}
              </button>
            );
          })}
          {list.length === 0 && (
            <p className="emoji-empty-note">
              No token matched “{query}”. Pick one of the 10 CapitalLoop tokens above.
            </p>
          )}
        </div>
      )}

      {/* Direct-input confirmation: if the query itself is a valid emoji, offer it */}
      {query && !TOKEN_EMOJI_OPTIONS.includes(query as never) && !searchResults?.includes(query) && (
        <button
          type="button"
          className={`emoji-cell emoji-cell-direct ${selected === query ? 'selected' : ''}`}
          onClick={() => {
            onSelect(query.trim());
            setQuery('');
          }}
          title={`Use ${query} as your token`}
        >
          <span className="emoji-glyph">{query.slice(0, 8)}</span>
          <span className="emoji-cell-label">Use this</span>
        </button>
      )}
    </div>
  );
}
