import {
  canLiquidateInPhase,
  getColorGroupTiles,
  getTileById,
  getUnmortgageCost,
  HOTEL_LEVEL,
  isPurchasableTile,
  type ClientGameState,
  type GameAction,
} from '@capitalloop/shared';
import { useEffect, useState } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import { TileCategoryIcon } from '../assets/icons';
import { ModalShell } from './ModalShell';

interface MortgageModalProps {
  gameState: ClientGameState;
  myPlayerId: string;
  onAction: (action: GameAction) => Promise<boolean>;
  onClose: () => void;
}

export function MortgageModal({
  gameState,
  myPlayerId,
  onAction,
  onClose,
}: MortgageModalProps) {
  const [busyTile, setBusyTile] = useState<number | null>(null);
  const [confirmDeleteTile, setConfirmDeleteTile] = useState<number | null>(null);
  const [buyingPending, setBuyingPending] = useState(false);

  useEffect(() => {
    if (confirmDeleteTile === null) return;
    const timer = window.setTimeout(() => setConfirmDeleteTile(null), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDeleteTile]);

  const me = gameState.players[myPlayerId];
  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const isMyTurn = currentPlayerId === myPlayerId;
  const isDebtorRaisingFunds =
    gameState.phase === 'DEBT_RESOLUTION' && gameState.pendingDebt?.debtorId === myPlayerId;

  const canLiquidateNow = canLiquidateInPhase(gameState.phase, isMyTurn, isDebtorRaisingFunds);
  const canUnmortgageNow =
    isMyTurn &&
    (gameState.phase === 'WAITING_FOR_ROLL' ||
      gameState.phase === 'AWAITING_BUY_DECISION' ||
      gameState.phase === 'POST_ROLL_ACTIONS');

  const pendingTile =
    isMyTurn &&
    gameState.phase === 'AWAITING_BUY_DECISION' &&
    gameState.pendingPurchaseTileId !== null
      ? getTileById(gameState.settings.mapId, gameState.pendingPurchaseTileId)
      : null;

  const pendingPrice = pendingTile && isPurchasableTile(pendingTile) ? pendingTile.price : 0;
  const pendingShortfall = Math.max(0, pendingPrice - (me?.cash ?? 0));
  const canAffordPendingNow = Boolean(pendingTile && (me?.cash ?? 0) >= pendingPrice);

  const myProperties = Object.values(gameState.properties)
    .filter((p) => p.ownerId === myPlayerId)
    .sort((a, b) => a.tileId - b.tileId);

  const run = async (tileId: number, action: GameAction) => {
    setBusyTile(tileId);
    try {
      await onAction(action);
    } finally {
      setBusyTile(null);
    }
  };

  const handleDeleteTile = async (tileId: number) => {
    if (confirmDeleteTile !== tileId) {
      setConfirmDeleteTile(tileId);
      return;
    }
    setConfirmDeleteTile(null);
    await run(tileId, { type: 'SELL_PROPERTY', tileId });
  };

  const handleBuyPendingNow = async () => {
    setBuyingPending(true);
    try {
      const ok = await onAction({ type: 'BUY_PROPERTY' });
      if (ok) onClose();
    } finally {
      setBuyingPending(false);
    }
  };

  return (
    <ModalShell
      title={pendingTile ? 'Mortgage or Delete Properties for Cash' : 'Property & Mortgage Manager'}
      subtitle={`Available Cash: $${me?.cash ?? 0} • Unmortgage Interest: ${gameState.settings.mortgageInterestPercent}%`}
      wide
      onClose={onClose}
    >
      {pendingTile && (
        <div className={`mortgage-purchase-banner ${canAffordPendingNow ? 'ready' : ''}`}>
          <div className="mortgage-purchase-info">
            <div className="mortgage-purchase-title">
              Pending Purchase: <strong>{pendingTile.name}</strong> (${pendingPrice})
            </div>
            <div className="mortgage-purchase-sub">
              {canAffordPendingNow
                ? `You now have $${me?.cash ?? 0} — ready to buy ${pendingTile.name}!`
                : `Need $${pendingShortfall} more cash. Mortgage or delete properties below without losing your turn.`}
            </div>
          </div>

          {canAffordPendingNow && (
            <button
              type="button"
              className="btn btn-success btn-sm"
              disabled={buyingPending}
              onClick={() => void handleBuyPendingNow()}
            >
              {buyingPending ? 'Buying...' : `Buy Now ($${pendingPrice})`}
            </button>
          )}
        </div>
      )}

      {!gameState.settings.mortgageEnabled && (
        <div className="mortgage-notice-warn">
          Mortgaging is disabled in this room&apos;s settings. You can still delete properties to
          return them to the Bank.
        </div>
      )}

      {!canLiquidateNow && (
        <div className="mortgage-notice-warn">
          You can mortgage, delete properties, or sell buildings during your own turn (or while
          settling debt).
        </div>
      )}

      {myProperties.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 18 }}>
          You do not own any properties yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
          {myProperties.map((prop) => {
            const tile = getTileById(gameState.settings.mapId, prop.tileId);
            if (!isPurchasableTile(tile)) return null;

            const unmortgageCost = getUnmortgageCost(tile, gameState.settings.mortgageInterestPercent);
            const deleteRefund = prop.mortgaged
              ? Math.max(0, tile.price - tile.mortgageValue)
              : tile.price;
            const dotColor =
              tile.type === 'STREET' ? `var(--group-${tile.colorGroup})` : '#94a3b8';

            let groupHasBuildings = false;
            if (tile.type === 'STREET') {
              const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
              groupHasBuildings = groupTiles.some(
                (t) => (gameState.properties[t.id]?.houses ?? 0) > 0,
              );
            }

            const canMortgageTile =
              gameState.settings.mortgageEnabled &&
              canLiquidateNow &&
              !prop.mortgaged &&
              !groupHasBuildings;

            const canUnmortgageTile =
              gameState.settings.mortgageEnabled &&
              canUnmortgageNow &&
              prop.mortgaged &&
              (me?.cash ?? 0) >= unmortgageCost;

            const canDeleteTile =
              canLiquidateNow && prop.houses === 0 && !groupHasBuildings;

            const isConfirmingDelete = confirmDeleteTile === prop.tileId;

            return (
              <div
                key={prop.tileId}
                className="lobby-player-row"
                style={{ opacity: prop.mortgaged ? 0.88 : 1 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span className="color-dot" style={{ background: dotColor }} />
                  {tile.brandKey ? (
                    <BrandLogo
                      brandKey={tile.brandKey}
                      brandColor={tile.brandColor}
                      badgeCode={tile.badgeCode}
                      size={18}
                    />
                  ) : (tile.type === 'STREET' || tile.type === 'TRANSIT') && tile.countryCode ? (
                    <CountryFlag code={tile.countryCode} countryName={tile.country} size={17} />
                  ) : (
                    <TileCategoryIcon kind={tile.iconKind} size={16} />
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{tile.name}</span>
                      {prop.mortgaged && (
                        <span
                          className="badge-pill"
                          style={{ background: 'rgba(225, 29, 72, 0.2)', color: '#fda4af' }}
                        >
                          MORTGAGED
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                      {prop.mortgaged
                        ? `Redeem: $${unmortgageCost} (${gameState.settings.mortgageInterestPercent}% int.) • Delete: +$${deleteRefund} (50% rem.)`
                        : groupHasBuildings
                          ? prop.houses > 0
                            ? `${prop.houses === HOTEL_LEVEL ? '1 Hotel' : `${prop.houses} House${prop.houses > 1 ? 's' : ''}`} — Sell buildings in group first`
                            : 'Group has buildings — sell group buildings first to mortgage or delete'
                          : `Mortgage: +$${tile.mortgageValue} • Delete Refund: +$${tile.price}`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {tile.type === 'STREET' && prop.houses > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={busyTile === prop.tileId || !canLiquidateNow}
                      onClick={() => void run(prop.tileId, { type: 'SELL_HOUSE', tileId: prop.tileId })}
                    >
                      Sell (+$
                      {Math.floor(
                        (prop.houses === HOTEL_LEVEL ? tile.hotelCost : tile.houseCost) / 2,
                      )}
                      )
                    </button>
                  )}

                  {gameState.settings.mortgageEnabled && !prop.mortgaged && prop.houses === 0 && (
                    <button
                      type="button"
                      className="btn btn-warning btn-xs"
                      disabled={busyTile === prop.tileId || !canMortgageTile}
                      onClick={() =>
                        void run(prop.tileId, { type: 'MORTGAGE_PROPERTY', tileId: prop.tileId })
                      }
                    >
                      Mortgage (+${tile.mortgageValue})
                    </button>
                  )}

                  {gameState.settings.mortgageEnabled && prop.mortgaged && (
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      disabled={busyTile === prop.tileId || !canUnmortgageTile}
                      onClick={() =>
                        void run(prop.tileId, { type: 'UNMORTGAGE_PROPERTY', tileId: prop.tileId })
                      }
                    >
                      Unmortgage (-${unmortgageCost})
                    </button>
                  )}

                  {prop.houses === 0 && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      disabled={busyTile === prop.tileId || !canDeleteTile}
                      onClick={() => void handleDeleteTile(prop.tileId)}
                      title={
                        groupHasBuildings
                          ? 'Sell all group buildings first'
                          : prop.mortgaged
                            ? `Return mortgaged property to Bank for remaining $${deleteRefund}`
                            : `Return property to Bank for full $${deleteRefund} refund`
                      }
                      style={
                        isConfirmingDelete
                          ? {
                              background: '#dc2626',
                              color: '#ffffff',
                              border: '1px solid #ef4444',
                            }
                          : {
                              background: 'rgba(225, 29, 72, 0.16)',
                              color: '#f43f5e',
                              border: '1px solid rgba(244, 63, 94, 0.45)',
                            }
                      }
                    >
                      {isConfirmingDelete
                        ? `Confirm (+$${deleteRefund})`
                        : `Delete (+$${deleteRefund})`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          {pendingTile ? 'Return to Purchase' : 'Done'}
        </button>
      </div>
    </ModalShell>
  );
}
