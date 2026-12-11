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

interface ActiveTokenAnimation {
  startX: number;
  startY: number;
  intermediateTiles: number[];
  toTile: number;
  startTime: number;
  duration: number;
  currentX: number;
  currentY: number;
}

const CORNER_UNITS = 1.58;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 12.16
const MAX_NORMAL_DICE_STEPS = 12;

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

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

function samplePolyline(
  points: ReadonlyArray<readonly [number, number]>,
  fraction: number,
): [number, number] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [0, 0];
  if (points.length === 1 || fraction <= 0) return [first[0], first[1]];
  if (fraction >= 1) return [last[0], last[1]];

  const segLengths: number[] = [];
  let totalLength = 0;

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength < 0.01) {
    return [last[0], last[1]];
  }

  let remaining = fraction * totalLength;
  for (let i = 0; i < segLengths.length; i += 1) {
    const segLen = segLengths[i] ?? 0;
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;

    if (remaining <= segLen || i === segLengths.length - 1) {
      const localT = segLen > 0.001 ? Math.min(1, Math.max(0, remaining / segLen)) : 1;
      return [a[0] + (b[0] - a[0]) * localT, a[1] + (b[1] - a[1]) * localT];
    }
    remaining -= segLen;
  }

  return [last[0], last[1]];
}

