import { useTranslation } from 'react-i18next';
import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Building2,
  CalendarClock,
  ExternalLink,
  GitCompare,
  Globe,
  HelpCircle,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import type { Scheme } from '@bharatassist/shared-types';
import { apiClient } from '../api/client';
import { PageBody } from '../components/layout/PageHeader';
import { LevelMark, StatusMark, VerificationStamp } from '../components/scheme/RecordMarks';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/skeleton';
import { SpeakButton } from '../voice';
import { useSavedSchemes } from '../hooks/useSavedSchemes';
import { useLiveTranslation } from '../translation';
import { isValidGovDomain } from '../lib/govAllowlist';
import { benefitLabelKey, segmentLabelKey } from '../lib/taxonomy';
import { formatDate, daysUntil } from '../lib/format';
import { cn } from '../lib/utils';

/** A labelled row in the record sheet. */
const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6">
    <dt className="register pt-0.5">{label}</dt>
    <dd className="min-w-0 text-[0.9375rem] leading-relaxed text-ink [overflow-wrap:anywhere]">{children}</dd>
  </div>
);

/** Sections Person 2 fills in. Say what is coming, not "no data". */
const PendingSection: React.FC<{ title: string; body: string }> = ({ title, body }) => (
  <div className="rounded-lg border border-dashed border-rule-strong bg-surface p-6">
    <h3 className="font-display text-[0.9375rem] font-semibold text-ink">{title}</h3>
    <p className="mt-1.5 max-w-xl text-[0.875rem] leading-relaxed text-ink-2">{body}</p>
  </div>
);

const FALLBACK_APPLICATION_STEPS = [
  'Open the official application website linked on this page.',
  'Create an account or sign in, then find this scheme by its name.',
  'Read the scheme instructions and complete each required form field.',
  'Upload the documents requested by the official application form.',
  'Review the details, submit the form, and save the acknowledgement number.'
];

