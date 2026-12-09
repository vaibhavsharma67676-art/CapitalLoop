import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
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
  themeMode,
  onToggleTheme,
  onNavigateHome,
  onOpenRules,
  headerUser,
  onOpenProfile,
  onOpenLogin,
  onLogout,
}: HowToPlayPageProps) {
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
      <main className="content-page">
        <header className="content-page-hero">
          <h1>How to Play CapitalLoop</h1>
          <p>
            Learn to play in five minutes: create a room, roll the dice, buy the board and
            bankrupt your rivals. Works as a guest — no install, no account, on any phone,
            tablet or desktop.
          </p>
        </header>

        <article className="content-article">
          <section>
            <h2>1. Getting started</h2>
            <ol>
              <li><strong>Open the game</strong> in any modern browser — no install or account needed. Pick a nickname and you are in.</li>
              <li><strong>Create a Private Room</strong> to play with friends: choose one of the 3 boards, tune the house rules (starting cash, timer, taxes, auctions) and share the 5-character room code or invite link.</li>
              <li><strong>Join a Room</strong> by typing the 5-character code a friend shares with you.</li>
              <li><strong>Play Online</strong> to get matched with other players on your chosen board, then confirm the pre-game settings within 45 seconds.</li>
              <li><strong>Add AI bots</strong> (Easy / Medium / Hard / Expert) to fill empty seats — bots follow exactly the same rules and fair dice as humans.</li>
              <li><strong>Pick your token &amp; color</strong> in the lobby: any emoji you like on your chosen color ring, synced to every player.</li>
              <li><strong>Ready up.</strong> Every player taps Ready, the host starts the match, and the turn order is randomized.</li>
            </ol>
          </section>

          <section>
            <h2>2. Playing your turn</h2>
            <ol start={8}>
              <li><strong>Read the board:</strong> 40 tiles — 22 properties in 8 color sets, 4 transit hubs, 2 utilities, tax tiles, card decks, Prison and Vacation.</li>
              <li><strong>Your turn:</strong> the active player&rsquo;s token is highlighted and a server-synced timer counts down (default 3 minutes, everyone sees the same countdown).</li>
              <li><strong>Roll the dice:</strong> rolls are generated server-side with cryptographic randomness — no client can influence them. Doubles grant another roll; three doubles in a row send you to Prison.</li>
              <li><strong>Move:</strong> your token advances clockwise by the dice total. Passing Start pays the pass-Start bonus (exact landing can pay double if the room enables it).</li>
              <li><strong>Buy or decline:</strong> landing on an unowned property lets you buy it at the printed price — or decline, which starts an auction when auctions are enabled.</li>
              <li><strong>Pay rent:</strong> landing on a rival&rsquo;s property pays rent to its owner. Completing a color set doubles street rent (when enabled).</li>
              <li><strong>Trade:</strong> open Trade, pick a player, offer cash, properties and Prison cards. They can accept, reject or counter — trades even work while you are in debt.</li>
            </ol>
          </section>

          <section>
            <h2>3. Building, mortgaging &amp; winning</h2>
            <ol start={15}>
              <li><strong>Build houses</strong> once you own a full color set: 1 → 4 houses per street (direct Hotel upgrade is available when even-building is off).</li>
              <li><strong>Upgrade to hotels:</strong> a 4-house street becomes a Hotel for the top rent tier. Bank supply is limited: 32 houses, 12 hotels.</li>
              <li><strong>Sell buildings</strong> anytime — you receive half the build cost, and can keep selling in the same visit, even during Debt Resolution.</li>
              <li><strong>Mortgage</strong> a property for quick cash (it stops earning rent); unmortgage later by repaying plus the configured interest.</li>
              <li><strong>Handle debt:</strong> if you cannot pay, Debt Resolution begins — sell buildings, mortgage, trade… or declare bankruptcy.</li>
              <li><strong>Extra time:</strong> other players may each grant you +15s once per turn (max +90s); expired turns are auto-played safely.</li>
              <li><strong>Win:</strong> be the last solvent player standing — the game ends instantly with final rankings.</li>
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
