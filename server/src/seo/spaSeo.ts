/**
 * Server-side SEO injection for the Vite SPA.
 *
 * The compiled index.html is read once at boot; when a public SEO route is
 * requested, the title / description / canonical / Open Graph / Twitter /
 * JSON-LD blocks are replaced with route-specific values before the HTML is
 * sent. Crawlers therefore see unique, accurate metadata on every public
 * page without needing client-side JS, while the SPA itself is untouched.
 */

interface RouteSeo {
  title: string;
  description: string;
  path: string;
  jsonLd?: string;
}

const SITE_NAME = 'CapitalLoop';
const SITE_URL = 'https://playcapitalloop.xyz';
const OG_IMAGE = `${SITE_URL}/og-image.png`;

const VIDEOGAME_NODE = {
  '@type': 'VideoGame',
  name: SITE_NAME,
  alternateName: 'CapitalLoop Online Monopoly-Style Board Game',
  url: `${SITE_URL}/`,
  description:
    '100% free Monopoly-style multiplayer strategy board game online with all premium features unlocked: 3 playable boards, free private rooms with 20+ custom rules, optional Bank Loans & Credit System, fair cryptographic dice, 2v2 Team Mode, Vote-to-Kick, anti-stall turn timer, and smart AI bots — no login or download required.',
  genre: ['Strategy', 'Board Game', 'Multiplayer', 'Property Trading'],
  gamePlatform: ['Web browser', 'Mobile web', 'Desktop web'],
  applicationCategory: 'GameApplication',
  playMode: ['MultiPlayer', 'SinglePlayer', 'CoOp'],
  numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 8 },
  author: { '@type': 'Person', name: 'Vaibhav Kumar Sharma' },
  publisher: { '@type': 'Person', name: 'Vaibhav Kumar Sharma' },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
    availability: 'https://schema.org/InStock',
  },
  isAccessibleForFree: true,
  operatingSystem: 'Any modern web browser',
  image: OG_IMAGE,
  inLanguage: 'en',
};

const WEBSITE_NODE = {
  '@type': 'WebSite',
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  description:
    'Free online Monopoly-style multiplayer board game with all 3 maps, private rooms, Team Mode, optional Bank Loans & Credit System, AI bots, and fair cryptographic dice unlocked at $0.',
};

const HOME_FAQ_NODE = {
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Is CapitalLoop really a free Monopoly-style board game with no paywalls?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Every premium feature in CapitalLoop is 100% free forever — all 3 boards (Global World, Corporate Empire, Wealth & Luxury), private rooms, 20+ custom rules, Team Mode, Bank Loans & Credit System, custom emoji tokens, theme colors, and AI bots are unlocked from day one with zero coins, ads, or subscriptions.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I play Monopoly online with friends without login or download?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Just enter a nickname and create a free private room to get a 5-character code and shareable link. Your friends can join in one tap from Android, iPhone, Windows, Mac, or Linux with zero signup or app install.',
      },
    },
    {
      '@type': 'Question',
      name: 'How does the optional Bank Loan & Credit System work in CapitalLoop?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Hosts can toggle Bank Loans on in Room Settings. Players can take up to 3 loans per match (1 active at a time): Standard Collateral Loans up to $1,000 with Start-pass Auto-EMI, or no-collateral Emergency Express Loans due in 3 turns. On-time payoff builds VIP credit and unlocks early payoff discounts, while defaults trigger rival Hostile Debt Buyouts or Live Foreclosure Auctions.',
      },
    },
    {
      '@type': 'Question',
      name: 'How is CapitalLoop different from Richup.io, Business Tour, and other online Monopoly alternatives?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Unlike alternatives that lock extra maps, skins, or private rooms behind paywalls or coin grinds, CapitalLoop unlocks every board and customization for free. Every dice roll uses server-side cryptographic RNG, active matches use democratic Vote-to-Kick, and anti-stall turn timers auto-remove AFK players.',
      },
    },
    {
      '@type': 'Question',
      name: 'Are the dice rolls fair and cheat-proof?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. CapitalLoop is 100% server-authoritative. Every dice roll uses cryptographic randomness on the server, hidden card decks are never sent to browsers, and every trade, rent, loan, auction, and kick vote is verified server-side.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I play solo against AI bots or in 2v2 Team Mode?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. You can play solo matches against 1 to 5 AI bots (Easy, Medium, Hard, or Expert) using the exact same fair dice, or enable Team Mode for $0 teammate rent, shared color-set building, private team chat, and shared team victories.',
      },
    },
  ],
};

const HOME_GRAPH_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    '@graph': [VIDEOGAME_NODE, WEBSITE_NODE, HOME_FAQ_NODE],
  },
  null,
  2,
);

const DEFAULT_GAME_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    ...VIDEOGAME_NODE,
  },
  null,
  2,
);

const FAQ_PAGE_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    ...HOME_FAQ_NODE,
  },
  null,
  2,
);

