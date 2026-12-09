import {
  MIN_PLAYERS,
  type PartialGameSettings,
  type PrivateRoomSnapshot,
} from '@capitalloop/shared';
import { useState, type CSSProperties } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { CheckIcon, CrownIcon, GlobeIcon } from '../assets/icons';
import { SettingsPanel } from '../components/SettingsPanel';
import { useCountdownSeconds } from '../hooks/useTurnTimer';

interface QuickMatchSetupModalProps {
  room: PrivateRoomSnapshot;
  myPlayerId: string;
  onUpdateSettings: (patch: PartialGameSettings) => Promise<void>;
  onSetReady: (isReady: boolean) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export function QuickMatchSetupModal({
  room,
  myPlayerId,
  onUpdateSettings,
  onSetReady,
  onStartGame,
  onLeaveRoom,
}: QuickMatchSetupModalProps) {
  const [busy, setBusy] = useState(false);

  const me = room.players.find((p) => p.id === myPlayerId);
  const host = room.players.find((p) => p.id === room.hostId);
  const isHost = room.hostId === myPlayerId;
  const secondsLeft = useCountdownSeconds(room.setupDeadlineAt ?? null, room.serverNow);

  const allGuestsReady = room.players
    .filter((p) => !p.isHost && !p.isBot)
    .every((p) => p.isReady);
  const canStart = isHost && room.players.length >= MIN_PLAYERS && allGuestsReady;
  const readyCount = room.players.filter((p) => p.isHost || p.isReady).length;

  const runAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="quick-setup-backdrop" role="dialog" aria-modal="true" aria-label="Play Online Setup">
      <div className="panel-card quick-setup-card">
        <header className="quick-setup-header">
          <div className="quick-setup-title-wrap">
            <CapitalLoopLogo variant="mark" size={34} />
            <div>
              <div className="quick-setup-title-row">
                <GlobeIcon size={15} style={{ color: 'var(--accent)' }} />
                <h2>Play Online Match Found — Confirm Settings</h2>
              </div>
              <p className="quick-setup-sub">
                {isHost
                  ? 'You are configuring this match. Customize board & rules, then click Start Match.'
                  : `${host?.nickname ?? 'Host'} is configuring match settings. Review below and confirm Ready.`}
              </p>
            </div>
          </div>

          {secondsLeft !== null && (
            <div className={`timer-pill quick-setup-timer ${secondsLeft <= 10 ? 'urgent' : ''}`}>
              Auto-start {secondsLeft}s
            </div>
          )}
        </header>

        {/* Matched Players Ready Roster */}
        <section className="quick-setup-players">
          <div className="setting-label" style={{ marginBottom: 6 }}>
            Matched Players ({readyCount}/{room.players.length} Ready)
          </div>
          <div className="quick-setup-player-grid">
            {room.players.map((player) => (
              <div
                key={player.id}
                className={`quick-setup-player-chip ${player.isReady || player.isHost ? 'is-ready' : ''}`}
              >
                <span
                  className="player-avatar-dot player-avatar-emoji"
                  style={{ '--token-color': player.color, width: 26, height: 26 } as CSSProperties}
                  aria-hidden="true"
                >
                  <span style={{ fontSize: 14 }}>{player.tokenEmoji}</span>
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 700, fontSize: '0.82rem' }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {player.nickname}
                    </span>
                    {player.isHost && <CrownIcon size={12} style={{ color: '#facc15' }} />}
                    {player.id === myPlayerId && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--accent)' }}>(You)</span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: player.isHost || player.isReady ? '#34d399' : '#fbbf24',
                    }}
                  >
                    {player.isHost ? 'Host • Configuring' : player.isReady ? 'Ready' : 'Waiting...'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Scrollable Settings Confirmation Panel (mobile portrait safe) */}
        <section className="quick-setup-settings-scroll">
          <SettingsPanel
            settings={room.settings}
            editable={isHost}
            currentPlayerCount={room.players.length}
            compactBoards
            onChange={(patch) => void onUpdateSettings(patch)}
          />
        </section>

        {/* Sticky Footer Controls */}
        <footer className="quick-setup-footer">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={() => void runAction(onLeaveRoom)}
          >
            Cancel / Leave
          </button>

          <div className="quick-setup-footer-right">
            {isHost ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canStart || busy}
                onClick={() => void runAction(onStartGame)}
              >
                <CheckIcon size={16} />
                {canStart ? 'Start Match' : `Waiting for Players (${readyCount}/${room.players.length})`}
              </button>
            ) : (
              <button
                type="button"
                className={`btn ${me?.isReady ? 'btn-success' : 'btn-primary'}`}
                disabled={busy}
                onClick={() => void runAction(() => onSetReady(!me?.isReady))}
              >
                <CheckIcon size={16} />
                {me?.isReady ? 'Ready! (Click to Unready)' : 'Confirm Ready'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
