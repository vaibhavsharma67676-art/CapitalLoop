import { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  EMOJI_REACTIONS,
  getReactionCooldownRemainingMs,
  QUICK_TEXT_REACTIONS,
  sendPlayerReaction,
  subscribePlayerReaction,
  type ActiveReaction,
} from '../services/reactionService';
import { loadRoomCredentials } from '../services/sessionStorage';

/**
 * Isolated per-player bubble: subscribes ONLY to its own playerId so reactions
 * never re-render GameBoard, PlayerListPanel, or MobileCashStrip.
 */
export const PlayerReactionBubble = memo(function PlayerReactionBubble({
  playerId,
  variant,
}: {
  playerId: string;
  variant: 'desktop' | 'mobile';
}) {
  const [reaction, setReaction] = useState<ActiveReaction | null>(null);

  useEffect(() => subscribePlayerReaction(playerId, setReaction), [playerId]);

  if (!reaction) return null;

  return (
    <span
      key={reaction.id}
      className={`reaction-bubble reaction-bubble-${variant} ${
        reaction.kind === 'EMOJI' ? 'is-emoji' : 'is-text'
      }`}
      aria-live="polite"
    >
      {reaction.label}
    </span>
  );
});

/**
 * 1-tap compact Reaction & Quick Message trigger + portal popover (never clips on any viewport).
 */
export const ReactionTriggerButton = memo(function ReactionTriggerButton({
  roomCode,
  myPlayerId,
}: {
  roomCode: string;
  myPlayerId: string;
}) {
  const [open, setOpen] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      const rem = Math.ceil(getReactionCooldownRemainingMs() / 1000);
      setCooldownSec(rem);
      if (rem <= 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleToggle = () => {
    const rem = Math.ceil(getReactionCooldownRemainingMs() / 1000);
    if (rem > 0) {
      setCooldownSec(rem);
      return;
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = async (presetId: string) => {
    setOpen(false);
    const creds = loadRoomCredentials(roomCode);
    if (!creds) return;
    const ok = await sendPlayerReaction(creds.roomCode, myPlayerId, creds.sessionToken, presetId);
    if (ok) {
      setCooldownSec(3);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`btn btn-secondary btn-xs reaction-trigger-btn ${open ? 'is-open' : ''}`}
        disabled={cooldownSec > 0}
        onClick={handleToggle}
        title={cooldownSec > 0 ? `Wait ${cooldownSec}s` : 'Send quick reaction or message'}
        aria-label="Send emoji reaction or quick message"
        aria-expanded={open}
      >
        <span aria-hidden="true">😊</span>
        <span>{cooldownSec > 0 ? `${cooldownSec}s` : 'React'}</span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="reaction-portal-overlay"
            onClick={() => setOpen(false)}
            role="presentation"
          >
            <div
              className="reaction-picker-sheet"
              role="dialog"
              aria-label="Quick reactions and messages"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="reaction-picker-emojis">
                {EMOJI_REACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="reaction-emoji-btn"
                    onClick={() => void handleSelect(item.id)}
                    aria-label={`React ${item.label}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="reaction-picker-texts">
                {QUICK_TEXT_REACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="reaction-text-btn"
                    onClick={() => void handleSelect(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
});
