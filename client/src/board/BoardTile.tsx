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
 * CapitalLoop — Master Update Sections 2–6.
 *
 * Premium card-based property tile redesign:
 *   • Card surface with subtle group-tinted gradient (Section 3.A)
 *   • Circular floating country flag straddling the outer border
 *     (Section 3.B) — tile container has overflow: visible
 *   • Centered, high-contrast property name with two-line wrap (Section 3.C)
 *   • Distinct premium gradient surfaces for utilities / airports (Section 3.D)
 *   • Dynamic bottom price/ownership bar (~28% of tile) — Section 4
 *       State A (unowned): translucent dark footer with price
 *       State B (owned): full owner-color bar with house/hotel/mortgage state
 *   • Outer-edge ownership highlight (Section 6) via a tinted ring on owned tiles
 *
 * Orientation (Section 2):
 *   Top tiles face downward → rotation 180°
 *   Bottom tiles face upward → rotation 0°
 *   Left tiles face right → rotation 90°
 *   Right tiles face left → rotation -90° (270°)
 *
 * Rotation is applied to the inner content only — the flag (anchored to the
 * outer edge) and the bottom ownership bar (anchored to the inner edge) stay
 * glued to the actual outer/inner edges of the tile, never colliding with
 * names or flags.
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

  const tileStyle: CSSProperties = {
    gridColumn,
    gridRow,
  };

  // Section 2: per-edge rotation so all content faces the board center.
  // The flag and bottom bar are anchored relative to the rotated content,
  // so they always appear at the correct outer/inner edge.
  const rotationDeg =
    edge === 'top' ? 180 : edge === 'bottom' ? 0 : edge === 'left' ? 90 : -90;

  // For unowned tiles, footer shows the price. For owned tiles, footer is
  // the owner color with house/hotel/mortgage state.
  const showPriceFooter = purchasable && !isOwned;
  const ownerLuminance = ownerColor ? luminanceFromHex(ownerColor) : 1;
  const ownerFooterTextColor = ownerLuminance > 0.55 ? '#0b0f24' : '#F8FAFC';
  const ownerFooterIconColor = ownerLuminance > 0.55 ? '#0b0f24' : '#F8FAFC';

  const buildingLabel =
    hasHotel
      ? 'Hotel'
      : houses > 0
        ? `House × ${houses}`
        : '';

  const tooltipText =
    isStreet
      ? `${tile.name} (${tile.country}) — Price $${tile.price} • Base Rent $${tile.baseRent}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${hasHotel ? ' • Hotel' : houses > 0 ? ` • ${houses} house${houses > 1 ? 's' : ''}` : ''}${mortgaged ? ' [MORTGAGED]' : ''}`
      : purchasable
        ? `${tile.name} — $${tile.price}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${mortgaged ? ' [MORTGAGED]' : ''}`
        : tile.name;

  // Section 3.A/D — gradient surface per tile kind. Group-tinted for streets,
  // distinct premium gradients for utilities / airports.
  const surfaceClass = isStreet
    ? `tile-surface-street tile-group-${tile.colorGroup}`
    : isUtility
      ? 'tile-surface-utility'
      : isTransit
        ? 'tile-surface-transit'
        : 'tile-surface-default';

  // Section 6 — outer-edge ownership highlight (applied to the outer
  // unrotated tile container so the ring is visually consistent on all
  // four board sides).
  const ownershipRingStyle: CSSProperties = ownerColor
    ? {
        boxShadow: `0 0 0 2px ${ownerColor}, 0 0 12px ${ownerColor}66, inset 0 1px 0 rgba(255,255,255,0.18)`,
      }
    : {};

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
      {/* Section 3.B — Circular floating country flag (anchored to the
          OUTER edge so it straddles the board boundary, never clipped).
          Only for STREET / TRANSIT tiles that have a country code. */}
      {isStreet && tile.countryCode && !tile.brandKey && (
        <span className="tile-floating-flag" aria-hidden="true">
          <CountryFlag
            code={tile.countryCode}
            countryName={tile.country}
            size={22}
            className="country-flag-svg tile-flag-circle"
          />
        </span>
      )}

      {isTransit && tile.countryCode && !tile.brandKey && (
        <span className="tile-floating-flag tile-floating-flag-airport" aria-hidden="true">
          <span className="tile-flag-circle tile-flag-circle-airport">
            <PlaneIcon size={12} />
          </span>
        </span>
      )}

      {/* Rotated content wrapper — everything inside faces the board center. */}
      <div
        className="tile-content-rotated"
        style={{ transform: `rotate(${rotationDeg}deg)` }}
        data-tile-body={tile.id}
      >
        {/* Premium card body */}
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
              <span className="tile-glass-icon-badge tile-tax-badge" aria-hidden="true">
                %
              </span>
              <span className="tile-name">{tile.shortLabel}</span>
            </>
          )}

          {tile.type === 'STREET' && (
            <>
              {/* Brand emblem (corporate/luxury maps) instead of flag */}
              {tile.brandKey ? (
                <BrandLogo
                  brandKey={tile.brandKey}
                  brandColor={tile.brandColor}
                  badgeCode={tile.badgeCode}
                  size={17}
                  className="brand-logo-svg tile-brand-logo"
                />
              ) : tile.countryCode ? (
                // The flag is rendered floating above (unrotated); here we
                // render a compact category icon inside the rotated body
                // for visual balance.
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

        {/* Section 4 — dynamic bottom price/ownership footer.
            Occupies ~28% of the tile height. Anchored to the INNER edge
            (board center side) so the price/owner-color always faces the
            board center on every board side. */}
        {purchasable && (
          <div
            className={`tile-footer-bar ${isOwned ? 'tile-footer-owned' : 'tile-footer-unowned'} ${mortgaged ? 'tile-footer-mortgaged' : ''}`}
            style={
              isOwned && ownerColor
                ? {
                    backgroundColor: ownerColor,
                    color: ownerFooterTextColor,
                  }
                : undefined
            }
          >
            {/* State A: unowned → show price */}
            {!isOwned && (
              <span className="tile-footer-price">${tile.price}</span>
            )}

            {/* State B: owned → show house/hotel/mortgage indicators */}
            {isOwned && (
              <span className="tile-footer-ownership">
                {mortgaged ? (
                  <span className="tile-mortgage-indicator" title="Mortgaged">
                    <span className="tile-mortgage-lock" aria-hidden="true">🔒</span>
                    <span className="tile-mortgage-label">MORT</span>
                  </span>
                ) : hasHotel ? (
                  <span className="tile-hotel-indicator" style={{ color: ownerFooterIconColor }} title="Hotel">
                    <span className="tile-hotel-icon" aria-hidden="true">🏨</span>
                    <span>Hotel</span>
                  </span>
                ) : houses > 0 ? (
                  <span className="tile-house-indicator" style={{ color: ownerFooterIconColor }} title={`${houses} houses`}>
                    <HouseIndicators houses={houses} />
                    <span className="tile-house-count">{buildingLabel}</span>
                  </span>
                ) : (
                  <span className="tile-owner-solid" style={{ color: ownerFooterTextColor }}>
                    {ownerName ? ownerName.slice(0, 8) : 'OWNED'}
                  </span>
                )}
              </span>
            )}
          </div>
        )}

        {tile.type === 'TAX' && (
          <div className="tile-footer-bar tile-footer-unowned">
            <span className="tile-footer-price">${tile.flatAmount}</span>
          </div>
        )}
      </div>
    </button>
  );
});
