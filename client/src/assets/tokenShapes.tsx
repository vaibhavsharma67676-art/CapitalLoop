import type { CSSProperties } from 'react';

/**
 * Universal emoji player token.
 *
 * Every player picks ANY emoji as their token; the player color renders as a
 * bold colored ring + outer aura + dark inner disc so the emoji stays crisp
 * and readable on every player color (including bright yellow/lime).
 *
 * `size` is the overall token diameter in pixels. The emoji glyph scales
 * proportionally. `isCurrent` adds a pulsing aura for the active mover.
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
