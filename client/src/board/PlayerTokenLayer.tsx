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
  nameBound: number | null;
  stripInner: number | null;
  outerBound: number | null;
  edge: string | null;
}

type Point2D = [number, number];

interface ActiveTokenAnimation {
  startX: number;
  startY: number;
  intermediatePoints: Point2D[];
  toTile: number;
  startTime: number;
  duration: number;
  currentX: number;
  currentY: number;
}

interface PlayerLayout {
  targetX: number;
  targetY: number;
  tokenSize: number;
  useCompactStyle: boolean;
  hasMetric: boolean;
}

type TileMetricRecord = Record<number, TileCenterMetric>;
type TokenElRecord = Record<string, HTMLDivElement>;
type ActiveAnimRecord = Record<string, ActiveTokenAnimation>;
type TileIndexRecord = Record<string, number>;
type VisualPointRecord = Record<string, Point2D>;
type PlayerLayoutRecord = Record<string, PlayerLayout>;

const CORNER_UNITS = 1.58;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 12.16
const MAX_NORMAL_DICE_STEPS = 12;

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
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
): Point2D {
  if (peerCount <= 1) {
    return [0, 0];
  }

  if (metric.edge) {
    const isHorizontalEdge = metric.edge === 'top' || metric.edge === 'bottom';
    const parallelSpan = isHorizontalEdge ? metric.width : metric.height;
    const maxSpread = Math.max(0, (parallelSpan - tokenSize) * 0.48);

    if (peerCount === 2) {
      const spread = Math.min(maxSpread, Math.max(6, tokenSize * 0.45));
      return isHorizontalEdge
        ? peerIndex === 0
          ? [-spread, 0]
          : [spread, 0]
        : peerIndex === 0
          ? [0, -spread]
          : [0, spread];
    }

    const totalSpan = Math.min(Math.max(0, parallelSpan - tokenSize * 0.85), tokenSize * 1.2);
    const step = (peerIndex / (peerCount - 1) - 0.5) * totalSpan;
    return isHorizontalEdge ? [step, 0] : [0, step];
  }

  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.max(8, Math.min(metric.safeWidth * 0.24, 16));
  const ry = Math.max(8, Math.min(metric.safeHeight * 0.24, 16));
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
}

function clampTokenClearOfName(
  x: number,
  y: number,
  tokenSize: number,
  metric: TileCenterMetric,
): Point2D {
  const half = tokenSize / 2;

  if (!metric.edge || metric.nameBound === null || metric.outerBound === null) {
    const minX = metric.tileLeft + half + 2;
    const maxX = metric.tileLeft + metric.width - half - 2;
    const minY = metric.tileTop + half + 2;
    const maxY = metric.tileTop + metric.height - half - 2;
    return [
      minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : metric.tileLeft + metric.width / 2,
      minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : metric.tileTop + metric.height / 2,
    ];
  }

  const outerDepth = Math.abs(metric.outerBound - metric.nameBound);
  const nameGap = outerDepth >= 34 ? 3 : 1.5;
  const outerPad = outerDepth >= 34 ? 2 : 1;

  if (metric.edge === 'bottom') {
    const minX = metric.tileLeft + half + 1;
    const maxX = metric.tileLeft + metric.width - half - 1;
    const clampedX =
      minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : metric.tileLeft + metric.width / 2;

    const safeMinY = metric.nameBound + nameGap + half;
    const safeMaxY = metric.outerBound - outerPad - half;
    const clampedY =
      safeMinY <= safeMaxY ? Math.max(safeMinY, Math.min(safeMaxY, y)) : safeMinY;
    return [clampedX, clampedY];
  }

  if (metric.edge === 'top') {
    const minX = metric.tileLeft + half + 1;
    const maxX = metric.tileLeft + metric.width - half - 1;
    const clampedX =
      minX <= maxX ? Math.max(minX, Math.min(maxX, x)) : metric.tileLeft + metric.width / 2;

    const safeMinY = metric.outerBound + outerPad + half;
    const safeMaxY = metric.nameBound - nameGap - half;
    const clampedY =
      safeMinY <= safeMaxY ? Math.max(safeMinY, Math.min(safeMaxY, y)) : safeMaxY;
    return [clampedX, clampedY];
  }

  if (metric.edge === 'right') {
    const minY = metric.tileTop + half + 1;
    const maxY = metric.tileTop + metric.height - half - 1;
    const clampedY =
      minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : metric.tileTop + metric.height / 2;

    const safeMinX = metric.nameBound + nameGap + half;
    const safeMaxX = metric.outerBound - outerPad - half;
    const clampedX =
      safeMinX <= safeMaxX ? Math.max(safeMinX, Math.min(safeMaxX, x)) : safeMinX;
    return [clampedX, clampedY];
  }

  const minY = metric.tileTop + half + 1;
  const maxY = metric.tileTop + metric.height - half - 1;
  const clampedY =
    minY <= maxY ? Math.max(minY, Math.min(maxY, y)) : metric.tileTop + metric.height / 2;

  const safeMinX = metric.outerBound + outerPad + half;
  const safeMaxX = metric.nameBound - nameGap - half;
  const clampedX =
    safeMinX <= safeMaxX ? Math.max(safeMinX, Math.min(safeMaxX, x)) : safeMaxX;
  return [clampedX, clampedY];
}

