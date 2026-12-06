import { memo } from 'react';
import { useCountdownSeconds } from '../hooks/useTurnTimer';

interface TurnTimerPillProps {
  deadlineAt: number | null;
  serverNow?: number | null;
  variant?: 'pill' | 'inline';
}

/**
 * Isolated timer subscription component.
 * Keeps 250ms countdown updates strictly scoped to this tiny DOM node so
 * the 40-tile GameBoard and GameScreen never re-render every second.
 */
export const TurnTimerPill = memo(function TurnTimerPill({
  deadlineAt,
  serverNow,
  variant = 'pill',
}: TurnTimerPillProps) {
  const remaining = useCountdownSeconds(deadlineAt, serverNow);
  if (remaining === null) return null;

  const urgent = remaining <= 10;

  if (variant === 'inline') {
    return (
      <span className={urgent ? 'mobile-hud-urgent' : ''}>
        • {remaining}s
      </span>
    );
  }

  return (
    <span className={`timer-pill ${urgent ? 'urgent' : ''}`}>
      {remaining}s
    </span>
  );
});
