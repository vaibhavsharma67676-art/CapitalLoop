import { memo, useEffect, useRef, useState } from 'react';

interface ConnectionBannerProps {
  isConnected: boolean;
}

function wasRecentlyVisible(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'visible';
}

/**
 * Global connection banner — appears when the realtime socket drops and
 * auto-hides on reconnect, so players always know their game is safe and
 * syncing (the server keeps their seat and reconnection is automatic).
 */
export const ConnectionBanner = memo(function ConnectionBanner({ isConnected }: ConnectionBannerProps) {
  const [show, setShow] = useState(false);
  const graceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isConnected) {
      if (graceTimerRef.current !== null) {
        window.clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }
      setShow(false);
      return;
    }

    // Short grace period to avoid flashing during quick reconnects.
    graceTimerRef.current = window.setTimeout(() => {
      if (!wasRecentlyVisible()) return;
      setShow(true);
    }, 1200);

    return () => {
      if (graceTimerRef.current !== null) {
        window.clearTimeout(graceTimerRef.current);
        graceTimerRef.current = null;
      }
    };
  }, [isConnected]);

  if (!show || isConnected) return null;

  return (
    <div className="connection-banner" role="status" aria-live="polite">
      <span className="connection-banner-dot" aria-hidden="true" />
      <span>
        <strong>Reconnecting…</strong> Your game is safe — the server keeps your seat and
        syncs automatically.
      </span>
    </div>
  );
});
