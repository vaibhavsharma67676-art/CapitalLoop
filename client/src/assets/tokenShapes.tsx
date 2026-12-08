import type { TokenShapeId } from '@capitalloop/shared';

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
 * Premium 3D shoe-shaped player token SVG — used on the board for every player.
 * The shoe is filled with the player's color and includes subtle highlights,
 * shadows, a sole, laces, and a depth-gradient for the 3D miniature effect.
 */
interface ShoeTokenProps {
  color: string;
  size?: number;
  isCurrent?: boolean;
}

export function ShoeToken({ color, size = 22, isCurrent = false }: ShoeTokenProps) {
  const id = `shoe-${color.replace(/[^a-z0-9]/gi, '')}-${isCurrent ? 'a' : 'b'}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className="shoe-token-svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={color} stopOpacity="1" />
          <stop offset="55%" stopColor={color} stopOpacity="0.95" />
          <stop offset="100%" stopColor={color} stopOpacity="0.78" />
        </linearGradient>
        <linearGradient id={`${id}-sole`} x1="3" y1="22" x2="29" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1a1530" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#0b0f24" stopOpacity="0.96" />
        </linearGradient>
        <radialGradient id={`${id}-shine`} cx="0.32" cy="0.28" r="0.55">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ground shadow */}
      <ellipse cx="16" cy="27" rx="11" ry="2.2" fill="rgba(0,0,0,0.45)" />

      {/* Sole base */}
      <path
        d="M4 23.5c0-1 0.7-1.6 1.7-1.6h21.4c1 0 1.7 0.6 1.7 1.6 0 1-0.7 1.6-1.7 1.6H5.7c-1 0-1.7-0.6-1.7-1.6Z"
        fill={`url(#${id}-sole)`}
      />

      {/* Main shoe body */}
      <path
        d="M5 22.4c0-1.6 1-2.9 2.5-3.4l9.6-2.6c1.2-0.3 1.9-0.9 2.4-2L21 9.5c0.5-1.3 1.6-2 3-1.8 1.4 0.2 2.2 1.2 2.2 2.5v8.6c0 1.5-1 2.6-2.5 2.9H6.5c-0.9 0-1.5-0.6-1.5-1.5Z"
        fill={`url(#${id}-body)`}
        stroke="rgba(0,0,0,0.45)"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />

      {/* Heel counter */}
      <path
        d="M21 9.5c0.4-1.2 1.4-1.9 2.7-1.7 0.8 0.1 1.4 0.6 1.7 1.3-0.5 0.4-0.9 1-1.2 1.7l-1.4 3.4c-0.4 1-1 1.6-2 2l-1.4 0.4c0.5-0.5 0.9-1.1 1.2-1.9L21 9.5Z"
        fill="rgba(255,255,255,0.10)"
      />

      {/* Highlight sheen */}
      <path
        d="M5 22.4c0-1.6 1-2.9 2.5-3.4l9.6-2.6c1.2-0.3 1.9-0.9 2.4-2L21 9.5c0.5-1.3 1.6-2 3-1.8 1.4 0.2 2.2 1.2 2.2 2.5v8.6c0 1.5-1 2.6-2.5 2.9H6.5c-0.9 0-1.5-0.6-1.5-1.5Z"
        fill={`url(#${id}-shine)`}
      />

      {/* Lace eyelets + laces */}
      <circle cx="14.2" cy="13.8" r="0.55" fill="rgba(255,255,255,0.85)" />
      <circle cx="16.4" cy="13.1" r="0.55" fill="rgba(255,255,255,0.85)" />
      <circle cx="18.4" cy="12.4" r="0.55" fill="rgba(255,255,255,0.85)" />
      <path
        d="M14 13.8L16.4 13.1L18.4 12.4"
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="0.4"
        strokeLinecap="round"
        fill="none"
      />

      {/* Active player highlight ring */}
      {isCurrent && (
        <circle
          cx="16"
          cy="16"
          r="14.5"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="0.6"
          strokeDasharray="2 1.4"
          fill="none"
          opacity="0.85"
        />
      )}
    </svg>
  );
}