/** Zero-allocation polyline sampler for stutter-free 60/120 FPS token gliding. */
function samplePath(
  startX: number,
  startY: number,
  mids: readonly Point2D[],
  endX: number,
  endY: number,
  fraction: number,
): Point2D {
  if (fraction <= 0) return [startX, startY];
  if (fraction >= 1) return [endX, endY];

  const segCount = mids.length + 1;
  let totalLength = 0;
  let px = startX;
  let py = startY;

  for (let i = 0; i < segCount; i += 1) {
    const nx = i < mids.length ? mids[i]![0] : endX;
    const ny = i < mids.length ? mids[i]![1] : endY;
    totalLength += Math.hypot(nx - px, ny - py);
    px = nx;
    py = ny;
  }

  if (totalLength < 0.01) return [endX, endY];

  let remaining = fraction * totalLength;
  px = startX;
  py = startY;

  for (let i = 0; i < segCount; i += 1) {
    const nx = i < mids.length ? mids[i]![0] : endX;
    const ny = i < mids.length ? mids[i]![1] : endY;
    const segLen = Math.hypot(nx - px, ny - py);
    if (remaining <= segLen || i === segCount - 1) {
      const localT = segLen > 0.001 ? Math.min(1, Math.max(0, remaining / segLen)) : 1;
      return [px + (nx - px) * localT, py + (ny - py) * localT];
    }
    remaining -= segLen;
    px = nx;
    py = ny;
  }

  return [endX, endY];
}

