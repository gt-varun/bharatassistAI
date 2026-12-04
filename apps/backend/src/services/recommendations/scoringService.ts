import type { Scheme, CitizenProfile } from '@bharatassist/shared-types';
import { evaluateAdditionalCondition } from '../eligibility/ruleEngine.js';
import { generateEligibilityQuestions } from '../eligibility/questionGenerator.js';

export interface ScoredScheme {
  scheme: Scheme;
  score: number;
  matchedCriteria: string[];
  missingCriteria: string[];
}

const ALL_STATE_TOKENS = ['all', 'india', 'national', 'all india', 'any'];

function todayInIndia(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function deadlineHasPassed(deadline: Scheme['deadline']): boolean {
  if (!deadline) return false;
  // PostgreSQL DATE values may be serialized as date-only strings. Preserve
  // their calendar day rather than letting UTC conversion shift the date.
  const date = typeof deadline === 'string'
    ? deadline.slice(0, 10)
    : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(deadline));
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date < todayInIndia();
}

function ruleCoversState(rules: Scheme['eligibilityRules'] | undefined, state: string): boolean {
  // No explicit `eligibilityRules.state` override present — this function
  // only ever *widens* coverage beyond the scheme's top-level `state`
  // field (e.g. a multi-state programme), so an absent list adds nothing.
  if (!rules?.state?.length) return false;
  return rules.state.some(
    (s) => ALL_STATE_TOKENS.includes(s.toLowerCase()) || s.toLowerCase() === state.toLowerCase()
  );
}

/**
 * Hard filters: state and category eligibility bounds (docs/person-3-ai-recommendations.md §3.3).
 * A scheme that fails one of these is not a plausible match at all, so it is
 * excluded outright rather than merely scored lower. Missing profile fields
 * never trigger a hard exclusion — only `state` is mandatory on a
 * CitizenProfile, so a sparse profile should still see recommendations,
 * just without the benefit of a bound it hasn't provided.
 */
export function passesHardFilters(scheme: Scheme, profile: CitizenProfile): boolean {
  if (scheme.status === 'closed') return false;
  if (deadlineHasPassed(scheme.deadline)) return false;
  if (scheme.dataReviewStatus === 'needs_review') return false;

  const citizenState = profile.currentState ?? profile.state;
  if (citizenState) {
    const stateDeclaredMatch =
      scheme.level === 'central' ||
      !scheme.state ||
      scheme.state.toLowerCase() === citizenState.toLowerCase();
    const rulesAllow = ruleCoversState(scheme.eligibilityRules, citizenState);
    if (!stateDeclaredMatch && !rulesAllow) return false;
  }

  const categoryRestriction = scheme.eligibilityRules?.categoryRestriction;
  if (categoryRestriction?.length && profile.category) {
    const matched = categoryRestriction.some((c) => c.toLowerCase() === profile.category!.toLowerCase());
    if (!matched) return false;
  }

  const occupationRestriction = scheme.eligibilityRules?.occupationCategory;
  if (occupationRestriction?.length && profile.occupationCategory) {
    if (!occupationRestriction.some((value) => value.toLowerCase() === profile.occupationCategory!.toLowerCase())) return false;
  }

  const genderRestriction = scheme.eligibilityRules?.genderRestriction;
  if (genderRestriction && profile.gender) {
    const norm = genderRestriction.toLowerCase();
    if (norm !== 'all' && norm !== 'any' && norm !== profile.gender.toLowerCase()) return false;
  }

  const ageMin = scheme.eligibilityRules?.ageMin;
  const ageMax = scheme.eligibilityRules?.ageMax;
  if (typeof profile.age === 'number') {
    if (typeof ageMin === 'number' && profile.age < ageMin) return false;
    if (typeof ageMax === 'number' && profile.age > ageMax) return false;
  }

  // If the citizen's entire recorded income band starts above a scheme's
  // ceiling, it cannot be a plausible match. Bands that straddle the ceiling
  // stay visible because an exact income was not collected.
  const incomeMax = scheme.eligibilityRules?.incomeMax;
  const incomeFloor = INCOME_BAND_FLOOR[profile.incomeBand ?? ''];
  if (typeof incomeMax === 'number' && incomeFloor !== undefined && incomeFloor > incomeMax) {
    return false;
  }

  for (const condition of scheme.eligibilityRules?.additionalConditions ?? []) {
    const value = (profile as unknown as Record<string, unknown>)[condition.field];
    if (value !== undefined && value !== null && value !== '' && !evaluateAdditionalCondition(condition, profile as never).passed) {
      return false;
    }
  }

  return true;
}

/**
 * Upper bound of each income band, in rupees per year.
 *
 * The keys are the band slugs the app actually stores on a profile — the
 * same list as `INCOME_BANDS` in apps/frontend/src/lib/taxonomy.ts and the
 * `tax.income.*` label keys in the locale files. They were previously
 * written as display strings (`'<2.5L'`, `'2.5L-5L'`, `'>5L'`), which no
 * caller ever produces, so the lookup below always missed and a citizen's
 * income made no difference to what was recommended to them.
 *
 * A band's ceiling is compared against a scheme's `incomeMax`: if the whole
 * band sits under the scheme's limit, everyone in it qualifies on income.
 */
