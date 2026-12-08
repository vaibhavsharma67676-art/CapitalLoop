import type { PlayerGameState } from '@capitalloop/shared';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { EmojiPlayerToken } from '../assets/tokenShapes';

interface PlayerTokenLayerProps {
  players: PlayerGameState[];
  currentPlayerId: string;
  boardGridRef: RefObject<HTMLDivElement | null>;
}

interface TileCenterMetric {
  x: number;
  y: number;
  width: number;
  height: number;
}

const CORNER_UNITS = 1.38;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 11.76 (matches board.css)

function trackCenterPercent(trackIndexZeroBased: number): number {
  if (trackIndexZeroBased === 0) {
    return (CORNER_UNITS / 2 / TOTAL_GRID_UNITS) * 100;
  }
  if (trackIndexZeroBased === 10) {
    return ((TOTAL_GRID_UNITS - CORNER_UNITS / 2) / TOTAL_GRID_UNITS) * 100;
  }
  return ((CORNER_UNITS + (trackIndexZeroBased - 0.5)) / TOTAL_GRID_UNITS) * 100;
}

export function getTileGridCoords(tileId: number): { colIndex: number; rowIndex: number } {
  if (tileId >= 0 && tileId <= 10) {
    return { colIndex: tileId, rowIndex: 0 };
  }
  if (tileId >= 11 && tileId <= 20) {
    return { colIndex: 10, rowIndex: tileId - 10 };
  }
  if (tileId >= 21 && tileId <= 30) {
    return { colIndex: 30 - tileId, rowIndex: 10 };
  }
  return { colIndex: 0, rowIndex: 40 - tileId };
}

function getFormationOffsetPx(
  peerIndex: number,
  peerCount: number,
  tileWidth: number,
  tileHeight: number,
): [number, number] {
  if (peerCount <= 1) {
    return [0, 0];
  }

  const maxRadius = Math.max(5, Math.min(tileWidth, tileHeight) * 0.24);
  if (peerCount === 2) {
    const spread = Math.min(maxRadius, tileWidth * 0.2);
    return peerIndex === 0 ? [-spread, 0] : [spread, 0];
  }

  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.min(maxRadius, tileWidth * 0.26);
  const ry = Math.min(maxRadius, tileHeight * 0.26);
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
}

