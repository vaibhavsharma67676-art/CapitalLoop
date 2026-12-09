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
 * Beige Glassmorphism SVG preview illustration for each board.
 * Mirrors the live board design: uniform frosted beige tiles, center-border
 * circular badges, and clean outer-edge accent strips.
 */
function BoardPreviewArt({ map }: { map: BoardMapDefinition }) {
  const accent = map.accentHex;
  const secondary = map.secondaryHex;

  return (
    <svg viewBox="0 0 240 140" fill="none" role="img" aria-label={`${map.name} preview`}>
      <defs>
        <linearGradient id={`bp-bg-${map.id}`} x1="20" y1="14" x2="220" y2="126" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFE6D5" />
          <stop offset="55%" stopColor="#E2D4BC" />
          <stop offset="100%" stopColor="#D6C4A5" />
        </linearGradient>
        <linearGradient id={`bp-tile-${map.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FCF8EF" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#EADEC8" stopOpacity="0.68" />
        </linearGradient>
      </defs>

      {/* Outer beige glassmorphism board frame */}
      <rect
        x="20"
        y="12"
        width="200"
        height="116"
        rx="14"
        fill={`url(#bp-bg-${map.id})`}
        stroke="rgba(255, 252, 245, 0.85)"
        strokeWidth="1.6"
      />

      {/* Frosted center canvas */}
      <rect
        x="48"
        y="36"
        width="144"
        height="68"
        rx="8"
        fill="rgba(252, 247, 238, 0.56)"
        stroke="rgba(255, 252, 245, 0.72)"
        strokeWidth="1"
      />

      {/* Corner beige glass tiles */}
      <rect x="25" y="17" width="20" height="17" rx="3" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.8)" strokeWidth="0.9" />
      <rect x="195" y="17" width="20" height="17" rx="3" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.8)" strokeWidth="0.9" />
      <rect x="25" y="106" width="20" height="17" rx="3" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.8)" strokeWidth="0.9" />
      <rect x="195" y="106" width="20" height="17" rx="3" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.8)" strokeWidth="0.9" />

      {/* Top & bottom uniform beige glass tiles + outer 20% strip + center-border round badge */}
      {[49, 73, 97, 121, 145, 169].map((x, idx) => (
        <g key={`tb-${x}`}>
          {/* Top tile */}
          <rect x={x} y="17" width="20" height="16" rx="2.8" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.78)" strokeWidth="0.8" />
          <rect x={x} y="17" width="20" height="3.2" rx="1.2" fill={idx === 1 || idx === 4 ? accent : 'rgba(176, 154, 120, 0.42)'} />
          <circle cx={x + 10} cy="33" r="2.8" fill="#FFFDF8" stroke="rgba(140,116,84,0.45)" strokeWidth="0.8" />

          {/* Bottom tile */}
          <rect x={x} y="107" width="20" height="16" rx="2.8" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.78)" strokeWidth="0.8" />
          <rect x={x} y="119.8" width="20" height="3.2" rx="1.2" fill={idx === 2 ? secondary : 'rgba(176, 154, 120, 0.42)'} />
          <circle cx={x + 10} cy="107" r="2.8" fill="#FFFDF8" stroke="rgba(140,116,84,0.45)" strokeWidth="0.8" />
        </g>
      ))}

      {/* Left & right uniform beige glass tiles + outer 20% strip + center-border round badge */}
      {[38, 55, 72, 89].map((y, idx) => (
        <g key={`lr-${y}`}>
          {/* Left tile */}
          <rect x="25" y={y} width="19" height="14" rx="2.6" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.78)" strokeWidth="0.8" />
          <rect x="25" y={y} width="3.8" height="14" rx="1.2" fill={idx === 1 ? accent : 'rgba(176, 154, 120, 0.42)'} />
          <circle cx="44" cy={y + 7} r="2.6" fill="#FFFDF8" stroke="rgba(140,116,84,0.45)" strokeWidth="0.8" />

          {/* Right tile */}
          <rect x="196" y={y} width="19" height="14" rx="2.6" fill={`url(#bp-tile-${map.id})`} stroke="rgba(255,252,245,0.78)" strokeWidth="0.8" />
          <rect x="211.2" y={y} width="3.8" height="14" rx="1.2" fill={idx === 2 ? secondary : 'rgba(176, 154, 120, 0.42)'} />
          <circle cx="196" cy={y + 7} r="2.6" fill="#FFFDF8" stroke="rgba(140,116,84,0.45)" strokeWidth="0.8" />
        </g>
      ))}

      {/* Center emblem — unique per board */}
      {map.visualStyle === 'GLOBAL_WORLD' && (
        <g stroke="#5C4630" strokeWidth="2.1" fill="none">
          <circle cx="120" cy="70" r="20" fill="rgba(255, 252, 245, 0.55)" />
          <path d="M100 70h40" />
          <path d="M120 50a20 20 0 0 1 0 40" />
          <path d="M120 50a20 20 0 0 0 0 40" />
          <circle cx="120" cy="70" r="3.2" fill="#9A5B13" stroke="none" />
        </g>
      )}

      {map.visualStyle === 'CORPORATE_EMPIRE' && (
        <g>
          <rect x="98" y="64" width="10" height="20" rx="2.5" fill="#8C6D46" />
          <rect x="113" y="50" width="12" height="34" rx="2.5" fill="#5C4630" />
          <rect x="129" y="57" width="11" height="27" rx="2.5" fill="#B87324" />
          <path
            d="M94 56l17-9 15 5 19-12"
            stroke="#9A5B13"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </g>
      )}

      {map.visualStyle === 'LUXURY_EMPIRE' && (
        <g>
          <path
            d="M96 84h48l-5-24-11 9-8-15-8 15-11-9-5 24Z"
            fill="rgba(184, 115, 36, 0.28)"
            stroke="#7A5220"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="120" cy="50" r="2.8" fill="#B87324" />
          <circle cx="101" cy="54" r="2.3" fill="#8C6D46" />
          <circle cx="139" cy="54" r="2.3" fill="#8C6D46" />
          <path d="M120 60 L120 79" stroke="#7A5220" strokeWidth="1.4" strokeOpacity="0.55" />
        </g>
      )}
    </svg>
  );
}

/**
 * Three premium board preview cards displayed prominently on the homepage.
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

  const scrollToIndex = useCallback((index: number) => {
    const el = scrollerRef.current;
    const target = cardRefs.current[index];
    if (!el || !target) return;
    const behavior: ScrollBehavior = reducedMotionRef.current ? 'auto' : 'smooth';
    el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior });
  }, []);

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
                      borderColor: '#C9A875',
                      boxShadow:
                        '0 18px 42px rgba(138, 106, 62, 0.32), 0 0 0 1.5px rgba(201, 168, 117, 0.85)',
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
