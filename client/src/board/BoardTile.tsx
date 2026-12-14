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
  isCompleteSet?: boolean;
  isSetJustCompleted?: boolean;
  onInspect: (tileId: number) => void;
}

/**
 * Soft, diluted flag-inspired color washes for board tiles.
 * Kept intentionally low-opacity so property names, red MORT. labels,
 * and player tokens stay crisp in both Light and Dark modes.
 */
const COUNTRY_FLAG_TINTS: Record<string, string> = {
  BR: 'linear-gradient(145deg, rgba(0, 156, 59, 0.16) 0%, rgba(255, 223, 0, 0.16) 52%, rgba(0, 39, 118, 0.14) 100%)',
  IT: 'linear-gradient(145deg, rgba(0, 146, 70, 0.16) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(206, 43, 55, 0.16) 100%)',
  DE: 'linear-gradient(145deg, rgba(30, 41, 59, 0.14) 0%, rgba(221, 0, 0, 0.14) 52%, rgba(255, 206, 0, 0.18) 100%)',
  IN: 'linear-gradient(145deg, rgba(255, 153, 51, 0.19) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(19, 136, 8, 0.16) 100%)',
  JP: 'radial-gradient(circle at 50% 48%, rgba(188, 0, 45, 0.17) 0%, rgba(188, 0, 45, 0.06) 55%, rgba(255, 255, 255, 0) 100%)',
  FR: 'linear-gradient(145deg, rgba(0, 85, 164, 0.16) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(239, 65, 53, 0.16) 100%)',
  GB: 'linear-gradient(145deg, rgba(1, 33, 105, 0.16) 0%, rgba(200, 16, 46, 0.14) 52%, rgba(1, 33, 105, 0.14) 100%)',
  UK: 'linear-gradient(145deg, rgba(1, 33, 105, 0.16) 0%, rgba(200, 16, 46, 0.14) 52%, rgba(1, 33, 105, 0.14) 100%)',
  US: 'linear-gradient(145deg, rgba(60, 59, 110, 0.18) 0%, rgba(178, 34, 52, 0.14) 54%, rgba(60, 59, 110, 0.08) 100%)',
  AE: 'linear-gradient(145deg, rgba(0, 115, 47, 0.15) 0%, rgba(255, 0, 0, 0.13) 52%, rgba(30, 41, 59, 0.12) 100%)',
  SG: 'linear-gradient(145deg, rgba(239, 51, 64, 0.16) 0%, rgba(255, 255, 255, 0.04) 65%, rgba(239, 51, 64, 0.06) 100%)',
  CH: 'radial-gradient(circle at 50% 48%, rgba(213, 43, 30, 0.16) 0%, rgba(213, 43, 30, 0.05) 62%, transparent 100%)',
  ES: 'linear-gradient(145deg, rgba(170, 21, 27, 0.15) 0%, rgba(241, 191, 0, 0.18) 50%, rgba(170, 21, 27, 0.15) 100%)',
  CN: 'linear-gradient(145deg, rgba(222, 41, 16, 0.16) 0%, rgba(255, 222, 0, 0.14) 100%)',
  KR: 'linear-gradient(145deg, rgba(205, 46, 58, 0.14) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(0, 71, 160, 0.14) 100%)',
  CA: 'linear-gradient(145deg, rgba(216, 6, 33, 0.15) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(216, 6, 33, 0.15) 100%)',
  AU: 'linear-gradient(145deg, rgba(0, 0, 139, 0.15) 0%, rgba(255, 0, 0, 0.11) 52%, rgba(0, 0, 139, 0.12) 100%)',
  NL: 'linear-gradient(145deg, rgba(174, 28, 40, 0.15) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(33, 70, 139, 0.15) 100%)',
  SE: 'linear-gradient(145deg, rgba(0, 106, 167, 0.15) 0%, rgba(254, 204, 2, 0.17) 100%)',
  MC: 'linear-gradient(145deg, rgba(206, 17, 38, 0.16) 0%, rgba(255, 255, 255, 0.04) 65%, rgba(206, 17, 38, 0.05) 100%)',
  QA: 'linear-gradient(145deg, rgba(141, 27, 61, 0.16) 0%, rgba(255, 255, 255, 0.04) 70%, rgba(141, 27, 61, 0.06) 100%)',
};

