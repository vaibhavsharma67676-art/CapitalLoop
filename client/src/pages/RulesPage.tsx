import { SiteFooter } from '../components/SiteFooter';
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
  onNavigateHome,
  onOpenGuide,
}: RulesPageProps) {
  return (
    <>
      <main className="content-page">
        <header className="content-page-hero">
          <h1>CapitalLoop — Complete Game Rules</h1>
          <p>
            These rules match the live CapitalLoop server engine across all three boards. Room
            hosts can customize house rules before starting; default values are shown below.
          </p>
        </header>

        <article className="content-article">
          <section>
            <h2>Turn sequence &amp; timers</h2>
            <ol>
              <li>Turn order is randomized at match start and stays fixed; bankrupt players are skipped automatically.</li>
              <li>On your turn: roll the dice &rarr; resolve the tile you land on (buy, auction, rent, tax, card, Prison, or Vacation) &rarr; optionally build, trade, mortgage, return properties, or manage Bank Loans &rarr; end your turn.</li>
              <li>Rolling doubles grants an extra roll (when enabled). Rolling three doubles in a row sends you straight to Prison (when enabled).</li>
              <li>A server-synced turn timer runs on every turn (default <strong>180 seconds</strong>; configurable Off or 30&ndash;240s, shortened in Fast mode). Expired turns auto-resolve safely: auto-roll, auto-decline purchases, auto-pay flat tax, auto-acknowledge cards, auto-pay/settle debt, or auto-end the turn.</li>
              <li><strong>Auto-Remove Idle Players:</strong> Missing consecutive turns beyond the room limit (default <strong>2 missed turns</strong>; configurable Off or 1&ndash;3) automatically removes an idle player so matches never stall.</li>
            </ol>
          </section>

          <section>
            <h2>Extra-time requests &amp; grants</h2>
            <ul>
              <li>When the turn timer is active, the current player can tap <strong>Request Extra Time</strong> if they need more time for a trade or tough decision.</li>
              <li>Once requested, any non-active player may grant extra time (once per player per turn, up to the per-turn extension cap).</li>
              <li>The active player cannot grant extra time to themselves, and extensions are disabled during auctions.</li>
            </ul>
          </section>

          <section>
            <h2>Dice &amp; movement</h2>
            <ul>
              <li>Two six-sided dice are rolled exclusively on the server using cryptographic randomness (<code>crypto.randomInt</code>) &mdash; clients and bots can never predict or alter rolls.</li>
              <li>Tokens advance clockwise around the 40-tile board; passing Start pays the Pass-Start bonus (default <strong>$200</strong>; optional 2x bonus on exact Start landing).</li>
              <li>Surprise &amp; Treasury cards can move you directly to specific cities, the nearest airport or utility, relative steps, or Prison.</li>
            </ul>
          </section>

          <section>
            <h2>Property, full sets &amp; rent</h2>
            <ul>
              <li>40 tiles total: 22 streets in 8 color sets, 4 transit hubs/airports, 2 utilities, 2 tax tiles, Surprise &amp; Treasury cards, Start, Prison, Vacation, and Go to Prison.</li>
              <li>Unowned property: buy at the printed price, or decline to trigger a live auction (when enabled; minimum bid $1, late bids extend the clock).</li>
              <li>Completing a full color set illuminates those tiles with a glowing set highlight and doubles base street rent on unimproved properties (when enabled).</li>
              <li>Transit rent scales by hubs owned ($25 / $50 / $100 / $200). Utilities charge 4&times; dice roll with one utility or 10&times; with both.</li>
              <li>Mortgaged properties collect no rent, and all properties in a set must be unmortgaged before building.</li>
            </ul>
          </section>

          <section>
            <h2>Building rules</h2>
            <ul>
              <li>Build on completed color sets (or shared team sets in Team Mode); houses cost the street&rsquo;s house price and hotels cost the hotel price.</li>
              <li><strong>Even-Building Rule (default Off):</strong> When Off, you may build freely and even construct a Hotel directly. When On, houses must be built and sold evenly across the set.</li>
              <li><strong>Limited Bank Supply (default Off):</strong> When enabled, enforces the classic 32 houses and 12 hotels bank cap.</li>
              <li>Selling buildings refunds 50% of the build cost and can be repeated in the same visit, including during Debt Resolution.</li>
            </ul>
          </section>

          <section>
            <h2>Trading rules</h2>
            <ul>
              <li>Propose trades containing cash, unimproved properties, and Get Out of Prison Free cards. Recipients can accept, reject, or counteroffer.</li>
              <li>Streets in a color group with active buildings cannot be traded until those buildings are sold.</li>
              <li>Properties pledged as Bank Loan collateral are locked from trading until the loan is repaid.</li>
              <li>Trades remain open during Debt Resolution so a debtor can negotiate cash or swaps before settling debt.</li>
            </ul>
          </section>

          <section>
            <h2>Mortgages, property returns &amp; debt</h2>
            <ul>
              <li>Mortgaging pays a property&rsquo;s mortgage value immediately; unmortgaging costs the mortgage value plus room interest (default <strong>10%</strong>, configurable 0&ndash;20%).</li>
              <li>You may also return an unimproved, non-collateral property back to the Bank for a refund (full price if unmortgaged, or the remaining 50% if mortgaged).</li>
              <li>Owing more than your current cash triggers <strong>Debt Resolution</strong>: sell buildings, mortgage or return properties, negotiate a trade, take a Bank Loan (if enabled), pay the debt, or declare bankruptcy.</li>
            </ul>
          </section>

          <section>
            <h2>Bank Loans &amp; Credit System (optional setting)</h2>
            <p>
              Off by default in Room Settings; hosts can toggle it On before a match starts. Each
              player may hold <strong>1 active loan at a time</strong> and take up to{' '}
              <strong>3 loans per match</strong>.
            </p>
            <ul>
              <li><strong>Standard Collateral Loan:</strong> Pledge one unmortgaged, unimproved property as collateral to borrow <strong>$100&ndash;$1,000</strong> ($600 cap if Risky). Lower flat interest (10% VIP / 15% Standard / 25% Risky) with automatic EMI deducted each time you pass Start. Collateral cannot be mortgaged, built on, returned, or traded while pledged.</li>
              <li><strong>Emergency Express Loan:</strong> No collateral required &mdash; borrow <strong>$100&ndash;$600</strong> ($700 VIP / $400 Risky) at higher flat interest (25% VIP / 35% Standard / 45% Risky) with a strict <strong>3-turn</strong> repayment deadline. Usable even during Debt Resolution.</li>
              <li><strong>Credit Rating (VIP / Standard / Risky):</strong> Repaying a loan on time upgrades your credit rating toward <strong>VIP</strong> for cheaper rates and higher limits; defaulting drops you to <strong>Risky</strong>.</li>
              <li><strong>Early Payoff Discount:</strong> Paying off a loan in full within <strong>2 of your turns</strong> applies a reduced flat interest rate.</li>
              <li><strong>Default, Hostile Buyout &amp; Foreclosure Auction:</strong> Missing a Start-pass EMI puts a Standard loan into Default for a 1-turn grace period. Any rival player may pay the remaining balance to execute a <strong>Hostile Debt Buyout</strong> and seize the collateral property immediately. If still unpaid after the grace turn, the Bank seizes the collateral and launches a <strong>Live Foreclosure Auction</strong>.</li>
              <li><strong>Loan Event Cards:</strong> Drawing <em>Central Bank Rate Cut</em> slashes 30% off an active loan (or awards $75 if debt-free). <em>Sudden Bank Audit</em> charges a $100 audit fee to active borrowers (or pays a $50 Good Credit bonus if debt-free).</li>
            </ul>
          </section>

          <section>
            <h2>Team Mode (optional setting)</h2>
            <ul>
              <li>Hosts can switch Game Mode from Individual to <strong>Team Mode</strong> (up to 4 balanced teams).</li>
              <li>Teammates pay <strong>$0 rent</strong> on each other&rsquo;s properties, combine color sets to unlock building, and get a private <strong>Team Chat</strong> channel.</li>
              <li>In Team Mode, players with an active Bank Loan cannot gift cash to teammates via trade.</li>
              <li>The entire team wins together as soon as all remaining solvent players belong to the same team.</li>
            </ul>
          </section>

          <section>
            <h2>Taxes, Vacation &amp; Prison</h2>
            <ul>
              <li>Income Tax: pay a flat $200, 10% of net worth, or choose between them (default: player&rsquo;s choice). Luxury Tax is a flat $100.</li>
              <li>Vacation pays the configured base reward (default <strong>$200</strong>). When Vacation Cash Pot is enabled, taxes and fines accumulate into the pot for the next player who lands on Vacation.</li>
              <li>Prison: pay $50 bail, use a Get Out of Prison Free card, or roll doubles. After 3 failed rolls, mandatory $50 bail applies.</li>
            </ul>
          </section>

          <section>
            <h2>Bankruptcy, Vote-to-Kick &amp; winning</h2>
            <ul>
              <li><strong>Bankruptcy:</strong> Eliminated players return all properties unmortgaged to the Bank by default (or transfer assets to the creditor if the host selects Creditor mode).</li>
              <li><strong>Lobby Kick vs. Vote-to-Kick:</strong> In a Private Room lobby, the host can remove players directly. Once a match is active (or in Play Online), direct kick is disabled &mdash; any active player can start a <strong>Vote-to-Kick</strong> when 3 or more players remain (20-second ballot, majority Yes required, anti-spam cooldowns enforced).</li>
              <li><strong>Winning:</strong> The match ends immediately when one solvent player (or one team in Team Mode) remains, with full net-worth rankings.</li>
            </ul>
          </section>

          <section>
            <h2>Multiplayer fairness</h2>
            <ul>
              <li>The server is the single source of truth: every roll, timer, loan, trade, and kick vote is validated server-side with rate limits and session tokens.</li>
              <li>Reconnecting restores your exact seat seamlessly; hidden card deck order is never sent to clients or AI bots.</li>
              <li>For optional player accounts, wins, XP, and leaderboard updates are recorded exclusively by the server on match end.</li>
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
