import type { CSSProperties } from 'react';

interface TokenEmojiGlyphProps {
  emoji: string;
  size?: number;
  className?: string;
}

/**
 * Renders the original native emoji character everywhere (Lobby, Player List,
 * Emoji Picker & Trade Modal) while keeping existing imports intact.
 */
export function TokenEmojiGlyph({ emoji, size = 18, className = '' }: TokenEmojiGlyphProps) {
  return (
    <span
      className={`emoji-player-token-face ${className}`.trim()}
      style={{
        fontSize: size,
        lineHeight: 1,
        display: 'inline-block',
        fontFamily: "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', 'Segoe UI', sans-serif",
      }}
      aria-hidden="true"
    >
      {emoji}
    </span>
  );
}

/**
 * Original universal emoji player token.
 */
interface EmojiPlayerTokenProps {
  emoji: string;
  color: string;
  size?: number;
  isCurrent?: boolean;
  compact?: boolean;
  className?: string;
}

export function EmojiPlayerToken({
  emoji,
  color,
  size = 28,
  isCurrent = false,
  compact = false,
  className = '',
}: EmojiPlayerTokenProps) {
  return (
    <div
      className={[
        'emoji-player-token',
        isCurrent ? 'active-mover' : '',
        compact ? 'compact-token' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={
        {
          width: size,
          height: size,
          '--token-color': color,
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <span
        className="emoji-player-token-face"
        style={{ fontSize: Math.round(size * 0.64) }}
      >
        {emoji}
      </span>
    </div>
  );
}