const INCOME_BAND_CEILING: Record<string, number> = {
  below_1l: 100000,
  '1l_2_5l': 250000,
  '2_5l_5l': 500000,
  '5l_8l': 800000,
  above_8l: Infinity,
  // Legacy profile values written before income bands received stable slugs.
  '<2.5L': 250000,
  '2.5L-5L': 500000,
  '>5L': Infinity
};

const INCOME_BAND_FLOOR: Record<string, number> = {
  below_1l: 0,
  '1l_2_5l': 100001,
  '2_5l_5l': 250001,
  '5l_8l': 500001,
  above_8l: 800001,
  '<2.5L': 0,
  '2.5L-5L': 250001,
  '>5L': 500001
};

/**
 * Soft score: segment tag match, income band fit, recency, popularity
 * (docs/person-3-ai-recommendations.md §3.3). Every point added here also
 * appends a `matchedCriteria` explanation — recommendations must always show
 * why a scheme was recommended (PRD §11.14), never a bare score.
 */
export function scoreScheme(
  scheme: Scheme,
  profile: CitizenProfile,
  popularity: Map<string, number> = new Map()
): { score: number; matchedCriteria: string[] } {
  let score = 0;
  const matchedCriteria: string[] = [];
  const citizenState = profile.currentState ?? profile.state;

  if (profile.occupationCategory && scheme.targetSegments?.includes(profile.occupationCategory)) {
    score += 10;
    matchedCriteria.push(`Matches your occupation category (${profile.occupationCategory})`);
  }

  const rules = scheme.eligibilityRules;
  if (typeof profile.age === 'number' && (rules?.ageMin != null || rules?.ageMax != null)) {
    score += 6;
    matchedCriteria.push('Your age is within this scheme’s stated age range');
  }

  if (profile.gender && rules?.genderRestriction && !['all', 'any'].includes(rules.genderRestriction.toLowerCase())) {
    score += 5;
    matchedCriteria.push('Your gender matches this scheme’s stated criteria');
  }

  if (profile.category && rules?.categoryRestriction?.length) {
    score += 5;
    matchedCriteria.push('Your social category is included in this scheme’s criteria');
  }

  if (profile.occupationCategory && rules?.occupationCategory?.length) {
    score += 5;
    matchedCriteria.push('Your occupation matches this scheme’s stated criteria');
  }

  for (const condition of rules?.additionalConditions ?? []) {
    const value = (profile as unknown as Record<string, unknown>)[condition.field];
    if (value !== undefined && value !== null && value !== '' && evaluateAdditionalCondition(condition, profile).passed) {
      score += 4;
      matchedCriteria.push(`Your ${condition.field.replace(/([A-Z])/g, ' $1').toLowerCase()} matches a scheme requirement`);
    }
  }

  if (citizenState && scheme.state && scheme.state.toLowerCase() === citizenState.toLowerCase()) {
    score += 6;
    matchedCriteria.push(`State scheme for ${scheme.state}`);
  } else if (scheme.level === 'central') {
    score += 2;
    matchedCriteria.push('Central scheme, available in every state');
  }

  if (profile.incomeBand && scheme.eligibilityRules?.incomeMax != null) {
    const ceiling = INCOME_BAND_CEILING[profile.incomeBand];
    if (ceiling !== undefined && ceiling <= scheme.eligibilityRules.incomeMax) {
      score += 5;
      matchedCriteria.push(
        `Income limit (₹${scheme.eligibilityRules.incomeMax.toLocaleString('en-IN')}) covers your income band`
      );
    }
  }

  if (profile.disabilityStatus && scheme.targetSegments?.includes('pwd')) {
    score += 8;
    matchedCriteria.push('Open to persons with disabilities');
  }

  if (profile.businessType && scheme.targetSegments?.includes('msme')) {
    score += 6;
    matchedCriteria.push('Relevant to your business type');
  }

  if (profile.landOwnershipAcres != null && scheme.targetSegments?.includes('farmer')) {
    score += 6;
    matchedCriteria.push('Relevant to landholding farmers');
  }

  // Recency: a record verified in the last 90 days scores a small bump — a
  // fresher record is more likely to carry a current deadline and amount.
  const verifiedAt = scheme.lastVerifiedAt ? new Date(scheme.lastVerifiedAt).getTime() : 0;
  const daysSinceVerified = verifiedAt ? (Date.now() - verifiedAt) / (1000 * 60 * 60 * 24) : Infinity;
  if (daysSinceVerified <= 90) score += 2;

  // Popularity: how many citizens have saved this scheme. Logarithmic so one
  // very popular scheme doesn't drown out every relevance signal above it.
  const saveCount = popularity.get(String(scheme._id)) ?? 0;
  if (saveCount > 0) score += Math.min(4, Math.log2(saveCount + 1));

  return { score, matchedCriteria };
}

/** Hard-filters then soft-scores a candidate pool, best match first. */
export function rankSchemes(
  schemes: Scheme[],
  profile: CitizenProfile,
  popularity: Map<string, number> = new Map()
): ScoredScheme[] {
  return schemes
    .filter((scheme) => passesHardFilters(scheme, profile))
    .map((scheme) => {
      const { score, matchedCriteria } = scoreScheme(scheme, profile, popularity);
      const missingCriteria = generateEligibilityQuestions(scheme.eligibilityRules, profile as never)
        .filter((question) => !question.prefilled)
        .map((question) => question.question);
      return { scheme, score, matchedCriteria, missingCriteria };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.scheme.name.localeCompare(b.scheme.name);
    });
}
