import {
  getBoardMap,
  getColorGroupTiles,
  type ClientGameState,
  type ColorGroup,
  type CornerTile as CornerTileType,
  type GameAction,
} from '@capitalloop/shared';
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { ActionBar } from '../components/ActionBar';
import { ActivityLog } from '../components/ActivityLog';
import { DiceRoller } from '../components/DiceRoller';
import { GrantExtraTimeButton } from '../components/GrantExtraTimeButton';
import { TurnTimerPill } from '../components/TurnTimerPill';
import { soundService } from '../services/soundService';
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
  onAction: (action: GameAction) => Promise<boolean>;
  onInspectTile: (tileId: number) => void;
  onOpenBuild: () => void;
  onOpenTrade: () => void;
  onOpenMortgage: () => void;
  onOpenBankLoan?: () => void;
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
  onAction,
  onInspectTile,
  onOpenBuild,
  onOpenTrade,
  onOpenMortgage,
  onOpenBankLoan,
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

  // Detect completed street color sets (Individual & shared Team Mode sets)
  const completedColorGroups = useMemo(() => {
    const completed = new Set<ColorGroup>();
    const seenGroups = new Set<ColorGroup>();
    const isTeamMode = gameState.settings.gameMode === 'TEAM';

    for (const tile of map.tiles) {
      if (tile.type !== 'STREET' || seenGroups.has(tile.colorGroup)) continue;
      seenGroups.add(tile.colorGroup);

      const groupTiles = getColorGroupTiles(gameState.settings.mapId, tile.colorGroup);
      if (groupTiles.length === 0) continue;

      let factionKey: string | null = null;
      let allMatch = true;
      for (const gt of groupTiles) {
        const prop = gameState.properties[gt.id];
        if (!prop?.ownerId || prop.mortgaged) {
          allMatch = false;
          break;
        }
        const owner = gameState.players[prop.ownerId];
        if (!owner || owner.isBankrupt) {
          allMatch = false;
          break;
        }
        const key = isTeamMode && owner.teamId ? `team:${owner.teamId}` : `plr:${owner.id}`;
        if (factionKey === null) {
          factionKey = key;
        } else if (factionKey !== key) {
          allMatch = false;
          break;
        }
      }

      if (allMatch && factionKey !== null) {
        completed.add(tile.colorGroup);
      }
    }
    return completed;
  }, [gameState.players, gameState.properties, gameState.settings.gameMode, gameState.settings.mapId, map.tiles]);

  // Trigger an exact 2-second glow + chime whenever a color set newly completes
  const [justCompletedGroups, setJustCompletedGroups] = useState<Set<ColorGroup>>(() => new Set());
  const prevCompletedGroupsRef = useRef<Set<ColorGroup> | null>(null);
  const prevRoomCodeRef = useRef<string>(gameState.roomCode);
  const glowTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    return () => {
      for (const id of glowTimersRef.current) {
        window.clearTimeout(id);
      }
      glowTimersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (prevRoomCodeRef.current !== gameState.roomCode) {
      prevRoomCodeRef.current = gameState.roomCode;
      prevCompletedGroupsRef.current = new Set(completedColorGroups);
      for (const id of glowTimersRef.current) {
        window.clearTimeout(id);
      }
      glowTimersRef.current.clear();
      setJustCompletedGroups(new Set());
      return;
    }

    if (prevCompletedGroupsRef.current === null) {
      prevCompletedGroupsRef.current = new Set(completedColorGroups);
      return;
    }

    const newlyCompleted: ColorGroup[] = [];
    for (const grp of completedColorGroups) {
      if (!prevCompletedGroupsRef.current.has(grp)) {
        newlyCompleted.push(grp);
      }
    }
    prevCompletedGroupsRef.current = new Set(completedColorGroups);

    if (newlyCompleted.length === 0) return;

    soundService.play('setComplete');

    setJustCompletedGroups((prev) => {
      const next = new Set(prev);
      for (const g of newlyCompleted) next.add(g);
      return next;
    });

    const timerId = window.setTimeout(() => {
      glowTimersRef.current.delete(timerId);
      setJustCompletedGroups((prev) => {
        const next = new Set(prev);
        for (const g of newlyCompleted) next.delete(g);
        return next;
      });
    }, 2000);
    glowTimersRef.current.add(timerId);
  }, [completedColorGroups, gameState.roomCode]);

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
            const isCompleteSet =
              tile.type === 'STREET' && completedColorGroups.has(tile.colorGroup);
            const isSetJustCompleted =
              tile.type === 'STREET' && justCompletedGroups.has(tile.colorGroup);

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
                isCompleteSet={isCompleteSet}
                isSetJustCompleted={isSetJustCompleted}
                onInspect={onInspectTile}
              />
            );
          })}

          <div className="board-center">
            <div className="center-turn-header">
              <div className="turn-pill">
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
                <GrantExtraTimeButton gameState={gameState} myPlayerId={myPlayerId} onAction={onAction} />
              </div>
            </div>

            {inlineEventBanner && (
              <div className="desktop-event-slot" aria-live="polite">
                {inlineEventBanner}
              </div>
            )}

            <div className="center-dice-stage">
              <div className="center-dice-arena">
                <div className="center-side-emblem center-side-left" aria-hidden="true">
                  <CapitalLoopLogo variant="mark" size={24} />
                  <span>{map.visualStyle === 'LUXURY_EMPIRE' ? 'PRESTIGE' : map.visualStyle === 'CORPORATE_EMPIRE' ? 'BRANDS' : 'GLOBAL'}</span>
                </div>

                <DiceRoller
                  die1={gameState.lastDiceRoll?.die1 ?? 5}
                  die2={gameState.lastDiceRoll?.die2 ?? 6}
                  isRolling={isRollingDice}
                  isDoubles={gameState.lastDiceRoll?.isDoubles ?? false}
                />

                <div className="center-side-emblem center-side-right" aria-hidden="true">
                  <CapitalLoopLogo variant="mark" size={24} />
                  <span>LOOP</span>
                </div>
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
                  onOpenBankLoan={onOpenBankLoan}
                />
              </div>
            </div>

            <div className="center-log-box">
              <div className="center-log-header">
                <span>Live Activity</span>
                <span className="center-log-count">{gameState.log.length} events</span>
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
