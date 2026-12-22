import { useTranslation } from 'react-i18next';
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  ListChecks,
  RotateCcw,
  Check
} from 'lucide-react';
import { apiClient } from '../api/client';
import { PageBody, PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { useSavedSchemes } from '../hooks/useSavedSchemes';
import { useSchemeRecords } from '../hooks/useSchemeRecords';
import { cn } from '../lib/utils';
import { useLiveTranslation } from '../translation';
import { MicButton } from '../voice/MicButton';
import { matchSpokenChoice, parseSpokenNumber } from '../onboarding';
import type { Scheme } from '@bharatassist/shared-types';
import { isValidGovDomain } from '../lib/govAllowlist';

export interface QuestionItem {
  id: string;
  field: string;
  questionKey: string;
  question: string;
  type: 'text' | 'number' | 'select' | 'multiselect' | 'boolean';
  options?: string[];
  required: boolean;
  prefilled: boolean;
  currentValue?: any;
}

export interface QuestionsResponse {
  schemeId: string;
  schemeName: string;
  questions: QuestionItem[];
}

export interface AlternativeRecommendation {
  schemeId: string;
  schemeName: string;
  reasonRecommended: string;
  matchedCriteria: string[];
}

export interface EvaluateResponse {
  schemeId: string;
  schemeName: string;
  status: 'eligible' | 'partially_eligible' | 'not_eligible';
  reasons: string[];
  missingRequirements: string[];
  alternativeSchemes: AlternativeRecommendation[];
}

/** Person 3's Recommendation Engine: cross-recommendations after a positive result. */
interface CrossRecommendation {
  scheme: { slug: string; name: string; department: string; benefitSummary: string };
  status: 'eligible' | 'partially_eligible';
  matchedCriteria: string[];
}

export const EligibilityCheckerPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const slug = searchParams.get('scheme') ?? '';

  const { slugs } = useSavedSchemes();
  const { schemes: savedSchemes } = useSchemeRecords(slugs);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [evalResult, setEvalResult] = useState<EvaluateResponse | null>(null);
  const { data: selectedScheme } = useQuery<Scheme>({
    queryKey: ['scheme', slug],
    queryFn: async () => (await apiClient.get(`/schemes/${encodeURIComponent(slug)}`, { params: { lang: i18n.language } })).data?.data,
    enabled: Boolean(evalResult && slug)
  });

  // Fetch Questions
  const {
    data: questionsData,
    isLoading: loadingQuestions,
    isError: errorQuestions
  } = useQuery<QuestionsResponse>({
    queryKey: ['eligibility-questions', slug],
    queryFn: async () => {
      const res = await apiClient.get(`/eligibility/${slug}/questions`);
      return res.data?.data;
    },
    enabled: Boolean(slug)
  });

  // Pre-fill answers when questions arrive
  useEffect(() => {
    if (questionsData?.questions) {
      const initialAnswers: Record<string, any> = {};
      questionsData.questions.forEach((q) => {
        if (q.currentValue !== undefined && q.currentValue !== null) {
          initialAnswers[q.field] = q.currentValue;
        }
      });
      setAnswers(initialAnswers);
    }
  }, [questionsData]);

  // Evaluate Answers Mutation
  const evaluateMutation = useMutation<EvaluateResponse, Error, Record<string, any>>({
    mutationFn: async (submittedAnswers) => {
      const res = await apiClient.post(`/eligibility/${slug}/evaluate`, {
        answers: submittedAnswers
      });
      return res.data?.data;
    },
    onSuccess: (data) => {
      setEvalResult(data);
    }
  });

  // Person 3's Recommendation Engine: "Because you're eligible for X, you may
  // also qualify for Y" — only ever queried once a real, stored positive
  // result exists for this scheme (the backend re-checks this itself too).
  const { data: crossRecs } = useQuery<CrossRecommendation[]>({
    queryKey: ['recommendations-cross', slug, evalResult?.status],
    queryFn: async () => {
      const res = await apiClient.get(`/recommendations/cross/${slug}`);
      return res.data?.data?.recommendations ?? [];
    },
    enabled: Boolean(evalResult && evalResult.status !== 'not_eligible'),
    staleTime: 60 * 1000
  });

  const liveContent = React.useMemo(
    () => [
      ...savedSchemes.flatMap((scheme) => [scheme.name, scheme.department]),
      ...(questionsData ? [questionsData.schemeName, ...questionsData.questions.flatMap((question) => [question.question, ...(question.options ?? [])])] : []),
      ...(evalResult ? [
        evalResult.schemeName,
        ...evalResult.reasons,
        ...evalResult.missingRequirements,
        ...evalResult.alternativeSchemes.flatMap((alt) => [alt.schemeName, alt.reasonRecommended, ...alt.matchedCriteria])
      ] : []),
      ...(crossRecs ?? []).flatMap(({ scheme, matchedCriteria }) => [
        scheme.name,
        scheme.department,
        scheme.benefitSummary,
        ...matchedCriteria
      ])
    ].filter((text): text is string => Boolean(text?.trim())),
    [savedSchemes, questionsData, evalResult, crossRecs]
  );
  const { texts: localizedContent } = useLiveTranslation(liveContent, {
    context: 'Eligibility questions and results for a government scheme',
    enabled: i18n.language !== 'en'
  });
  const localize = (source: string) => {
    const index = liveContent.indexOf(source);
    return index >= 0 ? localizedContent[index] || source : source;
  };

  const handleAnswerChange = (field: string, value: any) => {
    setAnswers((prev) => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    if (!questionsData) return;
    if (currentStep < questionsData.questions.length - 1) {
      setCurrentStep((prev) => prev + 1);
    } else {
      evaluateMutation.mutate(answers);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  const resetWizard = () => {
    setEvalResult(null);
    setCurrentStep(0);
  };

  // 1. No Scheme Selected - Picker Screen
  if (!slug) {
    return (
      <PageBody>
        <PageHeader
          eyebrow={t('eligibility.ui.eyebrow')}
          title={t('eligibility.ui.title')}
          description={t('eligibility.ui.desc')}
        />
        <div className="mt-8">
          {savedSchemes.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title={t('eligibility.ui.noScheme')}
              description={t('eligibility.ui.noScheme')}
              action={
                <Button asChild>
                  <Link to="/search">{t('common.findSchemes')}</Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <h2 className="register text-ink-2">{t('eligibility.ui.selectScheme')}</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {savedSchemes.map((s) => (
                  <li key={s.slug}>
                    <button
                      type="button"
                      onClick={() => setSearchParams({ scheme: s.slug })}
                      className="flex w-full flex-col justify-between rounded-lg border border-rule bg-surface p-5 text-left transition-colors hover:border-sanction hover:bg-sanction-tint/30"
                    >
                      <span className="font-display text-[1rem] font-semibold text-ink">
                        {localize(s.name)}
                      </span>
                      <span className="mt-2 register text-ink-3">
                        {t('schemeDetails.issuedBy')} {localize(s.department)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </PageBody>
    );
  }

  // 2. Loading State
  if (loadingQuestions) {
    return (
      <PageBody>
        <LoadingState message={t('eligibility.ui.loadingQuestions')} rows={3} />
      </PageBody>
    );
  }

  // 3. Error or Not Found
  if (errorQuestions || !questionsData) {
    return (
      <PageBody>
        <EmptyState
          title={t('eligibility.ui.questionsFailed')}
          description={t('eligibility.ui.questionsFailedDesc')}
          action={
            <Button variant="outline" asChild>
              <Link to="/search">{t('schemeDetails.backToSearch')}</Link>
            </Button>
          }
        />
      </PageBody>
    );
  }

  const questions = questionsData.questions;

  // 4. Evaluation Outcome Screen
  if (evalResult) {
    const isEligible = evalResult.status === 'eligible';
    const isPartial = evalResult.status === 'partially_eligible';

    return (
      <PageBody>
        <Link
          to={`/schemes/${slug}`}
          className="mb-6 inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2 hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('checklist.backToSchemeNamed', { scheme: localize(evalResult.schemeName) })}
        </Link>

        {/* Outcome Header Banner */}
        <div
          className={cn(
            'rounded-xl border p-6 text-balance',
            isEligible
              ? 'border-sanction-edge bg-sanction-tint text-sanction-deep'
              : isPartial
                ? 'border-ochre-edge bg-ochre-tint text-ochre'
                : 'border-rose-300 bg-rose-50 text-rose-900'
          )}
        >
          <div className="flex items-center gap-3">
            {isEligible ? (
              <CheckCircle2 className="h-7 w-7 text-sanction shrink-0" />
            ) : isPartial ? (
              <AlertTriangle className="h-7 w-7 text-ochre shrink-0" />
            ) : (
              <XCircle className="h-7 w-7 text-rose-600 shrink-0" />
            )}
            <div>
              <span className="register uppercase tracking-wider text-xs font-bold">
                {t(isEligible ? 'eligibility.ui.resultEligible' : isPartial ? 'eligibility.ui.resultPartial' : 'eligibility.ui.resultNotEligible')}
              </span>
              <h1 className="font-display text-2xl font-bold">
                {t(isEligible ? 'eligibility.ui.qualifiedFor' : isPartial ? 'eligibility.ui.partiallyMeets' : 'eligibility.ui.notQualifiedFor', { scheme: localize(evalResult.schemeName) })}
              </h1>
            </div>
          </div>
        </div>

        <section className="mt-6 rounded-lg border border-rule bg-surface p-5" aria-label={t('schemeDetails.howToApply')}>
          <h2 className="font-display text-[1rem] font-semibold text-ink">{t('schemeDetails.howToApply')}</h2>
          <p className="mt-1 text-[0.875rem] leading-relaxed text-ink-2">{t('schemeDetails.walkthroughDesc')}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button asChild>
              <Link to={`/schemes/${encodeURIComponent(slug)}?tab=apply`}>{t('schemeDetails.howToApply')}</Link>
            </Button>
            {selectedScheme?.officialPortalUrl && isValidGovDomain(selectedScheme.officialPortalUrl) && (
              <Button variant="outline" asChild>
                <a href={selectedScheme.officialPortalUrl} target="_blank" rel="noopener noreferrer">
                  {t('schemeDetails.officialPortal')}
                </a>
              </Button>
            )}
          </div>
        </section>

        {/* Breakdown Grid */}
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          {/* Passed Criteria */}
          {evalResult.reasons.length > 0 && (
            <div className="rounded-lg border border-rule bg-surface p-5">
              <h2 className="flex items-center gap-2 font-display text-[1rem] font-semibold text-ink">
                <Check className="h-4 w-4 text-sanction" />
                {t('eligibility.ui.matchedRequirements', { count: evalResult.reasons.length })}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {evalResult.reasons.map((reason, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[0.875rem] text-ink-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-sanction shrink-0" />
                    <span>{localize(reason)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Missing or Unmatched Requirements */}
          {evalResult.missingRequirements.length > 0 && (
            <div className="rounded-lg border border-rule bg-surface p-5">
              <h2 className="flex items-center gap-2 font-display text-[1rem] font-semibold text-ink">
                <AlertTriangle className="h-4 w-4 text-ochre" />
                {t('eligibility.ui.missingCriteria', { count: evalResult.missingRequirements.length })}
              </h2>
              <ul className="mt-4 space-y-2.5">
                {evalResult.missingRequirements.map((missing, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[0.875rem] text-ink-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-ochre shrink-0" />
                    <span>{localize(missing)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Alternative Schemes Recommendations */}
        {evalResult.alternativeSchemes && evalResult.alternativeSchemes.length > 0 && (
          <div className="mt-10">
            <h2 className="font-display text-xl font-bold text-ink">
              {t('eligibility.ui.alternatives')}
            </h2>
            <p className="mt-1 text-[0.875rem] text-ink-2">
              {t('eligibility.ui.alternativesDesc')}
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {evalResult.alternativeSchemes.map((alt) => (
                <div
                  key={alt.schemeId}
                  className="flex flex-col justify-between rounded-lg border border-rule bg-surface p-5 transition-colors hover:border-sanction-edge"
                >
                  <div>
                    <h3 className="font-display text-[1rem] font-semibold text-ink">
                      {localize(alt.schemeName)}
                    </h3>
                    <p className="mt-2 text-[0.875rem] font-medium text-sanction">
                      {localize(alt.reasonRecommended)}
                    </p>
                    {alt.matchedCriteria.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {alt.matchedCriteria.slice(0, 2).map((m, i) => (
                          <li key={i} className="text-micro text-ink-3 truncate">
                            • {localize(m)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-rule pt-2">
                    <Button variant="outline" size="sm" className="min-w-0 flex-1" asChild>
                      <Link to={`/eligibility?scheme=${alt.schemeId}`}>{t('schemeDetails.checkEligibility')}</Link>
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to={`/schemes/${alt.schemeId}`}>{t('eligibility.ui.viewScheme')}</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cross-recommendations — Person 3's Recommendation Engine, only
            surfaced once this result is genuinely positive */}
        {crossRecs && crossRecs.length > 0 && (
          <div className="mt-10">
            <h2 className="font-display text-xl font-bold text-ink">
              {t('eligibility.ui.becauseYouMatch', {
                status: t(isEligible ? 'eligibility.ui.resultEligible' : 'eligibility.ui.resultPartial'),
                scheme: evalResult.schemeName
              })}
            </h2>
            <p className="mt-1 text-[0.875rem] text-ink-2">
              {t('eligibility.ui.crossRecommendationDescription')}
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {crossRecs.map((rec) => (
                <div
                  key={rec.scheme.slug}
                  className="flex flex-col justify-between rounded-lg border border-rule bg-surface p-5 transition-colors hover:border-sanction-edge"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-[1rem] font-semibold text-ink">
                        {localize(rec.scheme.name)}
                      </h3>
                      <span
                        className={cn(
                          'register-strong shrink-0',
                          rec.status === 'eligible' ? 'text-sanction' : 'text-ochre'
                        )}
                      >
                        {t(rec.status === 'eligible' ? 'eligibility.ui.resultEligible' : 'eligibility.ui.resultPartial')}
                      </span>
                    </div>
                    <p className="mt-2 text-[0.875rem] text-ink-2">{localize(rec.scheme.benefitSummary)}</p>
                    {rec.matchedCriteria.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {rec.matchedCriteria.slice(0, 2).map((m, i) => (
                          <li key={i} className="text-micro text-ink-3 truncate">
                            • {localize(m)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="mt-4 flex gap-2 border-t border-rule pt-2">
                    <Button variant="outline" size="sm" className="min-w-0 flex-1" asChild>
                      <Link to={`/eligibility?scheme=${rec.scheme.slug}`}>{t('schemeDetails.checkEligibility')}</Link>
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to={`/schemes/${rec.scheme.slug}`}>{t('schemeDetails.viewScheme')}</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions Bar */}
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-6">
          <Button variant="outline" onClick={resetWizard}>
            <RotateCcw className="h-4 w-4" />
            {t('eligibility.ui.startOver')}
          </Button>

          <div className="flex gap-3">
            <Button variant="outline" asChild>
              <Link to={`/checklist?scheme=${slug}`}>
                <ListChecks className="h-4 w-4" />
                {t('eligibility.ui.viewChecklist')}
              </Link>
            </Button>
            <Button asChild>
              <Link to={`/schemes/${slug}`}>{t('eligibility.ui.viewScheme')}</Link>
            </Button>
          </div>
        </div>
      </PageBody>
    );
  }

  // 5. Dynamic Question Wizard Screen
  const currentQ = questions[currentStep];
  const isLast = currentStep === questions.length - 1;
  const currentAnswer = answers[currentQ.field] ?? '';
  const questionOptions = currentQ.options ?? (currentQ.type === 'boolean' ? ['true', 'false'] : []);

  const handleSpokenAnswer = (spoken: string) => {
    if (currentQ.type === 'number') {
      const number = parseSpokenNumber(spoken, i18n.language);
      if (number !== null) handleAnswerChange(currentQ.field, number);
      return;
    }

    if (currentQ.type === 'text') {
      handleAnswerChange(currentQ.field, spoken.trim());
      return;
    }

    if (questionOptions.length) {
      const choices = questionOptions.map((value) => ({
        value,
        label: value === 'true' ? t('profile.yes') : value === 'false' ? t('profile.no') : localize(value)
      }));
      const labels = Object.fromEntries(choices.map((choice) => [choice.value, choice.label ?? choice.value]));
      const matched = matchSpokenChoice(spoken, choices, labels);
      if (!matched) return;

      if (currentQ.type === 'multiselect') {
        const selected = Array.isArray(currentAnswer) ? currentAnswer as string[] : [];
        handleAnswerChange(
          currentQ.field,
          selected.includes(matched) ? selected : [...selected, matched]
        );
      } else {
        handleAnswerChange(currentQ.field, matched);
      }
    }
  };

  return (
    <PageBody>
      <Link
        to={`/schemes/${slug}`}
        className="mb-6 inline-flex items-center gap-1.5 text-[0.875rem] text-ink-2 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('checklist.backToSchemeNamed', { scheme: localize(questionsData.schemeName) })}
      </Link>

      <PageHeader
        eyebrow={t('eligibility.ui.eyebrow')}
        title={localize(questionsData.schemeName)}
        description={t('eligibility.ui.answerQuestions', { count: questions.length })}
      />

      {/* Progress Bar */}
      <div className="mt-6 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule">
          <div
            className="h-full rounded-full bg-sanction transition-[width] duration-300"
            style={{ width: `${((currentStep + 1) / questions.length) * 100}%` }}
          />
        </div>
        <span className="register-strong shrink-0">
          {t('eligibility.ui.question', { current: currentStep + 1, total: questions.length })}
        </span>
      </div>

      {/* Question Card wrapped in <form> for keyboard accessibility */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleNext();
        }}
        className="mt-8 rounded-xl border border-rule bg-surface p-6 sm:p-8"
      >
        {currentQ.prefilled && (
          <div className="mb-3">
            <span className="register-strong inline-flex items-center gap-1 rounded-md bg-sanction-tint px-2.5 py-1 text-micro text-sanction">
              <Check className="h-3 w-3" />
              {t('eligibility.ui.prefilled')}
            </span>
          </div>
        )}

        <h2 className="mt-3 font-display text-xl font-semibold text-ink">
          {i18n.exists(currentQ.questionKey)
            ? t(currentQ.questionKey)
            : localize(currentQ.question)}
        </h2>

        {/* Input Rendering */}
        <div className="mt-6 max-w-md">
          {(currentQ.type === 'select' || currentQ.type === 'boolean') && questionOptions.length ? (
            <Select
              value={String(currentAnswer)}
              onValueChange={(val) => handleAnswerChange(currentQ.field, val)}
            >
              <SelectTrigger className="h-11">
                <SelectValue placeholder={t('eligibility.ui.selectOption')} />
              </SelectTrigger>
              <SelectContent>
                {questionOptions.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {questionOptions.length === 2 && questionOptions.includes('true') && questionOptions.includes('false')
                      ? opt === 'true' ? t('profile.yes') : t('profile.no')
                      : localize(opt)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : currentQ.type === 'multiselect' && questionOptions.length ? (
            <div className="flex flex-wrap gap-2">
              {questionOptions.map((option) => {
                const selected = Array.isArray(currentAnswer) && currentAnswer.includes(option);
                return (
                  <Button
                    key={option}
                    type="button"
                    variant={selected ? 'default' : 'outline'}
                    aria-pressed={selected}
                    onClick={() => {
                      const current = Array.isArray(currentAnswer) ? currentAnswer as string[] : [];
                      handleAnswerChange(
                        currentQ.field,
                        selected ? current.filter((item) => item !== option) : [...current, option]
                      );
                    }}
                  >
                    {localize(option)}
                  </Button>
                );
              })}
            </div>
          ) : currentQ.type === 'number' ? (
            <Input
              type="number"
              value={currentAnswer}
              onChange={(e) =>
                handleAnswerChange(
                  currentQ.field,
                  e.target.value ? Number(e.target.value) : ''
                )
              }
              placeholder={t('eligibility.ui.enterNumber')}
              className="h-11"
            />
          ) : (
            <Input
              type="text"
              value={currentAnswer}
              onChange={(e) => handleAnswerChange(currentQ.field, e.target.value)}
              placeholder={t('eligibility.ui.enterDetails')}
              className="h-11"
            />
          )}
        </div>

        <div className="mt-5 flex justify-center">
          <MicButton size="lg" showTranscript showPrivacyNotice onResult={handleSpokenAnswer} />
        </div>

        {/* Card Actions */}
        <div className="mt-8 flex items-center justify-between border-t border-rule pt-6">
          {currentStep > 0 ? (
            <Button type="button" variant="outline" onClick={handleBack}>
              <ArrowLeft className="h-4 w-4" />
              {t('eligibility.ui.previous')}
            </Button>
          ) : (
            <span />
          )}

          <Button
            type="submit"
            disabled={evaluateMutation.isPending}
          >
            {evaluateMutation.isPending
              ? t('common.working')
              : isLast
                ? t('eligibility.ui.checkNow')
                : t('common.next')}
            {!evaluateMutation.isPending && <ArrowRight className="h-4 w-4" />}
          </Button>
        </div>
      </form>
    </PageBody>
  );
};
