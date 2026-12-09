import { useState } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { ModalShell } from './ModalShell';

export type InfoModalTab = 'about' | 'guide' | 'rules' | 'privacy' | 'terms';

interface AboutLegalModalProps {
  initialTab?: InfoModalTab;
  onClose: () => void;
}

export function AboutLegalModal({ initialTab = 'about', onClose }: AboutLegalModalProps) {
  const [tab, setTab] = useState<InfoModalTab>(initialTab);

  return (
    <ModalShell
      title="CAPITALLOOP"
      subtitle="Version 3.0 • © 2026 Vaibhav Kumar Sharma. All rights reserved."
      wide
      onClose={onClose}
    >
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
        <CapitalLoopLogo variant="full" size={38} subtitle="Global Strategy Board Game" />
      </div>

      <div className="info-tab-bar" role="tablist" aria-label="Information sections">
        {(
          [
            ['about', 'About'],
            ['guide', 'How to Play'],
            ['rules', 'Game Rules'],
            ['privacy', 'Privacy'],
            ['terms', 'Terms'],
          ] as Array<[InfoModalTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`btn btn-xs ${tab === key ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="info-tab-body">
        {tab === 'about' && (
          <>
            <section className="info-section">
              <h3>About CAPITALLOOP</h3>
              <p>
                CAPITALLOOP is a fast, server-authoritative multiplayer strategy board game
                optimized for mobile portrait phones, tablets, and desktop browsers.
              </p>
            </section>

            <section className="info-section">
              <h3>Core Features</h3>
              <ul>
                <li>
                  <strong>Three Playable Boards:</strong> Global World Edition, Corporate Empire
                  Edition, and Wealth &amp; Luxury Empire — all powered by the same authoritative
                  game engine.
                </li>
                <li>
                  <strong>Three Game Modes:</strong> Play Private Rooms with Friends, Play Online
                  with pre-game settings confirmation, or challenge fair AI Bots.
                </li>
                <li>
                  <strong>Fair Cryptographic Dice:</strong> Every roll is generated server-side
                  using Node.js <code>crypto.randomInt</code> with zero bias.
                </li>
                <li>
                  <strong>Full Strategy Economy:</strong> Live auctions, detailed player-to-player
                  trades, mid-purchase mortgages, Vacation cash rewards, progressive 1–4 houses
                  &amp; hotels, and seamless reconnection.
                </li>
              </ul>
            </section>

            <section className="info-section">
              <h3>Creator &amp; Credits</h3>
              <p>
                Created and maintained by <strong>Vaibhav Kumar Sharma</strong>.
              </p>
              <p className="info-muted">
                © 2026 Vaibhav Kumar Sharma. All rights reserved. Open-source libraries (React,
                Vite, TypeScript, Express, Socket.IO, Zod, Helmet) remain the property of their
                respective authors.
              </p>
            </section>
          </>
        )}

        {tab === 'guide' && (
          <>
            <section className="info-section">
              <h3>How to Play — Step by Step</h3>
              <ol>
                <li><strong>Enter the game:</strong> Open CAPITALLOOP in any modern browser — no install or account needed. Pick a nickname and you are in.</li>
                <li><strong>Create a Private Room:</strong> Choose one of the 3 boards, tune the house rules (starting cash, timer, taxes, auctions) and share the 5-character room code or invite link with friends.</li>
                <li><strong>Join a Room:</strong> Tap &ldquo;Join Room&rdquo;, type the 5-character code (read aloud by a friend), and you land in the lobby.</li>
                <li><strong>Play Online:</strong> Get matched with online players on your chosen board, then confirm the pre-game settings within 45 seconds.</li>
                <li><strong>Add bots:</strong> Fill empty seats with Easy / Medium / Hard / Expert AI that follows the exact same rules and fair dice as humans.</li>
                <li><strong>Ready up:</strong> Every player taps Ready; the host starts the match. Turn order is randomized.</li>
                <li><strong>Read the board:</strong> 40 tiles — 22 properties in 8 color sets, 4 transit hubs, 2 utilities, tax tiles, card decks, Jail and Vacation.</li>
                <li><strong>Your turn:</strong> The active player&rsquo;s token is highlighted and a turn timer counts down (default 3 minutes). Everyone sees the same countdown.</li>
                <li><strong>Roll the dice:</strong> Tap Roll. Dice are generated server-side with cryptographic randomness — no client can influence them. Rolling doubles grants another roll (three doubles in a row sends you to Prison).</li>
                <li><strong>Move:</strong> Your token advances clockwise by the dice total. Passing Start pays the pass-Start bonus (exact landing can pay double if the room enables it).</li>
                <li><strong>Buy properties:</strong> Landing on an unowned property lets you buy it at printed price — or decline (which starts an auction when auctions are enabled).</li>
                <li><strong>Pay rent:</strong> Landing on a rival property pays rent to its owner. Completing a color set doubles street rent (when enabled).</li>
                <li><strong>Trade:</strong> Open Trade, pick a player, offer cash, properties and Prison cards. The other side can accept, reject or counter. Trades also work while you are in debt.</li>
                <li><strong>Manage money:</strong> Keep cash for rent, taxes and building. Your balance is always visible in the HUD and player panel.</li>
                <li><strong>Build houses:</strong> Own a full color set, then build 1 → 4 houses per street (direct Hotel upgrade is available in non-even-building mode).</li>
                <li><strong>Build hotels:</strong> Upgrade a 4-house street to a Hotel for the top rent tier. Bank supply is limited: 32 houses, 12 hotels.</li>
                <li><strong>Sell buildings:</strong> Sell houses one at a time or downgrade a Hotel back to 4 houses — you receive half the build cost, and you can keep selling in the same visit.</li>
                <li><strong>Mortgage:</strong> Mortgage a property for quick cash (it stops earning rent). Unmortgage later by repaying plus the configured interest (0–20%).</li>
                <li><strong>Handle debt:</strong> If you cannot pay rent or tax, you enter Debt Resolution: sell buildings, mortgage, or trade to raise cash — then pay the debt or declare bankruptcy.</li>
                <li><strong>Trades in debt:</strong> A player in debt can still review and accept valid trade offers. Accepting a trade never erases the debt — it just gives you a chance to settle it.</li>
                <li><strong>Turn timer &amp; extra time:</strong> When time runs out the server auto-plays the safest action for you. Other players may each grant you +15s once per turn (max +90s per turn).</li>
                <li><strong>Bankruptcy:</strong> A bankrupt player&rsquo;s assets transfer to the creditor (or back to the Bank, per room setting) and they are eliminated.</li>
                <li><strong>Winning:</strong> Be the last solvent player standing — the game ends instantly and the winner is announced with final rankings.</li>
              </ol>
            </section>
          </>
        )}

        {tab === 'rules' && (
          <>
            <section className="info-section">
              <h3>Complete Game Rules</h3>
              <p className="info-muted">
                These rules describe the actual CAPITALLOOP engine. Room hosts can customize most
                values in the lobby; defaults are shown below.
              </p>
            </section>

            <section className="info-section">
              <h4>Turn Sequence</h4>
              <ol>
                <li>Turn order is fixed after a randomized start; skipped players are bankrupt.</li>
                <li>On your turn: roll the dice → resolve the tile you land on (buy, auction, rent, tax, card, prison, vacation) → optionally build, trade, mortgage → end your turn.</li>
                <li>Rolling doubles grants an extra roll/turn (when enabled). Rolling three doubles in one turn sends you straight to Prison (when enabled).</li>
                <li>A turn timer runs on the server (default <strong>180 seconds</strong>; configurable 0 = off, 30–240s). Expired turns are auto-resolved safely: auto-roll, auto-decline purchases, auto-pay flat tax, auto-acknowledge cards, auto-pay/settle debt, or auto-end the turn.</li>
              </ol>
            </section>

            <section className="info-section">
              <h4>Extra-Time Grants</h4>
              <ul>
                <li>Any non-active player may grant the active player <strong>+15 seconds</strong>.</li>
                <li>Each player may grant <strong>once per turn</strong>; total extensions are capped at <strong>+90 seconds per turn</strong>.</li>
                <li>The active player cannot extend their own timer; grants are logged and synchronized to every screen.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Dice &amp; Movement</h4>
              <ul>
                <li>Two six-sided dice, rolled server-side with a cryptographic RNG — clients never decide rolls.</li>
                <li>Tokens move clockwise; passing Start pays the pass-Start bonus (default $200).</li>
                <li>Cards can move you to specific tiles, the nearest transit/utility, relative steps, or Prison.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Property &amp; Rent</h4>
              <ul>
                <li>22 streets in 8 color sets, 4 transit hubs, 2 utilities.</li>
                <li>Unowned property: buy at printed price, or decline → auction (when auctions enabled; 18s base, minimum bid $1, late bids extend the clock).</li>
                <li>Completing a color set doubles street base rent (when enabled).</li>
                <li>Transit rent schedule: $25 / $50 / $100 / $200 for 1–4 hubs owned. Utilities: dice ×4 with one, ×10 with both.</li>
                <li>Mortgaged properties collect no rent. You must unmortgage a set before building on it.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Building Rules</h4>
              <ul>
                <li>Build only on complete sets; houses cost the per-street house price, hotels the hotel price.</li>
                <li>Even-building mode (optional, off by default): buildings must be distributed as evenly as possible across the set — this also governs selling order.</li>
                <li>Direct Hotel upgrade from fewer than 4 houses is allowed when even-building is off.</li>
                <li>Limited bank supply (default on): 32 houses and 12 hotels total. Selling a Hotel returns 4 houses to the street and requires enough house supply.</li>
                <li>Selling refunds half the build cost and may be done repeatedly in the same visit, including during Debt Resolution.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Trading Rules</h4>
              <ul>
                <li>Trades can include cash, any owned property and Get Out of Prison cards (up to 3 pending outgoing offers per player).</li>
                <li>Streets with buildings in their color group cannot be traded until buildings are sold.</li>
                <li>The recipient may accept, reject or counter; a counter creates a fresh offer.</li>
                <li>Debt never blocks accepting a valid trade — a debtor may accept and then settle their debt normally.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Mortgages &amp; Debt</h4>
              <ul>
                <li>Mortgaging a property pays its mortgage value immediately; it stops earning rent and cannot be built on.</li>
                <li>Unmortgaging costs the mortgage value plus the configured interest (default 10%).</li>
                <li>Owed more than your cash (rent, tax, card fines) triggers Debt Resolution: sell buildings, mortgage properties, trade, pay the debt — or declare bankruptcy.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Taxes, Vacation Pot &amp; Prison</h4>
              <ul>
                <li>Income Tax: pay a flat $200, 10% of your cash, or choose between them (default: your choice). Luxury Tax is a flat $100.</li>
                <li>Vacation awards the configured reward (default $200). When the pot is enabled, all taxes and fines collected by the Bank accumulate and are won by the next player landing on Vacation.</li>
                <li>Prison: pay $50 bail, use a Prison card, or roll doubles. After 3 unsuccessful turns you pay bail automatically.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Bankruptcy &amp; Winning</h4>
              <ul>
                <li>Declaring bankruptcy (or failing Debt Resolution) eliminates you: assets go to the creditor, or back to the Bank per the room setting.</li>
                <li>The game ends when one solvent player remains; rankings list everyone by net worth.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Multiplayer Fairness</h4>
              <ul>
                <li>The server is the single source of truth: every action is validated server-side with rate limits, session tokens and phase checks.</li>
                <li>Reconnecting restores your exact seat via a secure session token; hidden card deck order is never sent to clients or bots.</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'privacy' && (
          <section className="info-section">
            <h3>Privacy Policy</h3>
            <p>
              CAPITALLOOP collects only the minimal technical data required to operate live
              multiplayer rooms:
            </p>
            <ul>
              <li>
                <strong>Gameplay Session Data:</strong> Chosen nickname, random per-room session
                token (stored locally in your browser for reconnection), and temporary active room
                state.
              </li>
              <li>
                <strong>Abuse Prevention:</strong> Temporary IP addresses are used strictly in
                server memory for rate limiting and host kick enforcement.
              </li>
            </ul>
            <p className="info-muted">
              No personal accounts, third-party ad trackers, or external logins are required.
              Expired room snapshots are automatically purged by the server.
            </p>
          </section>
        )}

        {tab === 'terms' && (
          <section className="info-section">
            <h3>Terms of Service</h3>
            <ul>
              <li>
                <strong>Fair Play:</strong> Attempting to exploit, spoof, spam, or disrupt active
                rooms or matchmaking queues may result in rate-limiting or removal.
              </li>
              <li>
                <strong>Chat Conduct:</strong> Keep room chat respectful and free of harassment or
                malicious links.
              </li>
              <li>
                <strong>Entertainment Only:</strong> CAPITALLOOP is provided &ldquo;as is&rdquo;
                with purely fictional in-game currency and no real-money prizes.
              </li>
            </ul>
            <p className="info-muted">© 2026 Vaibhav Kumar Sharma. All rights reserved.</p>
          </section>
        )}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalShell>
  );
}
