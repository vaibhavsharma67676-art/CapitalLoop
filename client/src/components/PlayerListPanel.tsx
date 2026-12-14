import {
  getTeamPreset,
  TEAM_COLOR_PRESETS,
  type ClientGameState,
} from '@capitalloop/shared';
import { memo, useMemo, useRef, type CSSProperties } from 'react';
import { CrownIcon, RobotIcon, TradeArrowsIcon } from '../assets/icons';
import { TokenEmojiGlyph } from '../assets/tokenShapes';

interface PlayerListPanelProps {
  gameState: ClientGameState;
  hostId: string;
  myPlayerId: string;
  hasActiveKickVote?: boolean;
  onQuickTrade: (targetPlayerId: string) => void;
  onVoteKickPlayer?: (targetPlayerId: string) => void;
  onOpenBankLoan?: () => void;
}

function resolveTeamInfo(gameState: ClientGameState, teamId: string | null | undefined) {
  if (!teamId) return null;
  const fromState = gameState.teams?.find((t) => t.id === teamId);
  if (fromState) return { id: fromState.id, name: fromState.name, color: fromState.color };
  const fromPreset = TEAM_COLOR_PRESETS.find((t) => t.id === teamId);
  if (fromPreset) return { id: fromPreset.id, name: fromPreset.name, color: fromPreset.color };
  const fallback = getTeamPreset(teamId);
  return { id: fallback.id, name: fallback.name, color: fallback.color };
}

export const PlayerListPanel = memo(function PlayerListPanel({
  gameState,
  hostId,
  myPlayerId,
  hasActiveKickVote = false,
  onQuickTrade,
  onVoteKickPlayer,
  onOpenBankLoan,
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
  const isTeamMode = gameState.settings.gameMode === 'TEAM';
  const loansEnabled = Boolean(gameState.settings.bankLoansEnabled);
  const myTeamId = gameState.players[myPlayerId]?.teamId ?? null;
  const amAlive = Boolean(gameState.players[myPlayerId] && !gameState.players[myPlayerId]?.isBankrupt);

  const activePlayerCount = useMemo(
    () =>
      gameState.turnOrder.filter((id) => {
        const p = gameState.players[id];
        return Boolean(p && !p.isBankrupt);
      }).length,
    [gameState.players, gameState.turnOrder],
  );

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
        {isTeamMode && (
          <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--accent)' }}>
            Team Mode
          </span>
        )}
      </div>

      {gameState.turnOrder.map((playerId) => {
        const player = gameState.players[playerId];
        if (!player) return null;

        const isCurrent = playerId === currentPlayerId && gameState.phase !== 'GAME_OVER';
        const isMe = playerId === myPlayerId;
        const teamInfo = isTeamMode ? resolveTeamInfo(gameState, player.teamId) : null;
        const isTeammate = Boolean(
          isTeamMode && !isMe && myTeamId && player.teamId && player.teamId === myTeamId,
        );
        const isOfferingTrade = tradeInitiators.has(playerId);
        const isReceivingTrade = tradeRecipients.has(playerId);
        const canTradeWith =
          !isMe &&
          !player.isBankrupt &&
          gameState.settings.tradingEnabled &&
          amAlive &&
          gameState.phase !== 'GAME_OVER';

        const canVoteKick =
          Boolean(onVoteKickPlayer) &&
          amAlive &&
          !isMe &&
          !player.isBankrupt &&
          activePlayerCount >= 3 &&
          gameState.phase !== 'GAME_OVER';

        const loan = loansEnabled ? (player.activeLoan ?? null) : null;
        const canBuyoutThisLoan =
          Boolean(onOpenBankLoan) &&
          loansEnabled &&
          amAlive &&
          !isMe &&
          Boolean(loan?.isDefaulted && loan.collateralTileId !== null) &&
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
            style={{
              ...(teamInfo ? { borderLeft: `3px solid ${teamInfo.color}` } : {}),
              flexWrap: 'wrap',
              rowGap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 115px' }}>
              <span
                className="player-avatar-dot player-avatar-emoji"
                style={{ '--token-color': player.color } as CSSProperties}
              >
                <TokenEmojiGlyph emoji={player.tokenEmoji} size={18} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    flexWrap: 'wrap',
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
                  {teamInfo && (
                    <span
                      style={{ color: teamInfo.color, fontWeight: 800 }}
                      title={isTeammate ? 'Teammate — $0 rent & shared color sets' : teamInfo.name}
                    >
                      ● {teamInfo.name}
                      {isTeammate ? ' (Ally)' : ''}
                    </span>
                  )}
                  {player.isBankrupt ? (
                    <span style={{ color: '#fb7185' }}>Bankrupt</span>
                  ) : (
                    <>
                      {loansEnabled && player.creditRating === 'VIP' && (
                        <span style={{ color: '#10b981', fontWeight: 800 }}>VIP</span>
                      )}
                      {loansEnabled && player.creditRating === 'RISKY' && (
                        <span style={{ color: '#f87171', fontWeight: 800 }}>Risky</span>
                      )}
                      {loan && (
                        <span
                          style={{
                            color: loan.isDefaulted ? '#ef4444' : '#fbbf24',
                            fontWeight: 800,
                          }}
                        >
                          {loan.isDefaulted ? `DEFAULT $${loan.remainingBalance}` : `Loan $${loan.remainingBalance}`}
                        </span>
                      )}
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

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                flexWrap: 'wrap',
                gap: 5,
                marginLeft: 'auto',
              }}
            >
              <span
                key={`${player.id}:${player.cash}`}
                className={`player-cash-badge ${cashDelta[player.id] ? `cash-flash-${cashDelta[player.id]}` : ''}`}
              >
                ${player.cash.toLocaleString()}
              </span>
              {canBuyoutThisLoan && (
                <button
                  type="button"
                  className="btn btn-warning btn-xs"
                  onClick={onOpenBankLoan}
                  title={`Buy out ${player.nickname}'s defaulted loan`}
                >
                  Buyout
                </button>
              )}
              {canTradeWith && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => onQuickTrade(player.id)}
                  title={isTeammate ? `Trade with teammate ${player.nickname}` : `Trade with ${player.nickname}`}
                >
                  Trade
                </button>
              )}
              {canVoteKick && (
                <button
                  type="button"
                  className="btn btn-danger btn-xs"
                  disabled={hasActiveKickVote}
                  onClick={() => onVoteKickPlayer?.(player.id)}
                  title={
                    hasActiveKickVote
                      ? 'A vote to kick is already in progress'
                      : `Start a vote to kick ${player.nickname}`
                  }
                >
                  {hasActiveKickVote ? 'Voting' : 'Vote Kick'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