export const PlayerTokenLayer = memo(function PlayerTokenLayer({
  players,
  currentPlayerId,
  boardGridRef,
}: PlayerTokenLayerProps) {
  const [tileCenters, setTileCenters] = useState<TileMetricRecord>({});
  const tileCentersRef = useRef<TileMetricRecord>({});
  tileCentersRef.current = tileCenters;

  const tokenElRefs = useRef<TokenElRecord>({});
  const activeAnimsRef = useRef<ActiveAnimRecord>({});
  const lastTileByPlayerRef = useRef<TileIndexRecord>({});
  const lastVisualPosRef = useRef<VisualPointRecord>({});
  const latestTargetsRef = useRef<VisualPointRecord>({});
  const rafLoopIdRef = useRef<number | null>(null);
  const lastMeasuredSizeRef = useRef<string>('');

  const reducedMotionRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const measureTiles = useCallback((force = false) => {
    const gridEl = boardGridRef.current;
    if (!gridEl) return;

    const gridRect = gridEl.getBoundingClientRect();
    if (gridRect.width === 0 || gridRect.height === 0) return;

    const sizeKey = `${Math.round(gridRect.width)}x${Math.round(gridRect.height)}`;
    if (!force && lastMeasuredSizeRef.current === sizeKey) return;
    lastMeasuredSizeRef.current = sizeKey;

    const nextMetrics: TileMetricRecord = {};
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

      const cx = tileLeft + rect.width / 2;
      const cy = tileTop + rect.height / 2;

      if (edgeAttr) {
        const nameRect = nameZoneEl?.getBoundingClientRect();
        const stripRect = outerStripEl?.getBoundingClientRect();

        let nameBound: number | null = null;
        let stripInner: number | null = null;
        let outerBound: number | null = null;
        let anchorX = cx;
        let anchorY = cy;

        if (edgeAttr === 'bottom') {
          nameBound = nameRect ? nameRect.bottom - gridRect.top : tileTop + rect.height * 0.34;
          stripInner = stripRect ? stripRect.top - gridRect.top : null;
          outerBound = tileTop + rect.height;
          anchorY =
            stripInner !== null
              ? nameBound + Math.max(0, stripInner - nameBound) * 0.62
              : (nameBound + outerBound) / 2;
        } else if (edgeAttr === 'top') {
          nameBound = nameRect ? nameRect.top - gridRect.top : tileTop + rect.height * 0.66;
          stripInner = stripRect ? stripRect.bottom - gridRect.top : null;
          outerBound = tileTop;
          anchorY =
            stripInner !== null
              ? nameBound - Math.max(0, nameBound - stripInner) * 0.62
              : (nameBound + outerBound) / 2;
        } else if (edgeAttr === 'right') {
          nameBound = nameRect ? nameRect.right - gridRect.left : tileLeft + rect.width * 0.34;
          stripInner = stripRect ? stripRect.left - gridRect.left : null;
          outerBound = tileLeft + rect.width;
          anchorX =
            stripInner !== null
              ? nameBound + Math.max(0, stripInner - nameBound) * 0.62
              : (nameBound + outerBound) / 2;
        } else if (edgeAttr === 'left') {
          nameBound = nameRect ? nameRect.left - gridRect.left : tileLeft + rect.width * 0.66;
          stripInner = stripRect ? stripRect.right - gridRect.left : null;
          outerBound = tileLeft;
          anchorX =
            stripInner !== null
              ? nameBound - Math.max(0, nameBound - stripInner) * 0.62
              : (nameBound + outerBound) / 2;
        }

        if (nameBound !== null && outerBound !== null) {
          const outerDepth = Math.abs(outerBound - nameBound);
          const isHorizontal = edgeAttr === 'top' || edgeAttr === 'bottom';
          nextMetrics[tileId] = {
            tileLeft,
            tileTop,
            width: rect.width,
            height: rect.height,
            safeZoneX: anchorX,
            safeZoneY: anchorY,
            safeWidth: isHorizontal ? rect.width * 0.9 : outerDepth,
            safeHeight: isHorizontal ? outerDepth : rect.height * 0.9,
            nameBound,
            stripInner,
            outerBound,
            edge: edgeAttr,
          };
          return;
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
            nameBound: null,
            stripInner: null,
            outerBound: null,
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
        nameBound: null,
        stripInner: null,
        outerBound: null,
        edge: edgeAttr,
      };
    });

    setTileCenters(nextMetrics);
  }, [boardGridRef]);

  useLayoutEffect(() => {
    measureTiles(true);
  }, [measureTiles]);

  useEffect(() => {
    const gridEl = boardGridRef.current;
    if (!gridEl) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => measureTiles(false));
    };

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(gridEl);
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('orientationchange', scheduleMeasure);

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(() => measureTiles(true));
        }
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

  // Ultra-lean, transform-only RAF glide loop
  const ensureRafLoop = useCallback(() => {
    if (rafLoopIdRef.current !== null) return;

    const tick = (now: number) => {
      const anims = activeAnimsRef.current;
      const centers = tileCentersRef.current;
      let hasActive = false;

      for (const playerId in anims) {
        const anim = anims[playerId];
        if (!anim) continue;

        const el = tokenElRefs.current[playerId];
        const destMetric = centers[anim.toTile];
        const endPt =
          latestTargetsRef.current[playerId] ??
          (destMetric ? ([destMetric.safeZoneX, destMetric.safeZoneY] as Point2D) : null);

        if (!endPt) {
          delete anims[playerId];
          continue;
        }

        const rawT =
          anim.duration > 0 ? Math.min(1, Math.max(0, (now - anim.startTime) / anim.duration)) : 1;
        const easedT = easeInOutQuad(rawT);

        const [x, y] =
          rawT >= 1
            ? endPt
            : samplePath(
                anim.startX,
                anim.startY,
                anim.intermediatePoints,
                endPt[0],
                endPt[1],
                easedT,
              );

        anim.currentX = x;
        anim.currentY = y;
        lastVisualPosRef.current[playerId] = [x, y];

        if (el) {
          el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        }

        if (rawT >= 1) {
          delete anims[playerId];
          if (el) {
            el.classList.remove('is-moving');
            el.style.transition = '';
            el.style.zIndex = '';
          }
        } else {
          hasActive = true;
        }
      }

      if (hasActive) {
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
    const grouped: Record<number, PlayerGameState[]> = {};

    for (const player of active) {
      const list = grouped[player.position] ?? [];
      list.push(player);
      grouped[player.position] = list;
    }

    const layouts: PlayerLayoutRecord = {};

    for (const player of active) {
      const peers = grouped[player.position] ?? [player];
      const peerIndex = peers.findIndex((p) => p.id === player.id);
      const metric = tileCenters[player.position];

      if (!metric) {
        layouts[player.id] = {
          targetX: 0,
          targetY: 0,
          tokenSize: 26,
          useCompactStyle: false,
          hasMetric: false,
        };
        continue;
      }

      const tileShortAxis = Math.min(metric.width, metric.height);
      const outerDepth =
        metric.nameBound !== null && metric.outerBound !== null
          ? Math.abs(metric.outerBound - metric.nameBound)
          : Math.min(metric.safeWidth, metric.safeHeight);
      const depthMargin = outerDepth >= 34 ? 5 : 2.5;
      const maxAllowedByDepth = Math.max(15, outerDepth - depthMargin);

      const baseSize = metric.edge
        ? Math.min(maxAllowedByDepth, Math.max(17, Math.min(34, tileShortAxis * 0.64)))
        : Math.max(22, Math.min(36, tileShortAxis * 0.46));

      const tokenSize =
        peers.length > 2
          ? Math.max(15, Math.round(baseSize * 0.78))
          : peers.length === 2
            ? Math.max(16, Math.round(baseSize * 0.88))
            : Math.round(baseSize);

      const [dx, dy] = getFormationOffsetPx(peerIndex, peers.length, metric, tokenSize);
      const [finalX, finalY] = clampTokenClearOfName(
        metric.safeZoneX + dx,
        metric.safeZoneY + dy,
        tokenSize,
        metric,
      );
      const useCompactStyle = peers.length > 2 || tokenSize <= 20;

      layouts[player.id] = {
        targetX: finalX,
        targetY: finalY,
        tokenSize,
        useCompactStyle,
        hasMetric: true,
      };
    }

    return { activePlayers: active, playerLayouts: layouts };
  }, [players, tileCenters]);

  // Launch fast, crisp path glides synchronously before paint
  useLayoutEffect(() => {
    const activeIdLookup: Record<string, true> = {};
    for (const p of activePlayers) {
      activeIdLookup[p.id] = true;
    }

    for (const id of Object.keys(activeAnimsRef.current)) {
      if (!activeIdLookup[id]) {
        delete activeAnimsRef.current[id];
      }
    }
    for (const id of Object.keys(lastTileByPlayerRef.current)) {
      if (!activeIdLookup[id]) {
        delete lastTileByPlayerRef.current[id];
        delete lastVisualPosRef.current[id];
        delete latestTargetsRef.current[id];
      }
    }

    if (Object.keys(tileCenters).length === 0) return;

    let startedAny = false;
    const now = performance.now();

    for (const player of activePlayers) {
      const layout = playerLayouts[player.id];
      if (!layout || !layout.hasMetric) continue;

      latestTargetsRef.current[player.id] = [layout.targetX, layout.targetY];
      const prevTile = lastTileByPlayerRef.current[player.id];

      if (prevTile === undefined || reducedMotionRef.current) {
        lastTileByPlayerRef.current[player.id] = player.position;
        lastVisualPosRef.current[player.id] = [layout.targetX, layout.targetY];
        continue;
      }

      if (prevTile === player.position) {
        if (!activeAnimsRef.current[player.id]) {
          lastVisualPosRef.current[player.id] = [layout.targetX, layout.targetY];
        }
        continue;
      }

      const existingAnim = activeAnimsRef.current[player.id];
      const prevMetric = tileCenters[prevTile];
      const fallbackStart: Point2D = prevMetric
        ? [prevMetric.safeZoneX, prevMetric.safeZoneY]
        : [layout.targetX, layout.targetY];
      const [startX, startY] = existingAnim
        ? [existingAnim.currentX, existingAnim.currentY]
        : (lastVisualPosRef.current[player.id] ?? fallbackStart);

      const forwardSteps = (player.position - prevTile + 40) % 40;
      const shouldDirectJump = player.inJail || forwardSteps > MAX_NORMAL_DICE_STEPS;

      const intermediatePoints: Point2D[] = [];
      if (!shouldDirectJump && forwardSteps > 1) {
        if (existingAnim && prevMetric) {
          intermediatePoints.push([prevMetric.safeZoneX, prevMetric.safeZoneY]);
        }
        for (let step = 1; step < forwardSteps; step += 1) {
          const midMetric = tileCenters[(prevTile + step) % 40];
          if (midMetric) {
            intermediatePoints.push([midMetric.safeZoneX, midMetric.safeZoneY]);
          }
        }
      }

      // Snappy ~2x faster durations for responsive gameplay
      const duration = shouldDirectJump
        ? 190
        : Math.min(460, Math.max(130, 85 + forwardSteps * 30));

      activeAnimsRef.current[player.id] = {
        startX,
        startY,
        intermediatePoints,
        toTile: player.position,
        startTime: now,
        duration,
        currentX: startX,
        currentY: startY,
      };
      lastTileByPlayerRef.current[player.id] = player.position;
      lastVisualPosRef.current[player.id] = [startX, startY];

      const el = tokenElRefs.current[player.id];
      if (el) {
        el.classList.add('is-moving');
        el.style.transition = 'none';
        el.style.zIndex = '24';
        el.style.transform = `translate3d(${startX}px, ${startY}px, 0) translate(-50%, -50%)`;
      }

      startedAny = true;
    }

    if (startedAny || Object.keys(activeAnimsRef.current).length > 0) {
      ensureRafLoop();
    }
  }, [activePlayers, playerLayouts, tileCenters, ensureRafLoop]);

  return (
    <div className="token-overlay-layer" aria-label="Player positions">
      {activePlayers.map((player) => {
        const isCurrent = player.id === currentPlayerId;
        const layout = playerLayouts[player.id];
        const activeAnim = activeAnimsRef.current[player.id];
        const isMoving = Boolean(activeAnim);

        if (layout && layout.hasMetric) {
          const renderX = activeAnim ? activeAnim.currentX : layout.targetX;
          const renderY = activeAnim ? activeAnim.currentY : layout.targetY;

          return (
            <div
              key={player.id}
              ref={(node) => {
                if (node) {
                  tokenElRefs.current[player.id] = node;
                } else {
                  delete tokenElRefs.current[player.id];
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
                tokenElRefs.current[player.id] = node;
              } else {
                delete tokenElRefs.current[player.id];
              }
            }}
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
            <EmojiPlayerToken
              emoji={player.tokenEmoji}
              color={player.color}
              size={26}
              isCurrent={isCurrent}
            />
          </div>
        );
      })}
    </div>
  );
});
