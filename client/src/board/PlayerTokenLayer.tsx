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
  nameEdgeBound: number | null;
  availableDepth: number;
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
  tokenSize: number,
): [number, number] {
  if (peerCount <= 1) {
    return [0, 0];
  }

  if (metric.edge) {
    const isHorizontalEdge = metric.edge === 'top' || metric.edge === 'bottom';
    const parallelSpan = isHorizontalEdge ? metric.width : metric.height;
    const maxSpread = Math.max(0, (parallelSpan - tokenSize) * 0.5);

    if (peerCount === 2) {
      const spread = Math.min(maxSpread, Math.max(5, tokenSize * 0.42));
      return isHorizontalEdge
        ? peerIndex === 0
          ? [-spread, 0]
          : [spread, 0]
        : peerIndex === 0
          ? [0, -spread]
          : [0, spread];
    }

    const totalSpan = Math.min(parallelSpan * 0.64, tokenSize * 1.15);
    const step = (peerIndex / (peerCount - 1) - 0.5) * totalSpan;
    return isHorizontalEdge ? [step, 0] : [0, step];
  }

  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.max(7, Math.min(metric.safeWidth * 0.24, 14));
  const ry = Math.max(7, Math.min(metric.safeHeight * 0.24, 14));
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
}

function clampTokenOutsideName(
  x: number,
  y: number,
  tokenSize: number,
  metric: TileCenterMetric,
): [number, number] {
  if (!metric.edge || metric.nameEdgeBound === null) {
    return [x, y];
  }

  const half = tokenSize / 2;
  const clearance = 1;
  const edgePad = 0.5;

  switch (metric.edge) {
    case 'bottom': {
      const minY = metric.nameEdgeBound + half + clearance;
      const maxY = metric.tileTop + metric.height - half - edgePad;
      const clampedY =
        minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : Math.min(minY, maxY + 1.5);
      return [x, clampedY];
    }
    case 'top': {
      const minY = metric.tileTop + half + edgePad;
      const maxY = metric.nameEdgeBound - half - clearance;
      const clampedY =
        minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : Math.max(maxY, minY - 1.5);
      return [x, clampedY];
    }
    case 'right': {
      const minX = metric.nameEdgeBound + half + clearance;
      const maxX = metric.tileLeft + metric.width - half - edgePad;
      const clampedX =
        minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : Math.min(minX, maxX + 1.5);
      return [clampedX, y];
    }
    case 'left': {
      const minX = metric.tileLeft + half + edgePad;
      const maxX = metric.nameEdgeBound - half - clearance;
      const clampedX =
        minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : Math.max(maxX, minX - 1.5);
      return [clampedX, y];
    }
    default:
      return [x, y];
  }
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

      let nameEdgeBound: number | null = null;
      let availableDepth = Math.max(rect.width, rect.height) * 0.52;

      if (edgeAttr && nameZoneEl) {
        const nameRect = nameZoneEl.getBoundingClientRect();
        if (edgeAttr === 'bottom') {
          nameEdgeBound = nameRect.bottom - gridRect.top;
          availableDepth = Math.max(0, tileTop + rect.height - nameEdgeBound);
        } else if (edgeAttr === 'top') {
          nameEdgeBound = nameRect.top - gridRect.top;
          availableDepth = Math.max(0, nameEdgeBound - tileTop);
        } else if (edgeAttr === 'right') {
          nameEdgeBound = nameRect.right - gridRect.left;
          availableDepth = Math.max(0, tileLeft + rect.width - nameEdgeBound);
        } else if (edgeAttr === 'left') {
          nameEdgeBound = nameRect.left - gridRect.left;
          availableDepth = Math.max(0, nameEdgeBound - tileLeft);
        }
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
            nameEdgeBound,
            availableDepth,
            edge: edgeAttr,
          };
          return;
        }
      }

      const fallback = computeFallbackSafeZone(
        {
          left: tileLeft,
          top: tileTop,
          width: rect.width,
          height: rect.height,
        },
        edgeAttr,
      );

      nextMetrics[tileId] = {
        tileLeft,
        tileTop,
        width: rect.width,
        height: rect.height,
        safeZoneX: fallback.x,
        safeZoneY: fallback.y,
        safeWidth: fallback.safeWidth,
        safeHeight: fallback.safeHeight,
        nameEdgeBound,
        availableDepth,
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

  // On-demand token movement:
  // - Clockwise 1..12 steps (normal dice rolls) walk tile-by-tile along the path.
  // - Backward card moves (e.g., 5/10 steps back), card teleports (>12 tiles),
  //   or direct trips to Prison jump straight to the target tile without walking anticlockwise.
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
    }, 88);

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
          let baseSize: number;

          if (metric.edge) {
            const proportionalSize = tileShortAxis * 0.50;
            const maxClearSize = Math.max(13, metric.availableDepth - 2);
            baseSize = Math.max(13.5, Math.min(28, proportionalSize, maxClearSize));
          } else {
            baseSize = Math.max(18, Math.min(30, tileShortAxis * 0.46));
          }

          const tokenSize =
            peers.length > 2
              ? Math.max(12, Math.round(baseSize * 0.80))
              : peers.length === 2
                ? Math.max(13, Math.round(baseSize * 0.90))
                : Math.round(baseSize);

          const [dx, dy] = getFormationOffsetPx(peerIndex, peers.length, metric, tokenSize);
          const [finalX, finalY] = clampTokenOutsideName(
            metric.safeZoneX + dx,
            metric.safeZoneY + dy,
            tokenSize,
            metric,
          );
          const useCompactStyle = peers.length > 2 || tokenSize <= 18;

          return (
            <div
              key={player.id}
              className={`board-player-token emoji-token-wrap ${isCurrent ? 'active-mover' : ''} ${useCompactStyle ? 'compact-token' : ''} ${isMoving ? 'is-moving' : ''}`}
              style={{
                transform: `translate3d(${finalX}px, ${finalY}px, 0) translate(-50%, -50%)`,
                width: tokenSize,
                height: tokenSize,
                transitionDuration: isDirectJump ? '300ms' : undefined,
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
              transitionDuration: isDirectJump ? '300ms' : undefined,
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
