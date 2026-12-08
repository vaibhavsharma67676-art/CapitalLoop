import type { TokenShapeId } from '@capitalloop/shared';
import type { CSSProperties } from 'react';

interface TokenGlyphProps {
  shape: TokenShapeId;
  size?: number;
}

export function TokenGlyph({ shape, size = 14 }: TokenGlyphProps) {
  switch (shape) {
    case 'shoe':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          {/* Premium shoe-shaped token glyph */}
          <path
            d="M3 16.5c0-1.4 0.9-2.4 2.2-2.7l8.2-2c1-0.25 1.6-0.7 2-1.6L17 6.5c0.4-1 1.3-1.6 2.4-1.4 1 0.2 1.6 1 1.6 2v6.2c0 1.2-0.9 2-2 2.2H4.4c-0.8 0-1.4-0.6-1.4-1.4Z"
            fill="currentColor"
            stroke="rgba(0,0,0,0.32)"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          <path
            d="M3.2 17.4h17.4"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.7"
            strokeLinecap="round"
          />
          <path
            d="M14 9.2c0.4-0.9 0.9-1.4 1.5-1.8"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="0.5"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'crown':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M3 18h18l-2-10-4.5 4L12 6l-2.5 6L5 8l-2 10Z" />
        </svg>
      );
    case 'diamond':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2 21 12l-9 10L3 12 12 2Z" />
        </svg>
      );
    case 'rocket':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2c3.5 2 6 6.2 6 10.5l-3 2.5v4l-3-2-3 2v-4l-3-2.5C6 8.2 8.5 4 12 2Z" />
        </svg>
      );
    case 'bolt':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M13 2 4 14h7l-1 8 10-12h-7l0-8Z" />
        </svg>
      );
    case 'anchor':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="5" r="2.2" />
          <line x1="12" y1="7.5" x2="12" y2="21" />
          <path d="M5 13a7 7 0 0 0 14 0" />
          <line x1="8" y1="11" x2="16" y2="11" />
        </svg>
      );
    case 'compass':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.5 8.5 13 13 8.5 15.5 11 11 15.5 8.5" fill="currentColor" />
        </svg>
      );
    case 'shield':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2 4 5v6c0 5.5 3.5 9.8 8 11 4.5-1.2 8-5.5 8-11V5l-8-3Z" />
        </svg>
      );
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
          <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2l-5-4.9 6.9-1L12 2Z" />
        </svg>
      );
  }
}

/**
 * Premium 😎 emoji player token — used on the board for every player.
 *
 * Every player uses the same 😎 sunglasses-emoji glyph; players are
 * distinguished by their assigned color, shown as a bold colored ring +
 * outer glow around a dark inner disc so the emoji stays crisp and
 * recognizable on every player color (including bright yellow/lime).
 *
 * `size` is the overall token diameter in pixels. The emoji glyph scales
 * proportionally. `isCurrent` adds a pulsing aura for the active mover.
 */
interface EmojiPlayerTokenProps {
  color: string;
  size?: number;
  isCurrent?: boolean;
  compact?: boolean;
  className?: string;
}

export function EmojiPlayerToken({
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
        😎
      </span>
    </div>
  );
}