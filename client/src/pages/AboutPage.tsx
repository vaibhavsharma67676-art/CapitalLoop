import { LegalLayout } from './LegalLayout';

interface AboutPageProps {
  onOpenRules?: () => void;
}

export function AboutPage({ onOpenRules }: AboutPageProps) {
  return (
    <LegalLayout
      title="About CapitalLoop"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <h2 id="what-is-capitalloop">What is CapitalLoop?</h2>
      <p>
        CapitalLoop is a premium, server-authoritative multiplayer strategy board game inspired by
        classic real-estate trading board games &mdash; reimagined for the modern web. It runs
        entirely in your browser: no installs, no app store, no mandatory sign-in. Open the site,
        pick a nickname, choose one of three unique boards, and start playing in seconds.
      </p>
      <p>
        The game is built with <strong>React</strong>, <strong>TypeScript</strong>,{' '}
        <strong>Vite</strong>, <strong>Node.js</strong>, <strong>Express</strong>, and{' '}
        <strong>Socket.IO</strong>. The same authoritative game engine drives all three boards, so
        rules, fairness, and multiplayer synchronization are identical across every edition.
      </p>

      <h2 id="three-boards">Three Unique Boards</h2>
      <h3>1. Global World Edition</h3>
      <p>
        22 iconic cities across 8 countries &mdash; from Salvador in Brazil to New York in the USA
        &mdash; with 4 international airports and 2 global utilities. The classic balanced
        progression for players who love the traditional feel.
      </p>
      <h3>2. Corporate Empire Edition</h3>
      <p>
        22 global industries spanning Retail, Manufacturing, Telecom, Media, Automobiles, Energy,
        Banking, and Big Tech. Build your corporate empire by acquiring the world&apos;s most
        recognizable business sectors.
      </p>
      <h3>3. Wealth &amp; Luxury Empire</h3>
      <p>
        22 prestige assets &mdash; Estate Vineyards, Luxury Shopping districts, Alpine Retreats,
        Stadiums, Grand Hotels, Cruises, Resorts, and Private Islands. The most aspirational board,
        for players who want to own the world&apos;s finest.
      </p>

      <h2 id="three-modes">Three Game Modes</h2>
      <ul>
        <li>
          <strong>Private Rooms with Friends:</strong> Create a unique 5-character invite code,
          share the <code>/join/:code</code> link, host controls house rules and seat lock, all
          players ready up before the host starts the match.
        </li>
        <li>
          <strong>Play Online:</strong> Server-side matchmaking pairs you with online players on
          any of the three boards. A 45-second pre-game settings popup lets everyone confirm or
          customize rules before the match begins. Open to guest players &mdash; no sign-in
          required.
        </li>
        <li>
          <strong>AI Bots:</strong> Choose Easy / Medium / Hard / Expert difficulty. Bots follow
          the same rules and cryptographic dice as humans. Mix bots and humans freely in private
          rooms.
        </li>
      </ul>

      <h2 id="fair-play">Fair Play by Design</h2>
      <p>
        CapitalLoop is server-authoritative. Every dice roll is generated server-side using{' '}
        <code>crypto.randomInt</code> &mdash; a cryptographically secure RNG &mdash; so no client
        can influence or predict outcomes. Every action (purchase, trade, mortgage, build, sell,
        end-turn) is validated server-side with rate limits, session tokens, and phase checks. The
        server is the single source of truth on every screen.
      </p>

      <h2 id="premium-experience">A Premium Player Experience</h2>
      <p>
        CapitalLoop is designed to feel like a professionally developed premium multiplayer board
        game:
      </p>
      <ul>
        <li>
          A signature <strong>purple-blue luxury dark theme</strong> across all three boards, with
          subtle ambient lighting, premium borders, and elegant shadows.
        </li>
        <li>
          Premium <strong>3D shoe-shaped player tokens</strong> in each player&apos;s color,
          rendered as miniature game pieces with highlights, shadows, and depth.
        </li>
        <li>
          <strong>Player ownership color bands</strong> on purchased properties &mdash; full tile
          width, ~28% of tile height &mdash; synchronized across every connected player&apos;s
          screen instantly when a purchase or trade settles.
        </li>
        <li>
          Fully <strong>completely visible property names</strong> on all three boards, on mobile
          and desktop.
        </li>
        <li>
          A minimal premium header (logo, rules, theme, sound) and a clean, crawlable footer with
          links to all trust and legal pages.
        </li>
        <li>
          Mobile-portrait-first responsive design: dedicated bottom navigation bar, board zoom
          toggle, safe-area-inset support for notched phones.
        </li>
      </ul>

      <h2 id="creator">Creator &amp; Credits</h2>
      <p>
        CapitalLoop is created, designed, and maintained by <strong>Vaibhav Kumar Sharma</strong>.
      </p>
      <p>
        CapitalLoop uses the following open-source libraries, each &copy; their respective authors
        and used under their respective licenses: React, ReactDOM, Vite, TypeScript, Node.js,
        Express, Socket.IO, Zod, Helmet, Vitest, esbuild, and Plus Jakarta Sans (typography).
      </p>

      <h2 id="no-tracking">No Tracking, No Accounts</h2>
      <p>
        CapitalLoop does not require a Google account, does not embed advertising or analytics
        trackers, and does not maintain persistent user profiles. The only data processed is the
        minimal ephemeral state needed to run live multiplayer rooms. See our{' '}
        <a href="/privacy">Privacy Policy</a> for the full details.
      </p>

      <h2 id="roadmap">Roadmap</h2>
      <p>
        We continue to improve CapitalLoop with regular updates &mdash; new boards, additional
        house-rule options, mobile UX polish, accessibility improvements, and performance
        optimizations. Have an idea or feature request? <a href="/contact">Contact us</a>.
      </p>

      <h2 id="start-playing">Start Playing</h2>
      <p>
        Ready to begin? Return to the <a href="/">home page</a>, choose your board, and click{' '}
        <strong>Play Online</strong> &mdash; or create a private room and invite your friends. See
        the <a href="/faq">FAQ</a> for quick answers or open the in-app Rules modal for the full
        rulebook.
      </p>
    </LegalLayout>
  );
}
