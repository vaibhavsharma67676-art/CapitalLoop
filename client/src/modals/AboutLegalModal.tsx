import { useState } from 'react';
import { CapitalLoopLogo } from '../assets/CapitalLoopLogo';
import { ModalShell } from './ModalShell';

export type InfoModalTab = 'about' | 'rules' | 'privacy' | 'terms';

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
            ['about', 'About & Credits'],
            ['rules', 'How to Play'],
            ['privacy', 'Privacy Policy'],
            ['terms', 'Terms of Service'],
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
                  <strong>Three Game Modes:</strong> Play Private Rooms with Friends, Quick Match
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

        {tab === 'rules' && (
          <section className="info-section">
            <h3>How to Play</h3>
            <ol>
              <li>
                <strong>Choose Your Board &amp; Mode:</strong> Pick Global World, Corporate Empire,
                or Wealth &amp; Luxury Empire in a Private Room, Quick Match, or Bot Match.
              </li>
              <li>
                <strong>Roll &amp; Acquire:</strong> Roll two fair dice clockwise around 40 tiles
                (22 properties across 8 sets, 4 transit hubs, and 2 utilities).
              </li>
              <li>
                <strong>Vacation Cash Reward:</strong> Landing on Vacation automatically awards the
                configured Vacation Cash Reward (plus accumulated taxes/fines when pot mode is on).
              </li>
              <li>
                <strong>Build &amp; Trade:</strong> Complete a property set for 2x base rent, build
                houses (1 → 2 → 3 → 4 → Hotel), or negotiate deals with live trade notifications.
              </li>
              <li>
                <strong>Win:</strong> Outlast every rival through smart investments and rent until
                you are the last solvent player standing.
              </li>
            </ol>
          </section>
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
