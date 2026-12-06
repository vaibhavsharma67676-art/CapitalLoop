import { memo } from 'react';
import { useCountdownSeconds } from '../hooks/useTurnTimer';

interface TurnTimerPillProps {
  deadlineAt: number | null;
  serverNow?: number | null;
  variant?: 'pill' | 'inline';
}

function formatTimerLabel(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  if (clamped >= 60) {
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
  return `${clamped}s`;
}

/**
 * Isolated timer subscription component.
 * Keeps countdown updates strictly scoped to this tiny DOM node so
 * the 40-tile GameBoard and GameScreen never re-render every second.
 */
export const TurnTimerPill = memo(function TurnTimerPill({
  deadlineAt,
  serverNow,
  variant = 'pill',
}: TurnTimerPillProps) {
  const remaining = useCountdownSeconds(deadlineAt, serverNow);
  if (remaining === null) return null;

  const urgent = remaining <= 15;
  const formatted = formatTimerLabel(remaining);

  if (variant === 'inline') {
    return (
      <span className={urgent ? 'mobile-hud-urgent' : ''}>
        • {formatted}
      </span>
    );
  }

  return (
    <span className={`timer-pill ${urgent ? 'urgent' : ''}`} title="Remaining turn time">
      {formatted}
    </span>
  );
});
