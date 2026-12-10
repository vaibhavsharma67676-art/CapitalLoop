import { memo, useId } from 'react';

interface BrandLogoProps {
  brandKey: string;
  brandColor?: string;
  badgeCode?: string;
  size?: number;
  className?: string;
  circular?: boolean;
}

interface BrandBadgeSpec {
  monogram: string;
  bg: string;
  fg?: string;
  accent?: string;
  shape?: 'circle' | 'rounded' | 'shield';
}

const BRAND_SPECS: Record<string, BrandBadgeSpec> = {
  // Board 2: Indian & Global Corporate Brands
  zomato: { monogram: 'Z', bg: '#E23744', fg: '#FFFFFF', shape: 'rounded' },
  swiggy: { monogram: 'S', bg: '#FC8019', fg: '#FFFFFF', shape: 'rounded' },
  indigo: { monogram: '6E', bg: '#1E3A8A', fg: '#FFFFFF', shape: 'rounded' },
  jio: { monogram: 'Jio', bg: '#0A2885', fg: '#FFFFFF', shape: 'circle' },
  airtel: { monogram: 'a', bg: '#E40000', fg: '#FFFFFF', shape: 'circle' },
  paytm: { monogram: 'P', bg: '#00BAF2', fg: '#002E6E', shape: 'rounded' },
  flipkart: { monogram: 'f', bg: '#2874F0', fg: '#FFE500', shape: 'rounded' },
  tatapower: { monogram: 'TP', bg: '#0284C7', fg: '#FFFFFF', shape: 'circle' },
  walmart: { monogram: 'W', bg: '#0071CE', fg: '#FFC220', shape: 'rounded' },
  amazon: { monogram: 'a', bg: '#131921', fg: '#FF9900', shape: 'rounded' },
  airindia: { monogram: 'AI', bg: '#B91C1C', fg: '#FDE047', shape: 'rounded' },
  tata: { monogram: 'T', bg: '#1D4ED8', fg: '#FFFFFF', shape: 'circle' },
  mahindra: { monogram: 'M', bg: '#DC2626', fg: '#FFFFFF', shape: 'rounded' },
  suzuki: { monogram: 'S', bg: '#1D4ED8', fg: '#FFFFFF', shape: 'rounded' },
  toyota: { monogram: 'T', bg: '#EB0A1E', fg: '#FFFFFF', shape: 'circle' },
  bmw: { monogram: 'BMW', bg: '#0F172A', fg: '#38BDF8', shape: 'circle' },
  tesla: { monogram: 'T', bg: '#CC0000', fg: '#FFFFFF', shape: 'shield' },
  emirates: { monogram: 'EK', bg: '#D71921', fg: '#FFFFFF', shape: 'rounded' },
  netflix: { monogram: 'N', bg: '#141414', fg: '#E50914', shape: 'rounded' },
  spotify: { monogram: 'S', bg: '#1DB954', fg: '#0A0A0A', shape: 'circle' },
  jiofiber: { monogram: 'JF', bg: '#0891B2', fg: '#FFFFFF', shape: 'circle' },
  disney: { monogram: 'D', bg: '#113CCF', fg: '#FFFFFF', shape: 'circle' },
  hdfc: { monogram: 'H', bg: '#004C8F', fg: '#FFFFFF', accent: '#ED232A', shape: 'rounded' },
  sbi: { monogram: 'SBI', bg: '#1D4ED8', fg: '#FFFFFF', shape: 'circle' },
  jpmorgan: { monogram: 'JPM', bg: '#5C4033', fg: '#FDE68A', shape: 'rounded' },
  qatar: { monogram: 'QR', bg: '#5C0632', fg: '#FFFFFF', shape: 'rounded' },
  google: { monogram: 'G', bg: '#FFFFFF', fg: '#4285F4', shape: 'circle' },
  apple: { monogram: 'A', bg: '#1E293B', fg: '#F8FAFC', shape: 'rounded' },

  // Board 3: Indian & Global Luxury & Prestige Brands
  taj: { monogram: 'TAJ', bg: '#1C1917', fg: '#D4AF37', shape: 'rounded' },
  oberoi: { monogram: 'O', bg: '#292524', fg: '#FBBF24', shape: 'circle' },
  vistara: { monogram: 'V', bg: '#581C87', fg: '#FDE68A', shape: 'rounded' },
  tanishq: { monogram: 'T', bg: '#78350F', fg: '#FDE68A', shape: 'circle' },
  sabyasachi: { monogram: 'SB', bg: '#7F1D1D', fg: '#FDE68A', shape: 'rounded' },
  raymond: { monogram: 'R', bg: '#B91C1C', fg: '#FFFFFF', shape: 'rounded' },
  omega: { monogram: 'Ω', bg: '#18181B', fg: '#F87171', shape: 'circle' },
  monaco: { monogram: 'MC', bg: '#B45309', fg: '#FEF3C7', shape: 'circle' },
  rolex: { monogram: '♛', bg: '#006039', fg: '#FACC15', shape: 'shield' },
  patek: { monogram: 'PP', bg: '#1E1B4B', fg: '#FBBF24', shape: 'shield' },
  netjets: { monogram: 'NJ', bg: '#0369A1', fg: '#FFFFFF', shape: 'rounded' },
  gucci: { monogram: 'GG', bg: '#14532D', fg: '#FDE047', shape: 'rounded' },
  chanel: { monogram: 'CC', bg: '#09090B', fg: '#FFFFFF', shape: 'circle' },
  lv: { monogram: 'LV', bg: '#451A03', fg: '#FCD34D', shape: 'rounded' },
  porsche: { monogram: 'P', bg: '#B45309', fg: '#FEF08A', shape: 'shield' },
  lamborghini: { monogram: 'L', bg: '#18181B', fg: '#FACC15', shape: 'shield' },
  ferrari: { monogram: 'F', bg: '#DC2626', fg: '#FDE047', shape: 'shield' },
  ritz: { monogram: 'RC', bg: '#1E3A8A', fg: '#FDE68A', shape: 'circle' },
  fourseasons: { monogram: 'FS', bg: '#064E3B', fg: '#A7F3D0', shape: 'circle' },
  swissvault: { monogram: '+', bg: '#B91C1C', fg: '#FFFFFF', shape: 'rounded' },
  burj: { monogram: 'B', bg: '#0284C7', fg: '#E0F2FE', shape: 'shield' },
  bo: { monogram: 'B&O', bg: '#1E293B', fg: '#E2E8F0', shape: 'circle' },
  leica: { monogram: 'L', bg: '#E11D48', fg: '#FFFFFF', shape: 'circle' },
  hermes: { monogram: 'H', bg: '#EA580C', fg: '#FFFFFF', shape: 'rounded' },
  singaporeair: { monogram: 'SQ', bg: '#1E3A8A', fg: '#FBBF24', shape: 'rounded' },
  rollsroyce: { monogram: 'RR', bg: '#3B0764', fg: '#F3E8FF', shape: 'rounded' },
  bugatti: { monogram: 'EB', bg: '#1D4ED8', fg: '#FFFFFF', shape: 'circle' },
};

