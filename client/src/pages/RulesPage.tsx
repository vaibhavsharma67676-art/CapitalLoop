import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import type { ThemeMode } from '../types/theme';

interface RulesPageProps {
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  onOpenGuide: () => void;
  headerUser: { username: string; avatarUrl: string | null; level: number } | null;
  onOpenProfile: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

/** Public, crawlable complete rulebook (engine-accurate, unique H1). */
export function RulesPage({
  themeMode,
  onToggleTheme,
  onNavigateHome,
  onOpenGuide,
  headerUser,
  onOpenProfile,
  onOpenLogin,
  onLogout,
}: RulesPageProps) {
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
          <h1>CapitalLoop — Complete Game Rules</h1>
          <p>
            These rules describe the actual CapitalLoop engine. Hosts can customize most values
            in the lobby; defaults are shown below.
          </p>
        </header>

        <article className="content-article">
          <section>
            <h2>Turn sequence</h2>
            <ol>
              <li>Turn order is fixed after a randomized start; bankrupt players are skipped.</li>
              <li>On your turn: roll the dice → resolve the tile you land on (buy, auction, rent, tax, card, prison, vacation) → optionally build, trade, mortgage → end your turn.</li>
              <li>Rolling doubles grants an extra roll/turn (when enabled). Rolling three doubles in one turn sends you straight to Prison (when enabled).</li>
              <li>A turn timer runs on the server (default <strong>180 seconds</strong>; configurable 0 = off, 30–240s). Expired turns are auto-resolved safely: auto-roll, auto-decline purchases, auto-pay flat tax, auto-acknowledge cards, auto-pay/settle debt, or auto-end the turn.</li>
            </ol>
          </section>

          <section>
            <h2>Extra-time grants</h2>
            <ul>
              <li>Any non-active player may grant the active player <strong>+15 seconds</strong>.</li>
              <li>Each player may grant <strong>once per turn</strong>; total extensions are capped at <strong>+90 seconds per turn</strong>.</li>
              <li>The active player cannot extend their own timer; grants are logged and synchronized to every screen.</li>
            </ul>
          </section>

          <section>
            <h2>Dice &amp; movement</h2>
            <ul>
              <li>Two six-sided dice, rolled server-side with a cryptographic RNG — clients never decide rolls.</li>
              <li>Tokens move clockwise; passing Start pays the pass-Start bonus (default $200).</li>
              <li>Cards can move you to specific tiles, the nearest transit/utility, relative steps, or Prison.</li>
            </ul>
          </section>

          <section>
            <h2>Property &amp; rent</h2>
            <ul>
              <li>22 streets in 8 color sets, 4 transit hubs, 2 utilities.</li>
              <li>Unowned property: buy at the printed price, or decline → auction (when auctions are enabled; 18s base, minimum bid $1, late bids extend the clock).</li>
              <li>Completing a color set doubles street base rent (when enabled).</li>
              <li>Transit rent schedule: $25 / $50 / $100 / $200 for 1–4 hubs owned. Utilities: dice ×4 with one, ×10 with both.</li>
              <li>Mortgaged properties collect no rent, and a set must be unmortgaged before you can build on it.</li>
            </ul>
          </section>

          <section>
            <h2>Building rules</h2>
            <ul>
              <li>Build only on complete sets; houses cost the per-street house price, hotels the hotel price.</li>
              <li>Even-building mode (optional, off by default): buildings must be distributed as evenly as possible across the set — this also governs selling order.</li>
              <li>Direct Hotel upgrade from fewer than 4 houses is allowed when even-building is off.</li>
              <li>Limited bank supply (default on): 32 houses and 12 hotels total. Selling a Hotel returns 4 houses to the street and requires enough house supply.</li>
              <li>Selling refunds half the build cost and may be done repeatedly in the same visit, including during Debt Resolution.</li>
            </ul>
          </section>

          <section>
            <h2>Trading rules</h2>
            <ul>
              <li>Trades can include cash, any owned property and Get Out of Prison cards (up to 3 pending outgoing offers per player).</li>
              <li>Streets with buildings in their color group cannot be traded until the buildings are sold.</li>
              <li>The recipient may accept, reject or counter; a counter creates a fresh offer.</li>
              <li>Debt never blocks accepting a valid trade — a debtor may accept and then settle their debt normally.</li>
            </ul>
          </section>

          <section>
            <h2>Mortgages &amp; debt</h2>
            <ul>
              <li>Mortgaging a property pays its mortgage value immediately; it stops earning rent and cannot be built on.</li>
              <li>Unmortgaging costs the mortgage value plus the configured interest (default 10%).</li>
              <li>Owing more than your cash (rent, tax, card fines) triggers Debt Resolution: sell buildings, mortgage properties, trade, pay the debt — or declare bankruptcy.</li>
            </ul>
          </section>

          <section>
            <h2>Taxes, Vacation pot &amp; Prison</h2>
            <ul>
              <li>Income Tax: pay a flat $200, 10% of your cash, or choose between them (default: your choice). Luxury Tax is a flat $100.</li>
              <li>Vacation awards the configured reward (default $200). When the pot is enabled, all taxes and fines collected by the Bank accumulate and are won by the next player landing on Vacation.</li>
              <li>Prison: pay $50 bail, use a Prison card, or roll doubles. After 3 unsuccessful turns you pay bail automatically.</li>
            </ul>
          </section>

          <section>
            <h2>Bankruptcy &amp; winning</h2>
            <ul>
              <li>Declaring bankruptcy (or failing Debt Resolution) eliminates you: assets go to the creditor, or back to the Bank per the room setting.</li>
              <li>The game ends when one solvent player remains; rankings list everyone by net worth.</li>
            </ul>
          </section>

          <section>
            <h2>Multiplayer fairness</h2>
            <ul>
              <li>The server is the single source of truth: every action is validated server-side with rate limits, session tokens and phase checks.</li>
              <li>Reconnecting restores your exact seat via a secure session token; hidden card deck order is never sent to clients or bots.</li>
              <li>For accounts: every win, XP point and leaderboard update is written by the game server itself — clients can never report their own results.</li>
            </ul>
          </section>

          <section className="content-cta-row">
            <button type="button" className="btn btn-primary btn-lg" onClick={onNavigateHome}>
              Play now — free &amp; instant
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onOpenGuide}>
              New here? Read How to Play
            </button>
          </section>
        </article>
      </main>
      <SiteFooter onOpenRules={() => undefined} />
    </>
  );
}
