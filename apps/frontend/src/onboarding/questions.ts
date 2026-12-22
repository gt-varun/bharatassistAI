import type { CitizenProfile } from '@bharatassist/shared-types';
import type { LucideIcon } from 'lucide-react';
import { INCOME_BANDS, SEGMENTS, STATES } from '../lib/taxonomy';

/**
 * The questions asked once, on the way in.
 *
 * Declared as data rather than as eight hand-written screens for two
 * reasons: the wizard then has no per-question branching to get wrong, and
 * the set can be reordered or trimmed without touching any rendering code.
 *
 * What is asked is decided by what the recommendation engine actually uses
 * (apps/backend/src/services/recommendations/scoringService.ts): `state`,
 * `category`, `gender` and `age` are hard filters, `occupationCategory` and
 * `incomeBand` are the two largest scoring signals. Parent tax status is an
 * optional answer used by a small number of scheme-specific checks, including
 * Banishree. Nothing is required except state and the citizen's name is asked
 * so the app can address a person rather than an account.
 *
 * Everything except `state` is skippable. A sparse profile still produces
 * recommendations; an abandoned form produces none.
 */

export type StepKind = 'language' | 'text' | 'number' | 'choice' | 'searchChoice';

export interface Choice {
  value: string;
  /** i18n key — every option a citizen reads is translated. */
  labelKey?: string;
  /** Already-human text, for values that are proper nouns (state names). */
  label?: string;
  icon?: LucideIcon;
}

export interface OnboardingStep {
  id: string;
  kind: StepKind;
  /** Which profile field the answer is stored on. Absent for `language`. */
  field?: keyof CitizenProfile;
  questionKey: string;
  /** Quiet line under the question — why it is asked, or that it may be skipped. */
  noteKey?: string;
  placeholderKey?: string;
  choices?: Choice[];
  /** Only `state` is required; the rest can be answered later on the profile. */
  required?: boolean;
  /** Layout hint for choice grids on a phone. */
  columns?: 1 | 2;
}

const GENDER_CHOICES: Choice[] = [
  { value: 'female', labelKey: 'gender.female' },
  { value: 'male', labelKey: 'gender.male' },
  { value: 'other', labelKey: 'gender.other' }
];

const CATEGORY_CHOICES: Choice[] = [
  { value: 'general', labelKey: 'cat.general' },
  { value: 'obc', labelKey: 'cat.obc' },
  { value: 'sc', labelKey: 'cat.sc' },
  { value: 'st', labelKey: 'cat.st' },
  { value: 'ews', labelKey: 'cat.ews' }
];

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'language',
    kind: 'language',
    questionKey: 'onboarding.languageQuestion'
  },
  {
    id: 'interactionMode',
    kind: 'choice',
    questionKey: 'onboarding.interactionQuestion',
    choices: [
      { value: 'voice', labelKey: 'onboarding.voiceMode' },
      { value: 'typing', labelKey: 'onboarding.typingMode' }
    ],
    columns: 1
  },
  {
    id: 'name',
    kind: 'text',
    field: 'fullName',
    questionKey: 'onboarding.nameQuestion',
    placeholderKey: 'onboarding.namePlaceholder'
  },
  {
    id: 'state',
    kind: 'searchChoice',
    field: 'currentState',
    questionKey: 'onboarding.stateQuestion',
    noteKey: 'onboarding.stateWhy',
    required: true,
    choices: STATES.map((state) => ({ value: state, label: state }))
  },
  {
    id: 'age',
    kind: 'number',
    field: 'age',
    questionKey: 'onboarding.ageQuestion',
    placeholderKey: 'onboarding.agePlaceholder'
  },
  {
    id: 'gender',
    kind: 'choice',
    field: 'gender',
    questionKey: 'onboarding.genderQuestion',
    choices: GENDER_CHOICES,
    columns: 1
  },
  {
    id: 'occupation',
    kind: 'choice',
    field: 'occupationCategory',
    questionKey: 'onboarding.occupationQuestion',
    choices: SEGMENTS.map((segment) => ({
      value: segment.slug,
      labelKey: segment.labelKey,
      icon: segment.icon
    })),
    columns: 2
  },
  {
    id: 'income',
    kind: 'choice',
    field: 'incomeBand',
    questionKey: 'onboarding.incomeQuestion',
    choices: INCOME_BANDS.map((band) => ({ value: band.slug, labelKey: band.labelKey })),
    columns: 1
  },
  {
    id: 'category',
    kind: 'choice',
    field: 'category',
    questionKey: 'onboarding.categoryQuestion',
    noteKey: 'onboarding.categoryWhy',
    choices: CATEGORY_CHOICES,
    columns: 1
  },
  {
    id: 'parentIncomeTaxPayer',
    kind: 'choice',
    field: 'parentIncomeTaxPayer',
    questionKey: 'profile.parentIncomeTaxPayer',
    choices: [
      { value: 'true', labelKey: 'profile.yes' },
      { value: 'false', labelKey: 'profile.no' }
    ],
    columns: 1
  }
];

