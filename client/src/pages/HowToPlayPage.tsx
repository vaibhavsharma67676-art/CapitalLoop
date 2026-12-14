import { SiteFooter } from '../components/SiteFooter';
import type { ThemeMode } from '../types/theme';

interface HowToPlayPageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onOpenRules: () => void;
  headerUser: { username: string; avatarUrl: string | null; level: number } | null;
  onOpenProfile: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

/** Public, crawlable step-by-step guide (unique H1, semantic sections). */
export function HowToPlayPage({
  onNavigateHome,
  onOpenRules,
}: HowToPlayPageProps) {
  return (
    <>
      <main className="content-page">
        <header className="content-page-hero">
          <h1>How to Play CapitalLoop</h1>
          <p>
            Learn to play in five minutes: pick a mode, roll the dice, complete glowing property
            sets, negotiate trades, and outlast your rivals. Play instantly as a guest &mdash; no
            install or sign-in required on phone, tablet, or desktop.
          </p>
        </header>

        <article className="content-article">
          <section>
            <h2>1. Getting started</h2>
            <ol>
              <li><strong>Enter immediately:</strong> Open CapitalLoop in any modern browser, pick a nickname, and start playing right away (or optionally log in to save stats &amp; XP).</li>
              <li><strong>Create a Private Room:</strong> Pick one of the 3 boards, customize rules (starting cash, turn timer, Team Mode, Bank Loans, taxes, auctions), and share your 5-character code or invite link.</li>
              <li><strong>Join a Friend&rsquo;s Room:</strong> Enter the 5-character invite code or open their invite link to jump straight into the lobby.</li>
              <li><strong>Play Online:</strong> Select your preferred board, game speed, and player count (2&ndash;4 players). If online seats are still open, smart AI opponents backfill smoothly so you never wait in an empty lobby. Review settings in the setup screen, ready up, and launch manually.</li>
              <li><strong>Add AI Bots (Private Rooms):</strong> Fill open seats with Easy, Medium, Hard, or Expert AI &mdash; bots use the exact same rules and fair server dice as humans.</li>
              <li><strong>Customize your token:</strong> Pick any emoji token and color ring in the lobby, synced live across every player&rsquo;s screen.</li>
              <li><strong>Ready up &amp; start:</strong> Everyone clicks Ready, the host clicks Start Game, and turn order is randomized.</li>
            </ol>
          </section>

          <section>
            <h2>2. Playing your turn</h2>
            <ol start={8}>
              <li><strong>Read the board:</strong> 40 tiles featuring 22 properties across 8 color sets, 4 transit hubs, 2 utilities, tax tiles, Surprise &amp; Treasury cards, Prison, and Vacation. Live floating <code>+$</code> / <code>-$</code> popups appear under player cards whenever cash changes.</li>
              <li><strong>Watch the turn timer:</strong> The active player&rsquo;s token pulses on the board while the server-synced timer counts down (default 3 minutes). Need more time? Tap <strong>Request Extra Time</strong> so other players can grant an extension.</li>
              <li><strong>Roll the dice:</strong> Dice are rolled server-side with cryptographic randomness. Doubles grant an extra roll; three doubles in a row send you to Prison.</li>
              <li><strong>Buy or auction:</strong> Landing on an unowned property lets you buy it at printed price &mdash; or decline to send it to an open auction (when enabled).</li>
              <li><strong>Complete glowing sets:</strong> Owning all streets of one color lights them up with a glowing effect, doubles unimproved rent, and unlocks house &amp; hotel construction.</li>
              <li><strong>Trade smartly:</strong> Tap Trade to offer cash, properties, or Get Out of Prison Free cards. Recipients can accept, decline, or counteroffer &mdash; and trading even works while you are in debt.</li>
            </ol>
          </section>

          <section>
            <h2>3. Building, loans &amp; surviving debt</h2>
            <ol start={14}>
              <li><strong>Build houses &amp; hotels:</strong> Once a full set is unmortgaged, build 1&ndash;4 houses or upgrade directly to a Hotel (unless Classic Even-Building is turned On).</li>
              <li><strong>Sell, mortgage, or return properties:</strong> Need quick cash? Sell buildings for 50% back, mortgage properties (repay later plus interest), or return an unimproved property to the Bank for a refund.</li>
              <li><strong>Use Bank Loans (when enabled):</strong> Open the <strong>Bank</strong> button to take a low-interest <strong>Standard Collateral Loan</strong> (up to $1,000, auto-EMI on Start pass) or a no-collateral <strong>Emergency Express Loan</strong> (due in 3 turns). Pay off within 2 turns for an Early Payoff Discount and build <strong>VIP Credit</strong> &mdash; or buy out a rival&rsquo;s defaulted collateral loan!</li>
              <li><strong>Play Team Mode (optional):</strong> When enabled, teammates pay $0 rent on each other&rsquo;s tiles, share color sets for building, coordinate in private Team Chat, and win together.</li>
              <li><strong>Fair table controls:</strong> In a Private Lobby, the host can kick players directly. During active games and Play Online matches, use <strong>Vote Kick</strong> (available with 3+ active players) to fairly vote out disruptive or offline players.</li>
              <li><strong>Win the match:</strong> Force your rivals into bankruptcy &mdash; the last solvent player (or team) wins immediately with final net-worth rankings.</li>
            </ol>
          </section>

          <section className="content-cta-row">
            <button type="button" className="btn btn-primary btn-lg" onClick={onNavigateHome}>
              Play now — free &amp; instant
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onOpenRules}>
              Read the complete rules
            </button>
          </section>
        </article>
      </main>
      <SiteFooter onOpenRules={onOpenRules} />
    </>
  );
}
