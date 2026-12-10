import {
  getTeamPreset,
  TEAM_COLOR_PRESETS,
  type ClientGameState,
} from '@capitalloop/shared';
import { CrownIcon } from '../assets/icons';
import { ModalShell } from './ModalShell';

interface GameOverModalProps {
  gameState: ClientGameState;
  isHost: boolean;
  onReturnToLobby: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

function resolveTeamInfo(gameState: ClientGameState, teamId: string | null | undefined) {
  if (!teamId) return null;
  const fromState = gameState.teams?.find((t) => t.id === teamId);
  if (fromState) return { id: fromState.id, name: fromState.name, color: fromState.color };
  const fromPreset = TEAM_COLOR_PRESETS.find((t) => t.id === teamId);
  if (fromPreset) return { id: fromPreset.id, name: fromPreset.name, color: fromPreset.color };
  const fallback = getTeamPreset(teamId);
  return { id: fallback.id, name: fallback.name, color: fallback.color };
}

export function GameOverModal({
  gameState,
  isHost,
  onReturnToLobby,
  onLeaveRoom,
}: GameOverModalProps) {
  const winner = gameState.winnerId ? gameState.players[gameState.winnerId] : undefined;
  const isTeamVictory =
    gameState.settings.gameMode === 'TEAM' && Boolean(gameState.winnerTeamId);
  const winningTeam = isTeamVictory
    ? resolveTeamInfo(gameState, gameState.winnerTeamId)
    : null;

  const winningTeamMembers = isTeamVictory
    ? Object.values(gameState.players).filter((p) => p.teamId === gameState.winnerTeamId)
    : [];

  return (
    <ModalShell
      title={isTeamVictory ? 'Team Victory!' : 'Game Over'}
      subtitle={`Completed in ${gameState.turnNumber} turns`}
      dismissible={false}
    >
      <div
        style={{
          padding: 18,
          borderRadius: 14,
          background: isTeamVictory && winningTeam
            ? `linear-gradient(135deg, ${winningTeam.color}28, rgba(16, 185, 129, 0.16))`
            : 'linear-gradient(135deg, rgba(59, 130, 246, 0.24), rgba(16, 185, 129, 0.18))',
          border: `1.5px solid ${winningTeam?.color ?? 'var(--border-strong)'}`,
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <span className="game-over-winner" style={{ display: 'inline-flex' }}>
          <CrownIcon size={34} style={{ color: '#facc15' }} />
        </span>
        <div
          style={{
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            fontWeight: 700,
          }}
        >
          {isTeamVictory ? 'Winning Team' : 'Winner'}
        </div>
        <div
          style={{
            fontSize: '1.5rem',
            fontWeight: 800,
            color: winningTeam?.color ?? winner?.color ?? 'var(--text-primary)',
          }}
        >
          {isTeamVictory ? (winningTeam?.name ?? 'Champion Team') : (winner?.nickname ?? 'Champion')}
        </div>

        {isTeamVictory && winningTeamMembers.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 6,
              marginTop: 4,
            }}
          >
            {winningTeamMembers.map((member) => (
              <span
                key={member.id}
                className="badge-pill"
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  borderColor: winningTeam?.color,
                }}
              >
                <span>{member.tokenEmoji}</span>
                <span>{member.nickname}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <table className="deed-rent-table">
        <thead>
          <tr style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
            <th style={{ textAlign: 'left', padding: 6 }}>#</th>
            <th style={{ textAlign: 'left', padding: 6 }}>Player</th>
            <th style={{ textAlign: 'right', padding: 6 }}>Properties</th>
            <th style={{ textAlign: 'right', padding: 6 }}>Net Worth</th>
          </tr>
        </thead>
        <tbody>
          {gameState.rankings.map((row) => {
            const teamMeta =
              gameState.settings.gameMode === 'TEAM'
                ? resolveTeamInfo(gameState, row.teamId ?? gameState.players[row.playerId]?.teamId)
                : null;
            const onWinningTeam =
              isTeamVictory &&
              (row.teamId ?? gameState.players[row.playerId]?.teamId) === gameState.winnerTeamId;

            return (
              <tr key={row.playerId}>
                <td style={{ fontWeight: onWinningTeam ? 800 : 600 }}>#{row.rank}</td>
                <td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="color-dot" style={{ background: row.color }} />
                    <strong>{row.nickname}</strong>
                    {teamMeta && (
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          color: teamMeta.color,
                        }}
                      >
                        • {teamMeta.name}
                      </span>
                    )}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>{row.propertiesOwned}</td>
                <td
                  style={{
                    textAlign: 'right',
                    color: row.isBankrupt ? '#fb7185' : '#10b981',
                    fontWeight: 700,
                  }}
                >
                  {row.isBankrupt
                    ? onWinningTeam
                      ? 'Team Win'
                      : 'Bankrupt'
                    : `$${row.netWorth.toLocaleString()}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="btn btn-secondary" onClick={() => void onLeaveRoom()}>
          Leave Room
        </button>
        {isHost ? (
          <button type="button" className="btn btn-primary" onClick={() => void onReturnToLobby()}>
            Return to Lobby (Rematch)
          </button>
        ) : (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Waiting for host to start a rematch...
          </span>
        )}
      </div>
    </ModalShell>
  );
}
