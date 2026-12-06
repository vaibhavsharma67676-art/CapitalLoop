import {
  getBoardMap,
  type ClientGameState,
  type CornerTile as CornerTileType,
  type GameAction,
} from '@capitalloop/shared';
import { memo, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { ActionBar } from '../components/ActionBar';
import { ActivityLog } from '../components/ActivityLog';
import { DiceRoller } from '../components/DiceRoller';
import { FloatingCashFeed } from '../components/FloatingCashFeed';
import { TurnTimerPill } from '../components/TurnTimerPill';
import type { CashFloatItem } from '../types/ui';
import { BoardTile, type BoardEdge } from './BoardTile';
import { CornerTile } from './CornerTile';
import { getTileGridCoords, PlayerTokenLayer } from './PlayerTokenLayer';

interface GameBoardProps {
  gameState: ClientGameState;
  myPlayerId: string;
  isRollingDice: boolean;
  mobileZoomed?: boolean;
  inlineEventBanner?: ReactNode;
  bannerHandlesPhaseAction?: boolean;
  cashFloats?: CashFloatItem[];
  onAction: (action: GameAction) => Promise<boolean>;
  onInspectTile: (tileId: number) => void;
  onOpenBuild: () => void;
  onOpenTrade: () => void;
  onOpenMortgage: () => void;
}

function getEdgeForTile(tileId: number): BoardEdge {
  if (tileId > 0 && tileId < 10) return 'top';
  if (tileId > 10 && tileId < 20) return 'right';
  if (tileId > 20 && tileId < 30) return 'bottom';
  return 'left';
}

export const GameBoard = memo(function GameBoard({
  gameState,
  myPlayerId,
  isRollingDice,
  mobileZoomed = false,
  inlineEventBanner,
  bannerHandlesPhaseAction = false,
  cashFloats = [],
  onAction,
  onInspectTile,
  onOpenBuild,
  onOpenTrade,
  onOpenMortgage,
}: GameBoardProps) {
  const boardGridRef = useRef<HTMLDivElement | null>(null);
  const map = useMemo(() => getBoardMap(gameState.settings.mapId), [gameState.settings.mapId]);
  const currentPlayerId = gameState.turnOrder[gameState.currentPlayerIndex] ?? '';
  const currentPlayer = gameState.players[currentPlayerId];
  const activeDeadline = gameState.phase === 'GAME_OVER' ? null : gameState.turnDeadlineAt;

  const allPlayers = useMemo(
    () =>
      gameState.turnOrder
        .map((id) => gameState.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [gameState.turnOrder, gameState.players],
  );

  const boardStyleClass =
    map.visualStyle === 'CORPORATE_EMPIRE'
      ? 'board-style-corporate'
      : map.visualStyle === 'LUXURY_EMPIRE'
        ? 'board-style-luxury'
        : 'board-style-global';

  const boardThemeVars = {
    '--board-accent': map.accentHex,
    '--board-secondary': map.secondaryHex,
  } as CSSProperties;

  return (
    <div className={`board-zoom-viewport ${mobileZoomed ? 'zoomed' : ''}`}>
      <div
        className={`board-square-wrapper ${boardStyleClass} ${mobileZoomed ? 'board-zoomed' : ''}`}
        style={boardThemeVars}
      >
        <div className="board-grid" ref={boardGridRef}>
          {map.tiles.map((tile) => {
            const { colIndex, rowIndex } = getTileGridCoords(tile.id);
            const gridColumn = colIndex + 1;
            const gridRow = rowIndex + 1;

            if (
              tile.type === 'START' ||
              tile.type === 'JAIL' ||
              tile.type === 'VACATION' ||
              tile.type === 'GO_TO_JAIL'
            ) {
              return (
                <CornerTile
                  key={tile.id}
                  tile={tile as CornerTileType}
                  gridColumn={gridColumn}
                  gridRow={gridRow}
                  passStartBonus={gameState.settings.passStartBonus}
                  vacationPot={gameState.vacationPot}
                  vacationPotEnabled={gameState.settings.vacationPotEnabled}
                  vacationBaseReward={gameState.settings.vacationBaseReward ?? 200}
                />
              );
            }

            const propState = gameState.properties[tile.id];
            const owner = propState?.ownerId ? gameState.players[propState.ownerId] : undefined;

            return (
              <BoardTile
                key={tile.id}
                tile={tile}
                edge={getEdgeForTile(tile.id)}
                gridColumn={gridColumn}
                gridRow={gridRow}
                houses={propState?.houses ?? 0}
                mortgaged={propState?.mortgaged ?? false}
                ownerColor={owner?.color ?? null}
                ownerName={owner?.nickname ?? null}
                onInspect={onInspectTile}
              />
            );
          })}

          {/* Spacious Deep Blackish-Purple Central Arena */}
          <div className="board-center">
            <div className="center-turn-header">
              <div className="turn-pill active-turn-glow">
                <span
                  className="color-dot"
                  style={{ background: currentPlayer?.color ?? 'var(--accent)' }}
                />
                <span>
                  {currentPlayerId === myPlayerId
                    ? 'Your Turn'
                    : `${currentPlayer?.nickname ?? 'Player'}'s Turn`}
                </span>
              </div>

              <div className="center-turn-meta">
                <span className="badge-pill board-edition-badge">{map.name}</span>
                <span className="badge-pill">Turn #{gameState.turnNumber}</span>
                <TurnTimerPill deadlineAt={activeDeadline} serverNow={gameState.serverNow} />
              </div>
            </div>

            {inlineEventBanner && (
              <div className="desktop-event-slot" aria-live="polite">
                {inlineEventBanner}
              </div>
            )}

            <FloatingCashFeed items={cashFloats} />

            {/* Realistic 3D White Dice + Ambient Shadow */}
            <div className="center-dice-stage">
              <DiceRoller
                die1={gameState.lastDiceRoll?.die1 ?? 5}
                die2={gameState.lastDiceRoll?.die2 ?? 6}
                isRolling={isRollingDice}
                isDoubles={gameState.lastDiceRoll?.isDoubles ?? false}
              />

              {/* Compact Cartoon Avatars Strip (matches reference center lower-middle aesthetic) */}
              <div className="center-cartoon-roster" aria-label="Active match players">
                {allPlayers.slice(0, 6).map((p) => {
                  const isTurn = p.id === currentPlayerId && gameState.phase !== 'GAME_OVER';
                  return (
                    <span
                      key={p.id}
                      className={`center-mini-avatar-pill ${isTurn ? 'is-active' : ''} ${p.isBankrupt ? 'is-out' : ''}`}
                      title={`${p.nickname} — $${p.cash.toLocaleString()}`}
                    >
                      <span
                        className="center-mini-cartoon-dot"
                        style={{ background: p.color }}
                        aria-hidden="true"
                      >
                        <span className="mini-eye" />
                        <span className="mini-eye" />
                      </span>
                      <span className="center-mini-name">{p.nickname}</span>
                    </span>
                  );
                })}
              </div>

              <div className="desktop-center-actions">
                <ActionBar
                  gameState={gameState}
                  myPlayerId={myPlayerId}
                  hideBannerHandledActions={bannerHandlesPhaseAction}
                  onAction={onAction}
                  onOpenBuild={onOpenBuild}
                  onOpenTrade={onOpenTrade}
                  onOpenMortgage={onOpenMortgage}
                />
              </div>
            </div>

            <div className="center-log-box">
              <div className="center-log-header">
                <span>Live Activity</span>
                <span className="center-log-count">Room {gameState.roomCode}</span>
              </div>
              <ActivityLog entries={gameState.log} players={gameState.players} />
            </div>
          </div>

          <PlayerTokenLayer
            players={allPlayers}
            currentPlayerId={currentPlayerId}
            boardGridRef={boardGridRef}
          />
        </div>
      </div>
    </div>
  );
});
