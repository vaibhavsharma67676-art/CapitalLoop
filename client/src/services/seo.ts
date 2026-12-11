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
    el.setAttribute(rel, rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

const SITE_ORIGIN = 'https://playcapitalloop.xyz';
const HOME_TITLE = 'CapitalLoop – Free Monopoly Style Multiplayer Board Game Online (No Login)';
const HOME_DESCRIPTION =
  'Play CapitalLoop — a 100% free Monopoly-style multiplayer board game online with all premium features unlocked. No login, no download, no paid maps. Enjoy 3 boards, free private rooms with friends, fair cryptographic dice, team mode, anti-stall timer & smart AI bots.';

export function applySeoMeta(input: SeoMetaInput): void {
  const { title, description, path, ogType = 'website' } = input;
  const fullTitle = title.includes('CapitalLoop') ? title : `${title} | CapitalLoop`;
  document.title = fullTitle;

  const origin =
    typeof window !== 'undefined' && window.location.hostname !== 'localhost'
      ? window.location.origin
      : SITE_ORIGIN;
  const canonical = `${origin}${path === '/' ? '' : path}`;
  const ogImage = `${origin}/og-image.png`;

  upsertMeta('name', 'description', description);
  upsertMeta('property', 'og:title', fullTitle);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:image', ogImage);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', fullTitle);
  upsertMeta('name', 'twitter:description', description);
  upsertMeta('name', 'twitter:image', ogImage);
  upsertLink('canonical', canonical);
}

export function resetSeoMetaToHome(): void {
  applySeoMeta({
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    path: '/',
  });
}
