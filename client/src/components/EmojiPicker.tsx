import { TokenEmojiGlyph } from '../assets/tokenShapes';
import { QUICK_PICK_EMOJIS } from '../data/emojiCatalog';

interface EmojiPickerProps {
  selected: string;
  onSelect: (emoji: string) => void;
  /** Emojis already used by other players in this room. */
  takenEmojis?: ReadonlySet<string>;
}

/**
 * Clean 10-option emoji token grid (5x2 on desktop & mobile).
 * Uses inline vector SVG glyphs so every token looks identical on Windows 7, Linux, Mac & Mobile.
 */
export function EmojiPicker({ selected, onSelect, takenEmojis }: EmojiPickerProps) {
  return (
    <div className="emoji-picker" role="group" aria-label="Choose your emoji token">
      <div className="emoji-quick-row emoji-master-grid" aria-label="CapitalLoop token options">
        {QUICK_PICK_EMOJIS.map((emoji) => {
          const taken = takenEmojis?.has(emoji);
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
              <span className="emoji-glyph">
                <TokenEmojiGlyph emoji={emoji} size={22} />
              </span>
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
