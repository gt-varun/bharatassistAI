import type {
  EligibilityRules,
  CitizenProfile,
  AdditionalCondition
} from '@bharatassist/shared-types';
import type { EvaluationInput } from './ruleEngine.js';

/**
 * Question interface representing a scheme-specific eligibility question.
 */
export interface EligibilityQuestion {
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

/**
 * Centralized question template definitions for i18n key generation and default text.
 */
const QUESTION_TEMPLATES: Record<string, { key: string; text: string }> = {
  state: {
    key: 'eligibility.questions.state',
    text: 'Which state do you currently reside in?'
  },
  age: {
    key: 'eligibility.questions.age',
    text: 'What is your current age (in years)?'
  },
  income: {
    key: 'eligibility.questions.income',
    text: 'What is your annual household income?'
  },
  occupationCategory: {
    key: 'eligibility.questions.occupationCategory',
    text: 'What is your primary occupation or category?'
  },
  gender: {
    key: 'eligibility.questions.gender',
    text: 'What is your gender?'
  },
  category: {
    key: 'eligibility.questions.category',
    text: 'Which social category do you belong to?'
  }
};

/**
 * Helper to determine input question type based on condition operator.
 */
function inferConditionType(
  operator: AdditionalCondition['operator']
): 'text' | 'number' | 'select' | 'multiselect' | 'boolean' {
  switch (operator) {
    case 'gte':
    case 'lte':
    case 'between':
      return 'number';
    case 'in':
      return 'multiselect';
    case 'not_in':
    case 'equals':
      return 'select';
    default:
      return 'text';
  }
}

/**
 * Helper to format field names into human-readable label strings.
 */
function formatFieldLabel(field: string): string {
  const camelSpaced = field.replace(/([A-Z])/g, ' $1').toLowerCase();
  return camelSpaced.charAt(0).toUpperCase() + camelSpaced.slice(1);
}

const ADDITIONAL_QUESTION_TEXT: Record<string, string> = {
  landRecordsAsOf2019: 'Was your name in your State or Union Territory land records on 1 August 2019?',
  cultivableLandAcresAsOf2019:
    'How many acres of cultivable land did the official land records show in your name on 1 August 2019?',
  hasAadhaar: 'Do you have an Aadhaar card? Answer yes or no; do not say the number.',
  coveredByOtherPensionScheme:
    'Are you enrolled in NPS, EPFO, ESIC, Pradhan Mantri Shram Yogi Maandhan, or Pradhan Mantri Laghu Vyapari Maandhan?',
  institutionalLandholder: 'Is the cultivable land held by an institution rather than by you as an individual farmer?',
  publicOfficeHolder:
    'Are you a current or former constitutional office holder, minister, MP, MLA, MLC, municipal mayor, or district panchayat chairperson?',
  excludedGovernmentEmployee:
    'Are you a serving or retired employee of a government department, public-sector enterprise, autonomous government institution, or local body? MTS, Class IV, and Group D employees are exempt from this exclusion.',
  paidIncomeTaxLastAssessmentYear: 'Did you pay income tax in the last assessment year?',
  registeredPractisingProfessional:
    'Do you practise as a registered doctor, engineer, lawyer, chartered accountant, or architect?',
  isIndianCitizen: 'Are you a citizen of India?',
  isBplHousehold:
    'Is your household officially classified as Below Poverty Line (BPL) under Government of India criteria?',
  isFirstYearPgStudent: 'Are you admitted to the first year of your postgraduate degree programme?',
  isFullTimePgStudent: 'Are you studying this postgraduate programme in regular, full-time mode?',
  isRecognizedPgDegree: 'Is your postgraduate degree programme recognized under UGC degree specifications?',
  isAgricultureBachelorStudent: 'Are you studying a bachelor’s degree in agriculture or an allied science?',
  admittedThroughIcarUgCounselling: 'Were you admitted through CUET (ICAR-UG) and ICAR online counselling?',
  admittedOnIcarQuotaSeat: 'Were you admitted to an ICAR quota seat?',
  studiesOutsideDomicileState: 'Is your Agricultural University in a different State from your State of domicile?',
  isAgricultureMastersStudent: 'Are you studying a master’s degree in agriculture or an allied science?',
  admittedThroughIcarPgCounselling: 'Were you admitted through ICAR AIEEA (PG) and ICAR online counselling?',
  awardedIcarPgScholarship: 'Have you been awarded an ICAR PG Scholarship for this master’s programme?',
  isRecognizedUniversityStudent: 'Are you a bonafide student at a recognized university or institution?',
  meetsCagInternshipAcademicCriteria:
    'Do you meet one of the CAG internship study and marks routes explained in the eligibility details?',
  isIndianNational: 'Are you an Indian national?',
  isOnlyGirlChild: 'Are you the only child of your parents, with no brother or sister?',
  passedClassXFromCbse: 'Did you pass Class X through CBSE?',
  studyingInCbseClassXIorXII: 'Are you studying in Class XI or XII at a CBSE-affiliated school?',
  meetsSgcFreshOrRenewalMarksRule:
    'Do you meet the marks and renewal conditions for a fresh or renewal application described in the eligibility details?',
  classXTuitionFeeMonthly: 'What was the monthly tuition fee for your Class X year?',
  currentTuitionFeeMonthly: 'What is your current monthly tuition fee in Class XI or XII?',
  ownsPuccaHouseAnywhereIndia: 'Do you or any member of your household own a pucca (permanent) house anywhere in India?',
  receivedHousingBenefitWithin20Years: 'Has your household received a house under a government housing scheme in the last 20 years?',
  livesInCoveredUrbanArea: 'Do you live in an urban area covered by PMAY-U 2.0?',
  hasNatsEligibleQualification: 'Have you completed a degree, diploma, or vocational qualification accepted by NATS?',
  completedNatsQualificationWithinFiveYears: 'Did you complete that qualification within the last five years?',
  isRuralHousehold: 'Is your household in a rural area?',
  isHouselessOrLivesInEligibleKutchaHouse: 'Is your household houseless or living in an eligible kutcha house?',
  listedInEligibleAwaasOrSECCRecords: 'Is your household on the eligible SECC or Awaas+ list?',
  verifiedByGramSabhaOrAppealProcess: 'Has the Gram Sabha or the official appeal process confirmed your household for the list?'
};

/**
 * Generates a deterministic sequence of scheme-specific questions derived strictly
 * from the scheme's `EligibilityRules`.
 *
 * Checks against the user's `CitizenProfile` (if provided) to set `prefilled: true`
 * and populate `currentValue` for known fields.
 */
export function generateEligibilityQuestions(
  rules: EligibilityRules | null | undefined,
  profile?: EvaluationInput
): EligibilityQuestion[] {
  if (!rules || Object.keys(rules).length === 0) {
    return [];
  }

  const questions: EligibilityQuestion[] = [];

  // 1. State Question
  if (rules.state && rules.state.length > 0) {
    const isAll = rules.state.some(
      (s) => s.toLowerCase() === 'all' || s.toLowerCase() === 'national' || s.toLowerCase() === 'india'
    );
    if (!isAll) {
      const value = profile?.currentState ?? profile?.state ?? null;
      questions.push({
        id: 'q_state',
        field: 'state',
        questionKey: QUESTION_TEMPLATES.state.key,
        question: QUESTION_TEMPLATES.state.text,
        type: 'select',
        options: rules.state,
        required: true,
        prefilled: Boolean(value),
        currentValue: value
      });
    }
  }

  // 2. Age Question
  if (
    (rules.ageMin !== undefined && rules.ageMin !== null) ||
    (rules.ageMax !== undefined && rules.ageMax !== null)
  ) {
    const value = profile?.age ?? null;
    questions.push({
      id: 'q_age',
      field: 'age',
      questionKey: QUESTION_TEMPLATES.age.key,
      question: QUESTION_TEMPLATES.age.text,
      type: 'number',
      required: true,
      prefilled: value !== null && value !== undefined,
      currentValue: value
    });
  }

  // 3. Income Question
  if (rules.incomeMax !== undefined && rules.incomeMax !== null) {
    // An income band cannot answer a numeric eligibility threshold. Keep the
    // question open until the citizen gives an annual rupee amount.
    const rawIncome = typeof profile?.income === 'number' && Number.isFinite(profile.income)
      ? profile.income
      : null;
    questions.push({
      id: 'q_income',
      field: 'income',
      questionKey: QUESTION_TEMPLATES.income.key,
      question: QUESTION_TEMPLATES.income.text,
      type: 'number',
      required: true,
      prefilled: rawIncome !== null && rawIncome !== undefined,
      currentValue: rawIncome
    });
  }

  // 4. Occupation Category Question
  if (rules.occupationCategory && rules.occupationCategory.length > 0) {
    const value = profile?.occupationCategory ?? null;
    questions.push({
      id: 'q_occupationCategory',
      field: 'occupationCategory',
      questionKey: QUESTION_TEMPLATES.occupationCategory.key,
      question: QUESTION_TEMPLATES.occupationCategory.text,
      type: 'select',
      options: rules.occupationCategory,
      required: true,
      prefilled: Boolean(value),
      currentValue: value
    });
  }

  // 5. Gender Question
  if (rules.genderRestriction && rules.genderRestriction.trim() !== '') {
    const norm = rules.genderRestriction.toLowerCase();
    if (norm !== 'all' && norm !== 'any') {
      const value = profile?.gender ?? null;
      questions.push({
        id: 'q_gender',
        field: 'gender',
        questionKey: QUESTION_TEMPLATES.gender.key,
        question: QUESTION_TEMPLATES.gender.text,
        type: 'select',
        options: ['Female', 'Male', 'Transgender', 'Other'],
        required: true,
        prefilled: Boolean(value),
        currentValue: value
      });
    }
  }

  // 6. Social Category Question
  if (rules.categoryRestriction && rules.categoryRestriction.length > 0) {
    const value = profile?.category ?? null;
    questions.push({
      id: 'q_category',
      field: 'category',
      questionKey: QUESTION_TEMPLATES.category.key,
      question: QUESTION_TEMPLATES.category.text,
      type: 'select',
      options: rules.categoryRestriction,
      required: true,
      prefilled: Boolean(value),
      currentValue: value
    });
  }

  // 7. Additional Conditions Questions
  if (rules.additionalConditions && rules.additionalConditions.length > 0) {
    for (const condition of rules.additionalConditions) {
      const value = profile?.[condition.field] ?? null;
      const type = inferConditionType(condition.operator);
      const label = formatFieldLabel(condition.field);

      let options: string[] | undefined;
      if (typeof condition.value === 'boolean') {
        options = ['true', 'false'];
      } else if (Array.isArray(condition.value)) {
        options = condition.value.map(String);
      } else if (typeof condition.value === 'string' && (type === 'select' || type === 'multiselect')) {
        options = [condition.value];
      }

      questions.push({
        id: `q_add_${condition.field}`,
        field: condition.field,
        questionKey: `eligibility.questions.${condition.field}`,
        question: ADDITIONAL_QUESTION_TEXT[condition.field] ?? `Please specify your ${label}`,
        type,
        ...(options ? { options } : {}),
        required: true,
        prefilled: value !== null && value !== undefined && value !== '',
        currentValue: value
      });
    }
  }

  return questions.map(withReachableCurrentValue);
}

/**
 * A select must be able to show the answer it is prefilled with.
 *
 * Options come from what the scheme allows, while the prefilled value comes
 * from the citizen's profile — so a student meeting a farmers-only scheme
 * would get a dropdown listing "farmer" while holding the value "student",
 * which renders as blank or as an unselectable value depending on the
 * control. Carrying their existing answer into the list keeps the question
 * honest: they can see what we think they are, and change it.
 */
function withReachableCurrentValue(question: EligibilityQuestion): EligibilityQuestion {
  const { options, currentValue } = question;
  if (!options || currentValue === null || currentValue === undefined || currentValue === '') {
    return question;
  }

  const current = String(currentValue);
  if (options.some((option) => String(option) === current)) return question;

  return { ...question, options: [...options, current] };
}