export const PlayerTokenLayer = memo(function PlayerTokenLayer({
  players,
  currentPlayerId,
  boardGridRef,
}: PlayerTokenLayerProps) {
  const [tileCenters, setTileCenters] = useState<Record<number, TileCenterMetric>>({});

  const measureTiles = useCallback(() => {
    const gridEl = boardGridRef.current;
    if (!gridEl) return;

    const gridRect = gridEl.getBoundingClientRect();
    if (gridRect.width === 0 || gridRect.height === 0) return;

    const nextMetrics: Record<number, TileCenterMetric> = {};
    const tileNodes = gridEl.querySelectorAll<HTMLElement>('[data-tile-id]');

    tileNodes.forEach((tileEl) => {
      const idRaw = tileEl.getAttribute('data-tile-id');
      if (!idRaw) return;
      const tileId = Number.parseInt(idRaw, 10);
      if (Number.isNaN(tileId)) return;

      const bodyEl = tileEl.querySelector<HTMLElement>('[data-tile-body]') ?? tileEl;
      const rect = bodyEl.getBoundingClientRect();

      nextMetrics[tileId] = {
        x: rect.left - gridRect.left + rect.width / 2,
        y: rect.top - gridRect.top + rect.height / 2,
        width: rect.width,
        height: rect.height,
      };
    });

    setTileCenters(nextMetrics);
  }, [boardGridRef]);

  useLayoutEffect(() => {
    measureTiles();
  }, [measureTiles]);

  useEffect(() => {
    const gridEl = boardGridRef.current;
    if (!gridEl) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measureTiles);
    };

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(gridEl);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('orientationchange', scheduleMeasure);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
    };
  }, [boardGridRef, measureTiles]);

  // ---- Step-by-step token walking animation --------------------------------
  // The server broadcasts only the final tile; tokens visibly hop tile-by-tile
  // along the shortest path. Reduced-motion users get instant placement.
  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>({});
  const targetsRef = useRef<Record<string, number>>({});
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const targets: Record<string, number> = {};
    for (const p of players) targets[p.id] = p.position;
    targetsRef.current = targets;
    if (reducedMotionRef.current) {
      setDisplayPositions(targets);
    }
  }, [players]);

  useEffect(() => {
    if (reducedMotionRef.current) return;
    const stepper = window.setInterval(() => {
      setDisplayPositions((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [playerId, target] of Object.entries(targetsRef.current)) {
          const current = next[playerId];
          if (current === undefined) {
            next[playerId] = target;
            changed = true;
            continue;
          }
          if (current !== target) {
            // Walk along the shortest direction around the 40-tile loop
            const forward = (target - current + 40) % 40;
            next[playerId] = forward <= 20 ? (current + 1) % 40 : (current + 39) % 40;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 95);
    return () => window.clearInterval(stepper);
  }, []);

  const { activePlayers, occupantsByTile } = useMemo(() => {
    const active = players.filter((p) => !p.isBankrupt);
    const grouped = new Map<number, PlayerGameState[]>();
    for (const player of active) {
      // Group by the ANIMATED position so tokens travelling together stay in formation
      const renderPos = displayPositions[player.id] ?? player.position;
      const list = grouped.get(renderPos) ?? [];
      list.push(player);
      grouped.set(renderPos, list);
    }
    return { activePlayers: active, occupantsByTile: grouped };
  }, [players, displayPositions]);

  return (
    <div className="token-overlay-layer" aria-label="Player positions">
      {activePlayers.map((player) => {
        const renderPos = displayPositions[player.id] ?? player.position;
        const isMoving = !reducedMotionRef.current && renderPos !== player.position;
        const peers = occupantsByTile.get(renderPos) ?? [player];
        const peerIndex = peers.findIndex((p) => p.id === player.id);
        const isCurrent = player.id === currentPlayerId;
        const metric = tileCenters[renderPos];

        // Premium emoji token sizing — large on roomy tiles, compact on small
        // (mobile) tiles so property names/prices stay readable beneath tokens.
        const tileSpan = metric ? Math.min(metric.width, metric.height) : 30;
        const scaleFactor = tileSpan >= 62 ? 0.74 : tileSpan >= 42 ? 0.66 : 0.52;
        const baseSize = Math.max(16, tileSpan * scaleFactor);
        const tokenSize = peers.length > 2 ? Math.round(baseSize * 0.82) : Math.round(baseSize);

        if (metric) {
          const [dx, dy] = getFormationOffsetPx(
            peerIndex,
            peers.length,
            metric.width,
            metric.height,
          );

          return (
            <div
              key={player.id}
              className={`board-player-token emoji-token-wrap ${isCurrent ? 'active-mover' : ''} ${peers.length > 2 ? 'compact-token' : ''} ${isMoving ? 'is-moving' : ''}`}
              style={{
                transform: `translate3d(${metric.x + dx}px, ${metric.y + dy}px, 0) translate(-50%, -50%)`,
                width: tokenSize,
                height: tokenSize,
              }}
              title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
              aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
            >
              <EmojiPlayerToken
                emoji={player.tokenEmoji}
                color={player.color}
                size={tokenSize}
                isCurrent={isCurrent}
                compact={peers.length > 2}
              />
            </div>
          );
        }

        const { colIndex, rowIndex } = getTileGridCoords(renderPos);
        const baseLeft = trackCenterPercent(colIndex);
        const baseTop = trackCenterPercent(rowIndex);

        return (
          <div
            key={player.id}
            className={`board-player-token emoji-token-wrap fallback-pos ${isCurrent ? 'active-mover' : ''}`}
            style={{
              left: `${baseLeft}%`,
              top: `${baseTop}%`,
              width: 26,
              height: 26,
            }}
            title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
            aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
          >
            <EmojiPlayerToken emoji={player.tokenEmoji} color={player.color} size={26} isCurrent={isCurrent} />
          </div>
        );
      })}
    </div>
  );
});
