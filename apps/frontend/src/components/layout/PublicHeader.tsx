import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/button';
import { LanguageSelector } from '../ui/LanguageSelector';
import { BrandMark } from '../BrandMark';

/** Sections of the landing page itself — see LandingPage's section ids. */
const SECTIONS = [
  { href: '#home', label: 'nav.home' },
  { href: '#who', label: 'nav.categories' },
  { href: '/assistant', label: 'assistant.eyebrow' },
  { href: '#how', label: 'publicSite.how' }
];

export const PublicHeader: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2.5 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-sanction/60">
          <BrandMark className="h-8 w-8 sm:h-9 sm:w-9" />
          <span className="block whitespace-nowrap font-display text-[0.875rem] font-bold leading-tight text-ink sm:text-[0.9375rem]">
              BharatAssist <span className="rounded bg-sanction px-1 py-0.5 text-[0.65rem] text-white">AI</span>
            </span>
        </Link>

        {/* The landing page is the only surface this header serves, so the
            nav moves down the page rather than into the application.

            It appears at `lg`, not `md`: five section links alongside the
            brand, the language selector and the call to action need roughly
            900px, so on a 768–820px tablet they were overflowing the bar and
            pushing the page sideways. The same links stay in the footer at
            every width, so nothing becomes unreachable. */}
        <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label={t('nav.primary')}>
          {SECTIONS.map((section) => (
            <Link
              key={section.href}
              to={section.href}
              className="rounded px-2.5 py-1.5 text-[0.875rem] font-medium text-ink-2 transition-colors hover:bg-rule-soft hover:text-ink"
            >
              {t(section.label)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
          <LanguageSelector className="w-auto xs:w-[8.5rem] sm:w-[10rem]" />
          <Button size="sm" variant="outline" onClick={() => navigate('/login')} className="px-2.5 sm:px-3">
            {t('common.signIn')}
          </Button>
          <Button size="sm" onClick={() => navigate('/signup')} className="hidden sm:inline-flex px-2.5 sm:px-3">
            {t('login.createAccountBtn')}
          </Button>
        </div>
      </div>
    </header>
  );
};