export const SEO_ROUTE_META: Record<string, RouteSeo> = {
  '/': {
    title: 'CapitalLoop – Free Monopoly Style Multiplayer Board Game Online (No Login)',
    description:
      'Play CapitalLoop — a 100% free Monopoly-style multiplayer board game online with all premium features unlocked. No login, no download, no paid maps. Enjoy 3 boards, free private rooms, optional Bank Loans, Team Mode, Vote-to-Kick, fair cryptographic dice & smart AI bots.',
    path: '/',
    jsonLd: HOME_GRAPH_JSONLD,
  },
  '/leaderboard': {
    title: 'Live Leaderboard — Top CapitalLoop Players',
    description:
      'CapitalLoop live leaderboard: top players by wins, XP level and win rate. Climb the ranks by winning matches — all rankings are 100% server-validated and cheat-proof.',
    path: '/leaderboard',
  },
  '/how-to-play': {
    title: 'How to Play CapitalLoop — Free Online Monopoly-Style Guide',
    description:
      'Learn how to play CapitalLoop in minutes: create a free private room or Play Online, roll fair dice, complete glowing property sets, build houses & hotels, trade, use Bank Loans or Team Mode, and bankrupt rivals to win.',
    path: '/how-to-play',
  },
  '/rules': {
    title: 'Complete Game Rules — CapitalLoop Multiplayer Board Game',
    description:
      'The complete, engine-accurate rules of CapitalLoop: turn sequence, anti-stall timers, extra time, Bank Loans & Credit System, Team Mode, Vote-to-Kick, rent math, auctions, trading, mortgages, and bankruptcy.',
    path: '/rules',
  },
  '/faq': {
    title: 'FAQ — Free Monopoly-Style Board Game Online | CapitalLoop',
    description:
      'CapitalLoop FAQ: 100% free play with all boards unlocked, no login required, Play Online matchmaking, Bank Loans & Credit System, Team Mode, Vote-to-Kick, fair cryptographic dice, and AI bots.',
    path: '/faq',
    jsonLd: FAQ_PAGE_JSONLD,
  },
  '/about': {
    title: 'About CapitalLoop — Free Online Monopoly Alternative',
    description:
      'About CapitalLoop — a 100% free Monopoly-style multiplayer board game built with zero paywalls, 3 unlocked boards, fair server dice, Team Mode, Bank Loans, private rooms, and smart AI bots.',
    path: '/about',
  },
  '/privacy': {
    title: 'Privacy Policy | CapitalLoop',
    description:
      'CapitalLoop Privacy Policy: optional accounts, minimal data processing, no ad trackers, guest play fully supported, and how profile stats and account deletion work.',
    path: '/privacy',
  },
  '/terms': {
    title: 'Terms & Conditions | CapitalLoop',
    description:
      'CapitalLoop Terms & Conditions: acceptable use, fair server-authoritative play, Vote-to-Kick, fictional in-game currency and loans with no real-money prizes, intellectual property, and liability limits.',
    path: '/terms',
  },
  '/contact': {
    title: 'Contact Us | CapitalLoop',
    description:
      'Contact CapitalLoop for feedback, bug reports, privacy or legal questions and partnership inquiries. We respond within 3-5 business days.',
    path: '/contact',
  },
  '/disclaimer': {
    title: 'Disclaimer | CapitalLoop',
    description:
      'CapitalLoop Disclaimer: entertainment only, fictional in-game currency and bank loans, no real-money prizes, no professional advice, brand and country references are flavor only.',
    path: '/disclaimer',
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceMetaTag(
  html: string,
  attr: 'name' | 'property',
  key: string,
  content: string,
): string {
  const safeAttr = escapeRegexLiteral(attr);
  const safeKey = escapeRegexLiteral(key);
  const regex = new RegExp(
    `<meta\\s+[^>]*${safeAttr}=["']${safeKey}["'][^>]*>`,
    'i',
  );
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  return regex.test(html) ? html.replace(regex, tag) : html;
}

/**
 * Produces the SEO-optimized HTML for a route, or the unmodified default
 * index for non-SEO routes (in-game pages, join links, unknown paths).
 */
export function renderSpaHtml(indexHtml: string, routePath: string | null): string | null {
  if (routePath === null) return null;
  const normalized =
    routePath.length > 1 && routePath.endsWith('/') ? routePath.slice(0, -1) : routePath;
  const seo = SEO_ROUTE_META[normalized];
  if (!seo || !indexHtml.includes('<head>')) return null;

  const canonicalUrl = `${SITE_URL}${normalized === '/' ? '' : normalized}`;
  let html = indexHtml;

  // <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);

  // Description, Open Graph & Twitter tags
  html = replaceMetaTag(html, 'name', 'description', seo.description);
  html = replaceMetaTag(html, 'property', 'og:url', canonicalUrl);
  html = replaceMetaTag(html, 'property', 'og:title', seo.title);
  html = replaceMetaTag(html, 'property', 'og:description', seo.description);
  html = replaceMetaTag(html, 'property', 'og:type', 'website');
  html = replaceMetaTag(html, 'property', 'og:image', OG_IMAGE);
  html = replaceMetaTag(html, 'name', 'twitter:title', seo.title);
  html = replaceMetaTag(html, 'name', 'twitter:description', seo.description);
  html = replaceMetaTag(html, 'name', 'twitter:image', OG_IMAGE);

  // Canonical link
  html = html.replace(
    /<link\s+[^>]*rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${canonicalUrl}" />`,
  );

  // Strip existing JSON-LD scripts and inject one clean, valid block for this route
  const jsonLd = seo.jsonLd ?? DEFAULT_GAME_JSONLD;
  const scriptTag = `<script type="application/ld+json">\n${jsonLd}\n    </script>`;
  const jsonLdRegex = /<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi;
  if (jsonLdRegex.test(html)) {
    let replaced = false;
    html = html.replace(jsonLdRegex, () => {
      if (replaced) return '';
      replaced = true;
      return scriptTag;
    });
  } else {
    html = html.replace('</head>', `    ${scriptTag}\n  </head>`);
  }

  return html;
}
