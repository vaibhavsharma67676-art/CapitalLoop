import { HOTEL_LEVEL, MAX_HOUSES_BEFORE_HOTEL } from '@capitalloop/shared';
import { memo } from 'react';

interface HouseIndicatorsProps {
  houses: number;
}

function HouseIcon() {
  return (
    <svg className="house-svg" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2L1.8 7.1V13.8C1.8 14.2 2.1 14.6 2.6 14.6H13.4C13.9 14.6 14.2 14.2 14.2 13.8V7.1L8 2Z"
        fill="#22c55e"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <rect x="6.5" y="9.3" width="3" height="5.3" rx="0.6" fill="#052e16" />
      <path
        d="M1.3 7.4L8 1.7L14.7 7.4"
        stroke="#dcfce7"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HotelIcon() {
  return (
    <svg className="hotel-svg" viewBox="0 0 20 16" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="3"
        width="16"
        height="11.8"
        rx="2"
        fill="#f43f5e"
        stroke="rgba(255,255,255,0.92)"
        strokeWidth="1.15"
      />
      <path
        d="M5.5 3V1.7C5.5 1.3 5.8 1 6.2 1H13.8C14.2 1 14.5 1.3 14.5 1.7V3"
        fill="#fbbf24"
        stroke="rgba(255,255,255,0.9)"
        strokeWidth="0.9"
      />
      <rect x="4.6" y="5.4" width="2.2" height="2" rx="0.4" fill="#fef08a" />
      <rect x="8.9" y="5.4" width="2.2" height="2" rx="0.4" fill="#fef08a" />
      <rect x="13.2" y="5.4" width="2.2" height="2" rx="0.4" fill="#fef08a" />
      <rect x="4.6" y="8.8" width="2.2" height="2" rx="0.4" fill="#fef08a" />
      <rect x="13.2" y="8.8" width="2.2" height="2" rx="0.4" fill="#fef08a" />
      <rect x="8.5" y="9.2" width="3" height="5.6" rx="0.6" fill="#4c0519" />
    </svg>
  );
}

export const HouseIndicators = memo(function HouseIndicators({ houses }: HouseIndicatorsProps) {
  if (!Number.isFinite(houses) || houses <= 0) return null;

  if (houses >= HOTEL_LEVEL) {
    return (
      <span
        key="hotel-5"
        className="house-indicators hotel-state building-pop"
        title="Hotel"
        aria-label="1 Hotel"
      >
        <HotelIcon />
      </span>
    );
  }

  const houseCount = Math.min(Math.floor(houses), MAX_HOUSES_BEFORE_HOTEL);

  return (
    <span
      key={`houses-${houseCount}`}
      className="house-indicators building-pop"
      title={`${houseCount} house${houseCount > 1 ? 's' : ''}`}
      aria-label={`${houseCount} house${houseCount > 1 ? 's' : ''}`}
    >
      {Array.from({ length: houseCount }).map((_, index) => (
        <HouseIcon key={index} />
      ))}
    </span>
  );
});