export const SchemeDetailsPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { idOrSlug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { isSaved, toggle } = useSavedSchemes();

  const { data: scheme, isLoading, isError } = useQuery<Scheme>({
    queryKey: ['scheme', idOrSlug],
    queryFn: async () => {
      const res = await apiClient.get(`/schemes/${idOrSlug}`);
      return res.data?.data;
    }
  });

  const { data: guidanceData } = useQuery({
    queryKey: ['guidance', idOrSlug],
    queryFn: async () => {
      const res = await apiClient.get(`/guidance/${idOrSlug}`);
      return res.data?.data;
    },
    enabled: Boolean(scheme)
  });

  const { data: similarSchemes } = useQuery<Scheme[]>({
    queryKey: ['recommendations-similar', idOrSlug],
    queryFn: async () => {
      const res = await apiClient.get(`/recommendations/similar/${idOrSlug}`);
      return res.data?.data?.schemes ?? [];
    },
    enabled: Boolean(scheme)
  });

  // Safe, generic steps are shown only when a scheme has no verified
  // field-by-field guide. These never imply scheme-specific eligibility rules.

  /*
   * The record's prose, in the reader's language.
   *
   * The API already returns stored translations where they exist; this
   * covers the case they cannot — a scheme added or amended since the last
   * `translate:schemes` run. One batched request per record, cached for the
   * session, and it hands back the English unchanged when the server has no
   * translation provider configured.
   *
   * Declared here, above the loading and error returns, because it is a
   * hook: calling it further down would change how many hooks this
   * component runs between renders.
   */
  const storedTranslation = scheme?.translations?.[i18n.language];
  const hasStoredName = storedTranslation?.verified === true && Boolean(storedTranslation.name);
  const hasStoredDescription =
    storedTranslation?.verified === true && Boolean(storedTranslation.shortDescription);
  const hasStoredEligibility =
    storedTranslation?.verified === true && Boolean(storedTranslation.eligibilitySummaryPlain);
  const detailProseSources = [
    hasStoredName ? '' : scheme?.name || '',
    hasStoredDescription ? '' : scheme?.fullDescription || scheme?.shortDescription || '',
    scheme?.benefitSummary || '',
    hasStoredEligibility ? '' : scheme?.eligibilitySummaryPlain || ''
  ];
  const supportingSources = React.useMemo(() => {
    if (!scheme) return [];
    const fieldText = (fields: any[] = []) => fields.flatMap((field) => [field.fieldName, field.instructions]);
    return [
      scheme.department,
      scheme.state || '',
      ...(scheme.eligibilityRules?.state || []),
      ...(scheme.eligibilityRules?.occupationCategory || []),
      scheme.eligibilityRules?.genderRestriction || '',
      ...(scheme.requiredDocuments || []).flatMap((doc) => [doc.label, doc.howToObtain || '']),
      ...fieldText(scheme.applicationFields || []),
      ...(scheme.commonMistakes || []),
      guidanceData?.notes || '',
      ...fieldText(guidanceData?.fieldByFieldGuidance || []),
      ...FALLBACK_APPLICATION_STEPS,
      ...(guidanceData?.commonMistakes || []),
      ...(similarSchemes || []).flatMap((similar) => [
        similar.name,
        similar.shortDescription || '',
        similar.benefitSummary || ''
      ])
    ].filter(Boolean);
  }, [scheme, guidanceData, similarSchemes]);
  const { texts: localizedContent, isMachineTranslated, isTranslating } = useLiveTranslation(
    [...detailProseSources, ...supportingSources],
    { context: 'A government scheme record shown to a citizen', enabled: Boolean(scheme) }
  );
  const [localizedName, translatedDescription, benefitSummary, eligibilityPlain] = localizedContent;
  const waitingForLiveTranslation = i18n.language !== 'en' && isTranslating;
  const pendingTranslationText = t('record.translationPending');
  const displayTranslation = (source: string, translated?: string) =>
    waitingForLiveTranslation && (!translated || translated === source)
      ? pendingTranslationText
      : translated || source;
  const displayName = hasStoredName ? storedTranslation.name : displayTranslation(scheme?.name || '', localizedName);
  const description = hasStoredDescription
    ? storedTranslation.shortDescription
    : displayTranslation(scheme?.fullDescription || scheme?.shortDescription || '', translatedDescription);
  const displayBenefitSummary = displayTranslation(scheme?.benefitSummary || '', benefitSummary);
  const displayEligibility = displayTranslation(scheme?.eligibilitySummaryPlain || '', eligibilityPlain);
  const translatedSupporting = localizedContent.slice(detailProseSources.length);
  const localizeRecordText = (source?: string | null) => {
    if (!source) return '';
    const index = supportingSources.indexOf(source);
    return index >= 0 ? displayTranslation(source, translatedSupporting[index]) : source;
  };

  if (isLoading) {
    return (
      <PageBody>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-6 h-5 w-48" />
        <Skeleton className="mt-4 h-10 w-3/4" />
        <Skeleton className="mt-3 h-4 w-full max-w-xl" />
        <Skeleton className="mt-10 h-64 w-full" />
      </PageBody>
    );
  }

  if (isError || !scheme) {
    return (
      <PageBody>
        <EmptyState
          title={t('schemeDetails.notFound')}
          description={t('schemeDetails.notFoundDesc')}
          action={
            <Button variant="outline" asChild>
              <Link to="/search">{t('schemeDetails.searchRegister')}</Link>
            </Button>
          }
        />
      </PageBody>
    );
  }

  const saved = isSaved(scheme.slug);
  const portalIsOfficial = isValidGovDomain(scheme.officialPortalUrl);
  const left = daysUntil(scheme.deadline);
  const rules = scheme.eligibilityRules ?? {};

  return (
    <PageBody>
      <Link
        to="/search"
        className="mb-6 inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('schemeDetails.backToSearch')}
      </Link>

      {scheme.dataReviewStatus === 'needs_review' && (
        <p
          role="note"
          className="mt-5 rounded-lg border border-rule-strong bg-surface-sunk px-4 py-3 text-[0.875rem] leading-relaxed text-ink-2"
        >
          {t('publicSite.reviewNotice')}
        </p>
      )}

      {/*
        Three grid children, explicitly placed.

        Desktop is unchanged: the record fills the left column across both
        rows, the actions rail sits sticky on the right. But because the
        heading and the tabs are separate children, the single-column phone
        layout can put the rail *between* them — so "Check eligibility" and
        "Save" appear directly under the benefit summary instead of after
        four tabs' worth of scrolling. Nothing is duplicated or hidden; the
        same three blocks are simply ordered for the screen.
      */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] lg:gap-10">
        {/* ------------------------- The record ------------------------- */}
        <div className="order-1 min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelMark level={scheme.level} state={scheme.state} />
            <StatusMark scheme={scheme} />
          </div>

          <h1 className="mt-4 text-balance font-display text-[2rem] font-semibold leading-[1.12] tracking-[-0.025em] text-ink">
            {displayName}
          </h1>

          <p className="mt-3 flex items-center gap-2 text-[0.9375rem] text-ink-2">
            <Building2 className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.7} />
            {localizeRecordText(scheme.department)}
          </p>

          {/* The answer most people came for */}
          <div className="mt-6 rounded-lg border border-sanction-edge bg-sanction-tint p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="register text-sanction">{t('record.youReceive')}</p>
              {/* The one line most citizens came for — readable, or hearable. */}
              <SpeakButton
                text={`${displayName}. ${displayBenefitSummary || t(benefitLabelKey(scheme.benefitType))}`}
              />
            </div>
            <p className="mt-1.5 font-display text-xl font-semibold leading-snug text-sanction-deep">
              {displayBenefitSummary || t(benefitLabelKey(scheme.benefitType))}
            </p>
            {scheme.deadline && (
              <p className="mt-3 flex items-center gap-2 text-[0.875rem] text-sanction-deep/80">
                <CalendarClock className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                {left !== null && left >= 0
                  ? t('schemeDetails.applicationCloses', { date: formatDate(scheme.deadline, i18n.language), count: left })
                  : t('schemeDetails.closedOn', { date: formatDate(scheme.deadline, i18n.language) })}
              </p>
            )}
          </div>
          {isMachineTranslated && (
            <p className="mt-3 text-[0.75rem] text-ink-3">{t('record.machineTranslationNote')}</p>
          )}
          {waitingForLiveTranslation && (
            <p role="status" aria-live="polite" className="mt-3 text-[0.8125rem] leading-relaxed text-ink-3">
              {pendingTranslationText}
            </p>
          )}
        </div>

        {/* ---------------- The record, in detail ---------------- */}
        <div className="order-3 min-w-0 lg:col-start-1 lg:row-start-2">
          <Tabs defaultValue={searchParams.get('tab') === 'apply' ? 'apply' : 'overview'}>
            <TabsList>
              <TabsTrigger value="overview">{t('schemeDetails.overview')}</TabsTrigger>
              <TabsTrigger value="eligibility">{t('schemeDetails.eligibility')}</TabsTrigger>
              <TabsTrigger value="documents">{t('schemeDetails.documents')}</TabsTrigger>
              <TabsTrigger value="apply">{t('schemeDetails.howToApply')}</TabsTrigger>
            </TabsList>

            {/* ---- Overview ---- */}
            <TabsContent value="overview">
              <p className="text-[1rem] leading-[1.7] text-ink-2 text-pretty">
                {description}
              </p>

              <dl className="mt-8 divide-y divide-rule border-y border-rule">
                <Field label={t('schemeDetails.issuedBy')}>{localizeRecordText(scheme.department)}</Field>
                <Field label={t('schemeDetails.government')}>
                  {scheme.level === 'central'
                    ? t('record.central')
                    : t('schemeDetails.stateValue', { state: localizeRecordText(scheme.state) })}
                </Field>
                <Field label={t('search.segment')}>
                  {scheme.targetSegments?.length
                    ? scheme.targetSegments.map((s) => t(segmentLabelKey(s))).join(', ')
                    : t('schemeDetails.openToAllCitizens')}
                </Field>
                <Field label={t('compare.benefitType')}>{t(benefitLabelKey(scheme.benefitType))}</Field>
                <Field label={t('schemeDetails.howToApply')}>
                  {t(`schemeDetails.applicationMode.${scheme.applicationMode}`)}
                </Field>
                <Field label={t('compare.deadline')}>
                  {scheme.deadline ? formatDate(scheme.deadline, i18n.language) : t('record.openAllYear')}
                </Field>
                <Field label={t('schemeDetails.source')}>
                  <span className="font-mono text-[0.875rem]">{scheme.sourceRef || '—'}</span>
                </Field>
              </dl>
            </TabsContent>

            {/* ---- Eligibility ---- */}
            <TabsContent value="eligibility">
              {displayEligibility ? (
                <p className="text-[1rem] leading-[1.7] text-ink-2 text-pretty">
                  {displayEligibility}
                </p>
              ) : (
                <p className="text-[1rem] leading-[1.7] text-ink-2">
                  {t('schemeDetails.summaryPending')}
                </p>
              )}

              <dl className="mt-8 divide-y divide-rule border-y border-rule">
                {rules.state?.length ? (
                  <Field label={t('schemeDetails.mustLiveIn')}>
                    {rules.state.map((state: string) => localizeRecordText(state)).join(', ')}
                  </Field>
                ) : null}
                {(rules.ageMin || rules.ageMax) && (
                  <Field label={t('profile.age')}>
                    {rules.ageMin && rules.ageMax
                      ? t('schemeDetails.ageRange', { min: rules.ageMin, max: rules.ageMax })
                      : rules.ageMin
                        ? t('schemeDetails.ageMin', { min: rules.ageMin })
                        : t('schemeDetails.ageMax', { max: rules.ageMax })}
                  </Field>
                )}
                {rules.incomeMax ? (
                  <Field label={t('search.income')}>
                    {t('schemeDetails.incomeMax', { amount: Number(rules.incomeMax).toLocaleString(`${i18n.language}-IN`) })}
                  </Field>
                ) : null}
                {rules.genderRestriction ? (
                  <Field label={t('profile.gender')}>{localizeRecordText(rules.genderRestriction)}</Field>
                ) : null}
                {rules.occupationCategory?.length ? (
                  <Field label={t('profile.occupation')}>
                    {rules.occupationCategory.map((occupation: string) => localizeRecordText(occupation)).join(', ')}
                  </Field>
                ) : null}
                {rules.categoryRestriction?.length ? (
                  <Field label={t('profile.category')}>{rules.categoryRestriction.join(', ')}</Field>
                ) : null}
              </dl>

              <div className="mt-8 rounded-lg border border-sanction-edge bg-sanction-tint p-6">
                <h3 className="font-display text-[0.9375rem] font-semibold text-sanction-deep">{t('schemeDetails.checkQualification')}</h3>
                <p className="mt-1.5 max-w-xl text-[0.875rem] leading-relaxed text-sanction-deep/80">
                  {t('schemeDetails.checkQualificationDesc')}
                </p>
                <Button className="mt-4" asChild>
                  <Link to={`/eligibility?scheme=${scheme.slug}`}>
                    <Sparkles className="h-4 w-4" />
                    {t('schemeDetails.startCheck')}
                  </Link>
                </Button>
              </div>
            </TabsContent>

            {/* ---- Documents ---- */}
            <TabsContent value="documents">
              {scheme.requiredDocuments?.length ? (
                <>
                  <p className="text-[0.9375rem] leading-relaxed text-ink-2">
                    {t('schemeDetails.documentsIntro')}
                  </p>
                  <ul className="mt-6 divide-y divide-rule border-y border-rule">
                    {scheme.requiredDocuments.map((doc) => (
                      <li key={doc.label} className="py-4">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-display text-[0.9375rem] font-semibold text-ink">
                            {localizeRecordText(doc.label)}
                          </span>
                          <span
                            className={
                              doc.mandatory
                                ? 'register-strong text-seal'
                                : 'register text-ink-3'
                            }
                          >
                            {doc.mandatory ? t('checklist.required') : t('checklist.ifApplicable')}
                          </span>
                        </div>
                        {doc.howToObtain && (
                          <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-2">
                            {localizeRecordText(doc.howToObtain)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <PendingSection
                  title={t('schemeDetails.noDocs')}
                  body={t('schemeDetails.documentsPending')}
                />
              )}
            </TabsContent>

            <TabsContent value="apply">
              {/* Ready to Apply Status Banner */}
              {guidanceData && (
                <div
                  className={cn(
                    'mb-6 rounded-lg border p-5',
                    guidanceData.readyToApply
                      ? 'border-sanction-edge bg-sanction-tint text-sanction-deep'
                      : 'border-ochre-edge bg-ochre-tint text-ochre'
                  )}
                >
                  <p className="register uppercase text-xs font-bold">{t('schemeDetails.readiness')}</p>
                  <h4 className="font-display text-[1rem] font-bold mt-1">
                    {guidanceData.readyToApply
                      ? t('schemeDetails.readyToApply')
                      : localizeRecordText(guidanceData.notes) || t('schemeDetails.guidanceUnverified')}
                  </h4>
                </div>
              )}

              <section className="mb-6 rounded-lg border border-sanction-edge bg-sanction-tint p-5">
                <h3 className="font-display text-[1rem] font-semibold text-sanction-deep">{t('schemeDetails.howToApply')}</h3>
                <ol className="mt-4 space-y-3">
                  {FALLBACK_APPLICATION_STEPS.map((step, index) => (
                    <li key={step} className="flex gap-3 text-[0.875rem] leading-relaxed text-ink">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-xs font-semibold text-sanction">{index + 1}</span>
                      <span>{localizeRecordText(step)}</span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Field Guidance */}
              {(guidanceData?.fieldByFieldGuidance?.length || scheme.applicationFields?.length) ? (
                <>
                  <p className="text-[0.9375rem] leading-relaxed text-ink-2">
                    {t('schemeDetails.walkthroughDesc')}
                  </p>
                  <ol className="mt-6 divide-y divide-rule border-y border-rule">
                    {(guidanceData?.fieldByFieldGuidance || scheme.applicationFields || []).map((field: any, i: number) => (
                      <li key={field.fieldName} className="flex gap-4 py-4">
                        <span className="font-mono text-[0.8125rem] text-ink-4">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-display text-[0.9375rem] font-semibold text-ink">
                              {localizeRecordText(field.fieldName)}
                            </p>
                            {!field.mandatory && (
                              <span className="register text-ink-3">{t('schemeDetails.optionalField')}</span>
                            )}
                            {field.prefilledValue && (
                              <span className="register-strong text-micro bg-sanction-tint text-sanction px-2 py-0.5 rounded">
                                {t('schemeDetails.knownFromProfile', { value: String(field.prefilledValue) })}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[0.875rem] leading-relaxed text-ink-2">
                            {localizeRecordText(field.instructions)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <section className="rounded-lg border border-rule bg-surface p-5">
                  <h3 className="font-display text-[0.9375rem] font-semibold text-ink">{t('schemeDetails.noWalkthrough')}</h3>
                  <p className="mt-1.5 text-[0.875rem] leading-relaxed text-ink-2">{t('schemeDetails.guidancePending')}</p>
                </section>
              )}

              {/* Common Mistakes */}
              {(guidanceData?.commonMistakes?.length || scheme.commonMistakes?.length) > 0 && (
                <div className="mt-8 rounded-lg border border-ochre-edge bg-ochre-tint p-5">
                  <p className="flex items-center gap-2 register-strong text-ochre">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {t('schemeDetails.commonMistakes')}
                  </p>
                  <ul className="mt-3 space-y-2">
                    {(guidanceData?.commonMistakes || scheme.commonMistakes || []).map((mistake: string) => (
                      <li key={mistake} className="flex gap-2.5 text-[0.875rem] leading-relaxed text-ink">
                        <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ochre" />
                        {localizeRecordText(mistake)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Dynamic Terminology Glossary */}
              {guidanceData?.glossary && guidanceData.glossary.length > 0 && (
                <div className="mt-8 rounded-lg border border-rule bg-surface p-5">
                  <h4 className="font-display text-[0.9375rem] font-semibold text-ink">
                    {t('schemeDetails.glossary')}
                  </h4>
                  <dl className="mt-3 space-y-3 divide-y divide-rule">
                    {guidanceData.glossary.map((item: any) => (
                      <div key={item.term} className="pt-3 first:pt-0">
                        <dt className="font-semibold text-[0.875rem] text-ink">{item.term}</dt>
                        <dd className="text-[0.8125rem] text-ink-2 mt-0.5">{item.definition}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </TabsContent>
          </Tabs>

          {/* More like this — Similar Schemes (Person 3) */}
          {similarSchemes && similarSchemes.length > 0 && (
            <section className="mt-12 min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sanction" />
                <h3 className="font-display text-[1.125rem] font-bold text-ink">
                  {t('schemeDetails.similarHeading')}
                </h3>
              </div>
              <p className="mt-1 text-[0.875rem] text-ink-2">
                {t('schemeDetails.similarDesc')}
              </p>

              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))]">
                {similarSchemes.map((sim) => (
                  <div
                    key={sim.slug}
                    className="flex min-w-0 flex-col justify-between rounded-xl border border-rule bg-surface p-4 transition-all duration-150 hover:border-sanction hover:shadow-card"
                  >
                    <div>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-micro text-ink-3">
                        <StatusMark scheme={sim} />
                        <span className="font-semibold uppercase tracking-wider text-sanction">
                          {sim.level === 'central'
                            ? t('record.central')
                            : localizeRecordText(sim.state) || t('record.state')}
                        </span>
                        <span>•</span>
                        <span>{t(benefitLabelKey(sim.benefitType))}</span>
                      </div>
                      <h4 className="mt-1 min-w-0 font-display text-[0.9375rem] font-bold leading-snug text-ink [overflow-wrap:anywhere]">
                        <Link
                          to={`/schemes/${sim.slug}`}
                          className="hover:text-sanction underline-offset-4 hover:underline"
                        >
                          {localizeRecordText(sim.name)}
                        </Link>
                      </h4>
                      <p className="mt-1.5 line-clamp-2 min-w-0 text-[0.8125rem] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">
                        {localizeRecordText(sim.benefitSummary || sim.shortDescription)}
                      </p>
                    </div>

                    <div className="mt-4 grid min-w-0 grid-cols-1 gap-2 border-t border-rule pt-3 sm:grid-cols-2">
                      <Button variant="outline" size="sm" className="min-w-0 text-xs" asChild>
                        <Link to={`/eligibility?scheme=${sim.slug}`}>
                          {t('schemeDetails.checkEligibility')}
                        </Link>
                      </Button>
                      <Button variant="ghost" size="sm" className="min-w-0 text-xs text-ink-2" asChild>
                        <Link to={`/schemes/${sim.slug}`}>{t('common.viewDetails')}</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* ------------------------- Actions rail ------------------------ */}
        {/* Row 1 on a phone (between the heading and the tabs); the full
            right-hand column, sticky, from lg up. */}
        {/*
          `min-w-0` is load-bearing. As a grid item this defaults to
          `min-width: auto`, meaning the track cannot shrink below the
          item's min-content — and this column contains the portal host
          name (`ladakibahin.maharashtra.gov.in`) set in nowrap for
          truncation. Without it that one unbreakable string sets a ~334px
          floor for the whole page, and every screen narrower than that
          scrolls sideways.
        */}
        <aside className="order-2 min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-[4.5rem] lg:h-fit lg:self-start">
          <div className="space-y-3 rounded-lg border border-rule bg-surface p-5">
            {scheme.officialPortalUrl && portalIsOfficial && (
              <a
                href={scheme.officialPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 items-center justify-between gap-3 rounded-md border-2 border-sanction bg-sanction-tint px-4 py-3 font-semibold text-sanction-deep shadow-card hover:bg-sanction-edge/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sanction"
              >
                <span className="min-w-0">
                  <span className="block text-sm">{t('schemeDetails.howToApply')}</span>
                  <span className="mt-0.5 block truncate font-mono text-xs font-normal">{scheme.officialPortalUrl.replace(/^https?:\/\//, '')}</span>
                </span>
                <ExternalLink className="h-4 w-4 shrink-0" />
              </a>
            )}
            <Button className="w-full" asChild>
              <Link to={`/eligibility?scheme=${scheme.slug}`}>
                <Sparkles className="h-4 w-4" />
                {t('schemeDetails.checkEligibility')}
              </Link>
            </Button>

            <Button
              variant={saved ? 'soft' : 'outline'}
              className="w-full"
              onClick={() => toggle(scheme.slug)}
            >
              {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              {saved ? t('common.saved') : t('record.saveAria')}
            </Button>

            <div className="grid min-w-0 grid-cols-1 gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to={`/compare?schemes=${scheme.slug}`}>
                  <GitCompare className="h-4 w-4 text-ink-3" />
                  {t('schemeDetails.addToCompare')}
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link to={`/assistant?scheme=${scheme.slug}&explain=1`}>
                  <Sparkles className="h-4 w-4 text-ink-3" />
                  {t('schemeDetails.explainSimpler')}
                </Link>
              </Button>
            </div>
          </div>

          {/* Provenance — the trust claim, stated once, in full. */}
          <div className="mt-4 min-w-0 rounded-lg border border-rule bg-surface p-4">
            <p className="register mb-3">{t('schemeDetails.whereFrom')}</p>
            <VerificationStamp scheme={scheme} />

            {scheme.officialPortalUrl && (
              <div className="mt-4">
                {portalIsOfficial ? (
                  <a
                    href={scheme.officialPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-start gap-2 rounded-md border border-rule-strong p-3 text-[0.875rem] transition-colors hover:border-sanction hover:bg-sanction-tint"
                  >
                    <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.7} />
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">
                        {scheme.dataReviewStatus === 'needs_review'
                          ? t('schemeDetails.source')
                          : t('schemeDetails.officialPortal')}
                      </span>
                      <span className="block truncate font-mono text-micro text-ink-3">
                        {scheme.officialPortalUrl.replace(/^https?:\/\//, '')}
                      </span>
                    </span>
                    <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-ink-4" />
                  </a>
                ) : (
                  <p className="rounded-md border border-ochre-edge bg-ochre-tint p-3 text-[0.8125rem] leading-relaxed text-ochre">
                    {t('schemeDetails.untrustedPortal')}
                  </p>
                )}
              </div>
            )}

            <p className="mt-4 text-[0.8125rem] leading-relaxed text-ink-3">
              {t('schemeDetails.reportMismatch')}{' '}
              <Link to="/assistant" className="text-sanction underline-offset-4 hover:underline">
                {t('schemeDetails.tellAssistant')}
              </Link>{' '}
              {t('schemeDetails.queuedForReview')}
            </p>
          </div>
        </aside>
      </div>
    </PageBody>
  );
};
