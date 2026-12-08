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
        &ldquo;the service&rdquo;) collects, uses, and protects the minimal technical information
        required to operate live multiplayer rooms. CapitalLoop is created and maintained by{' '}
        <strong>Vaibhav Kumar Sharma</strong>. By using the website at{' '}
        <code>capitalloop.game</code> (or any deployed mirror) and the in-game client, you agree to
        the practices described below.
      </p>

      <h2 id="no-account-required">1. No Account Required &mdash; Guest Play</h2>
      <p>
        CapitalLoop does <strong>not</strong> require you to create an account, sign in with
        Google, or authenticate with any third-party identity provider. You can access the home
        page, browse board previews, read the rules, and start playing in any mode &mdash;
        including Play Online matchmaking &mdash; purely as a <strong>Guest Player</strong> by
        entering a nickname. If a Google Sign-In option is ever introduced, it will remain
        strictly optional and will never block access to Play Online, private rooms, or AI bot
        matches.
      </p>

      <h2 id="data-we-collect">2. Information We Process</h2>
      <p>
        CapitalLoop processes only the minimal data needed to run live multiplayer games:
      </p>
      <ul>
        <li>
          <strong>Chosen Nickname.</strong> A short display name you enter on the home screen. It
          is visible to other players in the same room only and is not stored on the server after
          the room ends.
        </li>
        <li>
          <strong>Per-Room Session Token.</strong> A randomly generated, SHA-256 hashed session
          credential stored locally in your browser (via <code>localStorage</code>). It enables
          reconnection to your exact seat if your connection drops mid-game. The token is tied to
          a specific room and is invalidated when the room closes or you leave.
        </li>
        <li>
          <strong>Active Room State.</strong> Ephemeral game state (your cash, properties, token
          position, chat messages, trade offers) held in server memory for the duration of the
          match. This is automatically purged when the room ends or after the configured
          inactivity timeout.
        </li>
        <li>
          <strong>Temporary IP Address.</strong> Used strictly in server memory for rate limiting,
          matchmaking, and host kick enforcement. IPs are never written to disk, never sold, and
          never shared with third parties.
        </li>
      </ul>

      <h2 id="data-we-do-not-collect">3. Information We Do NOT Collect</h2>
      <ul>
        <li>No email addresses, phone numbers, or passwords.</li>
        <li>No Google account data, OAuth tokens, or profile information.</li>
        <li>No persistent user accounts or profile databases.</li>
        <li>No third-party advertising or analytics trackers.</li>
        <li>No payment or billing information &mdash; CapitalLoop is entertainment-only with
          fictional in-game currency and no real-money prizes.</li>
        <li>No biometric, precise geolocation, or device identifier data.</li>
      </ul>

      <h2 id="local-storage">4. Browser Local Storage</h2>
      <p>
        CapitalLoop stores the following items in your browser&apos;s <code>localStorage</code>:
      </p>
      <ul>
        <li>Your last-used nickname, so you do not have to retype it on every visit.</li>
        <li>Your theme configuration (dark or light mode, accent colors, group colors).</li>
        <li>Your sound preferences (SFX volume, music volume, mute state).</li>
        <li>The current room session token (hashed) for reconnection.</li>
      </ul>
      <p>
        You can clear all of this at any time by clearing your browser data for the site, by using
        your browser&apos;s &ldquo;Clear site data&rdquo; feature, or by clicking the Leave button
        inside a room (which invalidates the session token).
      </p>

      <h2 id="chat">5. In-Room Chat</h2>
      <p>
        Chat messages you send inside a private or Play Online room are visible to other players in
        that room only. Messages are held in server memory for the duration of the room and are
        discarded when the room closes. We do not record, archive, or moderate chat content
        automatically. Please keep chat respectful &mdash; see our{' '}
        <a href="/terms">Terms &amp; Conditions</a> for acceptable use.
      </p>

      <h2 id="cookies">6. Cookies</h2>
      <p>
        CapitalLoop does not use tracking cookies. The Socket.IO transport may set a single
        ephemeral <code>io</code> cookie required for the realtime websocket connection; this is
        essential for the service to function and is not used for tracking, advertising, or
        analytics.
      </p>

      <h2 id="third-parties">7. Third-Party Services</h2>
      <p>
        CapitalLoop loads only the <em>Plus Jakarta Sans</em> web font from Google Fonts
        (<code>fonts.googleapis.com</code> / <code>fonts.gstatic.com</code>) for typographic
        consistency. No other third-party scripts, trackers, embeds, or CDNs are used. We do not
        embed social plugins, analytics tags, or advertising networks.
      </p>

      <h2 id="children">8. Children&apos;s Privacy</h2>
      <p>
        CapitalLoop is a family-friendly strategy game with no real-money transactions, no
        account requirement, and no public content discovery. The service is not directed at
        children under 13, but its design (no personal data collected, ephemeral state) makes it
        safe for use by older children under adult supervision. If you believe a child under 13 has
        shared personal information via in-room chat, please <a href="/contact">contact us</a> and
        we will take appropriate action.
      </p>

      <h2 id="data-retention">9. Data Retention</h2>
      <p>
        All ephemeral game state (rooms, players, chat, trades) is retained only for the duration
        of an active room plus a short reconnection grace window. Expired room snapshots are
        automatically purged by the server. No persistent user-identifying logs are kept beyond
        operational server logs (request timestamps, error messages) that rotate quickly and do
        not contain personal data.
      </p>

      <h2 id="your-rights">10. Your Rights</h2>
      <p>
        Because CapitalLoop does not maintain user accounts or persistent personal data, the
        &ldquo;right to access&rdquo; or &ldquo;right to deletion&rdquo; under GDPR, CCPA, or
        similar regulations is effectively exercised by clearing your browser&apos;s local storage
        and not returning to the site. If you have a specific privacy concern, please{' '}
        <a href="/contact">contact us</a>.
      </p>

      <h2 id="security">11. Security</h2>
      <p>
        All client-server traffic is intended to be served over HTTPS in production. The Socket.IO
        connection enforces origin allow-lists, rate limits, and input validation. Session tokens
        are SHA-256 hashed. Game actions are validated server-side &mdash; clients cannot inject
        rules, alter dice outcomes, or modify other players&apos; state.
      </p>

      <h2 id="changes">12. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy from time to time to reflect changes in the service or
        legal requirements. The &ldquo;Last updated&rdquo; date at the top of this page will be
        revised accordingly. Continued use of CapitalLoop after a change constitutes acceptance of
        the updated policy.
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
