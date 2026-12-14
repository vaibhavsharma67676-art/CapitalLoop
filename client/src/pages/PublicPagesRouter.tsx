import { useEffect } from 'react';
import { SiteHeader, type HeaderUser } from '../components/SiteHeader';
import { applySeoMeta } from '../services/seo';
import type { ThemeMode } from '../types/theme';
import type { InfoModalTab } from '../modals/AboutLegalModal';
import { AboutPage } from './AboutPage';
import { ContactPage } from './ContactPage';
import { DisclaimerPage } from './DisclaimerPage';
import { FaqPage } from './FaqPage';
import { HowToPlayPage } from './HowToPlayPage';
import { PrivacyPage } from './PrivacyPage';
import { RulesPage } from './RulesPage';
import { TermsPage } from './TermsPage';

interface PublicPagesRouterProps {
  path: string; // e.g. "/faq", "/privacy", "/about", "/contact", "/terms", "/disclaimer", "/how-to-play", "/rules"
  themeMode: ThemeMode;
  user: HeaderUser | null;
  onToggleTheme: () => void;
  onOpenInfo: (tab?: InfoModalTab) => void;
  onNavigateHome: () => void;
  onOpenProfile: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

const SEO_BY_PATH: Record<string, { title: string; description: string }> = {
  '/faq': {
    title: 'FAQ — Frequently Asked Questions',
    description:
      'CapitalLoop FAQ: play free as a guest without login, create private rooms, Play Online matchmaking, Bank Loans & Credit System, Team Mode, Vote-to-Kick, AI bots, and fair-play guarantees.',
  },
  '/privacy': {
    title: 'Privacy Policy',
    description:
      'CapitalLoop Privacy Policy: optional accounts, minimal data processing, no ad trackers. Guest play is fully supported with zero signup.',
  },
  '/terms': {
    title: 'Terms & Conditions',
    description:
      'CapitalLoop Terms & Conditions: acceptable use, fair server-authoritative play, fictional in-game currency with no real-money prizes, intellectual property, and limitation of liability.',
  },
  '/about': {
    title: 'About CapitalLoop',
    description:
      'About CapitalLoop — a multiplayer strategy board game with three unique boards (Global World, Corporate Empire, Wealth & Luxury), Play Online, Team Mode, Bank Loans, private rooms, and AI bots.',
  },
  '/contact': {
    title: 'Contact Us',
    description:
      'Contact CapitalLoop for general feedback, bug reports, privacy or legal questions, and partnership inquiries. We respond within 3-5 business days.',
  },
  '/disclaimer': {
    title: 'Disclaimer',
    description:
      'CapitalLoop Disclaimer: entertainment only with fictional in-game currency and loans, no real-money prizes, no professional advice, brand/country references are flavor only, and limitation of liability.',
  },
  '/how-to-play': {
    title: 'How to Play — Step-by-Step Guide',
    description:
      'Learn how to play CapitalLoop in minutes: create or join a room, roll fair dice, complete glowing property sets, build houses & hotels, trade, use Bank Loans or Team Mode, and bankrupt rivals to win.',
  },
  '/rules': {
    title: 'Complete Game Rules',
    description:
      'The complete, engine-accurate rules of CapitalLoop: turn sequence, timers & extra time, Bank Loans & Credit System, Team Mode, Vote-to-Kick, rent math, auctions, trading, mortgages, and bankruptcy.',
  },
};

/**
 * Routes the public trust, legal & content pages based on window.location.pathname.
 * Each page gets a unique SEO title + meta description + canonical URL set via
 * the seo service, plus the premium site header at the top.
 */
export function PublicPagesRouter({
  path,
  themeMode,
  user,
  onToggleTheme,
  onOpenInfo,
  onNavigateHome,
  onOpenProfile,
  onOpenLogin,
  onLogout,
}: PublicPagesRouterProps) {
  const seo: { title: string; description: string } = SEO_BY_PATH[path] ?? SEO_BY_PATH['/faq']!;

  useEffect(() => {
    applySeoMeta({
      title: seo.title,
      description: seo.description,
      path,
    });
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
  const navigateRules = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/rules');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };
  const navigateGuide = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/how-to-play');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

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
    case '/how-to-play':
      pageContent = (
        <HowToPlayPage
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onNavigateHome={onNavigateHome}
          onOpenRules={navigateRules}
          headerUser={user}
          onOpenProfile={onOpenProfile}
          onOpenLogin={onOpenLogin}
          onLogout={onLogout}
        />
      );
      break;
    case '/rules':
      pageContent = (
        <RulesPage
          themeMode={themeMode}
          onToggleTheme={onToggleTheme}
          onNavigateHome={onNavigateHome}
          onOpenGuide={navigateGuide}
          headerUser={user}
          onOpenProfile={onOpenProfile}
          onOpenLogin={onOpenLogin}
          onLogout={onLogout}
        />
      );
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
        user={user}
        onOpenProfile={onOpenProfile}
        onOpenLogin={onOpenLogin}
        onLogout={onLogout}
      />
      {pageContent}
    </>
  );
}

const PUBLIC_PATHS = new Set([
  '/faq',
  '/privacy',
  '/terms',
  '/about',
  '/contact',
  '/disclaimer',
  '/how-to-play',
  '/rules',
]);

export function isPublicLegalPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname);
}
