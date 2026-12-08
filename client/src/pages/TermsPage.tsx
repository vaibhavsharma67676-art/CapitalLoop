import { LegalLayout } from './LegalLayout';

interface TermsPageProps {
  onOpenRules?: () => void;
}

export function TermsPage({ onOpenRules }: TermsPageProps) {
  return (
    <LegalLayout
      title="Terms & Conditions"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <p>
        These Terms &amp; Conditions (&ldquo;Terms&rdquo;) govern your use of CapitalLoop
        (&ldquo;the Service&rdquo;), a multiplayer strategy board game website created and
        maintained by <strong>Vaibhav Kumar Sharma</strong>. By accessing the website, joining a
        room, or playing any match, you agree to be bound by these Terms. If you do not agree,
        please do not use the Service.
      </p>

      <h2 id="eligibility">1. Eligibility</h2>
      <p>
        CapitalLoop is intended for general audiences. The Service does not knowingly collect
        personal data from children under 13. If you are under 13, please use the Service only with
        adult supervision. The Service does not require an account, Google login, or any
        third-party identity verification.
      </p>

      <h2 id="accounts">2. Accounts &amp; Guest Play</h2>
      <p>
        You may use CapitalLoop entirely as a <strong>Guest Player</strong> by entering a nickname
        on the home screen. No account, email address, or Google Sign-In is required to access any
        game mode, including Play Online matchmaking, private rooms, and AI bot matches. If an
        optional Google Sign-In or other authentication method is introduced in the future, it
        will always be <strong>optional</strong> and never block access to the Service.
      </p>

      <h2 id="acceptable-use">3. Acceptable Use</h2>
      <p>You agree that you will NOT:</p>
      <ul>
        <li>
          Use cheats, automation scripts, exploits, or third-party tools to manipulate dice
          outcomes, room state, matchmaking, or other players&apos; sessions.
        </li>
        <li>
          Spam, flood, or otherwise disrupt the in-room chat, trade offers, or matchmaking queues.
        </li>
        <li>
          Send harassment, hate speech, threats, sexual content, or malicious links through the
          in-room chat.
        </li>
        <li>
          Impersonate another player, the host, or the CapitalLoop brand by choosing a misleading
          nickname.
        </li>
        <li>
          Attempt to reverse-engineer, scrape, DDoS, or otherwise compromise the server, the
          Socket.IO transport, or any client component of the Service.
        </li>
        <li>
          Share room invite codes publicly with the intent to attract disruptive actors to a
          private room.
        </li>
      </ul>
      <p>
        Hosts of private rooms may kick disruptive players and lock rooms. The Service may
        rate-limit, suspend, or block IP addresses that violate these Terms or otherwise disrupt
        active rooms or matchmaking.
      </p>

      <h2 id="rooms">4. Rooms, Matchmaking &amp; Bots</h2>
      <ul>
        <li>
          <strong>Private Rooms:</strong> Created by a host who receives a 5-character room code
          and a shareable <code>/join/:code</code> link. The host can lock, kick, add bots, tune
          house rules, and start the match. Guests join with the code or link.
        </li>
        <li>
          <strong>Play Online:</strong> The server matches you with online players based on chosen
          board, player count (2-4), and speed (Normal / Fast). After matching, a 45-second
          pre-game settings popup lets everyone confirm or customize rules before start.
        </li>
        <li>
          <strong>AI Bots:</strong> Available in Easy / Medium / Hard / Expert difficulty. Bots
          follow the exact same rules and fair cryptographic dice as humans. You can fill empty
          private-room seats with bots or play against bots only.
        </li>
      </ul>

      <h2 id="fair-play">5. Fair Play &amp; Server Authority</h2>
      <p>
        CapitalLoop is server-authoritative: every dice roll, purchase, trade, mortgage, and
        movement is validated by the server. Dice are generated using Node.js{' '}
        <code>crypto.randomInt</code>, a cryptographically secure RNG. Clients cannot influence
        dice, inject rules, or modify other players&apos; state. Reconnecting to a room restores
        your exact seat via a hashed session token, but never reveals hidden card deck order.
      </p>

      <h2 id="in-game-currency">6. Fictional In-Game Currency</h2>
      <p>
        All money, cash balances, prices, rents, taxes, and rewards in CapitalLoop are entirely
        fictional and exist only within a single match. CapitalLoop has <strong>no</strong>{' '}
        real-money purchases, no in-app purchases, no premium currency, no microtransactions, and
        no real-money prizes. Winning or losing a match has no monetary value.
      </p>

      <h2 id="intellectual-property">7. Intellectual Property</h2>
      <p>
        CapitalLoop &mdash; including its name, logo, board designs, tile names, card content,
        source code, visual theme, and copy &mdash; is the original work of Vaibhav Kumar Sharma
        and is protected by copyright and other applicable laws. &copy; 2026 Vaibhav Kumar Sharma.
        All rights reserved.
      </p>
      <p>
        Open-source libraries used in building CapitalLoop (React, Vite, TypeScript, Express,
        Socket.IO, Zod, Helmet, and others) remain the property of their respective authors and
        are used under their respective licenses.
      </p>
      <p>
        Brand emblems and country flags rendered on the Corporate Empire and Global World boards
        are stylized references for gameplay flavor only and do not imply endorsement by, or
        affiliation with, the referenced companies or countries.
      </p>

      <h2 id="user-content">8. User-Generated Content (Chat &amp; Nicknames)</h2>
      <p>
        You retain ownership of any chat messages and nicknames you submit. By submitting them,
        you grant CapitalLoop a non-exclusive, royalty-free, worldwide license to display them
        inside the room you are participating in, for the duration of that room, solely to other
        players in the same room. CapitalLoop does not archive, republish, or share chat content
        outside the originating room.
      </p>

      <h2 id="disclaimer-of-warranty">9. Disclaimer of Warranty</h2>
      <p>
        CapitalLoop is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without
        warranties of any kind, express or implied, including but not limited to implied
        warranties of merchantability, fitness for a particular purpose, or non-infringement. We
        do not guarantee that the Service will be uninterrupted, error-free, secure, or available
        at all times. See our <a href="/disclaimer">Disclaimer</a> page for more details.
      </p>

      <h2 id="limitation-of-liability">10. Limitation of Liability</h2>
      <p>
        To the maximum extent permitted by law, Vaibhav Kumar Sharma and any contributors to
        CapitalLoop shall not be liable for any indirect, incidental, special, consequential, or
        punitive damages, or any loss of data, profits, or goodwill, arising out of or related to
        your use of the Service, even if advised of the possibility of such damages. Because the
        Service involves no monetary transactions, your sole remedy for any dissatisfaction is to
        stop using the Service.
      </p>

      <h2 id="indemnification">11. Indemnification</h2>
      <p>
        You agree to indemnify and hold harmless Vaibhav Kumar Sharma and any contributors from
        any claim, demand, loss, or damages (including reasonable attorneys&apos; fees) arising
        out of your breach of these Terms or your misuse of the Service.
      </p>

      <h2 id="termination">12. Termination</h2>
      <p>
        You may stop using CapitalLoop at any time by closing the browser tab or leaving a room.
        We may restrict, suspend, or terminate access to the Service for any user who violates
        these Terms. Because the Service does not maintain accounts, &ldquo;termination&rdquo;
        typically means IP-level rate limiting or blocking.
      </p>

      <h2 id="changes-to-terms">13. Changes to These Terms</h2>
      <p>
        We may revise these Terms from time to time. The &ldquo;Last updated&rdquo; date at the
        top of this page will be revised accordingly. Continued use of CapitalLoop after a change
        constitutes acceptance of the updated Terms.
      </p>

      <h2 id="governing-law">14. Governing Law</h2>
      <p>
        These Terms are governed by the laws of India, without regard to conflict-of-law
        principles. Disputes will be resolved in the courts of competent jurisdiction in India. If
        you are accessing CapitalLoop from outside India, you are responsible for compliance with
        your local laws.
      </p>

      <h2 id="contact">15. Contact</h2>
      <p>
        Questions about these Terms can be sent through our <a href="/contact">Contact Us</a>{' '}
        page. Also see our <a href="/privacy">Privacy Policy</a> and{' '}
        <a href="/disclaimer">Disclaimer</a>.
      </p>
    </LegalLayout>
  );
}
