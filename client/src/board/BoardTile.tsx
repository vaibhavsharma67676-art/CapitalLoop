import {
  HOTEL_LEVEL,
  isPurchasableTile,
  type BoardTile as BoardTileData,
} from '@capitalloop/shared';
import { memo, type CSSProperties } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import {
  BoltIcon,
  ChestIcon,
  PlaneIcon,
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
 * 3D Glossy Board Tile matching the primary visual spec:
 * - Outer-track bar (~26% thickness, 100% length, ~9px outer rounded corners) displays
 *   the owner's unique color when owned, or a sleek dark price pill when unowned.
 * - Real SVG country flags (Board 1) & real brand logos (Boards 2 & 3) sit inside
 *   a crisp circular inner-edge medallion.
 * - Strictly primitive-prop memoized for locked 60fps performance.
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

  const outerBarStyle: CSSProperties | undefined = ownerColor
    ? { background: ownerColor }
    : undefined;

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

  const tileKindClass =
    tile.type === 'UTILITY'
      ? 'tile-kind-utility'
      : tile.type === 'COMMUNITY'
        ? 'tile-kind-treasure'
        : tile.type === 'CHANCE'
          ? 'tile-kind-surprise'
          : tile.type === 'TRANSIT'
            ? 'tile-kind-transit'
            : tile.type === 'TAX'
              ? 'tile-kind-tax'
              : 'tile-kind-street';

  // Inner circular emblem for street properties (real flag on Board 1, real brand logo on Boards 2 & 3)
  const renderCircularEmblem = () => {
    if (tile.type !== 'STREET') return null;
    if (tile.brandKey) {
      return (
        <span className="tile-inner-emblem tile-emblem-brand" aria-hidden="true">
          <BrandLogo
            brandKey={tile.brandKey}
            brandColor={tile.brandColor}
            badgeCode={tile.badgeCode}
            size={20}
            className="brand-logo-svg tile-emblem-svg"
          />
        </span>
      );
    }
    if (tile.countryCode) {
      return (
        <span className="tile-inner-emblem tile-emblem-flag" aria-hidden="true">
          <CountryFlag
            code={tile.countryCode}
            countryName={tile.country}
            size={22}
            className="country-flag-svg tile-emblem-flag-svg"
          />
        </span>
      );
    }
    return (
      <span
        className="tile-inner-emblem"
        style={{ borderColor: `var(--group-${tile.colorGroup})` }}
        aria-hidden="true"
      >
        <TileCategoryIcon kind={tile.iconKind} size={13} />
      </span>
    );
  };

  return (
    <button
      type="button"
      data-tile-id={tile.id}
      data-owned={isOwned ? 'true' : 'false'}
      className={`board-tile tile-edge-${edge} ${tileKindClass} ${isOwned ? 'tile-owned' : ''} ${mortgaged ? 'mortgaged' : ''}`}
      style={tileStyle}
      onClick={() => onInspect(tile.id)}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* OUTER-TRACK BAR (25–28% thickness, 100% length, ~9px outer rounded corners)
          Shows owner's unique color when owned + price pill or progressive houses/hotel */}
      {purchasable && (
        <div
          className={`tile-outer-track ${isOwned ? 'has-owner' : ''}`}
          style={outerBarStyle}
          title={ownerName ? `Owned by ${ownerName}` : `Price $${tile.price}`}
        >
          {houses > 0 ? (
            <HouseIndicators houses={houses} />
          ) : (
            <span className="tile-price-tag">${tile.price}</span>
          )}
        </div>
      )}

      {/* INNER 3D GLOSSY TILE BODY */}
      <div className="tile-body" data-tile-body={tile.id}>
        {tile.type === 'CHANCE' && (
          <div className="tile-content-flow">
            <span className="tile-name tile-label-surprise">Surprise</span>
            <span className="tile-special-glyph tile-chance-glyph" aria-hidden="true">
              ?
            </span>
          </div>
        )}

        {tile.type === 'COMMUNITY' && (
          <div className="tile-content-flow">
            <span className="tile-name tile-label-treasure">Treasure</span>
            <span className="tile-treasure-icon-wrap" aria-hidden="true">
              <ChestIcon size={18} className="tile-chest-svg" />
            </span>
          </div>
        )}

        {tile.type === 'TRANSIT' && (
          <div className="tile-content-flow">
            <span className="tile-name">{tile.shortLabel}</span>
            {tile.brandKey ? (
              <BrandLogo
                brandKey={tile.brandKey}
                brandColor={tile.brandColor}
                badgeCode={tile.badgeCode}
                size={18}
                className="brand-logo-svg tile-brand-logo"
              />
            ) : (
              <span className="tile-airport-badge" aria-hidden="true">
                <PlaneIcon size={14} />
              </span>
            )}
          </div>
        )}

        {tile.type === 'UTILITY' && (
          <div className="tile-content-flow">
            {tile.brandKey ? (
              <BrandLogo
                brandKey={tile.brandKey}
                brandColor={tile.brandColor}
                badgeCode={tile.badgeCode}
                size={17}
                className="brand-logo-svg tile-brand-logo"
              />
            ) : (
              <span className="tile-utility-icon-glow" aria-hidden="true">
                {tile.utilityKind === 'ELECTRIC' ? (
                  <BoltIcon size={15} style={{ color: '#facc15' }} />
                ) : (
                  <WaterDropIcon size={15} style={{ color: '#e0f2fe' }} />
                )}
              </span>
            )}
            <span className="tile-name">{tile.shortLabel}</span>
          </div>
        )}

        {tile.type === 'TAX' && (
          <div className="tile-content-flow">
            <span className="tile-name tile-label-tax">{tile.shortLabel}</span>
            <span className="tile-tax-pill" aria-hidden="true">
              {tile.taxKind === 'INCOME' ? '$ • 10%' : `$${tile.flatAmount}`}
            </span>
          </div>
        )}

        {tile.type === 'STREET' && (
          <div className="tile-content-flow">
            <span className="tile-name">{tile.shortLabel}</span>
          </div>
        )}
      </div>

      {/* Circular Inner-Edge Flag / Brand Emblem matching Reference Board */}
      {renderCircularEmblem()}

      {/* Mortgage Status Tag */}
      {mortgaged && (
        <div className="tile-mortgaged-tag" aria-label="Mortgaged">
          <span>MORT</span>
        </div>
      )}
    </button>
  );
});
