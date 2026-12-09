import type { PlayerGameState } from '@capitalloop/shared';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { EmojiPlayerToken } from '../assets/tokenShapes';

interface PlayerTokenLayerProps {
  players: PlayerGameState[];
  currentPlayerId: string;
  boardGridRef: RefObject<HTMLDivElement | null>;
}

interface TileCenterMetric {
  width: number;
  height: number;
  safeZoneX: number;
  safeZoneY: number;
  safeWidth: number;
  safeHeight: number;
  edge: string | null;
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
 * Fallback calculation used only for corner tiles or if the DOM gap
 * element has not painted yet. For all property tiles, measureTiles()
 * directly reads the exact [data-token-safe-zone="true"] gap box so tokens
 * always stay between the property name and the 20% outer ownership bar.
 */
function computeFallbackSafeZone(
  rect: { left: number; top: number; width: number; height: number },
  edgeAttr: string | null,
): { x: number; y: number; safeWidth: number; safeHeight: number } {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  if (!edgeAttr) {
    return { x: cx, y: cy, safeWidth: rect.width * 0.72, safeHeight: rect.height * 0.72 };
  }

  const offsetX = rect.width * 0.14;
  const offsetY = rect.height * 0.14;

  switch (edgeAttr) {
    case 'top':
      return { x: cx, y: cy - offsetY, safeWidth: rect.width * 0.85, safeHeight: rect.height * 0.34 };
    case 'bottom':
      return { x: cx, y: cy + offsetY, safeWidth: rect.width * 0.85, safeHeight: rect.height * 0.34 };
    case 'left':
      return { x: cx - offsetX, y: cy, safeWidth: rect.width * 0.34, safeHeight: rect.height * 0.85 };
    case 'right':
      return { x: cx + offsetX, y: cy, safeWidth: rect.width * 0.34, safeHeight: rect.height * 0.85 };
    default:
      return { x: cx, y: cy, safeWidth: rect.width * 0.7, safeHeight: rect.height * 0.7 };
  }
}

function getFormationOffsetPx(
  peerIndex: number,
  peerCount: number,
  metric: TileCenterMetric,
): [number, number] {
  if (peerCount <= 1) {
    return [0, 0];
  }

  const isHorizontalGap =
    metric.edge === 'top' || metric.edge === 'bottom' || metric.safeWidth >= metric.safeHeight;

  if (peerCount === 2) {
    if (isHorizontalGap) {
      const spread = Math.min(metric.safeWidth * 0.24, 14);
      return peerIndex === 0 ? [-spread, 0] : [spread, 0];
    }
    const spread = Math.min(metric.safeHeight * 0.24, 14);
    return peerIndex === 0 ? [0, -spread] : [0, spread];
  }

  // 3+ players: keep tightly inside the safe gap along its primary axis
  // so no token ever climbs onto the property name.
  if (metric.edge) {
    const primarySpan = isHorizontalGap ? metric.safeWidth : metric.safeHeight;
    const secondarySpan = isHorizontalGap ? metric.safeHeight : metric.safeWidth;
    const step = (peerIndex / (peerCount - 1) - 0.5) * Math.min(primarySpan * 0.58, 28);
    const stagger = (peerIndex % 2 === 0 ? -1 : 1) * Math.min(secondarySpan * 0.14, 4);
    return isHorizontalGap ? [step, stagger] : [stagger, step];
  }

  // Corner tiles: balanced radial cluster
  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.min(metric.safeWidth * 0.24, 14);
  const ry = Math.min(metric.safeHeight * 0.24, 14);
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
      const safeZoneEl = tileEl.querySelector<HTMLElement>('[data-token-safe-zone="true"]');

      if (safeZoneEl) {
        const safeRect = safeZoneEl.getBoundingClientRect();
        if (safeRect.width > 2 && safeRect.height > 2) {
          nextMetrics[tileId] = {
            width: rect.width,
            height: rect.height,
            safeZoneX: safeRect.left - gridRect.left + safeRect.width / 2,
            safeZoneY: safeRect.top - gridRect.top + safeRect.height / 2,
            safeWidth: safeRect.width,
            safeHeight: safeRect.height,
            edge: edgeAttr,
          };
          return;
        }
      }

      const fallback = computeFallbackSafeZone(
        {
          left: rect.left - gridRect.left,
          top: rect.top - gridRect.top,
          width: rect.width,
          height: rect.height,
        },
        edgeAttr,
      );

      nextMetrics[tileId] = {
        width: rect.width,
        height: rect.height,
        safeZoneX: fallback.x,
        safeZoneY: fallback.y,
        safeWidth: fallback.safeWidth,
        safeHeight: fallback.safeHeight,
        edge: edgeAttr,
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

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) scheduleMeasure();
      });
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('orientationchange', scheduleMeasure);
    };
  }, [boardGridRef, measureTiles]);

  // Step-by-step token walking animation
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

        if (metric) {
          const gapShortAxis = Math.min(metric.safeWidth, metric.safeHeight);
          const tileShortAxis = Math.min(metric.width, metric.height);
          const maxFitSize = metric.edge
            ? Math.min(gapShortAxis * 0.92, tileShortAxis * 0.44)
            : tileShortAxis * 0.44;
          const baseSize = Math.max(13, Math.min(28, maxFitSize));
          const tokenSize = peers.length > 2 ? Math.round(baseSize * 0.82) : Math.round(baseSize);

          const [dx, dy] = getFormationOffsetPx(peerIndex, peers.length, metric);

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
              width: 24,
              height: 24,
            }}
            title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
            aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
          >
            <EmojiPlayerToken
              emoji={player.tokenEmoji}
              color={player.color}
              size={24}
              isCurrent={isCurrent}
            />
          </div>
        );
      })}
    </div>
  );
});
