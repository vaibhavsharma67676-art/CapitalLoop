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
        questions about how CapitalLoop works — from creating a private room with friends to
        playing online as a guest, choosing a board, and understanding our fair-play guarantees.
        If you cannot find what you are looking for, please visit our{' '}
        <a href="/contact">Contact Us</a> page.
      </p>

      <h2 id="getting-started">Getting Started</h2>

      <details className="faq-item" open>
        <summary>Do I need a Google account or any sign-in to play CapitalLoop?</summary>
        <div className="faq-answer">
          <p>
            No. CapitalLoop never requires a Google account or any third-party login. You can start
            playing instantly as a <strong>Guest Player</strong> by simply entering a nickname on
            the home screen. If a Google Sign-In option is offered in the future, it will always be
            optional and never block access to the Play Online or any other game mode. See our{' '}
            <a href="/privacy">Privacy Policy</a> for details on the minimal data we process.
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
            can lock the room, kick disruptive players, add AI bots to fill empty seats, tune the
            house rules, and start the match when everyone is ready.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>What does "Play Online" do?</summary>
        <div className="faq-answer">
          <p>
            <strong>Play Online</strong> (formerly called "Quick Match") matches you with other
            online players across any of the three boards. Pick a board, choose player count
            (2-4) and speed (Normal or Fast), and the server pairs you with matching opponents.
            Once matched, a 45-second pre-game settings popup lets everyone confirm or customize
            the rules before the match starts. Play Online is open to guests — no sign-in
            required.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Can I play against AI bots instead of real people?</summary>
        <div className="faq-answer">
          <p>
            Yes. Choose the <strong>vs Bots</strong> tab on the home screen, select how many AI
            opponents (1-5) and their difficulty (<em>Easy</em>, <em>Medium</em>, <em>Hard</em>,{' '}
            <em>Expert</em>), then create the match. Bots follow the exact same rules and fair
            cryptographic dice as human players. You can also add bots to fill empty seats in a
            private room from the lobby.
          </p>
        </div>
      </details>

      <h2 id="boards-and-modes">Boards &amp; Game Modes</h2>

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
        <summary id="how-to-play">How do I learn the complete rules of the game?</summary>
        <div className="faq-answer">
          <p>
            Use the in-app Rules &amp; Info button in the top-right header to open the full rulebook
            (turn sequence, dice &amp; movement, property &amp; rent, building rules, trades,
            mortgages, taxes, jail, bankruptcy, and winning conditions). You can also see a
            step-by-step "How to Play" guide inside that same modal.
          </p>
        </div>
      </details>

      <h2 id="fairness">Fairness &amp; Multiplayer</h2>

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
        <summary>Do property purchases and ownership sync across all players?</summary>
        <div className="faq-answer">
          <p>
            Yes. When a player purchases a property, the server broadcasts the new ownership to
            every connected player. The colored ownership band on the tile updates instantly on
            all screens, in the buyer&apos;s player color. Trades, mortgages, houses, hotels,
            token positions, and turn timers are all synchronized the same way.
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
            properties, and turn position. Hidden card deck order is never sent to clients or
            bots, so reconnection never leaks information.
          </p>
        </div>
      </details>

      <h2 id="accessibility">Accessibility &amp; Devices</h2>

      <details className="faq-item">
        <summary>Does CapitalLoop work on mobile phones and tablets?</summary>
        <div className="faq-answer">
          <p>
            Yes. CapitalLoop is mobile-portrait-first: the board, controls, lobby, and chat are
            all designed for touch on phones and tablets, and scale up cleanly to desktop and 4K
            displays. There is a dedicated mobile bottom navigation bar (Board / Players / Chat /
            Log), a zoom toggle to enlarge the board for closer reading, and safe-area-inset
            support for notched devices.
          </p>
        </div>
      </details>

      <details className="faq-item">
        <summary>Can I switch between dark and light themes?</summary>
        <div className="faq-answer">
          <p>
            Yes. Use the theme toggle (sun/moon icon) in the top-right header to switch instantly
            between the premium purple-blue luxury dark theme and the matching light theme. The
            theme customizer (also accessible from the header on the home screen) lets you fine-tune
            accent colors and individual property set colors; your choice is saved automatically.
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
            owner&apos;s nickname as well. We continue to improve accessibility with every release.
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
