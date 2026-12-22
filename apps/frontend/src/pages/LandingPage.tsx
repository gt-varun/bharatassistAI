import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ListChecks,
  Mic,
  Search,
  ShieldCheck,
  FileText,
  Languages as LanguagesIcon
} from 'lucide-react';
import type { Scheme } from '@bharatassist/shared-types';
import { apiClient } from '../api/client';
import { PublicHeader } from '../components/layout/PublicHeader';
import { PublicFooter } from '../components/layout/PublicFooter';
import { SchemeRecord } from '../components/scheme/SchemeRecord';
import { QuickMatchDialog } from '../components/QuickMatchDialog';
import { Button } from '../components/ui/button';
import { Skeleton } from '../components/ui/skeleton';
import { SEGMENTS, BENEFIT_TYPES } from '../lib/taxonomy';
import { ALL_LANGUAGES } from '../i18n/config';
import { AccessModePrompt } from '../components/access/AccessModePrompt';

/** The journey is a real sequence, so it is numbered. */
const STEP_KEYS = ['step1', 'step2', 'step3', 'step4'];

const FAQ_KEYS = ['faq1', 'faq2', 'faq3', 'faq4', 'faq5', 'faq6'];

export const LandingPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [quickMatchOpen, setQuickMatchOpen] = useState(false);

  const { data: recent, isLoading: recentLoading } = useQuery<Scheme[]>({
    queryKey: ['landing-recent'],
    queryFn: async () => {
      const res = await apiClient.get('/schemes', { params: { limit: 3 } });
      return res.data?.data ?? [];
    },
    staleTime: 5 * 60 * 1000
  });

  // Scheme discovery is public. Account-specific actions prompt for sign-in
  // only when the visitor chooses to save or manage personal information.
  const enter = (intended: string) => navigate(intended);

  const runSearch = (e: React.FormEvent) => {
    e.preventDefault();
    enter(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search');
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <a href="#main" className="skip-link">
        {t('nav.skipToContent')}
      </a>
      <PublicHeader />

      <main id="main" className="flex-1">
        {/* Familiar landing-page choices are prominent before the register detail. */}
        <section id="home" className="relative overflow-hidden bg-[#fffdf7]">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-400 via-white to-green-600" />
          <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:px-8">
            <div className="grid min-w-0 overflow-hidden rounded-[1.5rem] border border-[#e7e4dc] bg-white shadow-[0_12px_42px_rgba(24,39,34,0.08)] lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.92fr)]">
              <div className="relative z-10 flex min-w-0 flex-col justify-center p-5 sm:p-8 lg:p-11">
                <p className="register-strong flex items-center gap-2 text-sanction">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-sanction" />
                  {t('landing.eyebrow')}
                </p>
                <h1 className="mt-3 max-w-xl text-balance font-display text-[2rem] font-bold leading-[1.1] tracking-[-0.035em] text-ink sm:text-[2.4rem] lg:text-[2.7rem]">
                  {t('landing.titleLine1')} <span className="text-sanction">{t('landing.titleLine2')}</span>
                </h1>
                <p className="mt-4 max-w-lg text-pretty text-[0.975rem] leading-relaxed text-ink-2 sm:text-[1.0625rem]">
                  {t('landing.desc')}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button size="lg" onClick={() => enter('/search')} className="rounded-full bg-[#07583f] hover:bg-[#064a35]">
                    <Search className="h-4 w-4" />
                    {t('common.findSchemes')}
                  </Button>
                  <Button variant="outline" size="lg" asChild className="rounded-full border-rule-strong">
                    <Link to="/assistant">
                      <Mic className="h-4 w-4 text-sanction" />
                      {t('assistant.eyebrow')}
                    </Link>
                  </Button>
                </div>
              </div>
              <figure className="relative min-h-48 overflow-hidden bg-[#e7eee6] sm:min-h-64 lg:min-h-[25rem]">
                <img
                  src="/images/family-scheme-guide.webp"
                  alt={t('landing.familyImageAlt')}
                  className="absolute inset-0 h-full w-full object-cover object-[62%_center]"
                  width="1774"
                  height="887"
                  decoding="async"
                />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#103d31]/30 via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-transparent lg:to-white/15" />
                <figcaption className="absolute inset-x-3 bottom-3 rounded-xl border border-white/70 bg-white/90 px-3.5 py-2.5 text-xs leading-relaxed text-ink shadow-card backdrop-blur sm:inset-x-auto sm:right-4 sm:max-w-[18rem] sm:text-sm">
                  {t('landing.familyImageCaption')}
                </figcaption>
              </figure>
            </div>

            <form onSubmit={runSearch} className="mx-auto mt-5 max-w-3xl" role="search">
              <label htmlFor="hero-search" className="sr-only">{t('landing.searchLabel')}</label>
              <div className="flex min-w-0 items-center gap-2 rounded-full border border-rule bg-white p-1.5 pl-4 shadow-[0_5px_20px_rgba(24,39,34,0.07)] focus-within:border-sanction focus-within:ring-2 focus-within:ring-sanction/15">
                <Search className="h-5 w-5 shrink-0 text-ink-3" aria-hidden />
                <input
                  id="hero-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-11 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-ink-4 sm:text-base"
                  placeholder={t('landing.searchPlaceholder')}
                  autoComplete="off"
                />
                <Button type="submit" size="icon" aria-label={t('common.findSchemes')} className="h-10 w-10 shrink-0 rounded-full bg-[#07583f] hover:bg-[#064a35]">
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </form>

            <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5">
              <button type="button" onClick={() => setQuickMatchOpen(true)} className="flex min-h-16 items-center gap-2 rounded-xl border border-rule bg-white px-3 py-2.5 text-left transition hover:border-sanction-edge hover:bg-sanction-tint/40">
                <Search className="h-5 w-5 shrink-0 text-[#16834d]" />
                <span className="text-xs font-semibold text-ink sm:text-sm">{t('common.findSchemes')}</span>
              </button>
              <button type="button" onClick={() => setQuickMatchOpen(true)} className="flex min-h-16 items-center gap-2 rounded-xl border border-rule bg-white px-3 py-2.5 text-left transition hover:border-sanction-edge hover:bg-sanction-tint/40">
                <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-600" />
                <span className="text-xs font-semibold text-ink sm:text-sm">{t('eligibility.ui.eyebrow')}</span>
              </button>
              <button type="button" onClick={() => enter('/dashboard')} className="flex min-h-16 items-center gap-2 rounded-xl border border-rule bg-white px-3 py-2.5 text-left transition hover:border-sanction-edge hover:bg-sanction-tint/40">
                <FileText className="h-5 w-5 shrink-0 text-blue-600" />
                <span className="text-xs font-semibold text-ink sm:text-sm">{t('nav.documents')}</span>
              </button>
              <button type="button" onClick={() => enter('/search')} className="flex min-h-16 items-center gap-2 rounded-xl border border-rule bg-white px-3 py-2.5 text-left transition hover:border-sanction-edge hover:bg-sanction-tint/40">
                <ListChecks className="h-5 w-5 shrink-0 text-orange-600" />
                <span className="text-xs font-semibold text-ink sm:text-sm">{t('schemeDetails.howToApply')}</span>
              </button>
              <Link to="/assistant" className="col-span-2 flex min-h-16 items-center gap-2 rounded-xl border border-[#07583f] bg-[#07583f] px-3 py-2.5 text-left text-white transition hover:bg-[#064a35] sm:col-span-4 lg:col-span-1">
                <Mic className="h-5 w-5 shrink-0" />
                <span className="text-xs font-semibold sm:text-sm">{t('assistant.title')}</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ---------------- Who are you: the register index --------------- */}
        <section id="who" className="hair-top scroll-mt-16 bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="register mb-1.5">{t('categories.eyebrow')}</p>
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
                  {t('categories.title')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => enter('/categories')}
                className="text-[0.875rem] font-medium text-sanction underline-offset-4 hover:underline"
              >
                {t('landing.allCategories')}
              </button>
            </div>

            <ul className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
              {SEGMENTS.map((segment) => {
                const Icon = segment.icon;
                return (
                  <li key={segment.slug}>
                    <button
                      type="button"
                      onClick={() => enter(`/categories/${segment.slug}`)}
                      className={`group flex min-h-[4.75rem] h-full w-full items-center gap-2.5 rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-px hover:shadow-card sm:gap-3 sm:p-3.5 ${[
                        'border-green-100 bg-green-50/80 hover:border-green-200',
                        'border-blue-100 bg-blue-50/80 hover:border-blue-200',
                        'border-orange-100 bg-orange-50/80 hover:border-orange-200',
                        'border-violet-100 bg-violet-50/80 hover:border-violet-200',
                        'border-pink-100 bg-pink-50/80 hover:border-pink-200',
                        'border-purple-100 bg-purple-50/80 hover:border-purple-200',
                        'border-amber-100 bg-amber-50/80 hover:border-amber-200'
                      ][SEGMENTS.indexOf(segment) % 7]}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/80 shadow-sm">
                        <Icon
                          className="h-5 w-5 text-sanction transition-colors"
                          strokeWidth={1.6}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[0.8125rem] font-semibold leading-snug text-ink sm:text-[0.875rem]">
                          {t(segment.labelKey)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ---------------- What you actually receive --------------------- */}
        <section id="benefits" className="hair-top scroll-mt-16">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <p className="register mb-1.5">{t('landing.benefitsEyebrow')}</p>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {t('landing.benefitsTitle')}
            </h2>
            <p className="mt-3 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-2">
              {t('landing.benefitsDesc')}
            </p>

            <ul className="mt-8 grid gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-5">
              {BENEFIT_TYPES.map((benefit) => {
                const Icon = benefit.icon;
                return (
                  <li key={benefit.slug} className="bg-surface p-5">
                    <Icon className="h-5 w-5 text-sanction" strokeWidth={1.6} />
                    <h3 className="mt-3 font-display text-[0.9375rem] font-semibold text-ink">
                      {t(benefit.labelKey)}
                    </h3>
                    <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-3">
                      {t(benefit.blurbKey)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* ---------------- The register, live ---------------------------- */}
        <section className="hair-top bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            {/*
                An explicit `minmax(0, 1fr)` even for the single-column phone
                layout. Without a template the implicit track is `auto`,
                whose minimum is its content's min-content — and a scheme
                record contains a department name set in nowrap for
                truncation. That one string then sets a ~530px floor for the
                whole section, and the page bleeds off the side of a phone.
                `minmax(0, …)` lets the track shrink so the truncation can
                do its job.
              */}
              <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
              <div>
                <p className="register mb-1.5">{t('landing.liveEyebrow')}</p>
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
                  {t('landing.liveTitle')}
                </h2>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-2">
                  {t('landing.liveDesc')}
                </p>
                <Button variant="outline" size="sm" className="mt-5" onClick={() => enter('/search')}>
                  {t('landing.openFullRegister')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-3">
                {recentLoading &&
                  Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="record p-5">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="mt-3 h-5 w-2/3" />
                      <Skeleton className="mt-2 h-4 w-full" />
                    </div>
                  ))}

                {!recentLoading &&
                  recent?.map((scheme) => <SchemeRecord key={scheme.slug} scheme={scheme} />)}

                {!recentLoading && !recent?.length && (
                  <p className="rounded-lg border border-dashed border-rule-strong p-6 text-[0.875rem] text-ink-2">
                    {t('landing.registerUnreachable')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- How it works: a real sequence ----------------- */}
        <section id="how" className="hair-top scroll-mt-16">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <p className="register mb-1.5">{t('landing.howEyebrow')}</p>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {t('landing.howTitle')}
            </h2>

            <ol className="mt-8 grid gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
              {STEP_KEYS.map((step, i) => (
                <li key={step} className="bg-surface p-5">
                  <span className="font-mono text-[0.8125rem] font-medium text-sanction">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 className="mt-2 font-display text-[1rem] font-semibold text-ink">
                    {t(`landing.${step}Title`)}
                  </h3>
                  <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-2">
                    {t(`landing.${step}Body`)}
                  </p>
                </li>
              ))}
            </ol>

            {/* The limits, stated on the way in rather than in the footer. */}
            <div className="mt-8 grid gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-3">
              <div className="bg-surface p-5">
                <ShieldCheck className="h-5 w-5 text-sanction" strokeWidth={1.6} />
                <h3 className="mt-3 font-display text-[0.9375rem] font-semibold text-ink">
                  {t('landing.limit1Title')}
                </h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-3">
                  {t('landing.limit1Body')}
                </p>
              </div>
              <div className="bg-surface p-5">
                <FileText className="h-5 w-5 text-sanction" strokeWidth={1.6} />
                <h3 className="mt-3 font-display text-[0.9375rem] font-semibold text-ink">
                  {t('landing.limit2Title')}
                </h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-3">
                  {t('landing.limit2Body')}
                </p>
              </div>
              <div className="bg-surface p-5">
                <LanguagesIcon className="h-5 w-5 text-sanction" strokeWidth={1.6} />
                <h3 className="mt-3 font-display text-[0.9375rem] font-semibold text-ink">
                  {t('landing.limit3Title')}
                </h3>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-3">
                  {t('landing.limit3Body', { count: ALL_LANGUAGES.length })}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------- Languages ------------------------------------- */}
        <section id="languages" className="hair-top scroll-mt-16 bg-surface">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-center">
              <div>
                <p className="register mb-1.5">{t('landing.langEyebrow')}</p>
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
                  {t('landing.langTitle', { count: ALL_LANGUAGES.length })}
                </h2>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-2">
                  {t('landing.langDesc')}
                </p>
              </div>

              <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-rule bg-rule sm:grid-cols-3 lg:grid-cols-4">
                {ALL_LANGUAGES.map((lang) => (
                  <li key={lang.code} className="bg-surface px-4 py-3.5">
                    <p
                      className="font-display text-[1rem] font-semibold text-ink"
                      lang={lang.code}
                      dir={lang.rtl ? 'rtl' : undefined}
                    >
                      {lang.nativeName}
                    </p>
                    <p className="register mt-0.5">{lang.name}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ---------------- Questions ------------------------------------- */}
        <section id="questions" className="hair-top scroll-mt-16">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <p className="register mb-1.5">{t('landing.faqEyebrow')}</p>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {t('landing.faqTitle')}
            </h2>

            <dl className="mt-8 grid gap-x-10 gap-y-7 md:grid-cols-2">
              {FAQ_KEYS.map((faq) => (
                <div key={faq} className="hair-top pt-5">
                  <dt className="font-display text-[1rem] font-semibold text-ink">
                    {t(`landing.${faq}Q`)}
                  </dt>
                  <dd className="mt-2 text-[0.875rem] leading-relaxed text-ink-2">
                    {t(`landing.${faq}A`)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ---------------- Closing prompt -------------------------------- */}
        <section className="hair-top">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-lg border border-sanction-edge bg-sanction-tint p-6 sm:p-8">
              <div className="max-w-lg">
                <h2 className="font-display text-xl font-semibold text-sanction-deep">
                  {t('landing.closingTitle')}
                </h2>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-sanction-deep/80">
                  {t('landing.closingDesc')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="lg" onClick={() => setQuickMatchOpen(true)}>
                  {t('landing.answer3')}
                </Button>
                <Button size="lg" asChild>
                  <Link to="/login">
                    {t('landing.signInToBegin')}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />

      <QuickMatchDialog open={quickMatchOpen} onOpenChange={setQuickMatchOpen} />
      <AccessModePrompt />
    </div>
  );
};
