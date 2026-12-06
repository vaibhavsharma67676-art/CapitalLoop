import { BOARD_TILE_COUNT, type PlayerGameState } from '@capitalloop/shared';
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

type NullableDiv = HTMLDivElement | null;

interface PlayerTokenLayerProps {
  players: PlayerGameState[];
  currentPlayerId: string;
  boardGridRef: RefObject<NullableDiv>;
}

interface TileCenterMetric {
  x: number;
  y: number;
  width: number;
  height: number;
}

type TileCenterMap = Record<number, TileCenterMetric>;
type PlayerPosMap = Record<string, number>;
type PlayerHopMap = Record<string, boolean>;
type TileOccupantsMap = Record<number, PlayerGameState[]>;

const CORNER_UNITS = 1.45;
const TOTAL_GRID_UNITS = CORNER_UNITS + 9 + CORNER_UNITS; // 11.9 (matches board.css)
const HOP_STEP_MS = 125;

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

  const maxRadius = Math.max(6, Math.min(tileWidth, tileHeight) * 0.25);
  if (peerCount === 2) {
    const spread = Math.min(maxRadius, tileWidth * 0.22);
    return peerIndex === 0 ? [-spread, 0] : [spread, 0];
  }

  const angle = -Math.PI / 2 + (2 * Math.PI * peerIndex) / peerCount;
  const rx = Math.min(maxRadius, tileWidth * 0.27);
  const ry = Math.min(maxRadius, tileHeight * 0.27);
  return [Math.cos(angle) * rx, Math.sin(angle) * ry];
}

/**
 * Cute, glossy, toy-like 3D cartoon character face inside each rounded player token.
 */
function CuteCartoonFace() {
  return (
    <span className="cartoon-token-face" aria-hidden="true">
      <span className="cartoon-token-shine" />
      <span className="cartoon-token-eyes">
        <span className="cartoon-eye">
          <span className="cartoon-pupil" />
        </span>
        <span className="cartoon-eye">
          <span className="cartoon-pupil" />
        </span>
      </span>
      <span className="cartoon-token-smile" />
    </span>
  );
}

export const PlayerTokenLayer = memo(function PlayerTokenLayer({
  players,
  currentPlayerId,
  boardGridRef,
}: PlayerTokenLayerProps) {
  const [tileCenters, setTileCenters] = useState<TileCenterMap>({});
  const [visualPositions, setVisualPositions] = useState<PlayerPosMap>(() => {
    const initial: PlayerPosMap = {};
    for (const p of players) {
      initial[p.id] = p.position;
    }
    return initial;
  });
  const [hoppingIds, setHoppingIds] = useState<PlayerHopMap>({});

  const visualPosRef = useRef<PlayerPosMap>(visualPositions);
  visualPosRef.current = visualPositions;
  const hopTimersRef = useRef<PlayerPosMap>({});

  // Smooth clockwise tile-by-tile hopping when a player advances 1..14 spaces
  useEffect(() => {
    for (const player of players) {
      if (player.isBankrupt) continue;
      const targetPos = player.position;
      const currentVisual = visualPosRef.current[player.id];

      if (currentVisual === undefined) {
        setVisualPositions((prev) => ({ ...prev, [player.id]: targetPos }));
        continue;
      }

      if (currentVisual === targetPos) continue;

      // Cancel any existing hop loop for this player
      const existingTimer = hopTimersRef.current[player.id];
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        delete hopTimersRef.current[player.id];
      }

      const clockwiseSteps = (targetPos - currentVisual + BOARD_TILE_COUNT) % BOARD_TILE_COUNT;

      // Direct smooth glide for teleports / Go-To-Jail / >14 tile jumps
      if (clockwiseSteps === 0 || clockwiseSteps > 14 || player.inJail) {
        setVisualPositions((prev) => ({ ...prev, [player.id]: targetPos }));
        setHoppingIds((prev) => ({ ...prev, [player.id]: false }));
        continue;
      }

      // Tile-by-tile clockwise hopping animation
      setHoppingIds((prev) => ({ ...prev, [player.id]: true }));
      let stepPos = currentVisual;

      const stepOnce = () => {
        stepPos = (stepPos + 1) % BOARD_TILE_COUNT;
        const nextPos = stepPos;
        setVisualPositions((prev) => ({ ...prev, [player.id]: nextPos }));

        if (nextPos === targetPos) {
          delete hopTimersRef.current[player.id];
          const doneTimer = window.setTimeout(() => {
            setHoppingIds((prev) => ({ ...prev, [player.id]: false }));
          }, HOP_STEP_MS);
          hopTimersRef.current[player.id] = doneTimer;
          return;
        }

        const nextTimer = window.setTimeout(stepOnce, HOP_STEP_MS);
        hopTimersRef.current[player.id] = nextTimer;
      };

      const startTimer = window.setTimeout(stepOnce, 40);
      hopTimersRef.current[player.id] = startTimer;
    }
  }, [players]);

  useEffect(() => {
    const timers = hopTimersRef.current;
    return () => {
      for (const id of Object.values(timers)) {
        window.clearTimeout(id);
      }
      for (const key of Object.keys(timers)) {
        delete timers[key];
      }
    };
  }, []);

  const measureTiles = useCallback(() => {
    const gridEl = boardGridRef.current;
    if (!gridEl) return;

    const gridRect = gridEl.getBoundingClientRect();
    if (gridRect.width === 0 || gridRect.height === 0) return;

    const nextMetrics: TileCenterMap = {};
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

  const { activePlayers, occupantsByTile } = useMemo(() => {
    const active = players.filter((p) => !p.isBankrupt);
    const grouped: TileOccupantsMap = {};
    for (const player of active) {
      const pos = visualPositions[player.id] ?? player.position;
      const list = grouped[pos] ?? [];
      list.push(player);
      grouped[pos] = list;
    }
    return { activePlayers: active, occupantsByTile: grouped };
  }, [players, visualPositions]);

  return (
    <div className="token-overlay-layer" aria-label="Player positions">
      {activePlayers.map((player) => {
        const displayPos = visualPositions[player.id] ?? player.position;
        const peers = occupantsByTile[displayPos] ?? [player];
        const peerIndex = peers.findIndex((p) => p.id === player.id);
        const isCurrent = player.id === currentPlayerId;
        const isHopping = Boolean(hoppingIds[player.id]);
        const metric = tileCenters[displayPos];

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
              className={`board-player-token cartoon-3d-token ${isCurrent ? 'active-mover' : ''} ${isHopping ? 'token-hopping' : ''} ${peers.length > 2 ? 'compact-token' : ''}`}
              style={{
                transform: `translate3d(${metric.x + dx}px, ${metric.y + dy}px, 0) translate(-50%, -50%)`,
                background: player.color,
              }}
              title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
            >
              <CuteCartoonFace />
            </div>
          );
        }

        const { colIndex, rowIndex } = getTileGridCoords(displayPos);
        const baseLeft = trackCenterPercent(colIndex);
        const baseTop = trackCenterPercent(rowIndex);

        return (
          <div
            key={player.id}
            className={`board-player-token cartoon-3d-token fallback-pos ${isCurrent ? 'active-mover' : ''}`}
            style={{
              left: `${baseLeft}%`,
              top: `${baseTop}%`,
              background: player.color,
            }}
            title={`${player.nickname}${player.inJail ? ' (In Prison)' : ''}`}
          >
            <CuteCartoonFace />
          </div>
        );
      })}
    </div>
  );
});
