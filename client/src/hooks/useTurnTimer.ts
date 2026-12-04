import { useEffect, useState } from 'react';

let serverClockOffsetMs = 0;

/**
 * Calibrates local client clock against authoritative server timestamps.
 * Prevents timer speed/offset differences across phones, laptops, and browsers.
 */
export function syncServerClock(serverNow?: number | null): void {
  if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) {
    return;
  }
  const sampleOffset = serverNow - Date.now();
  // Smooth small jitter while snapping immediately on large clock skew (> 1.5s)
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
  serverNow?: number | null,
): number | null {
  if (typeof serverNow === 'number') {
    syncServerClock(serverNow);
  }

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
      return next;
    };

    const initial = tick();
    if (initial === 0) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const next = tick();
      if (next === null || next <= 0) {
        window.clearInterval(intervalId);
      }
    }, 250);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [deadlineAt, serverNow]);

  return remaining;
}
