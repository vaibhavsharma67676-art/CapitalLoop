import {
  getAllBoardMaps,
  type BoardMapDefinition,
  type MapId,
} from '@capitalloop/shared';

interface HomeBoardShowcaseProps {
  /** Optional: highlight the board currently selected in Play Online mode. */
  activeMapId?: MapId;
  /** Called when a user clicks the Play / Select button on a board card. */
  onSelectBoard: (mapId: MapId) => void;
}

/**
 * Premium SVG preview illustration for a single board.
 * Each board gets a unique stylized miniature board perimeter + center emblem
 * matching its visual style (Global World / Corporate Empire / Luxury Empire).
 */
function BoardPreviewArt({ map }: { map: BoardMapDefinition }) {
  const accent = map.accentHex;
  const secondary = map.secondaryHex;

  return (
    <svg viewBox="0 0 240 140" fill="none" role="img" aria-label={`${map.name} preview`}>
      <defs>
        <linearGradient id={`bp-${map.id}`} x1="0" y1="0" x2="240" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={accent} stopOpacity="0.40" />
          <stop offset="55%" stopColor={secondary} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#925CFF" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={`bp-frame-${map.id}`} x1="20" y1="14" x2="220" y2="126" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C6A9FF" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#315BDA" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {/* Outer premium board frame */}
      <rect
        x="20"
        y="14"
        width="200"
        height="112"
        rx="14"
        fill={`url(#bp-${map.id})`}
        stroke={`url(#bp-frame-${map.id})`}
        strokeWidth="1.6"
      />

      {/* Corner tiles */}
      <rect x="26" y="20" width="26" height="20" rx="3" fill={accent} fillOpacity="0.75" />
      <rect x="188" y="20" width="26" height="20" rx="3" fill={secondary} fillOpacity="0.65" />
      <rect x="26" y="100" width="26" height="20" rx="3" fill={secondary} fillOpacity="0.65" />
      <rect x="188" y="100" width="26" height="20" rx="3" fill={accent} fillOpacity="0.75" />

      {/* Top & bottom edge tiles */}
      {[60, 88, 116, 144, 172].map((x) => (
        <g key={`top-${x}`}>
          <rect x={x} y="20" width="20" height="14" rx="2.5" fill="rgba(245, 243, 255, 0.20)" />
          <rect x={x} y="106" width="20" height="14" rx="2.5" fill="rgba(245, 243, 255, 0.20)" />
        </g>
      ))}
      {/* Left & right edge tiles */}
      {[50, 70, 90, 110].map((y) => (
        <g key={`side-${y}`}>
          <rect x="26" y={y} width="14" height="16" rx="2.5" fill="rgba(245, 243, 255, 0.18)" />
          <rect x="200" y={y} width="14" height="16" rx="2.5" fill="rgba(245, 243, 255, 0.18)" />
        </g>
      ))}

      {/* Center emblem — unique per board */}
      {map.visualStyle === 'GLOBAL_WORLD' && (
        <g stroke={accent} strokeWidth="2.4" fill="none">
          <circle cx="120" cy="70" r="22" fill={`${accent}22`} />
          <path d="M96 70h48" />
          <path d="M120 48a22 22 0 0 1 0 44" />
          <path d="M120 48a22 22 0 0 0 0 44" />
          <circle cx="120" cy="70" r="3.4" fill={accent} stroke="none" />
        </g>
      )}

      {map.visualStyle === 'CORPORATE_EMPIRE' && (
        <g>
          <rect x="96" y="64" width="11" height="22" rx="2.5" fill={secondary} />
          <rect x="112" y="48" width="13" height="38" rx="2.5" fill={accent} />
          <rect x="130" y="56" width="12" height="30" rx="2.5" fill="#38bdf8" />
          <path
            d="M92 56l18-10 16 6 20-14"
            stroke="#fbbf24"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      )}

      {map.visualStyle === 'LUXURY_EMPIRE' && (
        <g>
          <path
            d="M94 86h52l-6-26-12 10-8-16-8 16-12-10-6 26Z"
            fill={`${accent}40`}
            stroke={accent}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="120" cy="48" r="3.2" fill="#fbbf24" />
          <circle cx="100" cy="52" r="2.6" fill={secondary} />
          <circle cx="140" cy="52" r="2.6" fill={secondary} />
          <path d="M120 60 L120 80" stroke={accent} strokeWidth="1.4" strokeOpacity="0.5" />
        </g>
      )}
    </svg>
  );
}

/**
 * Three premium board preview cards displayed prominently on the homepage.
 * Each card shows the board art, name, tagline, short description, and a
 * Play / Select button. Clicking the button calls onSelectBoard(mapId).
 */
export function HomeBoardShowcase({ activeMapId, onSelectBoard }: HomeBoardShowcaseProps) {
  const maps = getAllBoardMaps();
  return (
    <div className="home-board-showcase">
      {maps.map((map) => {
        const isActive = activeMapId === map.id;
        return (
          <button
            key={map.id}
            type="button"
            className="home-board-card"
            onClick={() => onSelectBoard(map.id)}
            aria-label={`Play ${map.name} — ${map.tagline}`}
            style={
              isActive
                ? {
                    borderColor: map.accentHex,
                    boxShadow: `0 18px 42px rgba(84, 39, 168, 0.42), 0 0 0 1.5px ${map.accentHex}88, 0 0 26px rgba(146, 92, 255, 0.32)`,
                  }
                : undefined
            }
          >
            <div className="home-board-card-image">
              <BoardPreviewArt map={map} />
            </div>
            <div className="home-board-card-body">
              <span className="home-board-card-tagline">{map.tagline}</span>
              <span className="home-board-card-title">{map.name}</span>
              <span className="home-board-card-desc">{map.description}</span>
              <span className="home-board-card-play">
                {isActive ? 'Selected ✓' : 'Play Board'}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
