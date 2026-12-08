import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { InfoIcon, SunMoonIcon } from '../assets/icons';
import { AudioControlPopover } from './AudioControlPopover';
import type { ThemeMode } from '../types/theme';

interface SiteHeaderProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenInfo: () => void;
  onNavigateHome: () => void;
}

/**
 * Premium minimal site header — contains ONLY:
 *   - Game Logo (clickable, navigates home)
 *   - Rules / Info button
 *   - Theme Toggle
 *   - Sound Toggle (AudioControlPopover)
 *
 * No clutter, no extra nav links. Used on Home and all trust/legal pages.
 */
export function SiteHeader({ themeMode, onToggleTheme, onOpenInfo, onNavigateHome }: SiteHeaderProps) {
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

      <div className="site-header-actions">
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
