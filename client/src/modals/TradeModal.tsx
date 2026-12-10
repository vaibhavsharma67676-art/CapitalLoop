import {
  getColorGroupTiles,
  getTileById,
  isPurchasableTile,
  type ClientGameState,
  type GameAction,
  type TradeOffer,
  type TradeOfferItem,
} from '@capitalloop/shared';
import { useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../assets/BrandLogo';
import { CountryFlag } from '../assets/countryFlags';
import { TileCategoryIcon, TradeArrowsIcon } from '../assets/icons';
import { TokenEmojiGlyph } from '../assets/tokenShapes';
import { ModalShell } from './ModalShell';

interface TradeModalProps {
  gameState: ClientGameState;
  myPlayerId: string;
  mode: 'CREATE' | 'VIEW';
  initialTargetPlayerId?: string;
  existingTrade?: TradeOffer;
  onAction: (action: GameAction) => Promise<boolean>;
  onClose: () => void;
}

function getTradableTileIds(gameState: ClientGameState, playerId: string): number[] {
  const result: number[] = [];
  for (const prop of Object.values(gameState.properties)) {
    if (prop.ownerId !== playerId) continue;
    const tile = getTileById(gameState.settings.mapId, prop.tileId);
    if (!isPurchasableTile(tile)) continue;
    if (tile.type === 'STREET') {
      const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
      const hasBuildings = groupTiles.some((t) => (gameState.properties[t.id]?.houses ?? 0) > 0);
      if (hasBuildings) continue;
    }
    result.push(prop.tileId);
  }
  return result.sort((a, b) => a - b);
}

function computeOfferSummary(
  gameState: ClientGameState,
  item: TradeOfferItem,
): { totalValue: number; text: string; isEmpty: boolean } {
  let propValue = 0;
  const parts: string[] = [];

  if (item.cash > 0) {
    parts.push(`$${item.cash.toLocaleString()}`);
  }

  if (item.propertyIds.length > 0) {
    const names = item.propertyIds.map((id) => {
      const tile = getTileById(gameState.settings.mapId, id);
      if (isPurchasableTile(tile)) propValue += tile.price;
      return tile.shortLabel || tile.name;
    });
    parts.push(names.join(', '));
  }

  if (item.jailFreeCards > 0) {
    parts.push(`${item.jailFreeCards} Prison Card${item.jailFreeCards > 1 ? 's' : ''}`);
  }

  return {
    totalValue: item.cash + propValue,
    text: parts.length > 0 ? parts.join(' + ') : 'Nothing selected',
    isEmpty: parts.length === 0,
  };
}

export function TradeModal({
  gameState,
  myPlayerId,
  mode,
  initialTargetPlayerId,
  existingTrade,
  onAction,
  onClose,
}: TradeModalProps) {
  const [isCountering, setIsCountering] = useState(false);
  const [busy, setBusy] = useState(false);

  const otherActivePlayers = useMemo(
    () =>
      gameState.turnOrder
        .map((id) => gameState.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p && !p.isBankrupt && p.id !== myPlayerId)),
    [gameState.players, gameState.turnOrder, myPlayerId],
  );

  const isViewOnly = mode === 'VIEW' && Boolean(existingTrade) && !isCountering;
  const amRecipient = existingTrade?.recipientId === myPlayerId;
  const amProposer = existingTrade?.proposerId === myPlayerId;

  const [targetPlayerId, setTargetPlayerId] = useState<string>(() => {
    if (existingTrade) {
      return existingTrade.proposerId === myPlayerId
        ? existingTrade.recipientId
        : existingTrade.proposerId;
    }
    return initialTargetPlayerId ?? otherActivePlayers[0]?.id ?? '';
  });

  const [myOffer, setMyOffer] = useState<TradeOfferItem>(() => {
    if (existingTrade) {
      return existingTrade.proposerId === myPlayerId
        ? { ...existingTrade.offered, propertyIds: [...existingTrade.offered.propertyIds] }
        : { ...existingTrade.requested, propertyIds: [...existingTrade.requested.propertyIds] };
    }
    return { cash: 0, propertyIds: [], jailFreeCards: 0 };
  });

  const [theirOffer, setTheirOffer] = useState<TradeOfferItem>(() => {
    if (existingTrade) {
      return existingTrade.proposerId === myPlayerId
        ? { ...existingTrade.requested, propertyIds: [...existingTrade.requested.propertyIds] }
        : { ...existingTrade.offered, propertyIds: [...existingTrade.offered.propertyIds] };
    }
    return { cash: 0, propertyIds: [], jailFreeCards: 0 };
  });

  // Always show "You" on the left if you are part of the trade so You Give / You Get is crystal clear
  const leftPlayerId = isViewOnly && existingTrade ? existingTrade.proposerId : myPlayerId;
  const rightPlayerId = isViewOnly && existingTrade ? existingTrade.recipientId : targetPlayerId;

  const leftPlayer = gameState.players[leftPlayerId];
  const rightPlayer = gameState.players[rightPlayerId];

  const leftItems = isViewOnly && existingTrade ? existingTrade.offered : myOffer;
  const rightItems = isViewOnly && existingTrade ? existingTrade.requested : theirOffer;

  const leftTradable = useMemo(
    () => (leftPlayer ? getTradableTileIds(gameState, leftPlayer.id) : []),
    [gameState, leftPlayer],
  );
  const rightTradable = useMemo(
    () => (rightPlayer ? getTradableTileIds(gameState, rightPlayer.id) : []),
    [gameState, rightPlayer],
  );

  const leftSummary = useMemo(() => computeOfferSummary(gameState, leftItems), [gameState, leftItems]);
  const rightSummary = useMemo(() => computeOfferSummary(gameState, rightItems), [gameState, rightItems]);

  const leftRoleLabel =
    isViewOnly && existingTrade
      ? leftPlayerId === myPlayerId
        ? 'You Give'
        : `${leftPlayer?.nickname ?? 'Sender'} Gives`
      : 'You Give';

  const rightRoleLabel =
    isViewOnly && existingTrade
      ? rightPlayerId === myPlayerId
        ? 'You Give'
        : `${rightPlayer?.nickname ?? 'Partner'} Gives`
      : 'You Receive';

  const toggleProperty = (side: 'left' | 'right', tileId: number) => {
    if (isViewOnly) return;
    const setter = side === 'left' ? setMyOffer : setTheirOffer;
    setter((prev) => ({
      ...prev,
      propertyIds: prev.propertyIds.includes(tileId)
        ? prev.propertyIds.filter((id) => id !== tileId)
        : [...prev.propertyIds, tileId],
    }));
  };

  const handleSubmit = async () => {
    if (!rightPlayer || busy) return;
    setBusy(true);
    try {
      const ok =
        isCountering && existingTrade
          ? await onAction({
              type: 'COUNTER_TRADE',
              tradeId: existingTrade.id,
              offered: myOffer,
              requested: theirOffer,
            })
          : await onAction({
              type: 'PROPOSE_TRADE',
              recipientId: rightPlayer.id,
              offered: myOffer,
              requested: theirOffer,
            });
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleTradeDecision = async (action: GameAction) => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await onAction(action);
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  const title = isCountering
    ? 'Counter Trade Offer'
    : isViewOnly
      ? `Trade Offer • ${existingTrade?.status ?? 'PENDING'}`
      : 'Trade Deal';

  const subtitle =
    leftPlayer && rightPlayer
      ? `${leftPlayer.nickname} ⇄ ${rightPlayer.nickname}`
      : undefined;

  const canSend = Boolean(rightPlayer && (!leftSummary.isEmpty || !rightSummary.isEmpty));

  return (
    <ModalShell title={title} subtitle={subtitle} wide onClose={onClose}>
      {!isViewOnly && !isCountering && (
        <div className="trade-partner-bar">
          <label className="setting-label" htmlFor="trade-partner-select" style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>
            Trade Partner
          </label>
          <select
            id="trade-partner-select"
            className="select-field"
            value={targetPlayerId}
            onChange={(e) => {
              setTargetPlayerId(e.target.value);
              setTheirOffer({ cash: 0, propertyIds: [], jailFreeCards: 0 });
            }}
          >
            {otherActivePlayers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nickname} (${p.cash.toLocaleString()})
              </option>
            ))}
          </select>
        </div>
      )}

      {leftPlayer && rightPlayer ? (
        <>
          {/* Crystal-Clear Live Trade Summary Bar */}
          <div className="trade-summary-strip" aria-live="polite">
            <div className="trade-summary-half trade-summary-give">
              <div className="trade-summary-label">
                <span>{leftPlayer.nickname} gives</span>
                <span className="trade-summary-val">${leftSummary.totalValue.toLocaleString()}</span>
              </div>
              <div className={`trade-summary-items ${leftSummary.isEmpty ? 'is-empty' : ''}`}>
                {leftSummary.text}
              </div>
            </div>

            <div className="trade-summary-swap" aria-hidden="true">
              ⇄
            </div>

            <div className="trade-summary-half trade-summary-get">
              <div className="trade-summary-label">
                <span>{rightPlayer.nickname} gives</span>
                <span className="trade-summary-val">${rightSummary.totalValue.toLocaleString()}</span>
              </div>
              <div className={`trade-summary-items ${rightSummary.isEmpty ? 'is-empty' : ''}`}>
                {rightSummary.text}
              </div>
            </div>
          </div>

          {/* Strictly Parallel Side-by-Side Columns (Desktop + Tablet + Mobile) */}
          <div className="trade-columns trade-columns-parallel">
            <TradeColumn
              roleLabel={leftRoleLabel}
              roleTone="offered"
              player={leftPlayer}
              gameState={gameState}
              tradableIds={leftTradable}
              items={leftItems}
              totalValue={leftSummary.totalValue}
              readOnly={isViewOnly}
              onCashChange={(cash) => setMyOffer((prev) => ({ ...prev, cash }))}
              onJailCardChange={(jailFreeCards) => setMyOffer((prev) => ({ ...prev, jailFreeCards }))}
              onToggleProperty={(id) => toggleProperty('left', id)}
            />

            <TradeColumn
              roleLabel={rightRoleLabel}
              roleTone="requested"
              player={rightPlayer}
              gameState={gameState}
              tradableIds={rightTradable}
              items={rightItems}
              totalValue={rightSummary.totalValue}
              readOnly={isViewOnly}
              onCashChange={(cash) => setTheirOffer((prev) => ({ ...prev, cash }))}
              onJailCardChange={(jailFreeCards) => setTheirOffer((prev) => ({ ...prev, jailFreeCards }))}
              onToggleProperty={(id) => toggleProperty('right', id)}
            />
          </div>
        </>
      ) : (
        <div style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: 16 }}>
          No active players available for trading.
        </div>
      )}

      <div className="modal-actions" style={{ justifyContent: 'center' }}>
        {isViewOnly && existingTrade ? (
          <>
            {amRecipient && existingTrade.status === 'PENDING' && (
              <>
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  disabled={busy}
                  onClick={() => void handleTradeDecision({ type: 'ACCEPT_TRADE', tradeId: existingTrade.id })}
                >
                  Accept Deal
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => setIsCountering(true)}
                >
                  <TradeArrowsIcon size={14} />
                  Counteroffer
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy}
                  onClick={() => void handleTradeDecision({ type: 'REJECT_TRADE', tradeId: existingTrade.id })}
                >
                  Reject
                </button>
              </>
            )}
            {amProposer && existingTrade.status === 'PENDING' && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busy}
                onClick={() => void handleTradeDecision({ type: 'CANCEL_TRADE', tradeId: existingTrade.id })}
              >
                Cancel Trade
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Close
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busy || !canSend}
              onClick={() => void handleSubmit()}
            >
              <TradeArrowsIcon size={14} />
              {isCountering ? 'Send Counteroffer' : 'Send Trade Offer'}
            </button>
          </>
        )}
      </div>
    </ModalShell>
  );
}