/**
 * Match something spoken against the options on screen.
 *
 * Someone answering "which state do you live in?" out loud says
 * "Karnataka", not the exact string in a list — and a recogniser may hand
 * back "karnataka.", "Karnātaka" or the name in its own script. Comparison
 * is therefore on a folded form, and both containment directions count, so
 * "I live in Karnataka" still matches.
 *
 * `labels` maps a choice value to its translated label, supplied by the
 * caller because translation is a hook's job, not this module's.
 */
export function matchSpokenChoice(
  spoken: string,
  choices: Choice[],
  labels: Record<string, string>
): string | null {
  const fold = (value: string) =>
    value
      .toLowerCase()
      .normalize('NFKD')
      // Strip combining marks so "Karnātaka" folds onto "Karnataka".
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

  const heard = fold(spoken);
  if (!heard) return null;

  const candidates = choices.map((choice) => ({
    value: choice.value,
    forms: [labels[choice.value] ?? '', choice.label ?? '', choice.value.replace(/_/g, ' ')]
      .filter(Boolean)
      .map(fold)
  }));

  // An exact hit on any spelling wins outright.
  const exact = candidates.find((c) => c.forms.includes(heard));
  if (exact) return exact.value;

  // Then the longest containment, so "scheduled tribe" is not beaten by
  // "scheduled caste" merely because it was checked first.
  const heardWords = new Set(heard.split(' '));
  let best: { value: string; length: number } | null = null;
  for (const candidate of candidates) {
    for (const form of candidate.forms) {
      // Short answers such as Hindi "हाँ" can fold to two characters. Match
      // those only as whole words; longer answers can match within a sentence.
      const matches = form.length < 3
        ? heardWords.has(form)
        : heard.length >= 3 && (heard.includes(form) || form.includes(heard));
      if (matches) {
        if (!best || form.length > best.length) best = { value: candidate.value, length: form.length };
      }
    }
  }
  return best?.value ?? null;
}

const DIGIT_ZEROES = [0x0030, 0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];

const SPOKEN_NUMBER_WORDS: Record<string, Record<string, number>> = {
  en: Object.fromEntries([
    ...['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'].map((word, value) => [word, value]),
    ...['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'].map((word, index) => [word, (index + 2) * 10]),
  ]),
  hi: {
    शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, सात: 7, आठ: 8, नौ: 9,
    दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, पन्द्रह: 15, सोलह: 16, सत्रह: 17,
    अठारह: 18, उन्नीस: 19, बीस: 20, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
  },
};

function toAsciiDigits(text: string): string {
  return Array.from(text, (character) => {
    const code = character.codePointAt(0)!;
    const zero = DIGIT_ZEROES.find((candidate) => code >= candidate && code <= candidate + 9);
    return zero === undefined ? character : String(code - zero);
  }).join('');
}

/** First number in a spoken answer; recognizes common script digits and English/Hindi number words. */
export function parseSpokenNumber(spoken: string, language = 'en'): number | null {
  const digits = toAsciiDigits(spoken).match(/\d+/);
  if (digits) {
    const value = Number(digits[0]);
    return Number.isFinite(value) ? value : null;
  }

  const locale = language.toLowerCase().split(/[-_]/)[0];
  const words = SPOKEN_NUMBER_WORDS[locale];
  if (!words) return null;
  const tokens = spoken.toLocaleLowerCase(locale).match(/[\p{L}\p{M}]+/gu) ?? [];
  // English compound values such as "thirty five".
  if (locale === 'en') {
    for (let i = 0; i + 1 < tokens.length; i += 1) {
      const tens = words[tokens[i]];
      const ones = words[tokens[i + 1]];
      if (tens >= 20 && tens % 10 === 0 && ones > 0 && ones < 10) return tens + ones;
    }
  }
  for (const token of tokens) {
    if (Object.prototype.hasOwnProperty.call(words, token)) return words[token];
  }
  return null;
}

/**
 * Smart age extractor: parses direct age (e.g. "32") or derives from birth year (e.g. "1990" → 36 in 2026).
 */
export function parseSpokenAgeOrBirthYear(spoken: string, language = 'en'): { age: number; derivedFromYear?: number } | null {
  const num = parseSpokenNumber(spoken, language);
  if (num === null) return null;

  // 4-digit number between 1920 and current year is likely a birth year
  const currentYear = new Date().getFullYear();
  if (num >= 1920 && num <= currentYear) {
    const derivedAge = currentYear - num;
    return { age: derivedAge, derivedFromYear: num };
  }

  // Realistic age bounds
  if (num >= 0 && num <= 120) {
    return { age: num };
  }

  return null;
}

/**
 * Match a spoken state against the official 36 Indian States and Union Territories.
 */
export function matchSpokenState(spoken: string): string | null {
  const choices = STATES.map((s) => ({ value: s, label: s }));
  return matchSpokenChoice(spoken, choices, {});
}
