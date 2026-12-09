import { useId } from 'react';

interface CapitalLoopLogoProps {
  variant?: 'full' | 'compact' | 'mark';
  size?: number;
  subtitle?: string;
  className?: string;
}

/**
 * Original CapitalLoop brand mark:
 * Combines a precision capital-growth ring (the endless strategy loop),
 * twin architectural asset towers, and an upward orbital vector arrow.
 * Crisp at favicon, mobile header, lobby, and hero scales in both Dark & Light themes.
 */
export function CapitalLoopLogo({
  variant = 'full',
  size = 42,
  subtitle,
  className = '',
}: CapitalLoopLogoProps) {
  const uid = useId().replace(/:/g, '');
  const ringGradId = `cl-ring-${uid}`;
  const goldGradId = `cl-gold-${uid}`;

  const markSvg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className="cl-logo-mark"
      role="img"
      aria-label="CapitalLoop emblem"
    >
      <defs>
        <linearGradient id={ringGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="55%" stopColor="#0ea5e9" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
        <linearGradient id={goldGradId} x1="20" y1="12" x2="52" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {/* Precision rounded frame */}
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        className="cl-logo-bg"
      />
      <rect
        x="3.75"
        y="3.75"
        width="56.5"
        height="56.5"
        rx="15.25"
        stroke={`url(#${ringGradId})`}
        strokeWidth="1.5"
        strokeOpacity="0.55"
      />

      {/* Continuous Strategy Loop Arc */}
      <path
        d="M44.5 19.5A17.8 17.8 0 1 0 47.4 40.8"
        stroke={`url(#${ringGradId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />

      {/* Directional Compounding Arrowhead */}
      <path
        d="M41.5 14.2L49.4 17.4L45.2 24.8"
        stroke={`url(#${goldGradId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Twin Real-Estate & Capital Bars inside Loop */}
      <rect x="23" y="31" width="5.6" height="12.5" rx="1.6" className="cl-logo-bar-primary" />
      <rect x="31" y="24" width="5.6" height="19.5" rx="1.6" fill={`url(#${ringGradId})`} />
      <rect x="39" y="28.5" width="4.4" height="15" rx="1.5" fill={`url(#${goldGradId})`} />
    </svg>
  );

  if (variant === 'mark') {
    return markSvg;
  }

  return (
    <div className={`cl-logo cl-logo-${variant} ${className}`.trim()}>
      {markSvg}
      <div className="cl-logo-copy">
        <div className="cl-logo-wordmark">
          <span className="cl-logo-capital">CAPITAL</span>
          <span className="cl-logo-loop">LOOP</span>
        </div>
        {subtitle && <div className="cl-logo-subtitle">{subtitle}</div>}
      </div>
    </div>
  );
}
