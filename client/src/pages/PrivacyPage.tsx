import { LegalLayout } from './LegalLayout';

interface PrivacyPageProps {
  onOpenRules?: () => void;
}

export function PrivacyPage({ onOpenRules }: PrivacyPageProps) {
  return (
    <LegalLayout
      title="Privacy Policy"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <p>
        This Privacy Policy describes how CapitalLoop (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or
        &ldquo;the service&rdquo;) collects, uses, and protects the minimal information required to
        operate live multiplayer rooms and optional player accounts. CapitalLoop is created and
        maintained by <strong>Vaibhav Kumar Sharma</strong>. By using{' '}
        <code>playcapitalloop.xyz</code> (or any deployed mirror) and the in-game client, you agree
        to the practices described below.
      </p>

      <h2 id="no-account-required">1. Guest Play &amp; Optional Accounts</h2>
      <p>
        CapitalLoop does <strong>not</strong> require you to create an account, sign in with
        Google, or authenticate with any third-party identity provider. You can play every mode
        &mdash; including Play Online matchmaking, Private Rooms, Team Mode, and vs Bots &mdash;
        purely as a <strong>Guest Player</strong> by entering a nickname. Creating a CapitalLoop
        account is strictly optional and is used only if you choose to save your profile, XP level,
        and leaderboard stats.
      </p>

      <h2 id="data-we-collect">2. Information We Process</h2>
      <p>
        CapitalLoop processes only the minimal data needed to run live games and optional accounts:
      </p>
      <ul>
        <li>
          <strong>Chosen Nickname.</strong> A display name you enter on the home screen. It is
          visible to other players in the same room and is not linked to an identity unless you
          create an account.
        </li>
        <li>
          <strong>Optional Account Data.</strong> If you choose to register, we store your chosen
          username, a securely hashed password (never stored in plain text), optional avatar
          selection, and server-validated match statistics (wins, matches played, XP). No email
          address or phone number is required.
        </li>
        <li>
          <strong>Per-Room Session Token.</strong> A randomly generated, SHA-256 hashed session
          credential stored locally in your browser (via <code>localStorage</code>). It lets you
          reconnect to your exact seat if your connection drops mid-game and is invalidated when the
          room closes or you leave.
        </li>
        <li>
          <strong>Active Room State.</strong> Ephemeral game state (cash, properties, loans, token
          positions, chat messages, trade offers, kick votes) held for the duration of the match
          and automatically purged after expiration.
        </li>
        <li>
          <strong>Temporary IP Address.</strong> Used strictly in server memory for rate limiting,
          matchmaking protection, and Private Lobby kick enforcement. IPs are never sold or shared
          with third parties.
        </li>
      </ul>

      <h2 id="data-we-do-not-collect">3. Information We Do NOT Collect</h2>
      <ul>
        <li>No mandatory email addresses, phone numbers, or government IDs.</li>
        <li>No Google account data or third-party OAuth tokens.</li>
        <li>No third-party advertising trackers or ad networks.</li>
        <li>
          No payment or billing information &mdash; CapitalLoop is entertainment-only with
          fictional in-game currency and no real-money prizes.
        </li>
        <li>No biometric, precise geolocation, or device hardware identifiers.</li>
      </ul>

      <h2 id="local-storage">4. Browser Local Storage</h2>
      <p>
        CapitalLoop stores the following preferences in your browser&apos;s{' '}
        <code>localStorage</code>:
      </p>
      <ul>
        <li>Your last-used nickname, token emoji, and token color ring.</li>
        <li>Your theme configuration (dark or light mode, accent colors, group colors).</li>
        <li>Your sound preferences (SFX volume, music volume, mute state).</li>
        <li>The current room session token (hashed) for reconnection.</li>
      </ul>
      <p>
        You can clear all of this at any time through your browser&apos;s &ldquo;Clear site
        data&rdquo; control or by clicking Leave inside a room.
      </p>

      <h2 id="chat">5. In-Room &amp; Team Chat</h2>
      <p>
        Chat messages you send inside a room are visible only to players in that room (and Team
        Chat messages are filtered server-side so only your teammates receive them). Messages are
        ephemeral and discarded when the room closes. Please keep chat respectful &mdash; see our{' '}
        <a href="/terms">Terms &amp; Conditions</a>.
      </p>

      <h2 id="cookies">6. Cookies</h2>
      <p>
        CapitalLoop does not use advertising cookies. Essential cookies may be used strictly for
        maintaining your optional signed-in account session (HttpOnly authentication cookie) and
        realtime Socket.IO transport stability.
      </p>

      <h2 id="third-parties">7. Third-Party Services</h2>
      <p>
        CapitalLoop loads web typography from Google Fonts (<code>fonts.googleapis.com</code> /{' '}
        <code>fonts.gstatic.com</code>) and may collect privacy-respecting, aggregate site traffic
        metrics to keep servers healthy and improve performance. We do not sell user data or run
        ad-targeting networks.
      </p>

      <h2 id="children">8. Children&apos;s Privacy</h2>
      <p>
        CapitalLoop is a family-friendly strategy game with no real-money transactions, no
        mandatory account requirement, and no public room directory. If you believe a child under
        13 has shared personal information via in-room chat or an optional account, please{' '}
        <a href="/contact">contact us</a> and we will promptly remove it.
      </p>

      <h2 id="data-retention">9. Data Retention &amp; Account Deletion</h2>
      <p>
        Ephemeral room state (players, chat, trades, loans) is retained only for the duration of an
        active room plus a short reconnection grace window and is purged automatically on expiry.
        If you created an optional account, you can permanently delete your account and associated
        stats anytime from your <a href="/profile">Profile</a> page.
      </p>

      <h2 id="your-rights">10. Your Rights</h2>
      <p>
        Guest players can clear local browser storage at any time to remove all client-side data.
        Registered players can view or permanently delete their account directly from the Profile
        page, or reach out via <a href="/contact">Contact Us</a> for any privacy request.
      </p>

      <h2 id="security">11. Security</h2>
      <p>
        Production traffic is served over HTTPS. Connections enforce origin allow-lists, rate
        limits, and strict server-side input validation. Account passwords are salted and hashed,
        room session tokens are SHA-256 hashed, and all game rules and dice rolls are executed
        exclusively on the server.
      </p>

      <h2 id="changes">12. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy from time to time to reflect feature updates or legal
        requirements. The &ldquo;Last updated&rdquo; date at the top of this page will be revised
        accordingly. Continued use of CapitalLoop after a change constitutes acceptance of the
        updated policy.
      </p>

      <h2 id="contact">13. Contact</h2>
      <p>
        Questions about this Privacy Policy can be sent through our{' '}
        <a href="/contact">Contact Us</a> page. Also see our{' '}
        <a href="/terms">Terms &amp; Conditions</a> and <a href="/disclaimer">Disclaimer</a>.
      </p>
    </LegalLayout>
  );
}
