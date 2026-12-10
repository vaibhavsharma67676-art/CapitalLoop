import type { CSSProperties } from 'react';

interface TokenEmojiGlyphProps {
  emoji: string;
  size?: number;
  className?: string;
}

/**
 * Cross-platform crisp SVG vector renderer for all 10 player emojis & 8 bot emojis.
 * Guarantees vivid, sharp tokens on Windows 7, Linux, Android, Mac & iPhone
 * (zero missing-glyph boxes / tofu squares).
 */
export function TokenEmojiGlyph({ emoji, size = 18, className = '' }: TokenEmojiGlyphProps) {
  const normalized = emoji.replace(/\uFE0F/g, '').trim();
  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    className: `token-emoji-svg ${className}`.trim(),
    'aria-hidden': true as const,
  };

  switch (normalized) {
    // 😎 Cool Sunglasses
    case '😎':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="16" r="13.5" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.2" />
          <rect x="4.5" y="10.5" width="10.2" height="6.2" rx="2.2" fill="#0F172A" />
          <rect x="17.3" y="10.5" width="10.2" height="6.2" rx="2.2" fill="#0F172A" />
          <path d="M14.7 13h2.6M3.2 12.2h1.6M27.2 12.2h1.6" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M6.8 12.6l2.4-1.1M19.6 12.6l2.4-1.1" stroke="#38BDF8" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M11 21.2c1.4 1.8 3 2.5 5 2.5s3.6-.7 5-2.5" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 🫅 Royal Crown / Person with Crown
    case '🫅':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="19" r="9.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.1" />
          <path d="M8 12.5 10.2 5.5 16 9.5 21.8 5.5 24 12.5H8Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="16" cy="10.2" r="1.3" fill="#EF4444" />
          <circle cx="12.6" cy="18.2" r="1.4" fill="#1E293B" />
          <circle cx="19.4" cy="18.2" r="1.4" fill="#1E293B" />
          <path d="M13 22.8c1.7 1.4 4.3 1.4 6 0" stroke="#92400E" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    // 😸 Grinning Cat
    case '😸':
      return (
        <svg {...svgProps}>
          <path d="M6 12 8.2 4.8l5.5 4.2h4.6l5.5-4.2L26 12c1.5 2 2.2 4.3 2.2 6.8C28.2 24.5 23 28 16 28S3.8 24.5 3.8 18.8C3.8 16.3 4.5 14 6 12Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M9.6 16.4c1-1.3 2.4-1.3 3.4 0M19 16.4c1-1.3 2.4-1.3 3.4 0" stroke="#1E293B" strokeWidth="1.9" strokeLinecap="round" />
          <polygon points="16,18.2 14.3,20.2 17.7,20.2" fill="#FB7185" />
          <path d="M11.5 22.4c1.3 2 7.7 2 9 0" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    // 🍄 Mushroom
    case '🍄':
      return (
        <svg {...svgProps}>
          <path d="M11.5 17h9l1.2 9.2c.2 1.4-.9 2.6-2.3 2.6h-6.8c-1.4 0-2.5-1.2-2.3-2.6L11.5 17Z" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" />
          <path d="M4.2 17.5C4.2 10 9.5 4.2 16 4.2S27.8 10 27.8 17.5c0 1.4-1.1 2.2-2.5 2.2H6.7c-1.4 0-2.5-.8-2.5-2.2Z" fill="#EF4444" stroke="#991B1B" strokeWidth="1.2" />
          <circle cx="11" cy="11.5" r="2.3" fill="#FFFBEB" />
          <circle cx="20.5" cy="10.5" r="2.1" fill="#FFFBEB" />
          <circle cx="16.2" cy="15.2" r="1.8" fill="#FFFBEB" />
        </svg>
      );

    // 🏵️ Rosette Flower
    case '🏵':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="7.5" r="4.3" fill="#FB923C" />
          <circle cx="24.2" cy="13.2" r="4.3" fill="#F97316" />
          <circle cx="21.2" cy="22.8" r="4.3" fill="#FB923C" />
          <circle cx="10.8" cy="22.8" r="4.3" fill="#F97316" />
          <circle cx="7.8" cy="13.2" r="4.3" fill="#FB923C" />
          <circle cx="16" cy="16" r="5.4" fill="#FACC15" stroke="#B45309" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="2.2" fill="#FEF08A" />
        </svg>
      );

    // 🧭 Compass
    case '🧭':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="16" r="13" fill="#E2E8F0" stroke="#F59E0B" strokeWidth="2.4" />
          <circle cx="16" cy="16" r="9.5" fill="#1E293B" />
          <polygon points="21.5,10.5 17.6,17.6 14.4,14.4" fill="#EF4444" />
          <polygon points="10.5,21.5 14.4,14.4 17.6,17.6" fill="#F8FAFC" />
          <circle cx="16" cy="16" r="1.6" fill="#F59E0B" />
        </svg>
      );

    // 🗿 Moai Statue
    case '🗿':
      return (
        <svg {...svgProps}>
          <path d="M10.5 4.5h11l2.5 8.5-1.5 14.5h-13L8 13l2.5-8.5Z" fill="#94A3B8" stroke="#475569" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M10.2 11.2h11.6" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16 11.5v7.5l2.2 1.2h-4.4l2.2-1.2" stroke="#334155" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12.2 23.2h7.6" stroke="#334155" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 🔔 Bell
    case '🔔':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="25.5" r="2.6" fill="#B45309" />
          <path d="M16 5c-5 0-8 3.6-8 8.8v4.6L5.5 22v1.6h21V22L24 18.4v-4.6C24 8.6 21 5 16 5Z" fill="#FACC15" stroke="#B45309" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M12 10.2c1-1.3 2.3-2 4-2" stroke="#FEF9C3" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    // 🧿 Nazar Amulet
    case '🧿':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="16" r="13.2" fill="#1D4ED8" stroke="#1E3A8A" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="9.2" fill="#F8FAFC" />
          <circle cx="16" cy="16" r="6" fill="#38BDF8" />
          <circle cx="16" cy="16" r="3" fill="#0F172A" />
          <circle cx="14.2" cy="14" r="1.2" fill="#FFFFFF" />
        </svg>
      );

    // 🚩 Red Flag
    case '🚩':
      return (
        <svg {...svgProps}>
          <path d="M9 5v22" stroke="#CBD5E1" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M10.2 6.2 26 11.8 10.2 18V6.2Z" fill="#EF4444" stroke="#B91C1C" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );

    // 🤖 Robot (Bot)
    case '🤖':
      return (
        <svg {...svgProps}>
          <path d="M16 4.5v3.5" stroke="#94A3B8" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="16" cy="4.2" r="2" fill="#FF6B5B" />
          <rect x="6" y="8.5" width="20" height="17" rx="4.5" fill="#94A3B8" stroke="#475569" strokeWidth="1.4" />
          <rect x="9.5" y="12.5" width="13" height="5.5" rx="2" fill="#0F172A" />
          <circle cx="13" cy="15.2" r="1.8" fill="#38BDF8" />
          <circle cx="19" cy="15.2" r="1.8" fill="#38BDF8" />
          <path d="M11.5 21.5h9" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 🧠 Brain (Bot)
    case '🧠':
      return (
        <svg {...svgProps}>
          <path d="M15.5 7.5C11 7.5 7.5 10.8 7.5 15c0 1.4.4 2.7 1.1 3.8-.4 1-.6 2-.6 3 0 2.8 2.2 4.7 5.2 4.7h2.3V7.5Z" fill="#F472B6" stroke="#BE185D" strokeWidth="1.2" />
          <path d="M16.5 7.5c4.5 0 8 3.3 8 7.5 0 1.4-.4 2.7-1.1 3.8.4 1 .6 2 .6 3 0 2.8-2.2 4.7-5.2 4.7h-2.3V7.5Z" fill="#FB7185" stroke="#BE185D" strokeWidth="1.2" />
          <path d="M11 13.5c1.5 0 2.2 1 2.2 2M21 13.5c-1.5 0-2.2 1-2.2 2" stroke="#FCE7F3" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    // ⚙️ Gear (Bot)
    case '⚙':
      return (
        <svg {...svgProps}>
          <circle cx="16" cy="16" r="10.5" stroke="#94A3B8" strokeWidth="3.5" strokeDasharray="4.5 3.7" />
          <circle cx="16" cy="16" r="7.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1.4" />
          <circle cx="16" cy="16" r="3.2" fill="#1E293B" />
        </svg>
      );

    // 🛰️ Satellite (Bot)
    case '🛰':
      return (
        <svg {...svgProps}>
          <rect x="4.5" y="13" width="7" height="6" rx="1.2" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.2" />
          <rect x="20.5" y="13" width="7" height="6" rx="1.2" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.2" />
          <rect x="12.2" y="11" width="7.6" height="10" rx="2" fill="#E2E8F0" stroke="#475569" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="2" fill="#F59E0B" />
        </svg>
      );

    // 🔋 Battery (Bot)
    case '🔋':
      return (
        <svg {...svgProps}>
          <rect x="13" y="4.5" width="6" height="2.6" rx="1" fill="#CBD5E1" />
          <rect x="8.5" y="7" width="15" height="20.5" rx="2.8" fill="#1E293B" stroke="#CBD5E1" strokeWidth="1.6" />
          <rect x="11" y="10" width="10" height="15" rx="1.4" fill="#22C55E" />
        </svg>
      );

    // 🧲 Magnet (Bot)
    case '🧲':
      return (
        <svg {...svgProps}>
          <path d="M9 7v9.5a7 7 0 0 0 14 0V7" stroke="#EF4444" strokeWidth="5.2" strokeLinecap="butt" />
          <rect x="6.4" y="6.5" width="5.2" height="4.2" fill="#E2E8F0" />
          <rect x="20.4" y="6.5" width="5.2" height="4.2" fill="#E2E8F0" />
        </svg>
      );

    // 👾 Alien Invader (Bot)
    case '👾':
      return (
        <svg {...svgProps}>
          <rect x="7" y="10" width="18" height="11" rx="3" fill="#A855F7" stroke="#6B21A8" strokeWidth="1.2" />
          <rect x="10.5" y="13.5" width="3" height="3" rx="0.6" fill="#FEF08A" />
          <rect x="18.5" y="13.5" width="3" height="3" rx="0.6" fill="#FEF08A" />
          <path d="M10 10 8 6.5M22 10l2-3.5M10 21l-2 4M22 21l2 4" stroke="#A855F7" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    // 🖥️ Desktop Monitor (Bot)
    case '🖥':
      return (
        <svg {...svgProps}>
          <rect x="5" y="7" width="22" height="15" rx="2.5" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.8" />
          <rect x="7.5" y="9.5" width="17" height="10" rx="1.2" fill="#38BDF8" />
          <path d="M12 25.5h8M16 22v3.5" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <span
          className={`emoji-player-token-face ${className}`.trim()}
          style={{ fontSize: Math.round(size * 0.92), lineHeight: 1 }}
          aria-hidden="true"
        >
          {emoji}
        </span>
      );
  }
}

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
      <TokenEmojiGlyph emoji={emoji} size={Math.max(11, Math.round(size * 0.68))} />
    </div>
  );
}
