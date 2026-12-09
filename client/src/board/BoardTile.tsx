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
  const isTax = tile.type === 'TAX';
  const isChance = tile.type === 'CHANCE';
  const isCommunity = tile.type === 'COMMUNITY';
  const isSpecialCentered = isChance || isCommunity || isTax;
  const hasHotel = houses >= HOTEL_LEVEL;

  const tileStyle: CSSProperties = {
    gridColumn,
    gridRow,
  };

  const fullDisplayName = tile.name || tile.shortLabel;
  const nameLengthClass =
    fullDisplayName.length > 16
      ? 'tile-name-xlong'
      : fullDisplayName.length > 10
        ? 'tile-name-long'
        : '';

  const ownerLuminance = ownerColor ? luminanceFromHex(ownerColor) : 0.2;
  const ownerStripTextColor = ownerLuminance > 0.62 ? '#14110d' : '#ffffff';

  const tooltipText =
    isStreet
      ? `${tile.name} (${tile.country}) — Price $${tile.price} • Base Rent $${tile.baseRent}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${hasHotel ? ' • Hotel' : houses > 0 ? ` • ${houses} house${houses > 1 ? 's' : ''}` : ''}${mortgaged ? ' [MORTGAGED]' : ''}`
      : purchasable
        ? `${tile.name} — $${tile.price}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${mortgaged ? ' [MORTGAGED]' : ''}`
        : tile.name;

  // Round flags & transit/utility emblems stay anchored on the center border
  const renderCenterBadge = () => {
    if (isSpecialCentered) return null;

    if (isStreet) {
      if (tile.brandKey) {
        return (
          <span className="tile-center-badge tile-center-badge-glass" aria-hidden="true">
            <BrandLogo
              brandKey={tile.brandKey}
              brandColor={tile.brandColor}
              badgeCode={tile.badgeCode}
              size={18}
              className="brand-logo-svg tile-brand-logo"
            />
          </span>
        );
      }
      if (tile.countryCode) {
        return (
          <span className="tile-center-badge tile-center-badge-flag" aria-hidden="true">
            <CountryFlag
              code={tile.countryCode}
              countryName={tile.country}
              size={28}
              circular
              className="country-flag-svg tile-flag-circle"
            />
          </span>
        );
      }
      return (
        <span className="tile-center-badge tile-center-badge-glass" aria-hidden="true">
          <TileCategoryIcon kind={tile.iconKind} size={14} />
        </span>
      );
    }

    if (isTransit) {
      return (
        <span className="tile-center-badge tile-center-badge-glass" aria-hidden="true">
          {tile.brandKey ? (
            <BrandLogo
              brandKey={tile.brandKey}
              brandColor={tile.brandColor}
              badgeCode={tile.badgeCode}
              size={18}
              className="brand-logo-svg tile-brand-logo"
            />
          ) : (
            <PlaneIcon size={14} />
          )}
        </span>
      );
    }

    if (isUtility) {
      return (
        <span className="tile-center-badge tile-center-badge-glass" aria-hidden="true">
          {tile.brandKey ? (
            <BrandLogo
              brandKey={tile.brandKey}
              brandColor={tile.brandColor}
              badgeCode={tile.badgeCode}
              size={18}
              className="brand-logo-svg tile-brand-logo"
            />
          ) : tile.utilityKind === 'ELECTRIC' ? (
            <SolarSunIcon size={14} />
          ) : (
            <WaterDropIcon size={14} />
          )}
        </span>
      );
    }

    return null;
  };

  // Treasury, Surprise, and Tax tiles show their main icon right in the middle
  const renderMiddleSpecialIcon = () => {
    if (isCommunity) {
      return (
        <span className="tile-middle-emblem tile-middle-treasury">
          <ChestIcon size={20} className="tile-special-chest-svg" />
        </span>
      );
    }
    if (isChance) {
      return (
        <span className="tile-middle-emblem tile-middle-surprise">
          <span className="tile-middle-glyph">?</span>
        </span>
      );
    }
    if (isTax) {
      return (
        <span className="tile-middle-emblem tile-middle-tax">
          <span className="tile-middle-glyph">%</span>
        </span>
      );
    }
    return null;
  };

  return (
    <button
      type="button"
      data-tile-id={tile.id}
      data-owned={isOwned ? 'true' : 'false'}
      data-tile-edge={edge}
      className={`board-tile tile-edge-${edge} ${isSpecialCentered ? 'tile-special-centered' : ''} ${isOwned ? 'tile-owned' : ''} ${mortgaged ? 'mortgaged' : ''}`}
      style={tileStyle}
      onClick={() => onInspect(tile.id)}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* Clipped barely-there beige glass surface with exact 30% outer strip */}
      <div className="tile-glass-surface">
        <div className="tile-card-inner" data-tile-body={tile.id}>
          {/* Reserve space near center border only when a round badge sits there */}
          {!isSpecialCentered && <div className="tile-flag-spacer" aria-hidden="true" />}

          {/* Full property / tile name */}
          <div className="tile-name-zone">
            <span className={`tile-name ${nameLengthClass}`}>{fullDisplayName}</span>
          </div>

          {/* Middle zone: centered icon for Treasury/Surprise/Tax, open token gap for properties */}
          {isSpecialCentered ? (
            <div className="tile-special-icon-zone" data-token-safe-zone="true" aria-hidden="true">
              {renderMiddleSpecialIcon()}
            </div>
          ) : (
            <div className="tile-token-gap" data-token-safe-zone="true" aria-hidden="true" />
          )}

          {/* Exact 30% outer-edge ownership / price bar flush to the outer edge */}
          {purchasable && (
            <div
              className={`tile-outer-strip ${isOwned ? 'tile-outer-owned' : 'tile-outer-unowned'} ${mortgaged ? 'tile-outer-mortgaged' : ''}`}
              style={
                isOwned && ownerColor
                  ? {
                      backgroundColor: ownerColor,
                      color: ownerStripTextColor,
                    }
                  : undefined
              }
            >
              {!isOwned ? (
                <span className="tile-outer-price">${tile.price}</span>
              ) : mortgaged ? (
                <span className="tile-mortgage-indicator" title="Mortgaged">
                  <span className="tile-mortgage-lock" aria-hidden="true">
                    🔒
                  </span>
                  <span className="tile-mortgage-label">MORT</span>
                </span>
              ) : houses > 0 ? (
                <span className="tile-buildings-wrap">
                  <HouseIndicators houses={houses} />
                </span>
              ) : (
                <span className="tile-owned-clean" aria-hidden="true" />
              )}
            </div>
          )}

          {isTax && (
            <div className="tile-outer-strip tile-outer-unowned">
              <span className="tile-outer-price">${tile.flatAmount}</span>
            </div>
          )}
        </div>
      </div>

      {/* Round country flag / transit / utility badge anchored on the center border */}
      {renderCenterBadge()}
    </button>
  );
});
