import type { CornerTile as CornerTileType } from '@capitalloop/shared';
import { memo } from 'react';
import { PalmIcon } from '../assets/icons';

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
  const displayVacationReward = vacationPotEnabled
    ? Math.max(vacationPot, vacationBaseReward)
    : vacationBaseReward;

  const cornerClass =
    tile.type === 'START'
      ? 'corner-start'
      : tile.type === 'JAIL'
        ? 'corner-jail'
        : tile.type === 'VACATION'
          ? 'corner-vacation'
          : 'corner-go-jail';

  return (
    <div
      data-tile-id={tile.id}
      className={`corner-tile ${cornerClass}`}
      style={{ gridColumn, gridRow }}
      title={tile.name}
    >
      {tile.type === 'START' && (
        <>
          <span className="corner-start-word">START</span>
          <span className="corner-arrow" aria-hidden="true">
            &raquo;
          </span>
          <span className="corner-sub">+${passStartBonus}</span>
        </>
      )}

      {tile.type === 'JAIL' && (
        <>
          <span className="corner-top-note">Passing by</span>
          <div className="corner-prison-cell" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <span className="corner-label">In Prison</span>
        </>
      )}

      {tile.type === 'VACATION' && (
        <>
          <div className="corner-vacation-icon" aria-hidden="true">
            <PalmIcon size={22} />
          </div>
          <span className="corner-label">Vacation</span>
          {displayVacationReward > 0 ? (
            <span className="corner-vacation-pot">+${displayVacationReward}</span>
          ) : (
            <span className="corner-sub">Free Rest</span>
          )}
        </>
      )}

      {tile.type === 'GO_TO_JAIL' && (
        <>
          <svg
            className="corner-cuffs-svg"
            viewBox="0 0 32 32"
            width="24"
            height="24"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="16" cy="11" r="6" stroke="#f8fafc" strokeWidth="2.4" />
            <circle cx="13.8" cy="10.2" r="1" fill="#f8fafc" />
            <circle cx="18.2" cy="10.2" r="1" fill="#f8fafc" />
            <path d="M11 25L21 19M21 25L11 19" stroke="#f8fafc" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          <span className="corner-label">Go to prison</span>
        </>
      )}
    </div>
  );
});
