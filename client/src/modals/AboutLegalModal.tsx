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
      subtitle="Version 3.5 • © 2026 Vaibhav Kumar Sharma. All rights reserved."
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
                optimized for mobile portrait phones, tablets, and desktop browsers. Play instantly
                as a guest or sign in optionally to track stats, XP, and leaderboard progress.
              </p>
            </section>

            <section className="info-section">
              <h3>Core Features</h3>
              <ul>
                <li>
                  <strong>Three Playable Boards:</strong> Global World Edition, Corporate Empire
                  Edition, and Wealth &amp; Luxury Empire &mdash; all powered by one authoritative
                  game engine.
                </li>
                <li>
                  <strong>Flexible Modes:</strong> Play Online with fast matchmaking and smart AI
                  backfill, Private Rooms with friends &amp; custom AI bots, and optional Team Mode.
                </li>
                <li>
                  <strong>Fair Cryptographic Dice &amp; Vote-to-Kick:</strong> Server-side{' '}
                  <code>crypto.randomInt</code> rolls, rate-limited validation, and democratic
                  in-game Vote-to-Kick.
                </li>
                <li>
                  <strong>Deep Strategy Economy:</strong> Live auctions, multi-asset trades,
                  glowing full sets, optional Bank Loans &amp; Credit System (collateral, hostile
                  buyouts, foreclosure auctions), mortgages, and instant reconnection.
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
                <li><strong>Enter the game:</strong> Open CAPITALLOOP in any browser &mdash; no install or mandatory login. Pick a nickname and jump in.</li>
                <li><strong>Create or Join a Private Room:</strong> Pick one of the 3 boards, tune rules (Team Mode, Bank Loans, cash, timers, auctions), and share the 5-character code or invite link.</li>
                <li><strong>Play Online:</strong> Choose board, speed, and player count (2&ndash;4). Smart AI opponents backfill smoothly if seats are open, then confirm match settings and start.</li>
                <li><strong>Customize &amp; Ready Up:</strong> Choose your emoji token and color ring, tap Ready, and let the host start. Turn order is randomized.</li>
                <li><strong>Roll &amp; Move:</strong> Dice are rolled server-side. Doubles grant an extra roll; three doubles in a row send you to Prison. Passing Start pays the Start bonus.</li>
                <li><strong>Buy or Auction:</strong> Buy unowned properties at printed price, or decline to trigger a live auction (when enabled).</li>
                <li><strong>Complete Glowing Sets &amp; Build:</strong> Completing a color set highlights those tiles with a glow, doubles unimproved street rent, and unlocks houses &amp; hotels.</li>
                <li><strong>Trade Anytime:</strong> Offer cash, properties, and Prison cards. Recipients can accept, reject, or counteroffer &mdash; even while in debt.</li>
                <li><strong>Manage Cash &amp; Bank Loans:</strong> Watch live floating <code>+$</code>/<code>-$</code> animations under player boxes. Sell buildings, mortgage or return properties to the Bank, or use the optional <strong>Bank</strong> modal for Standard Collateral Loans (up to $1,000) or Emergency Express Loans.</li>
                <li><strong>Extra Time &amp; Fair Voting:</strong> Request extra time on your turn for others to grant. Use <strong>Vote Kick</strong> during active matches (with 3+ players) to remove offline or disruptive players fairly.</li>
                <li><strong>Win the Match:</strong> Bankrupt all rival players (or rival teams in Team Mode) to win immediately with final net-worth rankings.</li>
              </ol>
            </section>
          </>
        )}

        {tab === 'rules' && (
          <>
            <section className="info-section">
              <h3>Complete Game Rules</h3>
              <p className="info-muted">
                These rules describe the live CAPITALLOOP engine. Room hosts can customize settings
                before starting; defaults are shown below.
              </p>
            </section>

            <section className="info-section">
              <h4>Turn Sequence, Timers &amp; Extra Time</h4>
              <ol>
                <li>Turn order is fixed after a randomized start; bankrupt players are skipped.</li>
                <li>On your turn: roll &rarr; resolve tile (buy, auction, rent, tax, card, Prison, Vacation) &rarr; optionally build, trade, mortgage, return properties, or manage Bank Loans &rarr; end turn.</li>
                <li>Doubles grant an extra roll; three consecutive doubles send you to Prison (when enabled).</li>
                <li>Turn timer defaults to <strong>180 seconds</strong> (configurable Off or 30&ndash;240s; shorter in Fast mode). Missing consecutive turns beyond the room limit (default <strong>2</strong>) auto-removes idle players.</li>
                <li>The active player may <strong>Request Extra Time</strong>; other players can then grant an extension once per turn up to the per-turn cap.</li>
              </ol>
            </section>

            <section className="info-section">
              <h4>Property, Full Sets &amp; Building</h4>
              <ul>
                <li>22 streets in 8 color sets, 4 transit hubs ($25/$50/$100/$200 rent), and 2 utilities (4&times; / 10&times; dice).</li>
                <li>Declining an unowned property starts an open auction (when enabled).</li>
                <li>Completing a color set glows on the board, doubles unimproved rent (when enabled), and unlocks building once all tiles in the set are unmortgaged.</li>
                <li><strong>Even-Building</strong> and <strong>Limited Bank Supply</strong> (32 houses / 12 hotels) are optional toggles (both Off by default). Selling buildings refunds 50% of build cost.</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Trading, Mortgages &amp; Property Returns</h4>
              <ul>
                <li>Trade cash, unimproved properties, and Prison cards (also allowed during Debt Resolution). Buildings in a color group must be sold before trading those streets.</li>
                <li>Mortgaged properties earn no rent and require mortgage value + interest (default 10%) to unmortgage.</li>
                <li>Unimproved, non-collateral properties can be returned to the Bank for a refund (100% if unmortgaged, remaining 50% if mortgaged).</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Bank Loans &amp; Credit System (Optional, Default Off)</h4>
              <ul>
                <li>Max <strong>1 active loan</strong> at a time and <strong>3 loans per match</strong>.</li>
                <li><strong>Standard Collateral Loan:</strong> Pledge an unmortgaged, unimproved property to borrow <strong>$100&ndash;$1,000</strong> ($600 if Risky) with Start-pass Auto-EMI (10% VIP / 15% Standard / 25% Risky). Collateral is locked until repaid.</li>
                <li><strong>Emergency Express Loan:</strong> No collateral; borrow <strong>$100&ndash;$600</strong> ($700 VIP / $400 Risky) at 25%/35%/45% interest, due in full in <strong>3 turns</strong>. Usable during Debt Resolution.</li>
                <li><strong>Credit Rating &amp; Early Discount:</strong> On-time payoff upgrades rating toward <strong>VIP</strong>; paying in full within <strong>2 turns</strong> grants a reduced interest rate.</li>
                <li><strong>Default, Buyout &amp; Foreclosure:</strong> Missing a Start-pass EMI defaults the loan (1-turn grace). Rivals can execute a <strong>Hostile Debt Buyout</strong> to pay the remaining balance and seize the collateral; otherwise the Bank forecloses and runs a <strong>Live Foreclosure Auction</strong>.</li>
                <li><strong>Loan Cards:</strong> <em>Central Bank Rate Cut</em> cuts 30% off an active loan (or pays $75 if debt-free). <em>Sudden Bank Audit</em> charges $100 to active borrowers (or pays $50 if debt-free).</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Team Mode, Taxes, Vacation &amp; Prison</h4>
              <ul>
                <li><strong>Team Mode (Optional):</strong> Up to 4 teams, $0 teammate rent, shared color sets for building, private Team Chat, and shared team victory. Borrowers with an active Bank Loan cannot gift cash to teammates.</li>
                <li><strong>Taxes &amp; Vacation:</strong> Income Tax defaults to player choice ($200 or 10% net worth); Luxury Tax is $100. Vacation awards the configured base reward (default $200), plus accumulated fines if Vacation Cash Pot is enabled.</li>
                <li><strong>Prison:</strong> Pay $50 bail, use a Prison card, or roll doubles (mandatory bail after 3 failed rolls).</li>
              </ul>
            </section>

            <section className="info-section">
              <h4>Bankruptcy, Vote-to-Kick &amp; Fairness</h4>
              <ul>
                <li>Bankrupt players return all properties unmortgaged to the Bank by default (or transfer assets to the creditor if configured).</li>
                <li>Host direct kick works only in a Private Lobby. In-game and Play Online matches use democratic <strong>Vote-to-Kick</strong> (requires 3+ active players, 20-second ballot, majority Yes).</li>
                <li>Every roll, timer, trade, loan, and vote is validated server-side; hidden card deck order is never sent to clients or bots.</li>
              </ul>
            </section>
          </>
        )}

        {tab === 'privacy' && (
          <section className="info-section">
            <h3>Privacy Policy</h3>
            <p>
              CAPITALLOOP collects only the minimal technical data required to operate live
              multiplayer rooms and optional player accounts:
            </p>
            <ul>
              <li>
                <strong>Gameplay Session Data:</strong> Chosen nickname, random per-room session
                token (stored locally in your browser for reconnection), and temporary active room
                state.
              </li>
              <li>
                <strong>Optional Account Stats:</strong> If you choose to sign up, your username,
                hashed password, and match statistics are stored to power profiles and leaderboards.
              </li>
              <li>
                <strong>Abuse Prevention:</strong> Temporary IP addresses are used strictly in
                server memory for rate limiting and lobby kick enforcement.
              </li>
            </ul>
            <p className="info-muted">
              Guest play requires no account or external login. Expired room snapshots are
              automatically purged by the server.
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
                <strong>Chat Conduct:</strong> Keep room and team chat respectful and free of
                harassment or malicious links.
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
