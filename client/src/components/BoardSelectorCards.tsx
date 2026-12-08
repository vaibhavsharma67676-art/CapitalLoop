import {
  getAllBoardMaps,
  type BoardMapDefinition,
  type MapId,
} from '@capitalloop/shared';
import { CheckIcon } from '../assets/icons';

interface BoardSelectorCardsProps {
  selectedMapId: MapId;
  disabled?: boolean;
  compact?: boolean;
  onSelect: (mapId: MapId) => void;
}

function BoardPreviewIllustration({ map }: { map: BoardMapDefinition }) {
  const accent = map.accentHex;
  const secondary = map.secondaryHex;

  return (
    <div
      className="board-card-preview"
      style={{
        background: `linear-gradient(135deg, ${accent}26 0%, ${secondary}1f 100%)`,
        borderColor: `${accent}44`,
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 68" className="board-card-preview-svg" fill="none">
        {/* Stylized miniature Monopoly board perimeter */}
        <rect
          x="10"
          y="6"
          width="100"
          height="56"
          rx="8"
          stroke={accent}
          strokeOpacity="0.55"
          strokeWidth="1.5"
          fill="rgba(15, 23, 42, 0.25)"
        />
        {/* Corner accents */}
        <rect x="13" y="9" width="13" height="10" rx="2.5" fill={accent} fillOpacity="0.65" />
        <rect x="94" y="9" width="13" height="10" rx="2.5" fill={secondary} fillOpacity="0.55" />
        <rect x="13" y="49" width="13" height="10" rx="2.5" fill={secondary} fillOpacity="0.55" />
        <rect x="94" y="49" width="13" height="10" rx="2.5" fill={accent} fillOpacity="0.65" />

        {/* Mini top & bottom tiles */}
        {[30, 44, 58, 72, 82].map((x) => (
          <g key={x}>
            <rect x={x} y="9" width="9" height="8" rx="1.5" fill="rgba(255,255,255,0.22)" />
            <rect x={x} y="51" width="9" height="8" rx="1.5" fill="rgba(255,255,255,0.22)" />
          </g>
        ))}

        {/* Unique Center Emblem per Board */}
        {map.visualStyle === 'GLOBAL_WORLD' && (
          <g stroke={accent} strokeWidth="1.6">
            <circle cx="60" cy="34" r="12" fill={`${accent}22`} />
            <path d="M48 34h24" />
            <path d="M60 22a11 11 0 0 1 0 24" />
            <path d="M60 22a11 11 0 0 0 0 24" />
          </g>
        )}

        {map.visualStyle === 'CORPORATE_EMPIRE' && (
          <g>
            <rect x="47" y="34" width="6" height="11" rx="1.5" fill={secondary} />
            <rect x="56" y="26" width="7" height="19" rx="1.5" fill={accent} />
            <rect x="66" y="30" width="6" height="15" rx="1.5" fill="#38bdf8" />
            <path
              d="M46 28l9-5 8 3 10-7"
              stroke="#fbbf24"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {map.visualStyle === 'LUXURY_EMPIRE' && (
          <g>
            <path
              d="M47 41h26l-3-13-6 5-4-8-4 8-6-5-3 13Z"
              fill={`${accent}40`}
              stroke={accent}
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="22" r="2" fill="#fbbf24" />
            <circle cx="48" cy="25" r="1.6" fill={secondary} />
            <circle cx="72" cy="25" r="1.6" fill={secondary} />
          </g>
        )}
      </svg>
    </div>
  );
}

export function BoardSelectorCards({
  selectedMapId,
  disabled = false,
  compact = false,
  onSelect,
}: BoardSelectorCardsProps) {
  const maps = getAllBoardMaps();

  return (
    <div
      className={`board-selector-grid ${compact ? 'board-selector-compact' : ''}`}
      role="radiogroup"
      aria-label="Choose playable game board"
    >
      {maps.map((map) => {
        const selected = map.id === selectedMapId;
        return (
          <button
            key={map.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            className={`board-selector-card ${selected ? 'selected' : ''}`}
            style={
              selected
                ? {
                    borderColor: map.accentHex,
                    boxShadow: `0 0 0 1.5px ${map.accentHex}88`,
                  }
                : undefined
            }
            onClick={() => !disabled && onSelect(map.id)}
          >
            <BoardPreviewIllustration map={map} />

            <div className="board-card-body">
              <div className="board-card-title-row">
                <span className="board-card-title">{map.name}</span>
                {selected && (
                  <span
                    className="board-card-check"
                    style={{ background: map.accentHex }}
                    aria-label="Selected"
                  >
                    <CheckIcon size={11} />
                  </span>
                )}
              </div>
              <div className="board-card-tagline">{map.tagline}</div>
              {!compact && <div className="board-card-desc">{map.description}</div>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
