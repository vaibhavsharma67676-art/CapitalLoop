/**
 * Lightweight SEO utility — sets document title, meta description, canonical
 * URL, Open Graph and Twitter tags whenever the route changes. Avoids any
 * external library. (Server-side SEO injection for first-load crawlers lives
 * in server/src/seo/spaSeo.ts.)
 */

interface SeoMetaInput {
  title: string;
  description: string;
  path: string; // e.g. "/faq"
  ogType?: 'website' | 'article';
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const BASE_TITLE = 'CapitalLoop — Premium Multiplayer Strategy Board Game';

export function applySeoMeta(input: SeoMetaInput): void {
  const { title, description, path, ogType = 'website' } = input;
  const fullTitle = title.includes('CapitalLoop') ? title : `${title} | CapitalLoop`;
  document.title = fullTitle;

  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', fullTitle);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:image', '/og-image.png');
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', fullTitle);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', '/og-image.png');

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://capitalloop.game';
  const canonical = `${origin}${path === '/' ? '' : path}`;
  upsertLink('canonical', canonical);
  upsertMeta('property', 'og:url', canonical);
}

export function resetSeoMetaToHome(): void {
  applySeoMeta({
    title: BASE_TITLE,
    description:
      'CapitalLoop — a premium multiplayer strategy board game with 3 unique boards, fair cryptographic dice, private rooms, Play Online matchmaking, AI bots and any-emoji player tokens. Play instantly as a guest — free optional account adds XP levels, stats and the live leaderboard.',
    path: '/',
  });
}