export const PlayerTokenLayer = memo(function PlayerTokenLayer({
  players,
  currentPlayerId,
  boardGridRef,
}: PlayerTokenLayerProps) {
  const [tileCenters, setTileCenters] = useState<Record<number, TileCenterMetric>>({});
  const tileCentersRef = useRef<Record<number, TileCenterMetric>>({});
  tileCentersRef.current = tileCenters;

  const tokenElRefs = useRef>(new Map());
  const activeAnimsRef = useRef>(new Map());
  const lastTileByPlayerRef = useRef>(new Map());
  const lastVisualPosRef = useRef>(new Map());
  const latestTargetsRef = useRef>(new Map());
  const rafLoopIdRef = useRef<number | null>(null);

  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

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

  // Continuous 60/120 FPS requestAnimationFrame glide loop
  const ensureRafLoop = useCallback(() => {
    if (rafLoopIdRef.current !== null) return;

    const tick = (now: number) => {
      const anims = activeAnimsRef.current;
      const centers = tileCentersRef.current;
      const finishedIds: string[] = [];

      anims.forEach((anim, playerId) => {
        const el = tokenElRefs.current.get(playerId);
        const endPt = latestTargetsRef.current.get(playerId) ?? (() => {
          const destMetric = centers[anim.toTile];
          return destMetric ? ([destMetric.safeZoneX, destMetric.safeZoneY] as [number, number]) : null;
        })();

        if (!endPt) {
          finishedIds.push(playerId);
          return;
        }

        const rawT = anim.duration > 0 ? Math.min(1, Math.max(0, (now - anim.startTime) / anim.duration)) : 1;
        const easedT = easeInOutSine(rawT);

        const waypoints: Array<readonly [number, number]> = [[anim.startX, anim.startY]];
        for (const tileId of anim.intermediateTiles) {
          const m = centers[tileId];
          if (m) {
            waypoints.push([m.safeZoneX, m.safeZoneY]);
          }
        }
        waypoints.push(endPt);

        const [x, y] = rawT >= 1 ? endPt : samplePolyline(waypoints, easedT);
        anim.currentX = x;
        anim.currentY = y;
        lastVisualPosRef.current.set(playerId, [x, y]);

        if (el) {
          el.style.transition = 'none';
          el.style.zIndex = '24';
          el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        }

        if (rawT >= 1) {
          finishedIds.push(playerId);
        }
      });

      for (const id of finishedIds) {
        anims.delete(id);
        const el = tokenElRefs.current.get(id);
        if (el) {
          el.classList.remove('is-moving');
          // Restore smooth formation transitions on the following frame so the landing frame never eases back
          window.requestAnimationFrame(() => {
            if (!activeAnimsRef.current.has(id)) {
              el.style.transition = '';
              el.style.zIndex = '';
            }
          });
        }
      }

      if (anims.size > 0) {
        rafLoopIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafLoopIdRef.current = null;
      }
    };

    rafLoopIdRef.current = window.requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (rafLoopIdRef.current !== null) {
        window.cancelAnimationFrame(rafLoopIdRef.current);
        rafLoopIdRef.current = null;
      }
    };
  }, []);

  const { activePlayers, playerLayouts } = useMemo(() => {
    const active = players.filter((p) => !p.isBankrupt);
    const grouped = new Map<number, PlayerGameState[]>();

    for (const player of active) {
      const list = grouped.get(player.position) ?? [];
      list.push(player);
      grouped.set(player.position, list);
    }

    const layouts = new Map<
      string,
      {
        targetX: number;
        targetY: number;
        tokenSize: number;
        useCompactStyle: boolean;
        hasMetric: boolean;
      }
    >();

    for (const player of active) {
      const peers = grouped.get(player.position) ?? [player];
      const peerIndex = peers.findIndex((p) => p.id === player.id);
      const metric = tileCenters[player.position];

      if (!metric) {
        layouts.set(player.id, {
          targetX: 0,
          targetY: 0,
          tokenSize: 20,
          useCompactStyle: false,
          hasMetric: false,
        });
        continue;
      }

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

      layouts.set(player.id, {
        targetX: finalX,
        targetY: finalY,
        tokenSize,
        useCompactStyle,
        hasMetric: true,
      });
    }

    return { activePlayers: active, playerLayouts: layouts };
  }, [players, tileCenters]);

  // Synchronously launch continuous path glides BEFORE browser paint (zero 1-frame flash)
  useLayoutEffect(() => {
    const activeIdSet = new Set(activePlayers.map((p) => p.id));

    // Clean up bankrupt or removed players
    for (const id of Array.from(activeAnimsRef.current.keys())) {
      if (!activeIdSet.has(id)) {
        activeAnimsRef.current.delete(id);
      }
    }
    for (const id of Array.from(lastTileByPlayerRef.current.keys())) {
      if (!activeIdSet.has(id)) {
        lastTileByPlayerRef.current.delete(id);
        lastVisualPosRef.current.delete(id);
        latestTargetsRef.current.delete(id);
      }
    }

    if (Object.keys(tileCenters).length === 0) return;

    let startedAny = false;
    const now = performance.now();

    for (const player of activePlayers) {
      const layout = playerLayouts.get(player.id);
      if (!layout || !layout.hasMetric) continue;

      latestTargetsRef.current.set(player.id, [layout.targetX, layout.targetY]);
      const prevTile = lastTileByPlayerRef.current.get(player.id);

      // First measurement for this player — snap cleanly without animating
      if (prevTile === undefined || reducedMotionRef.current) {
        lastTileByPlayerRef.current.set(player.id, player.position);
        lastVisualPosRef.current.set(player.id, [layout.targetX, layout.targetY]);
        continue;
      }

      if (prevTile === player.position) {
        // Not changing tile: keep visual pos synced when idle
        if (!activeAnimsRef.current.has(player.id)) {
          lastVisualPosRef.current.set(player.id, [layout.targetX, layout.targetY]);
        }
        continue;
      }

      // Tile changed! Build continuous path from exact current visual position
      const existingAnim = activeAnimsRef.current.get(player.id);
      const prevMetric = tileCenters[prevTile];
      const fallbackStart: [number, number] = prevMetric
        ? [prevMetric.safeZoneX, prevMetric.safeZoneY]
        : [layout.targetX, layout.targetY];
      const [startX, startY] = existingAnim
        ? [existingAnim.currentX, existingAnim.currentY]
        : (lastVisualPosRef.current.get(player.id) ?? fallbackStart);

      const forwardSteps = (player.position - prevTile + 40) % 40;
      const shouldDirectJump = player.inJail || forwardSteps > MAX_NORMAL_DICE_STEPS;

      const intermediateTiles: number[] = [];
      if (!shouldDirectJump && forwardSteps > 1) {
        if (existingAnim) {
          intermediateTiles.push(prevTile);
        }
        for (let step = 1; step < forwardSteps; step += 1) {
          intermediateTiles.push((prevTile + step) % 40);
        }
      }

      const duration = shouldDirectJump
        ? 320
        : Math.min(900, Math.max(220, 155 + forwardSteps * 62));

      const anim: ActiveTokenAnimation = {
        startX,
        startY,
        intermediateTiles,
        toTile: player.position,
        startTime: now,
        duration,
        currentX: startX,
        currentY: startY,
      };

      activeAnimsRef.current.set(player.id, anim);
      lastTileByPlayerRef.current.set(player.id, player.position);
      lastVisualPosRef.current.set(player.id, [startX, startY]);

      const el = tokenElRefs.current.get(player.id);
      if (el) {
        el.classList.add('is-moving');
        el.style.transition = 'none';
        el.style.zIndex = '24';
        el.style.transform = `translate3d(${startX}px, ${startY}px, 0) translate(-50%, -50%)`;
      }

      startedAny = true;
    }

    if (startedAny || activeAnimsRef.current.size > 0) {
      ensureRafLoop();
    }
  }, [activePlayers, playerLayouts, tileCenters, ensureRafLoop]);

  return (
    <div className="token-overlay-layer" aria-label="Player positions">
      {activePlayers.map((player) => {
        const isCurrent = player.id === currentPlayerId;
        const layout = playerLayouts.get(player.id);
        const activeAnim = activeAnimsRef.current.get(player.id);
        const isMoving = Boolean(activeAnim);

        if (layout && layout.hasMetric) {
          const renderX = activeAnim ? activeAnim.currentX : layout.targetX;
          const renderY = activeAnim ? activeAnim.currentY : layout.targetY;

          return (
            <div
              key={player.id}
              ref={(node) => {
                if (node) {
                  tokenElRefs.current.set(player.id, node);
                } else {
                  tokenElRefs.current.delete(player.id);
                }
              }}
              className={`board-player-token emoji-token-wrap ${isCurrent ? 'active-mover' : ''} ${layout.useCompactStyle ? 'compact-token' : ''} ${isMoving ? 'is-moving' : ''}`}
              style={{
                transform: `translate3d(${renderX}px, ${renderY}px, 0) translate(-50%, -50%)`,
                width: layout.tokenSize,
                height: layout.tokenSize,
                transition: isMoving ? 'none' : undefined,
                zIndex: isMoving ? 24 : undefined,
              }}
              title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
              aria-label={`${player.nickname} token${player.inJail ? ' in prison' : ''}`}
            >
              <EmojiPlayerToken
                emoji={player.tokenEmoji}
                color={player.color}
                size={layout.tokenSize}
                isCurrent={isCurrent}
                compact={layout.useCompactStyle}
              />
            </div>
          );
        }

        const { colIndex, rowIndex } = getTileGridCoords(player.position);
        const baseLeft = trackCenterPercent(colIndex);
        const baseTop = trackCenterPercent(rowIndex);

        return (
          <div
            key={player.id}
            ref={(node) => {
              if (node) {
                tokenElRefs.current.set(player.id, node);
              } else {
                tokenElRefs.current.delete(player.id);
              }
            }}
            className={`board-player-token emoji-token-wrap fallback-pos ${isCurrent ? 'active-mover' : ''}`}
            style={{
              left: `${baseLeft}%`,
              top: `${baseTop}%`,
              width: 20,
              height: 20,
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
