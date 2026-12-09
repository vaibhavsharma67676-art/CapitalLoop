import { QUICK_PICK_EMOJIS } from '../data/emojiCatalog';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
  /** Emojis already used by other players in this room. */
  takenEmojis?: ReadonlySet<string>;
}

/**
 * Clean 5x2 grid for CapitalLoop's 10 curated token emojis.
 * No search bar, zero horizontal overflow, crisp corner checkmark badge.
 */
export function EmojiPicker({ selected, onSelect, takenEmojis }: EmojiPickerProps) {
  return (
    <div className="emoji-picker" role="group" aria-label="Choose your emoji token">
      <div className="emoji-quick-row emoji-master-grid" aria-label="CapitalLoop token options">
        {QUICK_PICK_EMOJIS.map((emoji) => {
          const taken = Boolean(takenEmojis?.has(emoji));
          const isSelected = selected === emoji;

          return (
            <button
              key={`token-${emoji}`}
              type="button"
              className={`emoji-cell ${isSelected ? 'selected' : ''} ${taken ? 'taken' : ''}`}
              onClick={() => onSelect(emoji)}
              disabled={taken}
              title={taken ? 'Already picked by another player' : `Pick ${emoji}`}
              aria-label={taken ? `${emoji} already taken` : `Pick ${emoji}`}
              aria-pressed={isSelected}
            >
              <span className="emoji-glyph">{emoji}</span>
              {isSelected && (
                <span className="emoji-check" aria-hidden="true">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
