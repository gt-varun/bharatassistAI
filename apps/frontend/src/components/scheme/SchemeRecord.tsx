import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import type { Scheme } from '@bharatassist/shared-types';
import { LevelMark, Provenance, StaleMark, StatusMark } from './RecordMarks';
import { benefitLabelKey, segmentLabelKey } from '../../lib/taxonomy';
import { cn } from '../../lib/utils';
import { useLiveTranslation } from '../../translation';
import { SpeakButton } from '../../voice';

interface SchemeRecordProps {
  scheme: Scheme;
  /** Why this scheme surfaced — shown when search or recommendations can say. */
  matchReason?: string;
  /** Relative ranking score, not a probability of eligibility. */
  matchPercent?: number;
  missingCriteria?: string[];
  /** All free-form card text has already been translated for the active language. */
  prelocalized?: boolean;
  saved?: boolean;
  onToggleSave?: (scheme: Scheme) => void;
  className?: string;
}

/**
 * A scheme, as a record slip: level spine on the reading edge, the benefit
 * stated in the citizen's terms, and provenance at the foot. This is the one
 * component the whole product is built around — search results, category
 * lists, saved schemes and recommendations are all lists of these.
 */
export const SchemeRecord: React.FC<SchemeRecordProps> = ({
  scheme,
  matchReason,
  matchPercent,
  missingCriteria = [],
  prelocalized = false,
  saved,
  onToggleSave,
  className
}) => {
  const { t, i18n } = useTranslation();
  const href = `/schemes/${scheme.slug || scheme._id}`;
  const storedTranslation = scheme.translations?.[i18n.language];
  const hasStoredName = storedTranslation?.verified === true && Boolean(storedTranslation.name);
  const hasStoredDescription =
    storedTranslation?.verified === true && Boolean(storedTranslation.shortDescription);
  const descriptionSource = scheme.shortDescription || scheme.fullDescription || '';
  const { texts: localized, isMachineTranslated, isTranslating } = useLiveTranslation(
    [
      hasStoredName ? '' : scheme.name,
      hasStoredDescription ? '' : descriptionSource,
      scheme.benefitSummary || '',
      matchReason || '',
      missingCriteria.length ? t('record.eligibilityQuestions') : '',
      ...missingCriteria
    ],
    { context: 'A government scheme card and its explanation of why it matches a citizen', enabled: !prelocalized }
  );
  const [localizedName, localizedDescription, localizedBenefit, localizedMatchReason, localizedEligibilityQuestions, ...localizedMissingCriteria] = localized;
  const spokenSummary = [
    (prelocalized ? scheme.name : storedTranslation?.name) || localizedName || scheme.name,
    typeof matchPercent === 'number' ? t('record.matchPercent', { score: matchPercent }) : '',
    (prelocalized ? scheme.shortDescription : storedTranslation?.shortDescription) || localizedDescription || descriptionSource,
    localizedMatchReason,
    (prelocalized ? scheme.benefitSummary : localizedBenefit) || scheme.benefitSummary,
    ...(prelocalized ? missingCriteria : localizedMissingCriteria).slice(0, 2)
  ].filter(Boolean).join('. ');

  return (
    <article
      data-level={scheme.level}
      className={cn('record record-interactive group', className)}
    >
      <div className="p-5 pl-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <LevelMark level={scheme.level} state={scheme.state} />
            <StatusMark scheme={scheme} />
            {scheme.dataReviewStatus !== 'needs_review' && (
              <StaleMark lastVerifiedAt={scheme.lastVerifiedAt} />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {typeof matchPercent === 'number' && !(i18n.language !== 'en' && isTranslating) && (
              <SpeakButton text={spokenSummary} size="lg" />
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={() => onToggleSave(scheme)}
                aria-pressed={saved}
                aria-label={saved ? t('common.saved') : t('common.save')}
                className={cn(
                  'shrink-0 rounded p-1.5 transition-colors',
                  saved ? 'text-sanction hover:bg-sanction-tint' : 'text-ink-4 hover:bg-rule-soft hover:text-ink-2'
                )}
              >
                {saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        {typeof matchPercent === 'number' && (
          <p className="mt-3 inline-flex items-center rounded-full bg-sanction-tint px-2.5 py-1 text-[0.75rem] font-semibold text-sanction">
            {t('record.matchPercent', { score: matchPercent })}
          </p>
        )}

        <h3 className="mt-3 font-display text-[1.0625rem] font-semibold leading-snug tracking-[-0.015em]">
          <Link
            to={href}
            className="text-ink decoration-sanction/40 underline-offset-4 outline-none transition-colors hover:text-sanction hover:underline focus-visible:text-sanction focus-visible:underline"
          >
            {(prelocalized ? scheme.name : storedTranslation?.name) || localizedName || scheme.name}
          </Link>
        </h3>

        <p className="mt-1.5 line-clamp-2 text-[0.9375rem] leading-6 text-ink-2 text-pretty">
          {(prelocalized ? scheme.shortDescription : storedTranslation?.shortDescription) || localizedDescription || scheme.shortDescription || scheme.fullDescription}
        </p>

        {isMachineTranslated && (
          <p className="mt-2 text-[0.75rem] text-ink-3">{t('record.machineTranslationNote')}</p>
        )}

        {(prelocalized ? matchReason : localizedMatchReason) && (
          <p className="mt-3 rounded border-l-2 border-sanction-edge bg-sanction-tint/60 py-1.5 pl-2.5 pr-3 text-[0.8125rem] text-sanction">
            {prelocalized ? matchReason : localizedMatchReason}
          </p>
        )}

        {(prelocalized ? missingCriteria : localizedMissingCriteria).length > 0 && (
          <div className="mt-3 rounded-lg border border-rule bg-canvas-soft px-3 py-2.5 text-[0.8125rem] text-ink-2">
            <p className="font-semibold">{prelocalized ? t('record.eligibilityQuestions') : localizedEligibilityQuestions || t('record.eligibilityQuestions')}</p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {(prelocalized ? missingCriteria : localizedMissingCriteria).slice(0, 3).map((question, index) => <li key={`${index}-${question}`}>{question}</li>)}
            </ul>
            <Link
              to={`/eligibility?scheme=${encodeURIComponent(scheme.slug || scheme._id || '')}`}
              className="mt-2 inline-flex items-center gap-1 font-semibold text-sanction underline-offset-4 hover:underline focus-visible:underline"
            >
              {t('schemeDetails.checkEligibility')}
            </Link>
          </div>
        )}

        {/* What you actually get — the answer most citizens are looking for. */}
        <dl className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <div className="min-w-0">
            <dt className="register">{t('record.youReceive')}</dt>
            <dd className="mt-0.5 text-[0.9375rem] font-medium leading-6 text-ink">
            {(prelocalized ? scheme.benefitSummary : localizedBenefit) || scheme.benefitSummary || t(benefitLabelKey(scheme.benefitType))}
            </dd>
          </div>
          {scheme.targetSegments?.length > 0 && (
            <div className="min-w-0">
              <dt className="register">{t('record.forWhom')}</dt>
              <dd className="mt-0.5 text-[0.9375rem] leading-6 text-ink-2">
                {scheme.targetSegments.map((s) => t(segmentLabelKey(s), { defaultValue: s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) })).join(', ')}
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="hair-top px-5 py-2.5 pl-6">
        <Provenance scheme={scheme} />
      </div>
    </article>
  );
};