/**
 * Crisp, zero-network-cost SVG brand mark for Board 2 & Board 3 tiles, deeds, and modals.
 * Automatically renders full-bleed circular inside board tile badges (`tile-brand-logo`).
 */
export const BrandLogo = memo(function BrandLogo({
  brandKey,
  brandColor,
  badgeCode,
  size = 18,
  className = 'brand-logo-svg',
  circular,
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const clipId = `brand-circle-${brandKey}-${uid}`;
  const isCircular = circular ?? className.includes('tile-brand-logo');

  const spec = BRAND_SPECS[brandKey] ?? {
    monogram: (badgeCode ?? brandKey.slice(0, 2)).toUpperCase(),
    bg: brandColor ?? '#334155',
    fg: '#FFFFFF',
    shape: 'rounded' as const,
  };

  const fg = spec.fg ?? '#FFFFFF';
  const textLen = spec.monogram.length;
  const fontSize = isCircular
    ? textLen >= 3
      ? 8.4
      : textLen === 2
        ? 11.2
        : 14.5
    : textLen >= 3
      ? 8.2
      : textLen === 2
        ? 10.5
        : 13.5;

  if (isCircular) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        preserveAspectRatio="xMidYMid slice"
        className={className}
        role="img"
        aria-label={`${brandKey} brand emblem`}
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="12" cy="12" r="12" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <circle cx="12" cy="12" r="12" fill={spec.bg} />

          {brandKey === 'amazon' && (
            <path
              d="M6.2 16.5Q12 19.6 17.8 16.2"
              fill="none"
              stroke="#FF9900"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          )}
          {brandKey === 'spotify' && (
            <g fill="none" stroke="#0A0A0A" strokeWidth="1.7" strokeLinecap="round">
              <path d="M5.8 9Q12 7.2 18.2 9.2" />
              <path d="M7.1 12.6Q12 11.2 16.9 12.8" />
              <path d="M8.5 16Q12 15 15.5 16.2" />
            </g>
          )}
          {brandKey === 'hdfc' && (
            <circle cx="12" cy="12" r="9.6" fill="none" stroke="#ED232A" strokeWidth="1.7" />
          )}
          {brandKey === 'google' && (
            <circle
              cx="12"
              cy="12"
              r="10.2"
              fill="none"
              stroke="#EA4335"
              strokeWidth="1.8"
              strokeDasharray="16 48"
            />
          )}

          {brandKey !== 'spotify' && (
            <text
              x="12"
              y={brandKey === 'amazon' ? '13.4' : '15.8'}
              textAnchor="middle"
              fill={fg}
              fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
              fontWeight="900"
              fontSize={fontSize}
              letterSpacing={textLen >= 3 ? '-0.45' : '0'}
            >
              {spec.monogram}
            </text>
          )}
        </g>
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label={`${brandKey} brand emblem`}
    >
      {spec.shape === 'circle' ? (
        <circle
          cx="12"
          cy="12"
          r="11"
          fill={spec.bg}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.1"
        />
      ) : spec.shape === 'shield' ? (
        <path
          d="M12 1.5L21 4.8V11.8C21 17 17 20.6 12 22.5C7 20.6 3 17 3 11.8V4.8L12 1.5Z"
          fill={spec.bg}
          stroke="rgba(255,255,255,0.3)"
          strokeWidth="1.1"
        />
      ) : (
        <rect
          x="1.2"
          y="1.2"
          width="21.6"
          height="21.6"
          rx="5.5"
          fill={spec.bg}
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.1"
        />
      )}

      {brandKey === 'amazon' && (
        <path
          d="M6.5 16.4Q12 19.2 17.5 16.1"
          fill="none"
          stroke="#FF9900"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {brandKey === 'spotify' && (
        <g fill="none" stroke="#0A0A0A" strokeWidth="1.55" strokeLinecap="round">
          <path d="M6.5 9.2Q12 7.5 17.5 9.4" />
          <path d="M7.6 12.6Q12 11.3 16.4 12.8" />
          <path d="M8.8 15.8Q12 14.9 15.2 16" />
        </g>
      )}
      {brandKey === 'hdfc' && (
        <rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="#ED232A" strokeWidth="1.5" />
      )}
      {brandKey === 'google' && (
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="#EA4335" strokeWidth="1.6" strokeDasharray="16 44" />
      )}

      {brandKey !== 'spotify' && (
        <text
          x="12"
          y={brandKey === 'amazon' ? '13.4' : '15.2'}
          textAnchor="middle"
          fill={fg}
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          fontWeight="900"
          fontSize={fontSize}
          letterSpacing={textLen >= 3 ? '-0.4' : '0'}
        >
          {spec.monogram}
        </text>
      )}
    </svg>
  );
});
