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
const SITE_URL = 'https://capitalloop.game';
const OG_IMAGE = `${SITE_URL}/og-image.svg`;

const FAQ_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Do I need an account to play CapitalLoop?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. You can play instantly as a guest — Quick Match, private rooms and AI bots all work without signing up. Creating a free account only adds persistent stats, XP levels, match history and leaderboard ranking.',
        },
      },
      {
        '@type': 'Question',
        name: 'Is CapitalLoop free to play?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. CapitalLoop is completely free with fictional in-game currency only. There are no real-money prizes, ads or paywalls.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can I play with friends in a private room?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Create a private room, share the 5-character invite code or link, and play together on any of the three boards. The host can add AI bots, customize rules and lock the room.',
        },
      },
      {
        '@type': 'Question',
        name: 'Is the dice roll fair?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. The server is fully authoritative and rolls dice with cryptographic randomness (crypto.randomInt). No client can influence rolls, rent or any game outcome.',
        },
      },
      {
        '@type': 'Question',
        name: 'Which boards can I play?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Three premium boards: Global World Edition (22 iconic cities), Corporate Empire Edition (22 global industries) and Wealth & Luxury Empire (22 prestige assets).',
        },
      },
      {
        '@type': 'Question',
        name: 'Does CapitalLoop work on mobile?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. The game is mobile-first and works on phones, tablets and desktop browsers in portrait and landscape orientations.',
        },
      },
    ],
  },
  null,
  2,
);

const WEBSITE_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description:
      'Premium multiplayer strategy board game with three unique boards, Play Online matchmaking, private rooms, fair cryptographic dice and AI bots.',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/leaderboard`,
      'query-input': 'required name=search_term_string',
    },
  },
  null,
  2,
);

const VIDEOGAME_JSONLD = JSON.stringify(
  {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description:
      'Multiplayer Monopoly-style strategy board game with 3 unique boards, Play Online matchmaking, private rooms, AI bots and fair cryptographic dice.',
    genre: ['Strategy', 'Board Game', 'Multiplayer'],
    gamePlatform: ['Web browser', 'Mobile web', 'Desktop web'],
    applicationCategory: 'Game',
    playMode: ['MultiPlayer', 'SinglePlayer'],
    numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 8 },
    author: { '@type': 'Person', name: 'Vaibhav Kumar Sharma' },
    publisher: { '@type': 'Person', name: 'Vaibhav Kumar Sharma' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    operatingSystem: 'Any modern web browser',
    image: OG_IMAGE,
    inLanguage: 'en',
  },
  null,
  2,
);

export const SEO_ROUTE_META: Record<string, RouteSeo> = {
  '/': {
    title: 'CapitalLoop — Premium Multiplayer Strategy Board Game',
    description:
      'Play CapitalLoop free: a premium multiplayer Monopoly-style strategy board game with 3 unique boards, Play Online matchmaking, private rooms, fair cryptographic dice and smart AI bots. Play instantly as a guest — no login required.',
    path: '/',
    jsonLd: `${VIDEOGAME_JSONLD}\n${WEBSITE_JSONLD}`,
  },
  '/leaderboard': {
    title: 'Live Leaderboard — Top CapitalLoop Players',
    description:
      'CapitalLoop live leaderboard: top players by wins, XP level and win rate. Climb the ranks by winning matches — all rankings are 100% server-validated and cheat-proof.',
    path: '/leaderboard',
  },
  '/how-to-play': {
    title: 'How to Play CapitalLoop — Step-by-Step Guide',
    description:
      'Learn how to play CapitalLoop in minutes: create or join a room, roll the dice, buy properties, charge rent, build houses & hotels, trade, mortgage and bankrupt your rivals to win.',
    path: '/how-to-play',
  },
  '/rules': {
    title: 'Complete Game Rules — CapitalLoop',
    description:
      'The complete, engine-accurate rules of CapitalLoop: turn sequence, timers & extra time, dice and movement, rent math, auctions, trading, mortgages, bankruptcy, taxes and victory conditions.',
    path: '/rules',
  },
  '/faq': {
    title: 'FAQ — Frequently Asked Questions | CapitalLoop',
    description:
      'CapitalLoop FAQ: guest play without login, private rooms, Play Online matchmaking, AI bots, boards, fairness, accounts, XP levels, leaderboard and safety.',
    path: '/faq',
    jsonLd: FAQ_JSONLD,
  },
  '/about': {
    title: 'About CapitalLoop',
    description:
      'About CapitalLoop — a premium multiplayer strategy board game with three unique boards (Global World, Corporate Empire, Wealth & Luxury), Play Online matchmaking, private rooms and AI bots.',
    path: '/about',
  },
  '/privacy': {
    title: 'Privacy Policy | CapitalLoop',
    description:
      'CapitalLoop Privacy Policy: optional accounts, minimal data processing, no ad trackers, guest play fully supported, and how uploaded profile pictures and stats are stored.',
    path: '/privacy',
  },
  '/terms': {
    title: 'Terms & Conditions | CapitalLoop',
    description:
      'CapitalLoop Terms & Conditions: acceptable use, fair server-authoritative play, fictional in-game currency with no real-money prizes, intellectual property and liability limits.',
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
      'CapitalLoop Disclaimer: entertainment only, fictional in-game currency, no real-money prizes, no professional advice, brand and country references are flavor only.',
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

function replaceMetaTag(html: string, attr: 'name' | 'property', key: string, content: string): string {
  const regex = new RegExp(
    `<meta\\s+${attr}=["']${key}["'][^>]*>`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'i',
  );
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}">`;
  return regex.test(html) ? html.replace(regex, tag) : html;
}

/**
 * Produces the SEO-optimized HTML for a route, or the unmodified default
 * index for non-SEO routes (in-game pages, join links, unknown paths).
 */
export function renderSpaHtml(indexHtml: string, routePath: string | null): string | null {
  if (routePath === null) return null;
  const normalized = routePath.length > 1 && routePath.endsWith('/')
    ? routePath.slice(0, -1)
    : routePath;
  const seo = SEO_ROUTE_META[normalized];
  if (!seo || !indexHtml.includes('<head>')) return null;

  let html = indexHtml;

  // <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(seo.title)}</title>`);

  // Meta description
  html = replaceMetaTag(html, 'name', 'description', seo.description);

  // Canonical + og:url (use absolute site URL for crawler consistency)
  html = html.replace(
    /<link\s+rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${SITE_URL}${normalized === '/' ? '' : normalized}">`,
  );
  html = replaceMetaTag(html, 'property', 'og:url', `${SITE_URL}${normalized === '/' ? '' : normalized}`);
  html = replaceMetaTag(html, 'property', 'og:title', seo.title);
  html = replaceMetaTag(html, 'property', 'og:description', seo.description);
  html = replaceMetaTag(html, 'property', 'og:type', 'website');
  html = replaceMetaTag(html, 'name', 'twitter:title', seo.title);
  html = replaceMetaTag(html, 'name', 'twitter:description', seo.description);

  // Per-route JSON-LD (replace the default WebApplication block if present).
  const jsonLd = seo.jsonLd ? seo.jsonLd : VIDEOGAME_JSONLD;
  const scriptTag =
    `<script type="application/ld+json">\n${jsonLd}\n    </script>`;
  html = html.replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/, scriptTag);

  return html;
}
