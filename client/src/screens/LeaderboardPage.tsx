import { useEffect, useState } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { fetchLeaderboard, type LeaderboardRow } from '../services/authApi';
import type { ThemeMode } from '../types/theme';

interface LeaderboardPageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onOpenLogin: () => void;
  myUserId: string | null;
  headerUser: { username: string; avatarUrl: string | null; level: number } | null;
  onOpenProfile: () => void;
  onLogout: () => void;
}

type SortMode = 'wins' | 'xp' | 'winrate';

const SORT_TABS: Array<{ id: SortMode; label: string }> = [
  { id: 'wins', label: 'Top Wins' },
  { id: 'xp', label: 'Highest Level' },
  { id: 'winrate', label: 'Win Rate' },
];

/** Live, server-validated leaderboard. Rankings update as matches conclude. */
export function LeaderboardPage({
  themeMode,
  onToggleTheme,
  onNavigateHome,
  onOpenLogin,
  myUserId,
  headerUser,
  onOpenProfile,
  onLogout,
}: LeaderboardPageProps) {
  const [sort, setSort] = useState<SortMode>('wins');
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void fetchLeaderboard(sort, 50).then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setRows(res.data.rows);
        setTotalPlayers(res.data.totalPlayers);
      } else {
        setError(res.error ?? 'Could not load the leaderboard.');
        setRows([]);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [sort]);

  return (
    <>
      <SiteHeader
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenInfo={() => undefined}
        onNavigateHome={onNavigateHome}
        user={headerUser}
        onOpenProfile={onOpenProfile}
        onOpenLogin={onOpenLogin}
        onLogout={onLogout}
      />

      <main className="leaderboard-page">
        <div className="leaderboard-hero">
          <CapitalLoopLogo variant="compact" size={36} />
          <h1>Live Leaderboard</h1>
          <p>
            {totalPlayers > 0
              ? `${totalPlayers.toLocaleString()} registered player${totalPlayers === 1 ? '' : 's'} — rankings update the moment a match ends. All results are 100% server-validated.`
              : 'Create an account, win matches and claim the top spot. All results are 100% server-validated.'}
          </p>
          {!myUserId && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenLogin}>
              Create free account
            </button>
          )}
        </div>

        <div className="leaderboard-tabs" role="tablist" aria-label="Leaderboard sorting">
          {SORT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={sort === tab.id}
              className={`leaderboard-tab ${sort === tab.id ? 'active' : ''}`}
              onClick={() => setSort(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <section className="panel-card leaderboard-panel" aria-label="Leaderboard standings">
          {loading && <div className="leaderboard-loading">Loading standings…</div>}

          {error && <div className="leaderboard-error">{error}</div>}

          {!loading && !error && rows.length === 0 && (
            <div className="leaderboard-empty">
              No ranked players yet — be the first! Win a match to appear here.
            </div>
          )}

          {!loading && rows.length > 0 && (
            <div className="leaderboard-table-wrap">
              <table className="leaderboard-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Player</th>
                    <th scope="col">Level</th>
                    <th scope="col">XP</th>
                    <th scope="col">Wins</th>
                    <th scope="col">Losses</th>
                    <th scope="col">Played</th>
                    <th scope="col">Win rate</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const isMe = myUserId === row.userId;
                    return (
                      <tr key={row.userId} className={isMe ? 'me-row' : undefined}>
                        <td className={`rank-cell ${row.rank <= 3 ? `rank-${row.rank}` : ''}`}>
                          {row.rank}
                        </td>
                        <td className="player-cell">
                          {row.avatarUrl ? (
                            <img
                              src={row.avatarUrl}
                              alt=""
                              className="lb-avatar"
                              width={26}
                              height={26}
                              loading="lazy"
                            />
                          ) : (
                            <span className="lb-avatar lb-avatar-placeholder" aria-hidden="true">
                              {row.username.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="lb-username">{row.username}</span>
                          {isMe && <span className="lb-you-badge">You</span>}
                        </td>
                        <td>Lv {row.level}</td>
                        <td>{row.xp.toLocaleString()}</td>
                        <td className="wins-cell">{row.wins}</td>
                        <td>{row.losses}</td>
                        <td>{row.matchesPlayed}</td>
                        <td>
                          {sort === 'winrate' ? (
                            <strong>{row.winRate}%</strong>
                          ) : (
                            <span>{row.winRate}%</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="leaderboard-footnote">
          Only finished, server-confirmed matches count. Anti-cheat: every win, XP point and
          level is written by the game server itself — clients can never report their own
          results.
        </p>
      </main>

      <SiteFooter onOpenRules={() => undefined} />
    </>
  );
}

export default LeaderboardPage;
