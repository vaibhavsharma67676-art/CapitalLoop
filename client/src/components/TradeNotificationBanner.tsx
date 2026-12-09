import {
  getTileById,
  type ClientGameState,
  type TradeOfferItem,
} from '@capitalloop/shared';
import { memo } from 'react';
import { CloseIcon, TradeArrowsIcon } from '../assets/icons';
import type { TradeAlertBannerState } from '../types/ui';

interface TradeNotificationBannerProps {
  banner: TradeAlertBannerState;
  gameState: ClientGameState;
  myPlayerId: string;
  onInspectTrade: (tradeId: string) => void;
  onDismiss: () => void;
}

function formatAssetSummary(gameState: ClientGameState, item: TradeOfferItem): string {
  const parts: string[] = [];
  if (item.cash > 0) {
    parts.push(`$${item.cash.toLocaleString()}`);
  }
  if (item.propertyIds.length > 0) {
    const names = item.propertyIds.map((id) => {
      try {
        return getTileById(gameState.settings.mapId, id).shortLabel;
      } catch {
        return `#${id}`;
      }
    });
    parts.push(names.join(', '));
  }
  if (item.jailFreeCards > 0) {
    parts.push(`${item.jailFreeCards} Prison Card${item.jailFreeCards > 1 ? 's' : ''}`);
  }
  return parts.length > 0 ? parts.join(' + ') : 'Nothing';
}

const STATUS_META: Record<
  TradeAlertBannerState['status'],
  { label: string; className: string }
> = {
  PROPOSED: { label: 'Pending Offer', className: 'trade-status-pending' },
  ACCEPTED: { label: 'Accepted', className: 'trade-status-accepted' },
  REJECTED: { label: 'Declined', className: 'trade-status-rejected' },
  CANCELLED: { label: 'Cancelled', className: 'trade-status-cancelled' },
  COUNTERED: { label: 'Countered', className: 'trade-status-countered' },
};

export const TradeNotificationBanner = memo(function TradeNotificationBanner({
  banner,
  gameState,
  myPlayerId,
  onInspectTrade,
  onDismiss,
}: TradeNotificationBannerProps) {
  const { trade, status } = banner;
  const proposer = gameState.players[trade.proposerId];
  const recipient = gameState.players[trade.recipientId];
  const isIncomingPending = status === 'PROPOSED' && trade.recipientId === myPlayerId;
  const statusInfo = STATUS_META[status];

  const offeredText = formatAssetSummary(gameState, trade.offered);
  const requestedText = formatAssetSummary(gameState, trade.requested);

  return (
    <div
      className={`trade-notify-banner ${statusInfo.className} ${isIncomingPending ? 'trade-notify-incoming' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="trade-notify-top">
        <div className="trade-notify-participants">
          <TradeArrowsIcon size={13} className="trade-notify-icon" />
          <span
            className="trade-player-chip"
            style={{ borderColor: proposer?.color ?? 'var(--accent)' }}
          >
            <span
              className="color-dot"
              style={{ background: proposer?.color ?? 'var(--accent)', width: 8, height: 8 }}
            />
            <strong>{proposer?.nickname ?? 'Player'}</strong>
          </span>
          <span className="trade-arrow-sep" aria-hidden="true">
            →
          </span>
          <span
            className="trade-player-chip"
            style={{ borderColor: recipient?.color ?? 'var(--accent)' }}
          >
            <span
              className="color-dot"
              style={{ background: recipient?.color ?? 'var(--accent)', width: 8, height: 8 }}
            />
            <strong>{recipient?.nickname ?? 'Player'}</strong>
          </span>
        </div>

        <div className="trade-notify-right">
          <span className={`trade-status-pill ${statusInfo.className}`}>
            {statusInfo.label}
          </span>
          <button
            type="button"
            className="trade-notify-close"
            onClick={onDismiss}
            aria-label="Dismiss trade notification"
          >
            <CloseIcon size={12} />
          </button>
        </div>
      </div>

      <div className="trade-notify-details">
        <div className="trade-asset-pill trade-asset-offered">
          <span className="trade-asset-label">Offers:</span>
          <span className="trade-asset-value">{offeredText}</span>
        </div>
        <div className="trade-asset-pill trade-asset-requested">
          <span className="trade-asset-label">Requests:</span>
          <span className="trade-asset-value">{requestedText}</span>
        </div>

        {status === 'PROPOSED' && (
          <button
            type="button"
            className={`btn btn-xs ${isIncomingPending ? 'btn-success' : 'btn-secondary'}`}
            onClick={() => onInspectTrade(trade.id)}
          >
            {isIncomingPending ? 'Review Offer' : 'View'}
          </button>
        )}
      </div>
    </div>
  );
});