function hexToDilutedWash(hex: string): string | undefined {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return undefined;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `linear-gradient(150deg, rgba(${r}, ${g}, ${b}, 0.14) 0%, rgba(${r}, ${g}, ${b}, 0.04) 100%)`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(250, 204, 21, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getTileTintGradient(tile: BoardTileData): string | undefined {
  if ('countryCode' in tile && tile.countryCode) {
    const code = tile.countryCode.trim().toUpperCase();
    if (COUNTRY_FLAG_TINTS[code]) {
      return COUNTRY_FLAG_TINTS[code];
    }
  }
  if ('brandColor' in tile && tile.brandColor) {
    return hexToDilutedWash(tile.brandColor);
  }
  return undefined;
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
  isCompleteSet = false,
  isSetJustCompleted = false,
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
  const showSetGlow = Boolean(isCompleteSet && isOwned && !mortgaged && ownerColor);

  const tileStyle: CSSProperties = {
    gridColumn,
    gridRow,
    ...(showSetGlow && ownerColor
      ? ({
          '--set-glow-solid': ownerColor,
          '--set-glow-soft': hexToRgba(ownerColor, 0.42),
          '--set-glow-strong': hexToRgba(ownerColor, 0.78),
        } as CSSProperties)
      : {}),
  };

  const flagTint = getTileTintGradient(tile);
  const glassSurfaceStyle = flagTint
    ? ({ '--tile-flag-tint': flagTint } as CSSProperties)
    : undefined;

  const fullDisplayName = tile.name || tile.shortLabel;
  const nameLengthClass =
    fullDisplayName.length > 16
      ? 'tile-name-xlong'
      : fullDisplayName.length > 10
        ? 'tile-name-long'
        : '';

  const ownerLuminance = ownerColor ? luminanceFromHex(ownerColor) : 0.2;
  const ownerStripTextColor = ownerLuminance > 0.62 ? '#111111' : '#ffffff';

  const tooltipText =
    isStreet
      ? `${tile.name} (${tile.country}) — Price $${tile.price} • Base Rent $${tile.baseRent}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${showSetGlow ? ' • FULL SET' : ''}${hasHotel ? ' • Hotel' : houses > 0 ? ` • ${houses} house${houses > 1 ? 's' : ''}` : ''}${mortgaged ? ' [MORTGAGED]' : ''}`
      : purchasable
        ? `${tile.name} — $${tile.price}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${mortgaged ? ' [MORTGAGED]' : ''}`
        : tile.name;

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
      className={`board-tile tile-edge-${edge} ${isSpecialCentered ? 'tile-special-centered' : ''} ${isOwned ? 'tile-owned' : ''} ${mortgaged ? 'mortgaged' : ''} ${showSetGlow ? 'tile-set-complete' : ''} ${showSetGlow && isSetJustCompleted ? 'tile-set-just-completed' : ''}`}
      style={tileStyle}
      onClick={() => onInspect(tile.id)}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* Clipped glass surface with diluted country flag tint + exact 30% outer strip */}
      <div className="tile-glass-surface" style={glassSurfaceStyle}>
        <div className="tile-card-inner" data-tile-body={tile.id}>
          {!isSpecialCentered && <div className="tile-flag-spacer" aria-hidden="true" />}

          {/* Full property / tile name (never faded, even when mortgaged) */}
          <div className="tile-name-zone">
            <span className={`tile-name ${nameLengthClass}`}>{fullDisplayName}</span>
          </div>

          {/* Middle zone: centered icon for special tiles, or token gap (+ bold red MORT. when mortgaged) */}
          {isSpecialCentered ? (
            <div className="tile-special-icon-zone" data-token-safe-zone="true" aria-hidden="true">
              {renderMiddleSpecialIcon()}
            </div>
          ) : (
            <div className="tile-token-gap" data-token-safe-zone="true" aria-hidden="true">
              {mortgaged && <span className="tile-mort-center">MORT.</span>}
            </div>
          )}

          {/* Exact 30% outer-edge ownership / price bar flush to the outer edge */}
          {purchasable && (
            <div
              className={`tile-outer-strip ${isOwned ? 'tile-outer-owned' : 'tile-outer-unowned'}`}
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
