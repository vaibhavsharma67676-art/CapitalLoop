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
        CapitalLoop is a fast, server-authoritative multiplayer strategy board game inspired by
        classic property-trading board games &mdash; reimagined for the modern web. It runs
        entirely in your browser with no installs, no app store, and no mandatory sign-in. Open
        the site, pick a nickname, choose one of three boards, and start playing in seconds.
      </p>
      <p>
        The game is built with <strong>React</strong>, <strong>TypeScript</strong>,{' '}
        <strong>Vite</strong>, <strong>Node.js</strong>, <strong>Express</strong>, and{' '}
        <strong>Socket.IO</strong>. One authoritative engine drives every board and mode so rules,
        fairness, and multiplayer sync stay rock-solid across desktop and mobile.
      </p>

      <h2 id="three-boards">Three Unique Boards</h2>
      <h3>1. Global World Edition</h3>
      <p>
        22 iconic cities across 8 countries &mdash; from Salvador in Brazil to New York in the USA
        &mdash; with 4 international airports and 2 global utilities. Balanced classic progression
        with crisp circular country flags and subtle tinted tiles.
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
        Stadiums, Grand Hotels, Cruises, Resorts, and Private Islands for high-stakes empire
        building.
      </p>

      <h2 id="game-modes">Game Modes &amp; Deep Strategy</h2>
      <ul>
        <li>
          <strong>Play Online:</strong> Matchmaking pairs you by board, speed, and table size
          (2&ndash;4 players), with staggered smart AI backfill so lobbies never stall empty.
          Confirm your match settings before launching.
        </li>
        <li>
          <strong>Private Rooms with Friends:</strong> Share a 5-character room code or{' '}
          <code>/join/:code</code> link, customize every house rule, toggle Team Mode or Bank
          Loans, lock seats, and mix friends with Easy/Medium/Hard/Expert AI bots.
        </li>
        <li>
          <strong>Team Mode:</strong> Form up to 4 teams with $0 teammate rent, shared color-set
          building, private Team Chat, and shared team victory.
        </li>
        <li>
          <strong>Optional Bank Loan &amp; Credit System:</strong> Choose Standard Collateral Loans
          (up to $1,000 with Start-pass Auto-EMI) or no-collateral Emergency Express Loans, build
          VIP Credit, earn Early Payoff Discounts, execute Hostile Debt Buyouts on defaulted loans,
          and bid in Live Foreclosure Auctions.
        </li>
      </ul>

      <h2 id="fair-play">Fair Play by Design</h2>
      <p>
        CapitalLoop is strictly server-authoritative. Every dice roll uses Node.js{' '}
        <code>crypto.randomInt</code> so no client or bot can influence rolls. Every purchase,
        auction bid, trade, mortgage, loan, and democratic <strong>Vote-to-Kick</strong> ballot is
        validated on the server with rate limits, session tokens, and phase checks.
      </p>

      <h2 id="premium-experience">Built for Desktop &amp; Mobile</h2>
      <ul>
        <li>
          <strong>Clean Dark &amp; Light Themes:</strong> High-contrast glassmorphism board with
          diluted flag/brand washes, legible property names, and instant theme switching.
        </li>
        <li>
          <strong>Custom Emoji Tokens &amp; Live Feedback:</strong> Pick any emoji on your chosen
          color ring, glide smoothly at 60 FPS across tiles, watch completed color sets glow, and
          track live <code>+$</code> / <code>-$</code> cash animations right under each player box.
        </li>
        <li>
          <strong>Web Audio Sound Engine:</strong> Zero-dependency synthesized SFX for dice rolls,
          property buys, completed sets, cash changes, trades, auctions, and optional ambient music.
        </li>
        <li>
          <strong>Mobile-First Controls:</strong> Edge-to-edge portrait board, live cash strip,
          zoom toggle, dedicated bottom navigation bar, and safe-area support for notched phones.
        </li>
      </ul>

      <h2 id="guest-and-accounts">Instant Guest Play &amp; Optional Accounts</h2>
      <p>
        You can play every mode as a guest with zero registration. If you want to track lifetime
        wins, XP, and leaderboard standing, you can optionally create a free account at any time.
        See our <a href="/privacy">Privacy Policy</a> for full details.
      </p>

      <h2 id="creator">Creator &amp; Credits</h2>
      <p>
        CapitalLoop is created, designed, and maintained by <strong>Vaibhav Kumar Sharma</strong>.
      </p>
      <p>
        CapitalLoop uses open-source libraries including React, ReactDOM, Vite, TypeScript,
        Node.js, Express, Socket.IO, Zod, Helmet, Vitest, and esbuild, each &copy; their respective
        authors.
      </p>

      <h2 id="start-playing">Start Playing</h2>
      <p>
        Ready to play? Return to the <a href="/">home page</a>, pick your board, and click{' '}
        <strong>Play Online</strong> &mdash; or create a private room with friends. Check the{' '}
        <a href="/faq">FAQ</a> or the <a href="/rules">Complete Rules</a> anytime.
      </p>
    </LegalLayout>
  );
}
