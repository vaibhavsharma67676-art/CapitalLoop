import { useId } from 'react';

interface CapitalLoopLogoProps {
  variant?: 'full' | 'compact' | 'mark';
  size?: number;
  subtitle?: string;
  className?: string;
}

/**
 * CapitalLoop brand emblem — styled in Option 2 Navy, Cream & Coral.
 */
export function CapitalLoopLogo({
  variant = 'full',
  size = 42,
  subtitle,
  className = '',
}: CapitalLoopLogoProps) {
  const uid = useId().replace(/:/g, '');
  const creamGradId = `cl-cream-${uid}`;
  const coralGradId = `cl-coral-${uid}`;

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
        <linearGradient id={creamGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4EDE3" />
          <stop offset="100%" stopColor="#D9CEBE" />
        </linearGradient>
        <linearGradient id={coralGradId} x1="20" y1="12" x2="52" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF7B6C" />
          <stop offset="100%" stopColor="#FF6B5B" />
        </linearGradient>
      </defs>

      {/* Navy Frame with Cream Hairline */}
      <rect x="3" y="3" width="58" height="58" rx="16" className="cl-logo-bg" />
      <rect
        x="3.75"
        y="3.75"
        width="56.5"
        height="56.5"
        rx="15.25"
        stroke="#F4EDE3"
        strokeWidth="1.4"
        strokeOpacity="0.22"
      />

      {/* Strategy Loop Arc */}
      <path
        d="M44.5 19.5A17.8 17.8 0 1 0 47.4 40.8"
        stroke={`url(#${creamGradId})`}
        strokeWidth="4.4"
        strokeLinecap="round"
      />

      {/* Coral Compounding Arrowhead */}
      <path
        d="M41.5 14.2L49.4 17.4L45.2 24.8"
        stroke={`url(#${coralGradId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Twin Capital Bars */}
      <rect x="23.5" y="31" width="5.4" height="12.5" rx="1.6" className="cl-logo-bar-primary" />
      <rect x="31.5" y="24" width="5.4" height="19.5" rx="1.6" fill={`url(#${coralGradId})`} />
      <rect x="39.5" y="28.5" width="4.2" height="15" rx="1.5" fill="#F4EDE3" fillOpacity="0.55" />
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
          <span className="cl-logo-capital">Capital</span>
          <span className="cl-logo-loop">Loop</span>
        </div>
        {subtitle && <div className="cl-logo-subtitle">{subtitle}</div>}
      </div>
    </div>
  );
}
