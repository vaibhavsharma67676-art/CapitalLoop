import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { AudioControlPopover } from './AudioControlPopover';
import type { ThemeMode } from '../types/theme';

export interface HeaderUser {
  username: string;
  avatarUrl: string | null;
  level: number;
}

interface SiteHeaderProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenInfo: () => void;
  onNavigateHome: () => void;
  /** Optional logged-in user chip. */
  user?: HeaderUser | null;
  onOpenProfile?: () => void;
  onOpenLogin?: () => void;
  onLogout?: () => void;
}

function NavTrophyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function NavGuideIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}

function NavRulesIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </svg>
  );
}

function HeaderInfoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

function HeaderThemeIcon({ isLight }: { isLight: boolean }) {
  return isLight ? (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  ) : (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function HeaderLogoutIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  );
}

/**
 * Shared floating editorial header matching the Homepage across all public & account pages.
 */
export function SiteHeader({
  themeMode,
  onToggleTheme,
  onOpenInfo,
  onNavigateHome,
  user,
  onOpenProfile,
  onOpenLogin,
  onLogout,
}: SiteHeaderProps) {
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';

  return (
    <header className="site-header tw-site-header" role="banner">
      <button
        type="button"
        className="tw-brand-btn"
        onClick={onNavigateHome}
        aria-label="CapitalLoop — go to home page"
      >
        <CapitalLoopLogo variant="compact" size={28} />
      </button>

      <nav className="tw-nav-pill" aria-label="Primary">
        <a
          className={`tw-nav-item ${currentPath === '/leaderboard' ? 'tw-nav-item--active' : ''}`}
          href="/leaderboard"
        >
          <NavTrophyIcon />
          <span>Leaderboard</span>
        </a>
        <a
          className={`tw-nav-item ${currentPath === '/how-to-play' ? 'tw-nav-item--active' : ''}`}
          href="/how-to-play"
        >
          <NavGuideIcon />
          <span>Guide</span>
        </a>
        <a
          className={`tw-nav-item ${currentPath === '/rules' ? 'tw-nav-item--active' : ''}`}
          href="/rules"
        >
          <NavRulesIcon />
          <span>Rules</span>
        </a>
      </nav>

      <div className="tw-header-actions">
        {user && onOpenProfile ? (
          <>
            <button
              type="button"
              className="tw-account-pill"
              onClick={onOpenProfile}
              title="Open your profile"
              aria-label={`Open profile — ${user.username}, level ${user.level}`}
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="tw-avatar" width={26} height={26} />
              ) : (
                <span className="tw-avatar" aria-hidden="true">
                  {user.username.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="tw-account-name">{user.username}</span>
              <span className="tw-lvl-tag">Lv {user.level}</span>
            </button>
            {onLogout && (
              <button
                type="button"
                className="tw-icon-circle"
                title="Log out"
                aria-label="Log out"
                onClick={onLogout}
              >
                <HeaderLogoutIcon />
              </button>
            )}
          </>
        ) : onOpenLogin ? (
          <button
            type="button"
            className="tw-btn-ghost-pill"
            style={{ padding: '8px 16px', fontSize: '0.82rem', whiteSpace: 'nowrap' }}
            onClick={onOpenLogin}
          >
            Sign in
          </button>
        ) : null}

        <button
          type="button"
          className="tw-icon-circle"
          title="Rules & Info"
          onClick={onOpenInfo}
          aria-label="Open Rules and Information"
        >
          <HeaderInfoIcon />
        </button>
        <button
          type="button"
          className="tw-icon-circle"
          title={themeMode === 'dark' ? 'Switch to Cream Light Theme' : 'Switch to Navy Dark Theme'}
          onClick={onToggleTheme}
          aria-label="Toggle light or dark theme"
        >
          <HeaderThemeIcon isLight={themeMode === 'light'} />
        </button>
        <AudioControlPopover />
      </div>
    </header>
  );
}
