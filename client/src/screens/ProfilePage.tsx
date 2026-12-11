import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import {
  compressAvatarFile,
  deleteAccount,
  fetchProfile,
  uploadAvatar,
  type ClientUser,
  type MatchHistoryRow,
} from '../services/authApi';
import type { ThemeMode } from '../types/theme';

interface ProfilePageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onNavigateLeaderboard: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  /** Called after DP upload so the header chip refreshes. */
  onAvatarChanged: (avatarUrl: string | null) => void;
  pushToast: (kind: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

const MAP_LABELS: Record<string, string> = {
  'classic-metro': 'Global World',
  'corporate-empire': 'Corporate Empire',
  'luxury-empire': 'Wealth & Luxury',
  'global-capitals': 'Global Capitals',
};

function EyeIcon({ visible }: { visible: boolean }) {
  if (visible) {
    return (
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

function levelProgress(xp: number): { current: number; nextLevelXp: number; progress: number } {
  const level = Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
  const currentLevelXp = 50 * (level - 1) ** 2;
  const nextLevelXp = 50 * level ** 2;
  const span = nextLevelXp - currentLevelXp;
  const progress = span > 0 ? Math.min(1, Math.max(0, (xp - currentLevelXp) / span)) : 1;
  return { current: level, nextLevelXp, progress };
}

export function ProfilePage({
  themeMode,
  onToggleTheme,
  onNavigateHome,
  onNavigateLeaderboard,
  onOpenLogin,
  onLogout,
  onAvatarChanged,
  pushToast,
}: ProfilePageProps) {
  const [profile, setProfile] = useState<ClientUser | null>(null);
  const [history, setHistory] = useState<MatchHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchProfile().then((res) => {
      if (!active) return;
      if (res.ok && res.data) {
        setProfile(res.data.profile);
        setHistory(res.data.history);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleFilePick = async (file: File | undefined) => {
    if (!file || uploading) return;
    try {
      setUploading(true);
      const dataUrl = await compressAvatarFile(file);
      const res = await uploadAvatar(dataUrl);
      if (!res.ok || !res.data) {
        pushToast('error', res.error ?? 'Upload failed. Try another image.');
        return;
      }
      setProfile((prev) => (prev ? { ...prev, avatarUrl: res.data!.avatarUrl } : prev));
      onAvatarChanged(res.data.avatarUrl);
      pushToast('success', 'Profile picture updated!');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not process that image.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleting) return;
    setDeleteError(null);

    if (!deletePassword) {
      setDeleteError('Please enter your password to confirm account deletion.');
      return;
    }

    setDeleting(true);
    const res = await deleteAccount(deletePassword);
    setDeleting(false);

    if (!res.ok) {
      setDeleteError(res.error ?? 'Could not delete account. Please try again.');
      return;
    }

    setProfile(null);
    onLogout();
    pushToast('success', 'Your account has been permanently deleted.');
    onNavigateHome();
  };

  const winRate =
    profile && profile.matchesPlayed > 0
      ? Math.round((profile.wins / profile.matchesPlayed) * 1000) / 10
      : 0;
  const levelInfo = profile ? levelProgress(profile.xp) : null;

  if (loading) {
    return (
      <main className="profile-page">
        <div className="profile-loading">Loading profile…</div>
      </main>
    );
  }

  if (!profile) {
    return (
      <>
        <SiteHeader
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onOpenInfo={() => undefined}
          onNavigateHome={onNavigateHome}
        />
        <main className="profile-page">
          <section className="auth-card">
            <CapitalLoopLogo variant="full" size={40} />
            <h1>Your player profile</h1>
            <p className="auth-sub">
              Log in to see your XP level, stats and match history. Prefer not to? You can keep
              playing as a guest — everything works without an account.
            </p>
            <button type="button" className="btn btn-primary btn-lg" onClick={onOpenLogin}>
              Log in
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginTop: 10 }}
              onClick={onNavigateHome}
            >
              Back to home — play as guest
            </button>
          </section>
        </main>
        <SiteFooter onOpenRules={() => undefined} />
      </>
    );
  }

  return (
    <>
      <SiteHeader
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenInfo={() => undefined}
        onNavigateHome={onNavigateHome}
        user={profile ? { username: profile.username, avatarUrl: profile.avatarUrl, level: profile.level } : null}
        onOpenProfile={() => undefined}
        onLogout={onLogout}
      />
      <main className="profile-page">
        {/* ---- Identity card ---- */}
        <section className="panel-card profile-card" aria-label="Player identity">
          <div className="profile-identity-row">
            <button
              type="button"
              className="profile-avatar-wrap"
              onClick={() => fileInputRef.current?.click()}
              title="Change profile picture"
              aria-label="Change profile picture"
              disabled={uploading}
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={`${profile.username}'s profile picture`}
                  className="profile-avatar-img"
                  width={96}
                  height={96}
                />
              ) : (
                <span className="profile-avatar-placeholder" aria-hidden="true">
                  {profile.username.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="profile-avatar-edit">
                {uploading ? '…' : 'Change'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={(e) => void handleFilePick(e.target.files?.[0])}
              />
            </button>

            <div className="profile-identity-main">
              <h1 className="profile-username">{profile.username}</h1>
              <p className="profile-meta">
                Player ID <code>{profile.id.slice(0, 8)}</code> · Member since{' '}
                {formatDate(profile.createdAt)}
              </p>
              <div className="profile-level-row" aria-label={`Level ${levelInfo?.current ?? 1}`}>
                <span className="profile-level-badge">
                  Lv {levelInfo?.current ?? 1}
                </span>
                <div
                  className="profile-level-bar"
                  role="progressbar"
                  aria-valuenow={Math.round((levelInfo?.progress ?? 0) * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span
                    className="profile-level-fill"
                    style={{ width: `${Math.round((levelInfo?.progress ?? 0) * 100)}%` }}
                  />
                </div>
                <span className="profile-level-xp">
                  {profile.xp} / {levelInfo?.nextLevelXp ?? 50} XP
                </span>
              </div>
            </div>
          </div>

          <p className="profile-avatar-note">
            Photos are auto-compressed to a small square WebP/JPEG — big uploads never bloat
            the server.
          </p>
        </section>

        {/* ---- Stats grid ---- */}
        <section className="profile-stats" aria-label="Player statistics">
          <div className="profile-stat-card">
            <span className="profile-stat-value">{profile.matchesPlayed}</span>
            <span className="profile-stat-label">Matches played</span>
          </div>
          <div className="profile-stat-card win">
            <span className="profile-stat-value">{profile.wins}</span>
            <span className="profile-stat-label">Wins</span>
          </div>
          <div className="profile-stat-card loss">
            <span className="profile-stat-value">{profile.losses}</span>
            <span className="profile-stat-label">Losses</span>
          </div>
          <div className="profile-stat-card">
            <span className="profile-stat-value">{winRate}%</span>
            <span className="profile-stat-label">Win rate</span>
          </div>
          <div className="profile-stat-card">
            <span className="profile-stat-value">{(profile.highestNetWorth / 1000).toFixed(1)}k</span>
            <span className="profile-stat-label">Highest net worth</span>
          </div>
          <div className="profile-stat-card">
            <span className="profile-stat-value">{profile.propertiesBought}</span>
            <span className="profile-stat-label">Properties bought</span>
          </div>
        </section>

        {/* ---- Match history ---- */}
        <section className="panel-card profile-history" aria-label="Match history">
          <div className="profile-history-head">
            <h2>Match history</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onNavigateLeaderboard}
            >
              View leaderboard →
            </button>
          </div>

          {history.length === 0 ? (
            <p className="profile-empty">
              No completed matches yet. Finish a match (wins, losses and XP are recorded
              automatically the moment a game ends) and it will appear here.
            </p>
          ) : (
            <div className="profile-history-table-wrap">
              <table className="profile-history-table">
                <thead>
                  <tr>
                    <th scope="col">Result</th>
                    <th scope="col">Board</th>
                    <th scope="col">Place</th>
                    <th scope="col">Net worth</th>
                    <th scope="col">Players</th>
                    <th scope="col">Duration</th>
                    <th scope="col">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.matchId}>
                      <td>
                        <span className={`history-result ${row.isWinner ? 'win' : 'loss'}`}>
                          {row.isWinner ? 'Victory' : 'Defeat'}
                        </span>
                      </td>
                      <td>{MAP_LABELS[row.mapId] ?? row.mapId}</td>
                      <td>#{row.placement}</td>
                      <td>{(row.netWorth / 1000).toFixed(1)}k</td>
                      <td>{row.playerCount}</td>
                      <td>{formatDuration(row.durationSeconds)}</td>
                      <td>{formatDate(row.finishedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* ---- Danger Zone: Delete Account ---- */}
        <section className="panel-card profile-danger-zone" aria-label="Account deletion">
          <div className="profile-danger-head">
            <div>
              <h2>Delete account</h2>
              <p className="profile-danger-copy">
                Permanently remove your account, avatar, XP level, stats, and match history. This
                action cannot be undone.
              </p>
            </div>
            {!showDeleteConfirm && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setShowDeleteConfirm(true);
                  setDeleteError(null);
                  setDeletePassword('');
                  setShowDeletePassword(false);
                }}
              >
                Delete Account
              </button>
            )}
          </div>

          {showDeleteConfirm && (
            <form
              className="profile-delete-confirm"
              onSubmit={(e) => void handleDeleteAccount(e)}
            >
              <div className="auth-field">
                <label htmlFor="delete-account-password">
                  Enter your password to permanently delete <strong>{profile.username}</strong>
                </label>
                <div className="auth-password-wrap">
                  <input
                    id="delete-account-password"
                    type={showDeletePassword ? 'text' : 'password'}
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Current password"
                    autoComplete="current-password"
                    maxLength={200}
                    required
                  />
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowDeletePassword((prev) => !prev)}
                    aria-label={showDeletePassword ? 'Hide password' : 'Show password'}
                    title={showDeletePassword ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon visible={showDeletePassword} />
                  </button>
                </div>
              </div>

              {deleteError && (
                <p className="auth-error" role="alert">
                  {deleteError}
                </p>
              )}

              <div className="profile-delete-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={deleting}
                  onClick={() => {
                    setShowDeleteConfirm(false);
                    setDeletePassword('');
                    setDeleteError(null);
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger btn-sm" disabled={deleting}>
                  {deleting ? 'Deleting…' : 'Permanently Delete Account'}
                </button>
              </div>
            </form>
          )}
        </section>
      </main>

      <SiteFooter onOpenRules={() => undefined} />
    </>
  );
}

export default ProfilePage;
