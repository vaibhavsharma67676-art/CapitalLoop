import type { ClientGameState } from '@capitalloop/shared';
import { memo, useMemo, useRef, type CSSProperties } from 'react';
import { CrownIcon, RobotIcon, TradeArrowsIcon } from '../assets/icons';

interface PlayerListPanelProps {
  gameState: ClientGameState;
  hostId: string;
  myPlayerId: string;
  onQuickTrade: (targetPlayerId: string) => void;
  /** Section 14 — host-only kick (works for offline players in-game). */
  onKickPlayer?: (targetPlayerId: string) => void;
}

export const PlayerListPanel = memo(function PlayerListPanel({
  gameState,
  hostId,
  myPlayerId,
  onQuickTrade,
  onKickPlayer,
}: PlayerListPanelProps) {
  // Track cash deltas so balances flash green/red when money moves
  const prevCashRef = useRef<Record<string, number>>({});
  const cashDelta = useMemo(() => {
    const deltas: Record<string, 'up' | 'down'> = {};
    for (const playerId of gameState.turnOrder) {
      const player = gameState.players[playerId];
      if (!player) continue;
      const prev = prevCashRef.current[playerId];
      if (prev !== undefined && prev !== player.cash) {
        deltas[playerId] = player.cash > prev ? 'up' : 'down';
      }
      prevCashRef.current[playerId] = player.cash;
    }
    return deltas;
    // Recompute only when player cash values actually change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameState.turnOrder
      .map((id) => `${id}:${gameState.players[id]?.cash ?? -1}`)
      .join('|'),
  ]);
  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex];

  const { tradeInitiators, tradeRecipients } = useMemo(() => {
    const initiators = new Set<string>();
    const recipients = new Set<string>();
    for (const trade of gameState.trades) {
      if (trade.status === 'PENDING') {
        initiators.add(trade.proposerId);
        recipients.add(trade.recipientId);
      }
    }
    return { tradeInitiators: initiators, tradeRecipients: recipients };
  }, [gameState.trades]);

  return (
    <div className="panel-card players-panel">
      <div className="section-heading" style={{ marginBottom: 2 }}>
        <span>Players ({gameState.turnOrder.length})</span>
      </div>

      {gameState.turnOrder.map((playerId) => {
        const player = gameState.players[playerId];
        if (!player) return null;

        const isCurrent = playerId === currentPlayerId && gameState.phase !== 'GAME_OVER';
        const isMe = playerId === myPlayerId;
        const isOfferingTrade = tradeInitiators.has(playerId);
        const isReceivingTrade = tradeRecipients.has(playerId);
        const canTradeWith =
          !isMe &&
          !player.isBankrupt &&
          gameState.settings.tradingEnabled &&
          !gameState.players[myPlayerId]?.isBankrupt &&
          gameState.phase !== 'GAME_OVER';
        // Section 14 — host can kick offline (or any non-host human) players
        // during an active game.
        const amHost = myPlayerId === hostId;
        const canKick =
          amHost &&
          Boolean(onKickPlayer) &&
          !isMe &&
          !player.isBot &&
          playerId !== hostId &&
          gameState.phase !== 'GAME_OVER';

        const tradeHighlightClass = isReceivingTrade
          ? 'trade-highlight-recipient'
          : isOfferingTrade
            ? 'trade-highlight-proposer'
            : '';

        return (
          <div
            key={player.id}
            className={`player-card-row ${isCurrent ? 'active-turn' : ''} ${tradeHighlightClass} ${player.isBankrupt ? 'bankrupt' : ''}`}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span
                className="player-avatar-dot player-avatar-emoji"
                style={{ '--token-color': player.color } as CSSProperties}
              >
                <span style={{ fontSize: 16 }}>{player.tokenEmoji}</span>
              </span>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontWeight: 700,
                    fontSize: '0.82rem',
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {player.nickname}
                  </span>
                  {player.id === hostId && <CrownIcon size={12} style={{ color: '#facc15' }} />}
                  {player.isBot && (
                    <span className="bot-pill" title={`${player.botDifficulty ?? 'MEDIUM'} AI Bot`}>
                      <RobotIcon size={10} />
                      {player.botDifficulty ? player.botDifficulty.slice(0, 3) : 'AI'}
                    </span>
                  )}
                  {isMe && (
                    <span style={{ fontSize: '0.68rem', color: 'var(--accent)' }}>(You)</span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: '0.68rem',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    gap: 5,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                  }}
                >
                  {player.isBankrupt ? (
                    <span style={{ color: '#fb7185' }}>Bankrupt</span>
                  ) : (
                    <>
                      {isOfferingTrade && (
                        <span className="trade-role-tag trade-role-offering">
                          <TradeArrowsIcon size={9} /> Offering Trade
                        </span>
                      )}
                      {isReceivingTrade && (
                        <span className="trade-role-tag trade-role-receiving">
                          <TradeArrowsIcon size={9} /> Trade Offer
                        </span>
                      )}
                      {player.inJail && <span style={{ color: '#fbbf24' }}>In Prison</span>}
                      {!player.isBot && !player.isConnected && (
                        <span style={{ color: '#f87171' }}>Offline</span>
                      )}
                      {player.jailFreeCards > 0 && <span>Card x{player.jailFreeCards}</span>}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <span
                key={`${player.id}:${player.cash}`}
                className={`player-cash-badge ${cashDelta[player.id] ? `cash-flash-${cashDelta[player.id]}` : ''}`}
              >
                ${player.cash.toLocaleString()}
              </span>
              {canTradeWith && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => onQuickTrade(player.id)}
                  title={`Trade with ${player.nickname}`}
                >
                  Trade
                </button>
              )}
              {/* Section 14 — host kick offline player during active game */}
              {canKick && (
                <button
                  type="button"
                  className="btn btn-danger btn-xs"
                  onClick={() => onKickPlayer?.(player.id)}
                  title={
                    player.isConnected
                      ? `Remove ${player.nickname} from the match`
                      : `${player.nickname} is offline — kick to free their seat`
                  }
                >
                  {player.isConnected ? 'Kick' : 'Kick (Offline)'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
