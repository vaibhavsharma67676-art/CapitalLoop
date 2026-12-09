import type { ReactNode } from 'react';
import { SiteFooter } from '../components/SiteFooter';

interface LegalLayoutProps {
  title: string;
  updatedLabel: string;
  children: ReactNode;
  onOpenRules?: () => void;
}

/**
 * Shared premium layout for all trust & legal pages.
 * Renders a back-to-home link, H1 title, "last updated" line, the page body,
 * and the site-wide footer.
 */
export function LegalLayout({ title, updatedLabel, children, onOpenRules }: LegalLayoutProps) {
  return (
    <div className="legal-page">
      <div className="legal-page-inner">
        <a className="legal-back-link" href="/" aria-label="Back to CapitalLoop home">
          &larr; Back to Home
        </a>
        <h1>{title}</h1>
        <p className="legal-updated">{updatedLabel}</p>
        {children}
      </div>
      <SiteFooter onOpenRules={onOpenRules} />
    </div>
  );
}