function TradeColumn({
  roleLabel,
  roleTone,
  player,
  gameState,
  tradableIds,
  items,
  totalValue,
  readOnly,
  onCashChange,
  onJailCardChange,
  onToggleProperty,
}: {
  roleLabel: string;
  roleTone: 'offered' | 'requested';
  player: ClientGameState['players'][string];
  gameState: ClientGameState;
  tradableIds: number[];
  items: TradeOfferItem;
  totalValue: number;
  readOnly: boolean;
  onCashChange: (cash: number) => void;
  onJailCardChange: (cards: number) => void;
  onToggleProperty: (tileId: number) => void;
}) {
  const maxCash = Math.max(0, player.cash);
  const [cashText, setCashText] = useState<string>(String(items.cash));
  const displayTileIds = readOnly ? items.propertyIds : tradableIds;

  useEffect(() => {
    setCashText(String(items.cash));
  }, [items.cash]);

  const handleManualCashChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '');
    setCashText(cleaned);
    if (cleaned === '') {
      onCashChange(0);
      return;
    }
    const parsed = Number.parseInt(cleaned, 10);
    if (!Number.isNaN(parsed)) {
      onCashChange(Math.max(0, Math.min(maxCash, parsed)));
    }
  };

  const handleManualCashBlur = () => {
    const clamped = Math.max(0, Math.min(maxCash, items.cash));
    setCashText(String(clamped));
    onCashChange(clamped);
  };

  const addQuickCash = (delta: number) => {
    if (readOnly || maxCash === 0) return;
    onCashChange(Math.max(0, Math.min(maxCash, items.cash + delta)));
  };

  return (
    <div className={`trade-side-card trade-side-${roleTone}`}>
      {/* Player Identity + Role Badge */}
      <div className="trade-side-header">
        <div className="trade-player-id">
          <span
            className="trade-player-token"
            style={{ borderColor: player.color }}
            aria-hidden="true"
          >
            <TokenEmojiGlyph emoji={player.tokenEmoji} size={15} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="trade-player-name">{player.nickname}</div>
            <div className="trade-player-bal">Bal: ${maxCash.toLocaleString()}</div>
          </div>
        </div>
        <span className={`trade-side-badge trade-side-badge-${roleTone}`}>{roleLabel}</span>
      </div>

      {/* Cash Section */}
      {readOnly ? (
        <div className="trade-readonly-cash">
          <span>Cash</span>
          <strong>${items.cash.toLocaleString()}</strong>
        </div>
      ) : (
        <div className="trade-cash-box">
          <div className="trade-cash-top">
            <span>Cash</span>
            <div className="trade-cash-input-wrap">
              <span>$</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                className="input-field trade-cash-input"
                disabled={maxCash === 0}
                value={cashText}
                aria-label={`${player.nickname} cash amount`}
                onChange={(e) => handleManualCashChange(e.target.value)}
                onBlur={handleManualCashBlur}
              />
            </div>
          </div>

          <input
            type="range"
            className="trade-range-slider"
            min={0}
            max={maxCash}
            step={10}
            disabled={maxCash === 0}
            value={Math.min(items.cash, maxCash)}
            aria-label={`${player.nickname} cash slider`}
            onChange={(e) => onCashChange(Number(e.target.value))}
          />

          {maxCash > 0 && (
            <div className="trade-quick-cash-row">
              <button type="button" className="trade-quick-btn" onClick={() => addQuickCash(50)}>
                +$50
              </button>
              <button type="button" className="trade-quick-btn" onClick={() => addQuickCash(100)}>
                +$100
              </button>
              {items.cash > 0 && (
                <button type="button" className="trade-quick-btn" onClick={() => onCashChange(0)}>
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Prison Free Cards */}
      {(readOnly ? items.jailFreeCards > 0 : player.jailFreeCards > 0) && (
        <div className="trade-jail-row">
          <span>Prison Card ({player.jailFreeCards})</span>
          {readOnly ? (
            <strong>×{items.jailFreeCards}</strong>
          ) : (
            <input
              type="number"
              className="input-field trade-jail-input"
              min={0}
              max={player.jailFreeCards}
              value={items.jailFreeCards}
              onChange={(e) =>
                onJailCardChange(Math.max(0, Math.min(player.jailFreeCards, Number(e.target.value) || 0)))
              }
            />
          )}
        </div>
      )}

      {/* Properties List */}
      <div className="trade-prop-header">
        <span>Properties ({items.propertyIds.length})</span>
        <span>Total: ${totalValue.toLocaleString()}</span>
      </div>

      <div className="trade-prop-list">
        {displayTileIds.length === 0 ? (
          <div className="trade-empty-props">
            {readOnly ? 'No properties included' : 'No tradable properties'}
          </div>
        ) : (
          displayTileIds.map((tileId) => {
            const tile = getTileById(gameState.settings.mapId, tileId);
            const propState = gameState.properties[tileId];
            const isMortgaged = Boolean(propState?.mortgaged);
            const selected = items.propertyIds.includes(tileId);
            const price = isPurchasableTile(tile) ? tile.price : 0;
            const dotColor =
              tile.type === 'STREET' ? `var(--group-${tile.colorGroup})` : '#94a3b8';

            return (
              <button
                key={tileId}
                type="button"
                className={`trade-prop-chip ${selected ? 'selected' : ''}`}
                disabled={readOnly}
                onClick={() => onToggleProperty(tileId)}
              >
                <span className="trade-prop-left">
                  <span className="color-dot" style={{ background: dotColor }} />
                  {tile.brandKey ? (
                    <BrandLogo
                      brandKey={tile.brandKey}
                      brandColor={tile.brandColor}
                      badgeCode={tile.badgeCode}
                      size={14}
                    />
                  ) : (tile.type === 'STREET' || tile.type === 'TRANSIT') && tile.countryCode ? (
                    <CountryFlag code={tile.countryCode} countryName={tile.country} size={14} />
                  ) : (
                    <TileCategoryIcon kind={tile.iconKind} size={13} />
                  )}
                  <span className="trade-prop-name">{tile.name}</span>
                </span>
                <span className="trade-prop-right">
                  {isMortgaged && <span className="trade-mort-tag">MORT</span>}
                  <span>${price}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
