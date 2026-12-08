import {
  EXTRA_TIME_GRANT_SECONDS,
  EXTRA_TIME_MAX_PER_TURN_SECONDS,
  type ClientGameState,
  type GameAction,
} from '@capitalloop/shared';
import { memo, useState } from 'react';
import { ClockIcon } from '../assets/icons';

interface GrantExtraTimeButtonProps {
  gameState: ClientGameState;
  myPlayerId: string;
  onAction: (action: GameAction) => Promise<boolean>;
  /** Compact icon-only rendering for space-constrained mobile HUDs. */
  compact?: boolean;
}

/**
 * Lets any non-active player grant +15s to the current player's turn timer.
 * Server-authoritative: each player may grant once per turn, capped at +90s total.
 */
export const GrantExtraTimeButton = memo(function GrantExtraTimeButton({
  gameState,
  myPlayerId,
  onAction,
  compact = false,
}: GrantExtraTimeButtonProps) {
  const [busy, setBusy] = useState(false);

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex];
  const currentPlayer = currentPlayerId ? gameState.players[currentPlayerId] : undefined;
  const me = gameState.players[myPlayerId];
  const extensions = gameState.turnTimeExtensions ?? { grantedBy: [], totalSeconds: 0 };
  const grantedThisTurn = extensions.grantedBy.includes(myPlayerId);

  const available =
    gameState.phase !== 'GAME_OVER' &&
    gameState.phase !== 'AUCTION_ACTIVE' &&
    Boolean(me) &&
    !me!.isBankrupt &&
    currentPlayerId !== myPlayerId &&
    gameState.turnDeadlineAt !== null &&
    !grantedThisTurn &&
    extensions.totalSeconds < EXTRA_TIME_MAX_PER_TURN_SECONDS;

  if (!available || !currentPlayer) return null;

  const remainingCap = EXTRA_TIME_MAX_PER_TURN_SECONDS - extensions.totalSeconds;
  const label = `+${EXTRA_TIME_GRANT_SECONDS}s`;
  const title = grantedThisTurn
    ? 'You already granted extra time this turn'
    : `Grant +${EXTRA_TIME_GRANT_SECONDS}s extra time to ${currentPlayer.nickname} (up to +${EXTRA_TIME_MAX_PER_TURN_SECONDS}s per turn, once per player)`;

  const handleGrant = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction({ type: 'GRANT_EXTRA_TIME' });
    } finally {
      setBusy(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        className="icon-btn mobile-hud-icon-btn grant-time-btn"
        onClick={() => void handleGrant()}
        disabled={busy}
        aria-label={title}
        title={title}
      >
        <ClockIcon size={13} />
      </button>
    );
  }

  return (
    <button
      type="button"
      className="btn btn-secondary btn-xs grant-time-btn"
      onClick={() => void handleGrant()}
      disabled={busy}
      title={title}
    >
      <ClockIcon size={13} />
      {label}
      {extensions.totalSeconds > 0 && (
        <span className="grant-time-remaining">+{remainingCap}s left</span>
      )}
    </button>
  );
});
