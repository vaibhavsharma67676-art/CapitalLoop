import type { CornerTile as CornerTileType } from '@capitalloop/shared';
import { memo } from 'react';
import { PalmIcon, PrisonBarsIcon } from '../assets/icons';

interface CornerTileProps {
  tile: CornerTileType;
  gridColumn: number;
  gridRow: number;
  passStartBonus: number;
  vacationPot: number;
  vacationPotEnabled: boolean;
  vacationBaseReward: number;
}

export const CornerTile = memo(function CornerTile({
  tile,
  gridColumn,
  gridRow,
  passStartBonus,
  vacationPot,
  vacationPotEnabled,
  vacationBaseReward,
}: CornerTileProps) {
  const isStart = tile.type === 'START';
  const displayVacationReward = vacationPotEnabled
    ? Math.max(vacationPot, vacationBaseReward)
    : vacationBaseReward;

  return (
    <div
      data-tile-id={tile.id}
      className={`corner-tile ${isStart ? 'corner-start' : ''}`}
      style={{ gridColumn, gridRow }}
      title={tile.name}
    >
      {tile.type === 'START' && (
        <>
          <span className="corner-label">{tile.shortLabel || 'START'}</span>
          <span className="corner-arrow" aria-hidden="true">
            &raquo;
          </span>
          <span className="corner-sub">+${passStartBonus}</span>
        </>
      )}

      {tile.type === 'JAIL' && (
        <>
          <PrisonBarsIcon size={18} />
          <span className="corner-label">{tile.shortLabel || 'PRISON'}</span>
          <span className="corner-sub">Visiting</span>
        </>
      )}

      {tile.type === 'VACATION' && (
        <>
          <PalmIcon size={18} />
          <span className="corner-label">VACATION</span>
          {displayVacationReward > 0 ? (
            <span className="corner-vacation-pot">+${displayVacationReward}</span>
          ) : (
            <span className="corner-sub">Free Rest</span>
          )}
        </>
      )}

      {tile.type === 'GO_TO_JAIL' && (
        <>
          <span className="corner-siren" aria-hidden="true">
            &#x1F6A8;
          </span>
          <span className="corner-label">GO TO</span>
          <span className="corner-sub">Prison</span>
        </>
      )}
    </div>
  );
});
