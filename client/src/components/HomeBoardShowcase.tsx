import {
  getAllBoardMaps,
  type BoardMapDefinition,
  type MapId,
} from '@capitalloop/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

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
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={`bp-frame-${map.id}`} x1="20" y1="14" x2="220" y2="126" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.45" />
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
          <rect x={x} y="20" width="20" height="14" rx="2.5" fill="rgba(248, 250, 252, 0.20)" />
          <rect x={x} y="106" width="20" height="14" rx="2.5" fill="rgba(248, 250, 252, 0.20)" />
        </g>
      ))}
      {/* Left & right edge tiles */}
      {[50, 70, 90, 110].map((y) => (
        <g key={`side-${y}`}>
          <rect x="26" y={y} width="14" height="16" rx="2.5" fill="rgba(248, 250, 252, 0.18)" />
          <rect x="200" y={y} width="14" height="16" rx="2.5" fill="rgba(248, 250, 252, 0.18)" />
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
 *
 * Implemented as a native CSS scroll-snap carousel (no heavy carousel library):
 *   - Desktop (>= 861px): the three cards fit side-by-side in a row; the row
 *     only scrolls if the viewport is too narrow, and prev/next arrows + dot
 *     pagination are provided.
 *   - Mobile/tablet (<= 860px): cards are ~86% wide and the row scrolls
 *     horizontally with mandatory snap, supporting natural touch swiping on
 *     Android & iOS without blocking vertical page scroll.
 *   - Respects prefers-reduced-motion (disables smooth scrolling).
 */
export function HomeBoardShowcase({ activeMapId, onSelectBoard }: HomeBoardShowcaseProps) {
  const maps = getAllBoardMaps();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const updateNavState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    // Determine the card closest to the scroller's start.
    let closest = 0;
    let closestDist = Infinity;
    const children = Array.from(el.querySelectorAll<HTMLElement>('[data-board-card]'));
    children.forEach((child, i) => {
      const dist = Math.abs(child.offsetLeft - el.scrollLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closest = i;
      }
    });
    setActiveIndex(closest);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateNavState();
  }, [updateNavState]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(updateNavState);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateNavState);
    return () => {
      window.cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateNavState);
    };
  }, [updateNavState]);

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = scrollerRef.current;
      const target = cardRefs.current[index];
      if (!el || !target) return;
      const behavior: ScrollBehavior = reducedMotionRef.current ? 'auto' : 'smooth';
      el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior });
    },
    [],
  );

  const handlePrev = useCallback(() => {
    scrollToIndex(Math.max(0, activeIndex - 1));
  }, [activeIndex, scrollToIndex]);

  const handleNext = useCallback(() => {
    scrollToIndex(Math.min(maps.length - 1, activeIndex + 1));
  }, [activeIndex, maps.length, scrollToIndex]);

  return (
    <div className="home-showcase-wrap">
      <button
        type="button"
        className="home-showcase-arrow home-showcase-arrow-prev"
        onClick={handlePrev}
        disabled={!canPrev}
        aria-label="Previous board"
      >
        ‹
      </button>

      <div
        className="home-board-showcase"
        ref={scrollerRef}
        role="list"
        aria-label="Premium board previews — swipe to see all"
      >
        {maps.map((map, i) => {
          const isActive = activeMapId === map.id;
          return (
            <button
              key={map.id}
              type="button"
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              data-board-card
              role="listitem"
              className="home-board-card"
              onClick={() => onSelectBoard(map.id)}
              aria-label={`Play ${map.name} — ${map.tagline}`}
              style={
                isActive
                  ? {
                      borderColor: map.accentHex,
                      boxShadow: `0 18px 42px rgba(37, 99, 235, 0.42), 0 0 0 1.5px ${map.accentHex}88, 0 0 26px rgba(59, 130, 246, 0.32)`,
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

      <button
        type="button"
        className="home-showcase-arrow home-showcase-arrow-next"
        onClick={handleNext}
        disabled={!canNext}
        aria-label="Next board"
      >
        ›
      </button>

      <div className="home-showcase-dots" role="tablist" aria-label="Select board">
        {maps.map((map, i) => (
          <button
            key={map.id}
            type="button"
            role="tab"
            aria-selected={i === activeIndex}
            aria-label={`Go to ${map.name}`}
            className={`home-showcase-dot ${i === activeIndex ? 'active' : ''}`}
            onClick={() => scrollToIndex(i)}
          />
        ))}
      </div>
    </div>
  );
}
