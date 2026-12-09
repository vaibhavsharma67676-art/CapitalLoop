import {
  HOTEL_LEVEL,
  isPurchasableTile,
  type BoardTile as BoardTileData,
} from '@capitalloop/shared';
import { memo, type CSSProperties } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import {
  ChestIcon,
  PlaneIcon,
  SolarSunIcon,
  TileCategoryIcon,
  WaterDropIcon,
} from '../assets/icons';
import { HouseIndicators } from './HouseIndicators';

export type BoardEdge = 'top' | 'right' | 'bottom' | 'left';

interface BoardTileProps {
  tile: BoardTileData;
  edge: BoardEdge;
  gridColumn: number;
  gridRow: number;
  houses: number;
  mortgaged: boolean;
  ownerColor: string | null;
  ownerName: string | null;
  onInspect: (tileId: number) => void;
}

/**
 * CapitalLoop — Premium Property Tile (image-reference layout).
 *
 * Layout (per-edge rotated so content faces the board center):
 *   ┌──────────────────────┐
 *   │  OWNER / GROUP BAND  │  ← TOP: 25-30% of tile height, full width
 *   │  (owner color or     │     Shows owner color when owned (with
 *   │   group color band)  │     house/hotel/mortgage indicator),
 *   │                      │     group color when unowned.
 *   ├──────────────────────┤
 *   │      🏴 flag/icon     │
 *   │   Property Name      │  ← Full name (no truncate), font scales
 *   │                      │
 *   │      $price          │  ← BOTTOM: price (unowned only)
 *   └──────────────────────┘
 *
 * Circular floating flag straddles the OUTER edge (board boundary).
 * Outer-edge ownership ring highlights owned tiles.
 */
