import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/**
 * The footer carries the product's honest limits (PRD §6): this is a
 * register and a guide, not a submission portal.
 */
export const PublicFooter: React.FC = () => {
  const { t } = useTranslation();
  return (
    <footer className="hair-top bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-sanction font-display text-sm font-bold text-white">
              BA
            </span>
            <span className="font-display text-[0.9375rem] font-semibold text-ink">BharatAssist AI</span>
          </div>
          <p className="mt-3 text-[0.875rem] leading-relaxed text-ink-2">
            {t('publicSite.intro')}
          </p>
        </div>

        <div>
          <h2 className="register mb-3">{t('publicSite.navHeading')}</h2>
          <ul className="space-y-2 text-[0.875rem]">
            <li>
              <a href="#who" className="text-ink-2 hover:text-sanction">
                {t('publicSite.who')}
              </a>
            </li>
            <li>
              <a href="#benefits" className="text-ink-2 hover:text-sanction">
                {t('publicSite.benefits')}
              </a>
            </li>
            <li>
              <a href="#how" className="text-ink-2 hover:text-sanction">
                {t('publicSite.how')}
              </a>
            </li>
            <li>
              <a href="#languages" className="text-ink-2 hover:text-sanction">
                {t('publicSite.languages')}
              </a>
            </li>
            <li>
              <a href="#questions" className="text-ink-2 hover:text-sanction">
                {t('publicSite.questions')}
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="register mb-3">{t('publicSite.account')}</h2>
          <ul className="space-y-2 text-[0.875rem]">
            <li>
              <Link to="/login" className="text-ink-2 hover:text-sanction">
                {t('publicSite.signIn')}
              </Link>
            </li>
            <li>
              <Link to="/signup" className="text-ink-2 hover:text-sanction">
                {t('login.createAccountBtn')}
              </Link>
            </li>
            <li>
              <Link to="/search" className="text-ink-2 hover:text-sanction">
                {t('publicSite.openRegister')}
              </Link>
            </li>
          </ul>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-3">
            {t('publicSite.accountNote')}
          </p>
        </div>

        <div>
          <h2 className="register mb-3">{t('publicSite.limitsHeading')}</h2>
          <p className="text-[0.875rem] leading-relaxed text-ink-2">
            {t('publicSite.limitsBody')}
          </p>
        </div>
      </div>

      <div className="hair-top mt-10 flex flex-wrap items-center justify-between gap-3 pt-6">
        <p className="register">
          {t('publicSite.sourceNote')}
        </p>
        <p className="register">© {new Date().getFullYear()} BharatAssist AI</p>
      </div>
      </div>
    </footer>
  );
};
