import type { GameLogEntry, PlayerGameState } from '@capitalloop/shared';
import { memo, useEffect, useMemo, useRef } from 'react';

interface ActivityLogProps {
  entries: GameLogEntry[];
  players: Record<string, PlayerGameState>;
  /** Limits DOM nodes inside the compact board center while keeping full history in the Log tab. */
  maxItems?: number;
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

function areActivityLogPropsEqual(prev: ActivityLogProps, next: ActivityLogProps): boolean {
  if (prev.maxItems !== next.maxItems) return false;
  if (prev.entries === next.entries) return true;
  if (prev.entries.length !== next.entries.length) return false;
  const lastIdx = prev.entries.length - 1;
  if (lastIdx < 0) return true;
  return prev.entries[lastIdx]?.id === next.entries[lastIdx]?.id;
}

export const ActivityLog = memo(function ActivityLog({
  entries,
  players,
  maxItems = 30,
}: ActivityLogProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Slice only the newest items first — O(maxItems) instead of cloning/reversing the entire log
  const recent = useMemo(() => {
    if (entries.length === 0) return [];
    const start = Math.max(0, entries.length - maxItems);
    const result: GameLogEntry[] = new Array(entries.length - start);
    for (let i = entries.length - 1, out = 0; i >= start; i -= 1, out += 1) {
      result[out] = entries[i]!;
    }
    return result;
  }, [entries, maxItems]);

  const newestId = recent[0]?.id ?? '';

  // Snap instantly to top (avoids competing smooth-scroll animations during rapid bot turns)
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollTop < 48) {
      el.scrollTop = 0;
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
}, areActivityLogPropsEqual);
