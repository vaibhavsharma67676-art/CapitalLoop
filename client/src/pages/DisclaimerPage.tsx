import { LegalLayout } from './LegalLayout';

interface DisclaimerPageProps {
  onOpenRules?: () => void;
}

export function DisclaimerPage({ onOpenRules }: DisclaimerPageProps) {
  return (
    <LegalLayout
      title="Disclaimer"
      updatedLabel="Last updated: December 2026"
      onOpenRules={onOpenRules}
    >
      <p>
        The information and game experience provided by CapitalLoop (&ldquo;the Service&rdquo;) is
        for general entertainment and informational purposes only. By using the Service, you
        acknowledge and accept the disclaimers below.
      </p>

      <h2 id="entertainment-only">1. Entertainment Only &mdash; No Real Money</h2>
      <p>
        CapitalLoop is a strategy board game for entertainment. All in-game currency, prices,
        rents, taxes, bank loans, credit ratings, rewards, and balances are{' '}
        <strong>entirely fictional</strong> and exist only within a single match. CapitalLoop does
        not offer real-money gambling, real-money prizes, in-app purchases, premium currency,
        microtransactions, or any monetary transaction of any kind. Winning or losing a match has
        no financial value.
      </p>

      <h2 id="no-professional-advice">2. No Professional Advice</h2>
      <p>
        Nothing on this website constitutes financial, lending, legal, investment, tax, or any
        other professional advice. The game mechanics (buying, renting, mortgaging, bank loans,
        credit ratings, trading, building) are simplified for gameplay and do not reflect
        real-world financial, banking, real-estate, or business practices. Do not make real-life
        financial decisions based on CapitalLoop gameplay.
      </p>

      <h2 id="brand-references">3. Brand &amp; Country References Are Flavor Only</h2>
      <p>
        The Corporate Empire board references stylized brand monograms and industry names (e.g.
        &ldquo;Big Tech&rdquo;, &ldquo;Banking&rdquo;, &ldquo;Telecom&rdquo;). The Global World
        board references 22 cities across 8 countries with stylized country flags. These references
        are included strictly for <strong>gameplay flavor and thematic variety</strong> and do not
        imply endorsement by, affiliation with, sponsorship from, or partnership with any of the
        referenced companies, brands, or countries. All trademarks, brand names, and country names
        remain the property of their respective owners.
      </p>

      <h2 id="accuracy">4. Accuracy of Game Information</h2>
      <p>
        We strive to keep the rules, board data, tile prices, and rent schedules accurate and
        consistent across all three boards. However, rules may be customized by the host before
        starting a match (starting cash, turn timer, Team Mode, Bank Loans, auction rules, building
        mode, tax handling, bankruptcy transfer mode, vacation pot, etc.). Always review the active
        room settings in the lobby or via the in-game Settings panel.
      </p>

      <h2 id="availability">5. Service Availability</h2>
      <p>
        CapitalLoop is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. We do not
        guarantee that the Service will be uninterrupted, error-free, secure, lightning-fast, or
        available at all times. The Service may be subject to:
      </p>
      <ul>
        <li>Scheduled or unscheduled maintenance, updates, or restarts.</li>
        <li>Server outages, network issues, or hosting provider problems.</li>
        <li>Rate limiting or IP blocking for abuse prevention.</li>
        <li>Changes to features, boards, rules, or visual themes without prior notice.</li>
      </ul>

      <h2 id="user-content">6. User-Generated Content</h2>
      <p>
        CapitalLoop allows players to choose nicknames and send in-room or team chat messages. We
        do not pre-moderate this content. The views and messages expressed by players in chat are
        their own and do not represent the views of CapitalLoop or its creator. We are not
        responsible for any offense, misunderstanding, or harm caused by user-generated chat or
        nickname choices. Hosts may remove disruptive players in a Private Lobby, and players may
        use democratic <strong>Vote-to-Kick</strong> during active matches.
      </p>

      <h2 id="external-links">7. External Links</h2>
      <p>
        CapitalLoop links to its own internal trust &amp; legal pages and loads Google Fonts for
        typography. We do not display third-party advertising or external content embeds. If we add
        external links in the future, we are not responsible for the content, privacy practices, or
        accuracy of those external sites.
      </p>

      <h2 id="ai-bots">8. AI Bots &amp; Fair Play</h2>
      <p>
        CapitalLoop&apos;s AI bots follow the exact same rules and fair cryptographic dice as human
        players. Bots do not have access to hidden information (such as the order of the card
        deck) and do not coordinate unfairly against human players. However, bot difficulty is
        calibrated for entertainment; we make no claim that bots are &ldquo;perfect&rdquo;
        opponents or that bot behavior will always match human intuition.
      </p>

      <h2 id="accessibility">9. Accessibility</h2>
      <p>
        CapitalLoop uses semantic HTML, ARIA labels, keyboard-accessible controls, and theme/sound
        controls with accessible names. We continue to improve accessibility with every release.
        If you encounter an accessibility barrier, please <a href="/contact">contact us</a> and we
        will prioritize the fix.
      </p>

      <h2 id="limitation">10. Limitation of Liability</h2>
      <p>
        To the maximum extent permitted by law, Vaibhav Kumar Sharma and any contributors to
        CapitalLoop shall not be liable for any direct, indirect, incidental, special,
        consequential, or punitive damages arising from your use of, or inability to use, the
        Service. Because the Service involves no monetary transactions, your sole remedy is to
        stop using the Service.
      </p>

      <h2 id="changes">11. Changes to This Disclaimer</h2>
      <p>
        We may update this Disclaimer from time to time. The &ldquo;Last updated&rdquo; date at the
        top of this page will be revised accordingly. Continued use of CapitalLoop after a change
        constitutes acceptance of the updated Disclaimer.
      </p>

      <h2 id="contact">12. Contact</h2>
      <p>
        Questions about this Disclaimer can be sent through our <a href="/contact">Contact Us</a>{' '}
        page. Also see our <a href="/privacy">Privacy Policy</a> and{' '}
        <a href="/terms">Terms &amp; Conditions</a>.
      </p>
    </LegalLayout>
  );
}