function luminanceFromHex(hex: string): number {
  const m = hex.replace('#', '');
  if (m.length !== 6) return 0.5;
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const BoardTile = memo(function BoardTile({
  tile,
  edge,
  gridColumn,
  gridRow,
  houses,
  mortgaged,
  ownerColor,
  ownerName,
  onInspect,
}: BoardTileProps) {
  const purchasable = isPurchasableTile(tile);
  const isOwned = Boolean(ownerColor);
  const isStreet = tile.type === 'STREET';
  const isUtility = tile.type === 'UTILITY';
  const isTransit = tile.type === 'TRANSIT';
  const hasHotel = houses >= HOTEL_LEVEL;

  const tileStyle: CSSProperties = { gridColumn, gridRow };

  // Per-edge rotation so content faces board center.
  const rotationDeg =
    edge === 'top' ? 180 : edge === 'bottom' ? 0 : edge === 'left' ? 90 : -90;

  const ownerLum = ownerColor ? luminanceFromHex(ownerColor) : 1;
  const bandTextColor = ownerLum > 0.55 ? '#14110F' : '#FAFAFA';

  // Group color for unowned street band; dark neutral for non-street.
  const groupColorVar = isStreet ? `var(--group-${tile.colorGroup})` : '#2A2A2F';

  const tooltipText =
    isStreet
      ? `${tile.name} (${tile.country}) — Price $${tile.price} • Base Rent $${tile.baseRent}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${hasHotel ? ' • Hotel' : houses > 0 ? ` • ${houses} house${houses > 1 ? 's' : ''}` : ''}${mortgaged ? ' [MORTGAGED]' : ''}`
      : purchasable
        ? `${tile.name} — $${tile.price}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${mortgaged ? ' [MORTGAGED]' : ''}`
        : tile.name;

  const surfaceClass = isStreet
    ? `tile-surface-street tile-group-${tile.colorGroup}`
    : isUtility
      ? 'tile-surface-utility'
      : isTransit
        ? 'tile-surface-transit'
        : 'tile-surface-default';

  // Outer-edge ownership ring.
  const ownershipRingStyle: CSSProperties = ownerColor
    ? { boxShadow: `0 0 0 2px ${ownerColor}, 0 0 10px ${ownerColor}55` }
    : {};

  // Band content: owned → house/hotel/mortgage indicator; unowned → empty (just color)
  let bandIndicator: React.ReactNode = null;
  if (isOwned) {
    if (mortgaged) {
      bandIndicator = (
        <span className="tile-band-mortgage" title="Mortgaged">
          <span aria-hidden="true">🔒</span>
        </span>
      );
    } else if (hasHotel) {
      bandIndicator = (
        <span className="tile-band-hotel" style={{ color: bandTextColor }} title="Hotel">
          <span aria-hidden="true">🏨</span>
        </span>
      );
    } else if (houses > 0) {
      bandIndicator = (
        <span className="tile-band-houses" style={{ color: bandTextColor }} title={`${houses} houses`}>
          <HouseIndicators houses={houses} />
        </span>
      );
    }
  }

  // Show the band only for purchasable tiles + tax tiles (tax has a dark band).
  const showBand = purchasable || tile.type === 'TAX';

  // Band background color:
  // - Owned → owner color
  // - Unowned street → group color
  // - Unowned utility/transit → dark neutral
  // - Tax → dark neutral
  const bandBg = isOwned
    ? ownerColor!
    : isStreet
      ? groupColorVar
      : '#2A2A2F';

  const bandStyle: CSSProperties = isOwned
    ? { backgroundColor: ownerColor!, color: bandTextColor }
    : { backgroundColor: bandBg };

  return (
    <button
      type="button"
      data-tile-id={tile.id}
      data-owned={isOwned ? 'true' : 'false'}
      data-tile-edge={edge}
      className={`board-tile tile-edge-${edge} ${surfaceClass} ${isOwned ? 'tile-owned' : ''} ${mortgaged ? 'mortgaged' : ''}`}
      style={{ ...tileStyle, ...ownershipRingStyle }}
      onClick={() => onInspect(tile.id)}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* Circular floating country flag — OUTER edge, straddles board boundary */}
      {isStreet && tile.countryCode && !tile.brandKey && (
        <span className="tile-floating-flag" aria-hidden="true">
          <CountryFlag
            code={tile.countryCode}
            countryName={tile.country}
            size={20}
            className="country-flag-svg tile-flag-circle"
          />
        </span>
      )}

      {isTransit && (
        <span className="tile-floating-flag tile-floating-flag-airport" aria-hidden="true">
          <span className="tile-flag-circle tile-flag-circle-airport">
            <PlaneIcon size={11} />
          </span>
        </span>
      )}

      {/* Rotated content — everything faces the board center */}
      <div
        className="tile-content-rotated"
        style={{ transform: `rotate(${rotationDeg}deg)` }}
        data-tile-body={tile.id}
      >
        {/* TOP: Owner / group color band (25-30% of tile height) */}
        {showBand && (
          <div
            className={`tile-band ${isOwned ? 'tile-band-owned' : 'tile-band-unowned'} ${mortgaged ? 'tile-band-mortgaged-state' : ''}`}
            style={bandStyle}
          >
            {bandIndicator}
          </div>
        )}

        {/* MIDDLE: flag/icon + full property name */}
        <div className="tile-body">
          {tile.type === 'CHANCE' && (
            <>
              <span className="tile-special-glyph tile-chance-glyph">?</span>
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'COMMUNITY' && (
            <>
              <ChestIcon size={15} className="tile-chest-svg" />
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'TRANSIT' && (
            <>
              {tile.brandKey ? (
                <BrandLogo
                  brandKey={tile.brandKey}
                  brandColor={tile.brandColor}
                  badgeCode={tile.badgeCode}
                  size={16}
                  className="brand-logo-svg tile-brand-logo"
                />
              ) : (
                <span className="tile-glass-icon-badge tile-transit-badge" aria-hidden="true">
                  <PlaneIcon size={11} />
                </span>
              )}
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'UTILITY' && (
            <>
              {tile.brandKey ? (
                <BrandLogo
                  brandKey={tile.brandKey}
                  brandColor={tile.brandColor}
                  badgeCode={tile.badgeCode}
                  size={16}
                  className="brand-logo-svg tile-brand-logo"
                />
              ) : (
                <span className="tile-glass-icon-badge tile-utility-badge" aria-hidden="true">
                  {tile.utilityKind === 'ELECTRIC' ? (
                    <SolarSunIcon size={12} />
                  ) : (
                    <WaterDropIcon size={12} />
                  )}
                </span>
              )}
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'TAX' && (
            <>
              <span className="tile-glass-icon-badge tile-tax-badge" aria-hidden="true">%</span>
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'STREET' && (
            <>
              {tile.brandKey ? (
                <BrandLogo
                  brandKey={tile.brandKey}
                  brandColor={tile.brandColor}
                  badgeCode={tile.badgeCode}
                  size={17}
                  className="brand-logo-svg tile-brand-logo"
                />
              ) : tile.countryCode ? (
                <span className="tile-glass-icon-badge" aria-hidden="true">
                  <TileCategoryIcon kind={tile.iconKind ?? 'FLAG'} size={11} />
                </span>
              ) : (
                <span
                  className="tile-category-pill"
                  style={{ borderColor: `var(--group-${tile.colorGroup})` }}
                  aria-hidden="true"
                >
                  <TileCategoryIcon kind={tile.iconKind} size={11} />
                </span>
              )}
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}
        </div>

        {/* BOTTOM: price (unowned purchasable only) */}
        {purchasable && !isOwned && (
          <div className="tile-price-tag">
            <span className="tile-price-text">${tile.price}</span>
          </div>
        )}

        {tile.type === 'TAX' && (
          <div className="tile-price-tag">
            <span className="tile-price-text">${tile.flatAmount}</span>
          </div>
        )}
      </div>
    </button>
  );
});
