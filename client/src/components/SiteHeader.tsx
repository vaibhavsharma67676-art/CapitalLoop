import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { InfoIcon, SunMoonIcon } from '../assets/icons';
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

/**
 * Premium minimal site header:
 *   - Game Logo (navigates home)
 *   - Optional account chip / auth buttons (guest-first design)
 *   - Rules / Info button, Theme Toggle, Sound Toggle (AudioControlPopover)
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
  return (
    <header className="site-header" role="banner">
      <button
        type="button"
        className="site-header-logo"
        onClick={onNavigateHome}
        aria-label="CapitalLoop — go to home page"
      >
        <CapitalLoopLogo variant="compact" size={32} />
      </button>

      <nav className="site-header-nav" aria-label="Primary">
        <a href="/leaderboard">Leaderboard</a>
        <a href="/how-to-play">How to Play</a>
        <a href="/rules">Rules</a>
      </nav>

      <div className="site-header-actions">
        {user && onOpenProfile ? (
          <div className="header-account">
            <button
              type="button"
              className="header-account-chip"
              onClick={onOpenProfile}
              title="Open your profile"
              aria-label={`Open profile — ${user.username}, level ${user.level}`}
            >
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="header-avatar-img" width={26} height={26} />
              ) : (
                <span className="header-avatar-initials" aria-hidden="true">
                  {user.username.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="header-account-name">{user.username}</span>
              <span className="header-account-level">Lv {user.level}</span>
            </button>
            {onLogout && (
              <button
                type="button"
                className="icon-btn"
                title="Log out"
                aria-label="Log out"
                onClick={onLogout}
              >
                <span aria-hidden="true" style={{ fontSize: 13, fontWeight: 800 }}>
                  ⏻
                </span>
              </button>
            )}
          </div>
        ) : onOpenLogin ? (
          <div className="header-auth-buttons">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpenLogin}
            >
              Log in
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenLogin}
            >
              Sign up
            </button>
          </div>
        ) : null}

        <button
          type="button"
          className="icon-btn"
          title="Rules & Info"
          onClick={onOpenInfo}
          aria-label="Open Rules and Information"
        >
          <InfoIcon size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={themeMode === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          onClick={onToggleTheme}
          aria-label="Toggle light or dark theme"
        >
          <SunMoonIcon isLight={themeMode === 'light'} size={16} />
        </button>
        <AudioControlPopover />
      </div>
    </header>
  );
}
