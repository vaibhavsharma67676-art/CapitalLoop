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
 * Strictly primitive-prop memoized board tile.
 * Skips re-rendering on timer ticks, dice shakes, chat, and unrelated player moves.
 */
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

  const tileStyle: CSSProperties = {
    gridColumn,
    gridRow,
  };

  const buildingLabel =
    houses >= HOTEL_LEVEL
      ? ' • Hotel'
      : houses > 0
        ? ` • ${houses} house${houses > 1 ? 's' : ''}`
        : '';

  const tooltipText =
    tile.type === 'STREET'
      ? `${tile.name} (${tile.country}) — Price $${tile.price} • Base Rent $${tile.baseRent}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${buildingLabel}${mortgaged ? ' [MORTGAGED]' : ''}`
      : purchasable
        ? `${tile.name} — $${tile.price}${ownerName ? ` • Owned by ${ownerName}` : ' • Unowned'}${mortgaged ? ' [MORTGAGED]' : ''}`
        : tile.name;

  return (
    <button
      type="button"
      data-tile-id={tile.id}
      data-owned={isOwned ? 'true' : 'false'}
      className={`board-tile tile-edge-${edge} ${isOwned ? 'tile-owned' : ''} ${mortgaged ? 'mortgaged' : ''}`}
      style={tileStyle}
      onClick={() => onInspect(tile.id)}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* Top Frosted Meta Bar: Progressive SVG Houses/Hotel when built, otherwise Price/Tax */}
      {(purchasable || tile.type === 'TAX') && (
        <div className="tile-meta-bar">
          {houses > 0 ? (
            <HouseIndicators houses={houses} />
          ) : purchasable ? (
            <span className="tile-price">${tile.price}</span>
          ) : (
            <span className="tile-price">${tile.flatAmount}</span>
          )}
        </div>
      )}

      {/* Inner Unified Glass Tile Body */}
      <div className="tile-body" data-tile-body={tile.id}>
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
            <div className="tile-flag-title-row">
              {tile.brandKey ? (
                <BrandLogo
                  brandKey={tile.brandKey}
                  brandColor={tile.brandColor}
                  badgeCode={tile.badgeCode}
                  size={16}
                  className="brand-logo-svg tile-brand-logo"
                />
              ) : tile.countryCode ? (
                <>
                  <CountryFlag
                    code={tile.countryCode}
                    countryName={tile.country}
                    size={14}
                    className="country-flag-svg tile-flag"
                  />
                  <span className="tile-glass-icon-badge" aria-hidden="true">
                    <PlaneIcon size={9} />
                  </span>
                </>
              ) : (
                <span className="tile-glass-icon-badge" aria-hidden="true">
                  <TileCategoryIcon kind={tile.iconKind ?? 'AIRPORT'} size={11} />
                </span>
              )}
            </div>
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
          <div className="tile-street-content">
            {tile.brandKey ? (
              <BrandLogo
                brandKey={tile.brandKey}
                brandColor={tile.brandColor}
                badgeCode={tile.badgeCode}
                size={17}
                className="brand-logo-svg tile-brand-logo"
              />
            ) : tile.countryCode ? (
              <CountryFlag
                code={tile.countryCode}
                countryName={tile.country}
                size={14}
                className="country-flag-svg tile-flag"
              />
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
          </div>
        )}
      </div>

      {/* Mortgage Status Tag */}
      {mortgaged && (
        <div className="tile-mortgaged-tag" aria-label="Mortgaged">
          <span>MORT</span>
        </div>
      )}

      {/* Bold Bottom-Edge Player Ownership Color Strip ONLY */}
      {ownerColor && (
        <span
          key={`${ownerColor}-${houses}`}
          className="tile-owner-indicator owner-pulse"
          style={{ backgroundColor: ownerColor }}
          aria-label={`Owned by ${ownerName ?? 'Player'}`}
          title={`Owned by ${ownerName ?? 'Player'}`}
        />
      )}
    </button>
  );
});
