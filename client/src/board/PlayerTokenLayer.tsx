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
  tileLeft: number;
  tileTop: number;
  width: number;
  height: number;
  safeZoneX: number;
  safeZoneY: number;
  safeWidth: number;
  safeHeight: number;
  minBound: number | null;
  maxBound: number | null;
  edge: string | null;
}

const CORNER_UNITS = 1.38;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 11.76
const MAX_NORMAL_DICE_STEPS = 12;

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
  metric: TileCenterMetric,
  tokenSize: number,
): [number, number] {
  if (peerCount <= 1) {
    return [0, 0];
  }

  if (metric.edge) {
    const isHorizontalEdge = metric.edge === 'top' || metric.edge === 'bottom';
    const parallelSpan = isHorizontalEdge ? metric.width : metric.height;
    const maxSpread = Math.max(0, (parallelSpan - tokenSize) * 0.46);

    if (peerCount === 2) {
      const spread = Math.min(maxSpread, Math.max(5, tokenSize * 0.44));
      return isHorizontalEdge
        ? peerIndex === 0
          ? [-spread, 0]
          : [spread, 0]
        : peerIndex === 0
          ? [0, -spread]
          : [0, spread];
    }

    const totalSpan = Math.min(parallelSpan * 0.66, tokenSize * 1.15);
    const step = (peerIndex / (peerCount - 1) - 0.5) * totalSpan;
    return isHorizontalEdge ? [step, 0] : [0, step];
  }

  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.max(7, Math.min(metric.safeWidth * 0.24, 14));
  const ry = Math.max(7, Math.min(metric.safeHeight * 0.24, 14));
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
}

/**
 * Locks tokens strictly in the exact midpoint band between the property name
 * and the 30% outer ownership color strip — never overlapping either.
 */
