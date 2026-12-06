import { memo } from 'react';

interface DiceRollerProps {
  die1: number;
  die2: number;
  isRolling: boolean;
  isDoubles: boolean;
}

const PIP_MAP: Record<number, readonly number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DieFace({ value, rolling, slot }: { value: number; rolling: boolean; slot: 1 | 2 }) {
  const pips = PIP_MAP[value] ?? PIP_MAP[1]!;
  return (
    <div className={`die-3d-wrap die-slot-${slot} ${rolling ? 'rolling' : 'landed'}`}>
      <div className="die-cube" aria-label={`Die ${slot} showing ${value}`}>
        <span className="die-gloss" aria-hidden="true" />
        {Array.from({ length: 9 }).map((_, idx) => (
          <span
            key={idx}
            className={pips.includes(idx) ? 'die-pip' : 'die-pip-empty'}
            aria-hidden="true"
          />
        ))}
      </div>
      <span className="die-ground-shadow" aria-hidden="true" />
    </div>
  );
}

export const DiceRoller = memo(function DiceRoller({
  die1,
  die2,
  isRolling,
  isDoubles,
}: DiceRollerProps) {
  return (
    <div className="dice-roller-wrap">
      <div className="dice-ambient-halo" aria-hidden="true" />
      <div className="dice-pair">
        <DieFace value={die1} rolling={isRolling} slot={1} />
        <DieFace value={die2} rolling={isRolling} slot={2} />
      </div>
      {isDoubles && !isRolling && (
        <span className="badge-pill dice-doubles-badge">
          Doubles! ({die1 + die2}) — Bonus Roll
        </span>
      )}
    </div>
  );
});
