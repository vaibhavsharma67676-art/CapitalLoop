import { useEffect } from 'react';
import { SiteHeader } from '../components/SiteHeader';
import { applySeoMeta } from '../services/seo';
import type { ThemeMode } from '../types/theme';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { AboutPage } from './AboutPage';
import { ContactPage } from './ContactPage';
import { DisclaimerPage } from './DisclaimerPage';
import { FaqPage } from './FaqPage';
import { PrivacyPage } from './PrivacyPage';
import { TermsPage } from './TermsPage';

interface PublicPagesRouterProps {
  path: string; // e.g. "/faq", "/privacy", "/about", "/contact", "/terms", "/disclaimer"
  themeMode: ThemeMode;
  onToggleTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
  onNavigateHome: () => void;
}

const SEO_BY_PATH: Record<
  string,
  { title: string; description: string }
> = {
  '/faq': {
    title: 'FAQ — Frequently Asked Questions',
    description:
      'CapitalLoop FAQ: how to play as a guest without Google login, create private rooms, use Play Online matchmaking, choose boards, play against AI bots, and understand fair-play guarantees.',
  },
  '/privacy': {
    title: 'Privacy Policy',
    description:
      'CapitalLoop Privacy Policy: no mandatory Google login, no accounts, no ad trackers. Only minimal ephemeral data is processed to run live multiplayer rooms. Guest play is fully supported.',
  },
  '/terms': {
    title: 'Terms & Conditions',
    description:
      'CapitalLoop Terms & Conditions: acceptable use, fair server-authoritative play, fictional in-game currency with no real-money prizes, intellectual property, and limitation of liability.',
  },
  '/about': {
    title: 'About CapitalLoop',
    description:
      'About CapitalLoop — a premium purple-blue luxury dark themed multiplayer strategy board game with three unique boards (Global World, Corporate Empire, Wealth & Luxury), Play Online matchmaking, private rooms, and AI bots.',
  },
  '/contact': {
    title: 'Contact Us',
    description:
      'Contact CapitalLoop for general feedback, bug reports, privacy or legal questions, and partnership inquiries. We respond within 3-5 business days.',
  },
  '/disclaimer': {
    title: 'Disclaimer',
    description:
      'CapitalLoop Disclaimer: entertainment only with fictional in-game currency, no real-money prizes, no professional advice, brand/country references are flavor only, and limitation of liability.',
  },
};

/**
 * Routes the six public trust & legal pages based on window.location.pathname.
 * Each page gets a unique SEO title + meta description + canonical URL set via
 * the seo service. Renders the premium site header at the top.
 */
export function PublicPagesRouter({
  path,
  themeMode,
  onToggleTheme,
  onOpenInfo,
  onNavigateHome,
}: PublicPagesRouterProps) {
  const seo: { title: string; description: string } = SEO_BY_PATH[path] ?? SEO_BY_PATH['/faq']!;

  useEffect(() => {
    applySeoMeta({
      title: seo.title,
      description: seo.description,
      path,
    });
    // Scroll to top on route change (or to anchor if present)
    if (typeof window !== 'undefined') {
      const hash = window.location.hash;
      if (hash) {
        const el = document.querySelector(hash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [seo, path]);

  const openRules = () => onOpenInfo('rules');

  let pageContent;
  switch (path) {
    case '/privacy':
      pageContent = <PrivacyPage onOpenRules={openRules} />;
      break;
    case '/terms':
      pageContent = <TermsPage onOpenRules={openRules} />;
      break;
    case '/about':
      pageContent = <AboutPage onOpenRules={openRules} />;
      break;
    case '/contact':
      pageContent = <ContactPage onOpenRules={openRules} />;
      break;
    case '/disclaimer':
      pageContent = <DisclaimerPage onOpenRules={openRules} />;
      break;
    case '/faq':
    default:
      pageContent = <FaqPage onOpenRules={openRules} />;
      break;
  }

  return (
    <>
      <SiteHeader
        themeMode={themeMode}
        onToggleTheme={onToggleTheme}
        onOpenInfo={() => onOpenInfo('about')}
        onNavigateHome={onNavigateHome}
      />
      {pageContent}
    </>
  );
}

const PUBLIC_PATHS = new Set(['/faq', '/privacy', '/terms', '/about', '/contact', '/disclaimer']);

export function isPublicLegalPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}
