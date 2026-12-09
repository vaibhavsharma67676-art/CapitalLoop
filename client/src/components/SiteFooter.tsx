import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';

interface SiteFooterProps {
  /** Optional callback invoked when the user clicks "Game Rules" — opens the in-app Rules modal. */
  onOpenRules?: () => void;
}

const FOOTER_LINKS: Array<{ label: string; href: string }> = [
  { label: 'Home', href: '/' },
  { label: 'Leaderboard', href: '/leaderboard' },
  { label: 'How to Play', href: '/how-to-play' },
  { label: 'Game Rules', href: '/rules' },
  { label: 'FAQ', href: '/faq' },
  { label: 'About Us', href: '/about' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
  { label: 'Contact Us', href: '/contact' },
  { label: 'Disclaimer', href: '/disclaimer' },
];

/**
 * Premium site footer with crawlable HTML anchor links to all public pages.
 * Used on Home, all trust/legal pages, leaderboard, how-to-play and rules.
 */
export function SiteFooter({ onOpenRules }: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer" aria-label="Site footer">
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <CapitalLoopLogo variant="full" size={34} subtitle="Premium Multiplayer Board Game" />
          <p className="site-footer-tagline">
            CapitalLoop is a fast, server-authoritative multiplayer strategy board game with three
            unique boards, fair cryptographic dice, private rooms, Play Online matchmaking, and AI
            opponents. Play instantly as a guest — an optional free account adds XP levels, match
            history and leaderboard ranking.
          </p>
        </div>

        <nav className="site-footer-links" aria-label="Footer navigation">
          {FOOTER_LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
          {onOpenRules ? (
            <button
              type="button"
              className="site-footer-rules-btn"
              onClick={onOpenRules}
              aria-label="Open Game Rules"
            >
              Rules (in-game)
            </button>
          ) : null}
        </nav>
      </div>

      <div className="site-footer-bottom">
        <span>&copy; {year} Vaibhav Kumar Sharma. All rights reserved.</span>
        <span>
          Made with React, TypeScript, Vite, Node.js, Express &amp; Socket.IO. Fictional in-game
          currency only — no real-money prizes.
        </span>
      </div>
    </footer>
  );
}
