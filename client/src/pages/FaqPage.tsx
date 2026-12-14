import { LegalLayout } from './LegalLayout';

interface FaqPageProps {
  onOpenRules?: () => void;
}

export function FaqPage({ onOpenRules }: FaqPageProps) {
  return (
    <LegalLayout
      title="Frequently Asked Questions"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <p>
        Welcome to the CapitalLoop FAQ. Below you will find clear answers to the most common
        questions about how CapitalLoop works &mdash; from creating a private room with friends to
        playing online as a guest, using Bank Loans and Team Mode, Vote-to-Kick, and understanding
        our fair-play guarantees. If you cannot find what you are looking for, please visit our{' '}
        <a href="/contact">Contact Us</a> page.
      </p>

      <h2 id="getting-started">Getting Started</h2>

      <details className="faq-item" open>
        <summary>Do I need an account or Google sign-in to play CapitalLoop?</summary>
        <div className="faq-answer">
          <p>
            No. CapitalLoop never requires a Google account or any mandatory sign-in. You can start
            playing instantly as a <strong>Guest Player</strong> in every mode (including Play
            Online and Private Rooms) by entering a nickname on the home screen. If you want to
            save lifetime wins, XP, and leaderboard progress, you can optionally create a free
            account at any time. See our <a href="/privacy">Privacy Policy</a> for details.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>How do I start playing with my friends in a private room?</summary>
        <div className="faq-answer">
          <p>
            On the home screen, choose the <strong>Friends</strong> tab, enter your nickname, and
            click <em>Create Private Room</em>. CapitalLoop generates a unique 5-character room
            code and a shareable invite link (e.g. <code>/join/AB12C</code>). Share either with
            your friends; they enter the code or open the link to land in the lobby. As host you
            can lock the room, remove players in the lobby, add AI bots to fill empty seats, enable
            optional modes like Team Mode or Bank Loans, tune house rules, and start the match when
            everyone is ready.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>What does &ldquo;Play Online&rdquo; do?</summary>
        <div className="faq-answer">
          <p>
            <strong>Play Online</strong> matches you with players across any of the three boards.
            Pick a board, choose player count (2&ndash;4) and game speed (Normal or Fast), and the
            server pairs you into a match. If online seats are still open, smart AI opponents
            backfill smoothly so you never get stuck in an empty queue. Once matched, you can
            review the match settings, click Ready, and start the game manually. Play Online is
            open to guest players with zero sign-in required.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Can I play against AI bots instead of real people?</summary>
        <div className="faq-answer">
          <p>
            Yes. Choose the <strong>vs Bots</strong> tab on the home screen, select how many AI
            opponents (1&ndash;5) and their difficulty (<em>Easy</em>, <em>Medium</em>,{' '}
            <em>Hard</em>, <em>Expert</em>), then create the match. Bots follow the exact same
            rules, fair cryptographic dice, trading rules, and Bank Loan mechanics as human
            players. You can also mix AI bots and friends freely inside a private room lobby.
          </p>
        </div>
      </details>

      <h2 id="boards-and-modes">Boards, Modes &amp; Features</h2>

      <details className="faq-item">
        <summary>What are the three playable boards?</summary>
        <div className="faq-answer">
          <ol>
            <li>
              <strong>Global World Edition</strong> &mdash; 22 iconic cities across 8 countries
              (Brazil to USA), 4 international airports, and 2 global utilities.
            </li>
            <li>
              <strong>Corporate Empire Edition</strong> &mdash; 22 global industries across
              Retail, Manufacturing, Telecom, Media, Automobiles, Energy, Banking, and Big Tech.
            </li>
            <li>
              <strong>Wealth &amp; Luxury Empire</strong> &mdash; 22 prestige assets across Estate
              Vineyards, Luxury Shopping, Alpine Retreats, Stadiums, Grand Hotels, Cruises,
              Resorts, and Private Islands.
            </li>
          </ol>
          <p>All three boards run on the same authoritative game engine, so the rules are identical.</p>
        </div>
      </details>

      <details className="faq-item">
        <summary>How does the Bank Loan &amp; Credit System work?</summary>
        <div className="faq-answer">
          <p>
            Bank Loans are an optional room setting (<strong>Off by default</strong>) that hosts
            can enable before starting. Each player may hold <strong>1 active loan</strong> at a
            time and borrow up to <strong>3 times per match</strong>:
          </p>
          <ul>
            <li>
              <strong>Standard Collateral Loan:</strong> Pledge an unmortgaged, unimproved property
              to borrow <strong>$100&ndash;$1,000</strong> ($600 cap if Risky) with automatic EMI
              collected whenever you pass Start.
            </li>
            <li>
              <strong>Emergency Express Loan:</strong> No collateral required &mdash; borrow{' '}
              <strong>$100&ndash;$600</strong> ($700 VIP / $400 Risky) at higher interest with a
              strict 3-turn deadline (even usable during Debt Resolution).
            </li>
            <li>
              <strong>Credit Rating, Discounts &amp; Foreclosure:</strong> On-time repayments
              upgrade you toward <strong>VIP Credit</strong>, paying in full within 2 turns earns
              an Early Payoff Discount, and missing a Standard EMI opens your collateral to a
              rival&rsquo;s <strong>Hostile Debt Buyout</strong> or a Bank{' '}
              <strong>Live Foreclosure Auction</strong>.
            </li>
          </ul>
        </div>
      </details>

      <details className="faq-item">
        <summary>How does Team Mode work?</summary>
        <div className="faq-answer">
          <p>
            When the host switches Game Mode to <strong>Team Mode</strong>, players are grouped
            into up to 4 teams. Teammates pay <strong>$0 rent</strong> on each other&rsquo;s
            properties, combine color sets to build houses and hotels, communicate in private{' '}
            <strong>Team Chat</strong>, and win the match together as soon as all remaining
            solvent players belong to one team.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary id="how-to-play">How do I learn the complete rules of the game?</summary>
        <div className="faq-answer">
          <p>
            Read our full <a href="/rules">Complete Game Rules</a> or step-by-step{' '}
            <a href="/how-to-play">How to Play</a> guide anytime. During a match, you can also tap
            the Info button in the header to open the in-app Rules &amp; Guide modal without
            leaving your game.
          </p>
        </div>
      </details>

      <h2 id="fairness">Fairness, Voting &amp; Multiplayer</h2>

      <details className="faq-item">
        <summary>How are the dice rolled? Can anyone cheat?</summary>
        <div className="faq-answer">
          <p>
            Every dice roll is generated server-side using Node.js{' '}
            <code>crypto.randomInt</code> &mdash; a cryptographically secure random number
            generator. Clients never decide rolls, so nobody can influence or predict them. The
            server is the single source of truth for every action, validated with rate limits,
            session tokens, and phase checks.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>How does kicking players work? Can the host kick anyone mid-game?</summary>
        <div className="faq-answer">
          <p>
            Direct host kick is available <strong>only inside a Private Room lobby</strong> before
            the game starts. Once a match is active (or in Play Online), direct kick is disabled so
            nobody can abuse host power. Instead, any active player can start a democratic{' '}
            <strong>Vote-to-Kick</strong> when 3 or more active players remain (20-second ballot,
            majority Yes required, with anti-spam cooldowns).
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Do property sets, ownership, and cash changes sync across all players?</summary>
        <div className="faq-answer">
          <p>
            Yes. When a player buys, trades, or builds, the server broadcasts the update instantly
            to every connected screen. Completed color sets illuminate with a glowing effect,
            ownership bands update in the buyer&rsquo;s color, and smooth floating{' '}
            <code>+$</code> / <code>-$</code> popups appear below player boxes so you can follow
            every transaction without checking the log.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>What happens if my connection drops mid-game?</summary>
        <div className="faq-answer">
          <p>
            CapitalLoop stores a per-room session token (SHA-256 hashed) in your browser. If you
            disconnect &mdash; network drop, page refresh, accidental close &mdash; the home
            screen offers a <em>Reconnect to Room</em> button that restores your exact seat, cash,
            properties, loan status, and turn position. Hidden card deck order is never sent to
            clients or bots, so reconnection never leaks information.
          </p>
        </div>
      </details>

      <h2 id="accessibility">Accessibility &amp; Devices</h2>

      <details className="faq-item">
        <summary>Does CapitalLoop work on mobile phones and tablets?</summary>
        <div className="faq-answer">
          <p>
            Yes. CapitalLoop is mobile-portrait-first: the board, controls, lobby, and chat are
            all designed for touch on phones and tablets, and scale cleanly to desktop and 4K
            displays. There is a live player cash strip above the board, a dedicated bottom
            navigation bar (Board / Players / Chat / Log), a zoom toggle for closer reading, and
            safe-area support for notched devices.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Can I switch between dark and light themes?</summary>
        <div className="faq-answer">
          <p>
            Yes. Use the theme toggle (sun/moon icon) in the top-right header to switch instantly
            between the dark theme and the matching light theme. The theme customizer also lets
            you fine-tune accent colors and property set colors; your choice is saved automatically.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Is the game accessible to keyboard and screen-reader users?</summary>
        <div className="faq-answer">
          <p>
            CapitalLoop uses semantic HTML, ARIA labels on all icon buttons, accessible names for
            theme and sound controls, and keyboard-focusable tiles and modals. Property ownership
            is never communicated by color alone &mdash; tile tooltips and the deed modal show the
            owner&apos;s nickname as well.
          </p>
        </div>
      </details>

      <h2 id="still-stuck">Still Stuck?</h2>
      <p>
        If your question is not answered here, please reach out through our{' '}
        <a href="/contact">Contact Us</a> page, or review the formal{' '}
        <a href="/terms">Terms &amp; Conditions</a> and <a href="/privacy">Privacy Policy</a>.
      </p>
    </LegalLayout>
  );
}
