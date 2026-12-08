import { useEffect, useState } from 'react';

let serverClockOffsetMs = 0;

/**
 * Calibrates local client clock against authoritative server timestamps.
 * Call ONLY when a fresh network packet arrives (never inside a React render).
 */
export function syncServerClock(serverNow?: number | null): void {
  if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) {
    return;
  }
  const sampleOffset = serverNow - Date.now();
  if (Math.abs(sampleOffset - serverClockOffsetMs) > 1500 || serverClockOffsetMs === 0) {
    serverClockOffsetMs = sampleOffset;
  } else {
    serverClockOffsetMs = Math.round(serverClockOffsetMs * 0.7 + sampleOffset * 0.3);
  }
}

export function getAuthoritativeNow(): number {
  return Date.now() + serverClockOffsetMs;
}

function computeRemainingSeconds(deadlineAt: number | null): number | null {
  if (deadlineAt === null || !Number.isFinite(deadlineAt)) {
    return null;
  }
  return Math.max(0, Math.ceil((deadlineAt - getAuthoritativeNow()) / 1000));
}

export function useCountdownSeconds(
  deadlineAt: number | null,
  _serverNow?: number | null,
): number | null {
  const [remaining, setRemaining] = useState<number | null>(() =>
    computeRemainingSeconds(deadlineAt),
  );

  useEffect(() => {
    if (deadlineAt === null || !Number.isFinite(deadlineAt)) {
      setRemaining(null);
      return;
    }

    const tick = () => {
      const next = computeRemainingSeconds(deadlineAt);
      setRemaining((prev) => (prev === next ? prev : next));
    };

    tick();
    const intervalId = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [deadlineAt]);

  return remaining;
}
