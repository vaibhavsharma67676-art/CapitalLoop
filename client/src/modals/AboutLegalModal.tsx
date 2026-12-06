import { useState } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { ModalShell } from './ModalShell';

export type InfoModalTab = 'about' | 'description' | 'rules' | 'privacy' | 'terms';

interface AboutLegalModalProps {
  initialTab?: InfoModalTab;
  onClose: () => void;
}

export function AboutLegalModal({ initialTab = 'about', onClose }: AboutLegalModalProps) {
  const [tab, setTab] = useState<InfoModalTab>(initialTab);

  return (
    <ModalShell
      title="CAPITALLOOP"
      subtitle="Version 5.0 • 3D Multiplayer Property Trading • © 2026 Vaibhav Kumar Sharma"
      wide
      onClose={onClose}
    >
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
        <CapitalLoopLogo variant="full" size={38} subtitle="3D Multiplayer Strategy Arena" />
      </div>

      <div className="info-tab-bar" role="tablist" aria-label="Information sections">
        {(
          [
            ['about', 'About Game'],
            ['description', 'Game Description'],
            ['rules', 'How to Play'],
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
                CAPITALLOOP is a next-generation, server-authoritative 3D multiplayer property
                trading board game engineered for razor-sharp visuals and lag-free 60fps gameplay on
                both mobile phones and desktop monitors.
              </p>
              <p>
                Built around high-stakes negotiation, smart portfolio management, and pure
                cryptographic fairness, every match lets 2 to 6 players (friends, Quick Match
                opponents, or fair AI bots) battle for total economic dominance.
              </p>
            </section>

            <section className="info-section">
              <h3>What Makes It Stand Out</h3>
              <ul>
                <li>
                  <strong>100% Fair Cryptographic Dice &amp; Turn Order:</strong> Every dice roll
                  and starting player order is generated server-side via Node.js{' '}
                  <code>crypto.randomInt</code> — zero bias, zero favoritism.
                </li>
                <li>
                  <strong>3-Minute Strategic Turns + Extra Time Grants:</strong> Every turn gives a
                  comfortable 3-minute (180s) clock, and other players can grant{' '}
                  <strong>+60s extra time</strong> in real time during deep trade negotiations.
                </li>
                <li>
                  <strong>Zero-Friction Economy:</strong> Trade even while in debt to escape
                  bankruptcy, mortgage mid-purchase, and sell buildings continuously step-by-step.
                </li>
                <li>
                  <strong>Independent Music &amp; SFX Controls:</strong> Real-time Web Audio ambient
                  music and sound effects saved automatically across sessions.
                </li>
              </ul>
            </section>

            <section className="info-section">
              <h3>Creator &amp; Credits</h3>
              <p>
                Designed and engineered by <strong>Vaibhav Kumar Sharma</strong>.
              </p>
              <p className="info-muted">
                © 2026 Vaibhav Kumar Sharma. All rights reserved. Open-source libraries (React,
                Vite, TypeScript, Express, Socket.IO, Zod, Helmet) remain the property of their
                respective authors.
              </p>
            </section>
          </>
        )}

        {tab === 'description' && (
          <>
            <section className="info-section">
              <h3>Three Unique Playable Boards</h3>
              <ul>
                <li>
                  <strong>Global World Edition:</strong> 22 world-famous cities across 8 countries
                  (Brazil, Italy, Germany, India, Japan, France, UK, USA), 4 international airports,
                  and 2 green utilities with real SVG country flags.
                </li>
                <li>
                  <strong>Corporate Brands Empire:</strong> 22 powerhouse Indian &amp; global brands
                  including Zomato, Swiggy, Jio, Airtel, Paytm, Flipkart, Amazon, Tata Motors,
                  Tesla, Netflix, HDFC Bank, Google, and Apple with boosted competitive rents.
                </li>
                <li>
                  <strong>Luxury &amp; Prestige Brands:</strong> 22 elite luxury icons including Taj
                  Hotels, Tanishq, Sabyasachi, Rolex, Patek Philippe, Gucci, Louis Vuitton, Ferrari,
                  Burj Al Arab, Rolls-Royce, and Bugatti for high-stakes matches.
                </li>
              </ul>
            </section>

            <section className="info-section">
              <h3>Board Spaces Breakdown (40 Clockwise Tiles)</h3>
              <ul>
                <li>
                  <strong>Property Sets (22 Tiles):</strong> Owned tiles display the owner&apos;s
                  unique color bar along the outer track. Collect a full set to unlock 2x base rent
                  and build houses or hotels.
                </li>
                <li>
                  <strong>Airports / Airlines (4 Tiles):</strong> Rent scales sharply as you own
                  more hubs ($25 → $50 → $100 → $200).
                </li>
                <li>
                  <strong>Utilities (2 Cyan/Teal Tiles):</strong> Rent equals 4x dice roll (1 owned)
                  or 10x dice roll (both owned).
                </li>
                <li>
                  <strong>Treasure Chest &amp; Surprise Spaces:</strong> Golden Treasure and Pink
                  Surprise cards trigger instant bonuses, dividends, repairs, or board teleports.
                </li>
                <li>
                  <strong>Tax Spaces:</strong> Pay flat tax or 10% net worth (which feeds the
                  Vacation cash pot when enabled).
                </li>
                <li>
                  <strong>Corner Spaces:</strong> <em>START</em> (+$200 pass bonus),{' '}
                  <em>In Prison</em> (Visiting or jailed), <em>Vacation</em> (automatic cash reward
                  payout), and <em>Go to Prison</em>.
                </li>
              </ul>
            </section>
          </>
        )}

        {tab === 'rules' && (
          <>
            <section className="info-section">
              <h3>Step-by-Step Guide: Beginner to Pro</h3>
              <ol>
                <li>
                  <strong>Start a Match:</strong> Create a Private Room (5-character invite code),
                  join Quick Match with pre-game settings confirmation, or practice against AI Bots.
                  The first player is chosen randomly every match.
                </li>
                <li>
                  <strong>Roll Dice &amp; Move:</strong> Click the large <strong>Roll Dice</strong>{' '}
                  button on your turn. Rolling doubles grants an extra roll (three doubles in a row
                  sends you to Prison).
                </li>
                <li>
                  <strong>Buy, Mortgage Mid-Purchase, or Auction:</strong> Landing on an unowned
                  tile lets you buy it immediately. Short on cash? Mortgage eligible properties
                  without losing your buy chance, or send it to a live multi-player auction.
                </li>
                <li>
                  <strong>3-Minute Turn Timer &amp; Extra Time Grant:</strong> Each player gets 3
                  minutes (180s) by default. During intense trades, other players can tap{' '}
                  <strong>+ Grant Time (+60s)</strong> to extend the active player&apos;s clock live.
                </li>
                <li>
                  <strong>Building Houses &amp; Direct Hotels:</strong> Once you own a complete
                  property set (all unmortgaged), open <strong>Build / Sell</strong> to add{' '}
                  <strong>+1 House</strong> at a time or construct a <strong>Direct Hotel</strong>{' '}
                  in one click.
                </li>
                <li>
                  <strong>Continuous Sequential Selling:</strong> Need cash fast? Sell buildings
                  repeatedly without closing the window in clean steps:{' '}
                  <strong>Hotel → 3 Houses → 2 Houses → 1 House → Unimproved</strong>, then mortgage
                  if needed.
                </li>
                <li>
                  <strong>Trading (Including While in Debt):</strong> Propose cash, property, or
                  Prison-Free card trades anytime outside auctions. Even if you fall into debt, you
                  can review and accept incoming trade offers to raise cash and survive!
                </li>
                <li>
                  <strong>Bankruptcy &amp; Winning:</strong> If you cannot cover an owed debt after
                  selling, mortgaging, and trading, you must declare bankruptcy. The last solvent
                  tycoon standing wins the empire!
                </li>
              </ol>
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
                server memory for rate limiting and host kick enforcement — never written to disk
                snapshots.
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
