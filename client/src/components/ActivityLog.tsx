import type { GameLogEntry, PlayerGameState } from '@capitalloop/shared';
import { memo, useEffect, useMemo, useRef } from 'react';

interface ActivityLogProps {
  entries: GameLogEntry[];
  players: Record<string, PlayerGameState>;
}

const LOG_TYPE_COLOR: Partial<Record<GameLogEntry['type'], string>> = {
  PURCHASE: '#10b981',
  RENT: '#f59e0b',
  BUILD: '#38bdf8',
  TRADE: '#a78bfa',
  JAIL: '#fb7185',
  TAX: '#f97316',
  BANKRUPTCY: '#ef4444',
  VICTORY: '#facc15',
};

export const ActivityLog = memo(function ActivityLog({ entries, players }: ActivityLogProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recent = useMemo(() => [...entries].reverse().slice(0, 60), [entries]);
  const newestId = recent[0]?.id ?? '';

  // Keep latest events automatically scrolled into view unless user manually scrolled deep into history
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop < 48) {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [newestId]);

  return (
    <div
      ref={scrollRef}
      className="activity-log"
      aria-label="Game activity log"
      role="log"
      aria-live="polite"
    >
      {recent.length === 0 ? (
        <div className="activity-log-empty">
          Game events, purchases, rent, trades, and rewards will appear here.
        </div>
      ) : (
        recent.map((entry, idx) => {
          const actor = entry.actorId ? players[entry.actorId] : undefined;
          const dotColor = actor?.color ?? LOG_TYPE_COLOR[entry.type] ?? 'var(--accent)';
          return (
            <div
              key={entry.id}
              className={`activity-log-entry ${idx === 0 ? 'activity-log-latest' : ''}`}
            >
              <span className="activity-dot" style={{ background: dotColor }} />
              <span className="activity-log-message">{entry.message}</span>
            </div>
          );
        })
      )}
    </div>
  );
});
