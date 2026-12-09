import { getBoardMap, isStreetTile, type ClientGameState, type ColorGroup } from '@capitalloop/shared';
import { memo, useMemo, useRef, type CSSProperties } from 'react';
import { CrownIcon, RobotIcon, TradeArrowsIcon } from '../assets/icons';

interface PlayerListPanelProps {
  gameState: ClientGameState;
  hostId: string;
  myPlayerId: string;
  onQuickTrade: (targetPlayerId: string) => void;
  /** Host-only kick (works for offline players in-game). */
  onKickPlayer?: (targetPlayerId: string) => void;
}

const GROUP_ORDER: readonly ColorGroup[] = [
  'brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue',
];

export const PlayerListPanel = memo(function PlayerListPanel({
  gameState,
  hostId,
  myPlayerId,
  onQuickTrade,
  onKickPlayer,
}: PlayerListPanelProps) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameState.turnOrder
      .map((id) => `${id}:${gameState.players[id]?.cash ?? -1}`)
      .join('|'),
  ]);

  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex];

  // Compute owned property color-group chips per player.
  const map = useMemo(() => getBoardMap(gameState.settings.mapId), [gameState.settings.mapId]);
  const playerGroupChips = useMemo(() => {
    const result: Record<string, ColorGroup[]> = {};
    for (const playerId of gameState.turnOrder) {
      result[playerId] = [];
    }
    for (const prop of Object.values(gameState.properties)) {
      if (!prop.ownerId) continue;
      const tile = map.tiles.find((t) => t.id === prop.tileId);
      if (!tile || !isStreetTile(tile)) continue;
      if (!prop.mortgaged) {
        const list = result[prop.ownerId] ?? [];
        if (!list.includes(tile.colorGroup)) {
          list.push(tile.colorGroup);
        }
        result[prop.ownerId] = list;
      }
    }
    // Sort chips by standard group order.
    for (const id of Object.keys(result)) {
      const list = result[id];
      if (list) {
        result[id] = list.sort(
          (a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b),
        );
      }
    }
    return result;
  }, [gameState.properties, gameState.turnOrder, map]);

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
    <div className="players-panel">
      <div className="section-heading" style={{ marginBottom: 8 }}>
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

        const chips = playerGroupChips[playerId] ?? [];

        return (
          <div
            key={player.id}
            className={`player-card-premium ${isCurrent ? 'active-turn' : ''} ${tradeHighlightClass} ${player.isBankrupt ? 'bankrupt' : ''}`}
            style={{
              '--player-color': player.color,
              borderColor: isCurrent ? 'var(--accent)' : `${player.color}44`,
            } as CSSProperties}
          >
            {/* Top row: avatar + name + status */}
            <div className="player-card-top-row">
              <span
                className="player-avatar-dot player-avatar-emoji"
                style={{ '--token-color': player.color } as CSSProperties}
              >
                <span style={{ fontSize: 16 }}>{player.tokenEmoji}</span>
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="player-card-name-row">
                  <span className="player-card-name">{player.nickname}</span>
                  {player.id === hostId && <CrownIcon size={12} style={{ color: 'var(--accent)' }} />}
                  {player.isBot && (
                    <span className="bot-pill" title={`${player.botDifficulty ?? 'MEDIUM'} AI Bot`}>
                      <RobotIcon size={10} />
                      {player.botDifficulty ? player.botDifficulty.slice(0, 3) : 'AI'}
                    </span>
                  )}
                  {isMe && <span className="player-card-you-label">You</span>}
                </div>
                <div className="player-card-status-row">
                  {player.isBankrupt ? (
                    <span style={{ color: '#fb7185' }}>Bankrupt</span>
                  ) : (
                    <>
                      {isOfferingTrade && (
                        <span className="trade-role-tag trade-role-offering">
                          <TradeArrowsIcon size={9} /> Offering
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
                      {player.jailFreeCards > 0 && <span>🎫 ×{player.jailFreeCards}</span>}
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Cash — large, bold */}
            <div className="player-card-cash-row">
              <span
                key={`${player.id}:${player.cash}`}
                className={`player-cash-large ${cashDelta[player.id] ? `cash-flash-${cashDelta[player.id]}` : ''}`}
              >
                ${player.cash.toLocaleString()}
              </span>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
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
                {canKick && (
                  <button
                    type="button"
                    className="btn btn-danger btn-xs"
                    onClick={() => onKickPlayer?.(player.id)}
                    title={player.isConnected ? `Remove ${player.nickname}` : `${player.nickname} is offline`}
                  >
                    {player.isConnected ? 'Kick' : 'Kick (Off)'}
                  </button>
                )}
              </div>
            </div>

            {/* Property color-group chips */}
            {chips.length > 0 && (
              <div className="player-card-chips">
                {chips.map((g) => (
                  <span
                    key={g}
                    className="player-chip"
                    style={{ background: `var(--group-${g})` }}
                    title={`${g} group`}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
