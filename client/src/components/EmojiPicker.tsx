import { useDeferredValue, useMemo, useState } from 'react';
import { ALL_EMOJIS, EMOJI_CATEGORIES, QUICK_PICK_EMOJIS, emojiKeyword } from '../data/emojiCatalog';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
  /** Emojis already used by other players in this room. */
  takenEmojis?: ReadonlySet<string>;
}

const CATEGORY_ICONS: Record<string, string> = {
  smileys: '😀',
  people: '🧑',
  animals: '🐱',
  food: '🍕',
  activity: '🎮',
  travel: '✈️',
  objects: '🎩',
  symbols: '⚡',
  flags: '🏁',
};

/**
 * Universal emoji token picker — searchable, categorized, with a quick-pick
 * row and free direct input (paste or type any emoji). Runs entirely locally.
 */
export function EmojiPicker({ selected, onSelect, takenEmojis }: EmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState<string>('smileys');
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
          placeholder="Search or paste any emoji…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search emojis or paste any emoji directly"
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

      {/* Direct-input confirmation: if the query itself is a valid emoji, offer it */}
      {query && !searchResults?.includes(query) && (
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

      <div className="emoji-quick-row" aria-label="Quick picks">
        {QUICK_PICK_EMOJIS.map((emoji) => {
          const taken = takenEmojis?.has(emoji);
          return (
            <button
              key={`quick-${emoji}`}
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
      </div>

      {!searchResults && (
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

      <div className="emoji-grid" role="listbox" aria-label="Emoji options">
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
            No emoji matched “{query}”. Paste the emoji you want into the box above and press
            “Use this”.
          </p>
        )}
      </div>
    </div>
  );
}
