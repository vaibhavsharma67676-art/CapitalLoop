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
  /** Y offset (px, relative to tile top) of the safe-zone center for tokens. */
  safeZoneY: number;
  /** X offset (px, relative to tile top) of the safe-zone center. */
  safeZoneX: number;
}

const CORNER_UNITS = 1.38;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 11.76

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

/**
 * Section 5 — Token Safe Zone.
 *
 * The safe zone is the lower-middle area of every property tile, positioned
 * BELOW the property name and ABOVE the bottom price/ownership bar.
 *
 * Geometry (in unrotated tile-local coordinates, before edge rotation):
 *   - The tile is divided into 3 vertical bands: top 28% footer (rotated
 *     to inner edge), middle ~50% name+icon area, lower-middle 22% safe zone.
 *   - Actually the footer is anchored to the INNER edge (toward board center)
 *     via the rotation, and the flag is anchored to the OUTER edge.
 *   - The safe zone sits between them, centered horizontally.
 *
 * For each edge, the safe zone is offset from the tile center toward the
 * INNER edge (board-center side) so it sits in the lower-middle of the
 * rotated content (between name and footer).
 */
function computeSafeZone(
  rect: { left: number; top: number; width: number; height: number },
  edgeAttr: string | null,
): { x: number; y: number } {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  if (!edgeAttr) return { x: cx, y: cy };

  // Offset toward the inner edge (board-center side). 18% of the tile's
  // short dimension — keeps tokens visually inside the lower-middle band
  // without covering the flag (outer edge) or the footer (inner edge).
  const shortDim = Math.min(rect.width, rect.height);
  const offset = shortDim * 0.18;

  switch (edgeAttr) {
    case 'top':
      // Inner edge is bottom → offset Y downward
      return { x: cx, y: cy + offset };
    case 'bottom':
      // Inner edge is top → offset Y upward
      return { x: cx, y: cy - offset };
    case 'left':
      // Inner edge is right → offset X rightward
      return { x: cx + offset, y: cy };
    case 'right':
      // Inner edge is left → offset X leftward
      return { x: cx - offset, y: cy };
    default:
      return { x: cx, y: cy };
  }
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

  // Section 5: tokens arrange in a neat horizontal row or compact cluster.
  // The row is oriented along the LONG axis of the tile so 2–4 tokens fit
  // comfortably inside the safe zone without climbing into the name area.
  const maxRadius = Math.max(5, Math.min(tileWidth, tileHeight) * 0.18);
  if (peerCount === 2) {
    const spread = Math.min(maxRadius, Math.max(tileWidth, tileHeight) * 0.18);
    // Use the long axis (whichever is larger).
    if (tileWidth >= tileHeight) {
      return peerIndex === 0 ? [-spread, 0] : [spread, 0];
    }
    return peerIndex === 0 ? [0, -spread] : [0, spread];
  }

  // 3+ peers: compact staggered cluster, kept inside the safe zone.
  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.min(maxRadius, tileWidth * 0.20);
  const ry = Math.min(maxRadius, tileHeight * 0.20);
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

      const edgeAttr = tileEl.getAttribute('data-tile-edge');
      const rect = tileEl.getBoundingClientRect();

      const safe = computeSafeZone(
        { left: rect.left - gridRect.left, top: rect.top - gridRect.top, width: rect.width, height: rect.height },
        edgeAttr,
      );

      nextMetrics[tileId] = {
        x: safe.x,
        y: safe.y,
        width: rect.width,
        height: rect.height,
        safeZoneX: safe.x,
        safeZoneY: safe.y,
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

        // Section 5 — token sizing kept compact so multiple tokens fit inside
        // the safe zone. Tokens never scale up enough to climb into the
        // flag/name area.
        const tileSpan = metric ? Math.min(metric.width, metric.height) : 30;
        const scaleFactor = tileSpan >= 62 ? 0.50 : tileSpan >= 42 ? 0.42 : 0.34;
        const baseSize = Math.max(14, tileSpan * scaleFactor);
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
                transform: `translate3d(${metric.safeZoneX + dx}px, ${metric.safeZoneY + dy}px, 0) translate(-50%, -50%)`,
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
