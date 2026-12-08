import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';

interface SiteFooterProps {
  /** Optional callback invoked when the user clicks "Game Rules" — opens the in-app Rules modal. */
  onOpenRules?: () => void;
}

const FOOTER_LINKS: Array<{ label: string; href: string }> = [
  { label: 'Home', href: '/' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms & Conditions', href: '/terms' },
  { label: 'About Us', href: '/about' },
  { label: 'Contact Us', href: '/contact' },
  { label: 'Disclaimer', href: '/disclaimer' },
];

/**
 * Premium site footer with crawlable HTML anchor links to all trust/legal pages.
 * Used on Home, all 6 legal pages, and any other public-facing route.
 * "Game Rules" is rendered as a button (when onOpenRules is provided) because the
 * rules live inside the in-app modal; otherwise it falls back to /faq#how-to-play.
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
            opponents. Play instantly as a guest — no Google account required.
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
              Game Rules
            </button>
          ) : (
            <a href="/faq#how-to-play">Game Rules</a>
          )}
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
