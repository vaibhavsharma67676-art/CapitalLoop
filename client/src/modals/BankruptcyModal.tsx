import type { ClientGameState, GameAction, PendingDebt } from '@capitalloop/shared';
import { useMemo, useState } from 'react';
import { TradeArrowsIcon } from '../assets/icons';
import { ModalShell } from './ModalShell';

interface BankruptcyModalProps {
  gameState: ClientGameState;
  myPlayerId: string;
  debt?: PendingDebt | null;
  onAction: (action: GameAction) => Promise<boolean>;
  onOpenLiquidation: () => void;
  onOpenSellBuildings?: () => void;
  onOpenTradeCreate?: () => void;
  onInspectTrade?: (tradeId: string) => void;
  onClose?: () => void;
}

export function BankruptcyModal({
  gameState,
  myPlayerId,
  debt,
  onAction,
  onOpenLiquidation,
  onOpenSellBuildings,
  onOpenTradeCreate,
  onInspectTrade,
  onClose,
}: BankruptcyModalProps) {
  const [busy, setBusy] = useState(false);
  const me = gameState.players[myPlayerId];
  const creditor = debt?.creditorId ? gameState.players[debt.creditorId] : undefined;
  const canPayDebt = Boolean(debt && me && me.cash >= debt.amount);

  const incomingTrades = useMemo(
    () =>
      gameState.trades.filter(
        (t) => t.status === 'PENDING' && t.recipientId === myPlayerId,
      ),
    [gameState.trades, myPlayerId],
  );

  const hasOwnedBuildings = useMemo(
    () => Object.values(gameState.properties).some((p) => p.ownerId === myPlayerId && p.houses > 0),
    [gameState.properties, myPlayerId],
  );

  const run = async (action: GameAction) => {
    setBusy(true);
    try {
      const ok = await onAction(action);
      if (ok && onClose) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={debt ? 'Debt Settlement Required' : 'Declare Bankruptcy?'}
      subtitle={debt ? debt.reason : 'This permanently exits you from the current match'}
      dismissible={!debt}
      onClose={onClose}
    >
      {debt ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            className="panel-card"
            style={{
              padding: 14,
              background: 'rgba(225, 29, 72, 0.14)',
              borderColor: 'rgba(225, 29, 72, 0.35)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Amount Owed</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#fda4af' }}>
                {'$'}{debt.amount}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                To: {creditor ? creditor.nickname : 'The Bank'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Your Cash</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                {'$'}{me?.cash ?? 0}
              </div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {canPayDebt
              ? 'You now have enough cash to settle this debt and continue playing.'
              : 'You can sell houses/hotels sequentially, mortgage properties, or review & accept incoming trade offers to recover before declaring bankruptcy.'}
          </p>

          {/* Direct Incoming Trade Recovery List — Never Blocked While in Debt */}
          {gameState.settings.tradingEnabled && incomingTrades.length > 0 && onInspectTrade && (
            <div className="debt-trades-box">
              <div className="setting-label" style={{ color: '#34d399' }}>
                Incoming Trade Offers ({incomingTrades.length}) — Accept to Raise Cash
              </div>
              {incomingTrades.map((trade) => {
                const proposer = gameState.players[trade.proposerId];
                return (
                  <div key={trade.id} className="trade-mini-card trade-mini-incoming">
                    <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {proposer?.nickname ?? 'Player'} offers {'$'}{trade.offered.cash} +{' '}
                      {trade.offered.propertyIds.length} prop
                    </span>
                    <button
                      type="button"
                      className="btn btn-success btn-xs"
                      onClick={() => onInspectTrade(trade.id)}
                    >
                      Review &amp; Accept
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {hasOwnedBuildings && onOpenSellBuildings && (
                <button
                  type="button"
                  className="btn btn-warning btn-sm"
                  onClick={onOpenSellBuildings}
                >
                  Sell Buildings
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenLiquidation}>
                Mortgage Assets
              </button>
              {gameState.settings.tradingEnabled && onOpenTradeCreate && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onOpenTradeCreate}
                >
                  <TradeArrowsIcon size={13} />
                  Make Trade
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-success"
                disabled={!canPayDebt || busy}
                onClick={() => void run({ type: 'PAY_DEBT' })}
              >
                Pay {'$'}{debt.amount}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => void run({ type: 'DECLARE_BANKRUPTCY' })}
              >
                Bankrupt
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.5 }}>
            Are you sure you want to declare bankruptcy? Your properties will be{' '}
            {gameState.settings.bankruptcyTransferMode === 'CREDITOR'
              ? 'transferred per room bankruptcy rules'
              : 'returned to the Bank'}{' '}
            and you will spectate the rest of the match.
          </p>
          <div className="modal-actions">
            {onClose && (
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() => void run({ type: 'DECLARE_BANKRUPTCY' })}
            >
              Confirm Bankruptcy
            </button>
          </div>
        </>
      )}
    </ModalShell>
  );
}