function clampTokenBetweenNameAndStrip(
  x: number,
  y: number,
  tokenSize: number,
  metric: TileCenterMetric,
): [number, number] {
  const half = tokenSize / 2;

  if (!metric.edge) {
    const minX = metric.tileLeft + half + 2;
    const maxX = metric.tileLeft + metric.width - half - 2;
    const minY = metric.tileTop + half + 2;
    const maxY = metric.tileTop + metric.height - half - 2;
    return [
      Math.max(minX, Math.min(maxX, x)),
      Math.max(minY, Math.min(maxY, y)),
    ];
  }

  if (metric.edge === 'top' || metric.edge === 'bottom') {
    const minX = metric.tileLeft + half + 1;
    const maxX = metric.tileLeft + metric.width - half - 1;
    const clampedX =
      minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : metric.tileLeft + metric.width / 2;

    if (metric.minBound !== null && metric.maxBound !== null) {
      const bandCenter = (metric.minBound + metric.maxBound) / 2;
      return [clampedX, bandCenter];
    }

    return [clampedX, y];
  }

  // Left & Right vertical edges
  const minY = metric.tileTop + half + 1;
  const maxY = metric.tileTop + metric.height - half - 1;
  const clampedY =
    minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : metric.tileTop + metric.height / 2;

  if (metric.minBound !== null && metric.maxBound !== null) {
    const bandCenter = (metric.minBound + metric.maxBound) / 2;
    return [bandCenter, clampedY];
  }

  return [x, clampedY];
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
      const tileLeft = rect.left - gridRect.left;
      const tileTop = rect.top - gridRect.top;

      const safeZoneEl = tileEl.querySelector<HTMLElement>('[data-token-safe-zone="true"]');
      const nameZoneEl = tileEl.querySelector<HTMLElement>('.tile-name-zone');
      const outerStripEl = tileEl.querySelector<HTMLElement>('.tile-outer-strip');

      let minBound: number | null = null;
      let maxBound: number | null = null;

      if (edgeAttr) {
        const nameRect = nameZoneEl?.getBoundingClientRect();
        const stripRect = outerStripEl?.getBoundingClientRect();

        if (edgeAttr === 'bottom') {
          minBound = nameRect ? nameRect.bottom - gridRect.top : tileTop + rect.height * 0.34;
          maxBound = stripRect ? stripRect.top - gridRect.top : tileTop + rect.height * 0.7;
        } else if (edgeAttr === 'top') {
          minBound = stripRect ? stripRect.bottom - gridRect.top : tileTop + rect.height * 0.3;
          maxBound = nameRect ? nameRect.top - gridRect.top : tileTop + rect.height * 0.66;
        } else if (edgeAttr === 'right') {
          minBound = nameRect ? nameRect.right - gridRect.left : tileLeft + rect.width * 0.34;
          maxBound = stripRect ? stripRect.left - gridRect.left : tileLeft + rect.width * 0.7;
        } else if (edgeAttr === 'left') {
          minBound = stripRect ? stripRect.right - gridRect.left : tileLeft + rect.width * 0.3;
          maxBound = nameRect ? nameRect.left - gridRect.left : tileLeft + rect.width * 0.66;
        }
      }

      const cx = tileLeft + rect.width / 2;
      const cy = tileTop + rect.height / 2;

      if (edgeAttr && minBound !== null && maxBound !== null && maxBound > minBound) {
        const isHorizontal = edgeAttr === 'top' || edgeAttr === 'bottom';
        nextMetrics[tileId] = {
          tileLeft,
          tileTop,
          width: rect.width,
          height: rect.height,
          safeZoneX: isHorizontal ? cx : (minBound + maxBound) / 2,
          safeZoneY: isHorizontal ? (minBound + maxBound) / 2 : cy,
          safeWidth: isHorizontal ? rect.width * 0.88 : maxBound - minBound,
          safeHeight: isHorizontal ? maxBound - minBound : rect.height * 0.88,
          minBound,
          maxBound,
          edge: edgeAttr,
        };
        return;
      }

      if (safeZoneEl) {
        const safeRect = safeZoneEl.getBoundingClientRect();
        if (safeRect.width > 2 && safeRect.height > 2) {
          nextMetrics[tileId] = {
            tileLeft,
            tileTop,
            width: rect.width,
            height: rect.height,
            safeZoneX: safeRect.left - gridRect.left + safeRect.width / 2,
            safeZoneY: safeRect.top - gridRect.top + safeRect.height / 2,
            safeWidth: safeRect.width,
            safeHeight: safeRect.height,
            minBound,
            maxBound,
            edge: edgeAttr,
          };
          return;
        }
      }

      nextMetrics[tileId] = {
        tileLeft,
        tileTop,
        width: rect.width,
        height: rect.height,
        safeZoneX: cx,
        safeZoneY: cy,
        safeWidth: rect.width * 0.72,
        safeHeight: rect.height * 0.72,
        minBound,
        maxBound,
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

  const [displayPositions, setDisplayPositions] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const p of players) initial[p.id] = p.position;
    return initial;
  });

  const directJumpIdsRef = useRef<Set<string>>(new Set());

  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (reducedMotionRef.current) {
      directJumpIdsRef.current.clear();
      setDisplayPositions((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const p of players) {
          if (next[p.id] !== p.position) {
            next[p.id] = p.position;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      return;
    }

    let hasImmediateUpdate = false;
    let needsClockwiseStep = false;
    const immediateJumpIds = new Set<string>();

    for (const p of players) {
      const cur = displayPositions[p.id];
      if (cur === undefined) {
        hasImmediateUpdate = true;
      } else if (cur !== p.position) {
        const forward = (p.position - cur + 40) % 40;
        const shouldDirectJump = p.inJail || forward > MAX_NORMAL_DICE_STEPS;
        if (shouldDirectJump) {
          hasImmediateUpdate = true;
          immediateJumpIds.add(p.id);
        } else {
          needsClockwiseStep = true;
        }
      }
    }

    if (hasImmediateUpdate) {
      directJumpIdsRef.current = immediateJumpIds;
      setDisplayPositions((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const p of players) {
          const cur = next[p.id];
          if (cur === undefined) {
            next[p.id] = p.position;
            changed = true;
          } else if (cur !== p.position) {
            const forward = (p.position - cur + 40) % 40;
            if (p.inJail || forward > MAX_NORMAL_DICE_STEPS) {
              next[p.id] = p.position;
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
      return;
    }

    if (!needsClockwiseStep) {
      directJumpIdsRef.current.clear();
      return;
    }

    const timer = window.setTimeout(() => {
      directJumpIdsRef.current.clear();
      setDisplayPositions((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const p of players) {
          const current = next[p.id];
          if (current === undefined) {
            next[p.id] = p.position;
            changed = true;
          } else if (current !== p.position) {
            const forward = (p.position - current + 40) % 40;
            if (p.inJail || forward > MAX_NORMAL_DICE_STEPS) {
              next[p.id] = p.position;
            } else {
              next[p.id] = (current + 1) % 40;
            }
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 105);

    return () => window.clearTimeout(timer);
  }, [players, displayPositions]);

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
        const isDirectJump = !reducedMotionRef.current && directJumpIdsRef.current.has(player.id);
        const peers = occupantsByTile.get(renderPos) ?? [player];
        const peerIndex = peers.findIndex((p) => p.id === player.id);
        const isCurrent = player.id === currentPlayerId;
        const metric = tileCenters[renderPos];

        if (metric) {
          const tileShortAxis = Math.min(metric.width, metric.height);
          const bandDepth =
            metric.minBound !== null && metric.maxBound !== null && metric.maxBound > metric.minBound
              ? metric.maxBound - metric.minBound
              : Math.min(metric.safeWidth, metric.safeHeight);

          const baseSize = metric.edge
            ? Math.max(13, Math.min(23, tileShortAxis * 0.44, bandDepth * 0.92))
            : Math.max(19, Math.min(28, tileShortAxis * 0.42));

          const tokenSize =
            peers.length > 2
              ? Math.max(12, Math.round(baseSize * 0.8))
              : peers.length === 2
                ? Math.max(13, Math.round(baseSize * 0.9))
                : Math.round(baseSize);

          const [dx, dy] = getFormationOffsetPx(peerIndex, peers.length, metric, tokenSize);
          const [finalX, finalY] = clampTokenBetweenNameAndStrip(
            metric.safeZoneX + dx,
            metric.safeZoneY + dy,
            tokenSize,
            metric,
          );
          const useCompactStyle = peers.length > 2 || tokenSize <= 17;

          return (
            <div
              key={player.id}
              className={`board-player-token emoji-token-wrap ${isCurrent ? 'active-mover' : ''} ${useCompactStyle ? 'compact-token' : ''} ${isMoving ? 'is-moving' : ''}`}
              style={{
                transform: `translate3d(${finalX}px, ${finalY}px, 0) translate(-50%, -50%)`,
                width: tokenSize,
                height: tokenSize,
                transitionDuration: isDirectJump ? '260ms' : undefined,
              }}
              title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
              aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
            >
              <EmojiPlayerToken
                emoji={player.tokenEmoji}
                color={player.color}
                size={tokenSize}
                isCurrent={isCurrent}
                compact={useCompactStyle}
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
              width: 20,
              height: 20,
              transitionDuration: isDirectJump ? '260ms' : undefined,
            }}
            title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
            aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
          >
            <EmojiPlayerToken
              emoji={player.tokenEmoji}
              color={player.color}
              size={20}
              isCurrent={isCurrent}
            />
          </div>
        );
      })}
    </div>
  );
});
