import { HOTEL_LEVEL, MAX_HOUSES_BEFORE_HOTEL } from '@capitalloop/shared';

interface HouseIndicatorsProps {
  houses: number;
}

function HouseIcon() {
  return (
    <svg
      className="house-svg"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 2L1.8 7.2V14C1.8 14.4 2.1 14.7 2.5 14.7H13.5C13.9 14.7 14.2 14.4 14.2 14V7.2L8 2Z"
        fill="#111111"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="6.4" y="9.2" width="3.2" height="4.8" rx="0.6" fill="#ffffff" />
      <path
        d="M1.2 7.5L8 1.7L14.8 7.5"
        stroke="#111111"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HotelIcon() {
  return (
    <svg
      className="hotel-svg"
      viewBox="0 0 20 16"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="1.8"
        y="3"
        width="16.4"
        height="11.8"
        rx="1.8"
        fill="#111111"
        stroke="#ffffff"
        strokeWidth="1.2"
      />
      <path
        d="M5.5 3V1.7C5.5 1.3 5.8 1 6.2 1H13.8C14.2 1 14.5 1.3 14.5 1.7V3"
        fill="#111111"
        stroke="#ffffff"
        strokeWidth="1"
      />
      <rect x="4.5" y="5.3" width="2.3" height="2.1" rx="0.4" fill="#ffffff" />
      <rect x="8.85" y="5.3" width="2.3" height="2.1" rx="0.4" fill="#ffffff" />
      <rect x="13.2" y="5.3" width="2.3" height="2.1" rx="0.4" fill="#ffffff" />
      <rect x="4.5" y="8.8" width="2.3" height="2.1" rx="0.4" fill="#ffffff" />
      <rect x="13.2" y="8.8" width="2.3" height="2.1" rx="0.4" fill="#ffffff" />
      <rect x="8.5" y="9.2" width="3" height="5" rx="0.6" fill="#ffffff" />
    </svg>
  );
}

export function HouseIndicators({ houses }: HouseIndicatorsProps) {
  if (!Number.isFinite(houses) || houses <= 0) return null;

  // Strictly replace 4 houses with 1 hotel icon at HOTEL_LEVEL (5)
  if (houses >= HOTEL_LEVEL) {
    return (
      <span className="house-indicators hotel-state" title="Hotel" aria-label="1 Hotel">
        <HotelIcon />
      </span>
    );
  }

  // Strictly clamp to 1..4 matching actual house count
  const houseCount = Math.min(Math.floor(houses), MAX_HOUSES_BEFORE_HOTEL);

  return (
    <span
      className="house-indicators"
      title={`${houseCount} house${houseCount > 1 ? 's' : ''}`}
      aria-label={`${houseCount} house${houseCount > 1 ? 's' : ''}`}
    >
      {Array.from({ length: houseCount }).map((_, index) => (
        <HouseIcon key={index} />
      ))}
    </span>
  );
}
