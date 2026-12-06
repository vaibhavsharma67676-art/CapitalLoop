import { memo } from 'react';
import type { CashFloatItem } from '../types/ui';

interface FloatingCashFeedProps {
  items: CashFloatItem[];
}

/**
 * Lightweight GPU-accelerated floating cash delta indicator (+$/ -$).
 * Uses only transform & opacity animations so it runs at a locked 60fps.
 */
export const FloatingCashFeed = memo(function FloatingCashFeed({ items }: FloatingCashFeedProps) {
  if (items.length === 0) return null;

  return (
    <div className="floating-cash-layer" aria-live="polite" aria-atomic="false">
      {items.map((item) => (
        <div
          key={item.id}
          className={`floating-cash-pill ${item.kind === 'gain' ? 'cash-gain' : 'cash-loss'}`}
        >
          <span
            className="floating-cash-dot"
            style={{ background: item.playerColor }}
            aria-hidden="true"
          />
          <span className="floating-cash-name">{item.playerName}</span>
          <span className="floating-cash-amount">
            {item.kind === 'gain' ? '+' : '-'}${item.amount.toLocaleString()}
          </span>
          <span className="floating-cash-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
});
