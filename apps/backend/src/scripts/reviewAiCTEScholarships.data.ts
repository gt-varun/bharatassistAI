import type { Scheme } from '@bharatassist/shared-types';

/**
 * Source-reviewed AICTE scholarship records. The 2026-27 NSP catalogue links
 * each scheme to the matching official guideline PDF; the NSP listing is the
 * source of current application windows, while the linked guideline supplies
 * the eligibility rules and award amounts.
 */
const NSP = 'https://scholarships.gov.in/All-Scholarships';
const INCOME_DOCUMENT = {
  label: 'Current financial year family income certificate',
  howToObtain: 'Issued by the relevant State or Union Territory government authority.',
  mandatory: true
};

const DEGREE_ENTRY = {
  field: 'isFirstYearOrSecondYearLateralEntry',
  operator: 'equals',
  value: true
} as const;
const AICTE_INSTITUTION = {
  field: 'isAICTEApprovedInstitution',
  operator: 'equals',
  value: true
} as const;
const ADMISSION_GAP = {
  field: 'admissionGapYears',
  operator: 'lte',
  value: 2
} as const;

const COMMON_APPLICATION_NOTES = [
  'Applications are submitted through the National Scholarship Portal (NSP); dates and document requirements can change each academic year.',
  'NSP requires One Time Registration (OTR). Check the current NSP notice before applying.',
  'Meeting the listed eligibility conditions does not guarantee selection or payment. Follow the current AICTE and NSP notice.'
];

export const reviewedAiCTEScholarships: Record<string, Partial<Scheme>> = {
  'sak-deg': {
    name: 'AICTE Saksham Scholarship for Specially-Abled Students (Technical Degree)',
    department: 'All India Council for Technical Education, Ministry of Education',
    shortDescription:
      'A scholarship of ₹50,000 per year for eligible students with at least 40% disability pursuing an AICTE-approved technical degree.',
    fullDescription:
      'AICTE Saksham supports specially-abled students pursuing technical education. A candidate must have at least 40% disability, family income no more than ₹8 lakh in the current financial year, and admission to the first year of an AICTE-approved degree course or the second year through lateral entry. The award is ₹50,000 per year, for up to four years after first-year admission or three years after second-year lateral-entry admission. Apply through NSP when the annual application window opens. Selection and payment follow the current AICTE and NSP notice.',
    targetSegments: ['student', 'person_with_disability'],
    benefitSummary:
      '₹50,000 per year as a lump sum toward study-related costs. The maximum duration is four years for first-year degree admission or three years for second-year lateral entry. No separate hostel or medical grant is provided under the guideline.',
    eligibilityRules: {
      ageMin: null,
      ageMax: null,
      incomeMax: 800000,
      occupationCategory: [],
      genderRestriction: null,
      categoryRestriction: [],
      additionalConditions: [
        { field: 'isDegreeLevelTechnicalCourse', operator: 'equals', value: true },
        { field: 'disabilityPercentage', operator: 'gte', value: 40 },
        DEGREE_ENTRY,
        AICTE_INSTITUTION,
        ADMISSION_GAP
      ]
    },
    eligibilitySummaryPlain:
      'The student must have a disability of at least 40%, family income from all sources no more than ₹8 lakh in the current financial year, and admission to the first year of a degree course or second year through lateral entry at an AICTE-approved institution. The gap between passing the qualifying examination and admission must not exceed two years. Selection and award payment are subject to the current AICTE/NSP process.',
    requiredDocuments: [INCOME_DOCUMENT],
    applicationMode: 'online',
    officialPortalUrl: NSP,
    applicationFields: [],
    commonMistakes: COMMON_APPLICATION_NOTES,
    deadline: '2026-10-31',
    status: 'open',
    lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
    sourceRef: 'https://scholarships.gov.in/public/schemeGuidelines/AICTE/AICTE_2012_G.pdf',
    extractionConfidence: 1,
    dataReviewStatus: 'verified'
  },
  'sak-dip': {
    name: 'AICTE Saksham Scholarship for Specially-Abled Students (Technical Diploma)',
    department: 'All India Council for Technical Education, Ministry of Education',
    shortDescription:
      'A scholarship of ₹50,000 per year for eligible students with at least 40% disability pursuing an AICTE-approved technical diploma.',
    fullDescription:
      'AICTE Saksham supports specially-abled students pursuing technical education. A candidate must have at least 40% disability, family income no more than ₹8 lakh in the current financial year, and admission to the first year of an AICTE-approved diploma course or the second year through lateral entry. The award is ₹50,000 per year, for up to three years after first-year admission or two years after second-year lateral-entry admission. Apply through NSP when the annual application window opens. Selection and payment follow the current AICTE and NSP notice.',
    targetSegments: ['student', 'person_with_disability'],
    benefitSummary:
      '₹50,000 per year as a lump sum toward study-related costs. The maximum duration is three years for first-year diploma admission or two years for second-year lateral entry. No separate hostel or medical grant is provided under the guideline.',
    eligibilityRules: {
      ageMin: null,
      ageMax: null,
      incomeMax: 800000,
      occupationCategory: [],
      genderRestriction: null,
      categoryRestriction: [],
      additionalConditions: [
        { field: 'isDiplomaLevelTechnicalCourse', operator: 'equals', value: true },
        { field: 'disabilityPercentage', operator: 'gte', value: 40 },
        { field: 'isFirstYearOrSecondYearLateralEntry', operator: 'equals', value: true },
        { field: 'isAICTEApprovedInstitution', operator: 'equals', value: true },
        ADMISSION_GAP
      ]
    },
    eligibilitySummaryPlain:
      'The student must have a disability of at least 40%, family income from all sources no more than ₹8 lakh in the current financial year, and admission to the first year of a diploma course or second year through lateral entry at an AICTE-approved institution. The gap between passing the qualifying examination and admission must not exceed two years. Selection and award payment are subject to the current AICTE/NSP process.',
    requiredDocuments: [INCOME_DOCUMENT],
    applicationMode: 'online',
    officialPortalUrl: NSP,
    applicationFields: [],
    commonMistakes: COMMON_APPLICATION_NOTES,
    deadline: '2026-10-31',
    status: 'open',
    lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
    sourceRef: 'https://scholarships.gov.in/public/schemeGuidelines/AICTE/AICTE_2013_G.pdf',
    extractionConfidence: 1,
    dataReviewStatus: 'verified'
  },
  'psgs-deg': {
    name: 'AICTE Pragati Scholarship for Girl Students (Technical Degree)',
    department: 'All India Council for Technical Education, Ministry of Education',
    shortDescription:
      'A scholarship of ₹50,000 per year for eligible girl students entering the first year of an AICTE-approved technical degree or the second year through lateral entry.',
    fullDescription:
      'AICTE Pragati supports girls pursuing technical education. The student must be admitted to the first year of a degree course or the second year through lateral entry at an AICTE-approved institution. Family income from all sources must not exceed ₹8 lakh in the current financial year, no more than two girl children per family may receive the scholarship, and the gap between qualifying examination and admission must not exceed two years. The award is ₹50,000 per year, for up to four years after first-year admission or three years after second-year lateral-entry admission. Scholarships are distributed under the scheme guidelines, including State/UT allocations; meeting the criteria does not guarantee selection. Apply through NSP when the annual window opens.',
    targetSegments: ['student', 'girl_student'],
    benefitSummary:
      '₹50,000 per year as a lump sum toward study-related costs. The maximum duration is four years for first-year degree admission or three years for second-year lateral entry. Scholarship numbers are allocated under the AICTE guidelines; this is not a guaranteed award.',
    eligibilityRules: {
      ageMin: null,
      ageMax: null,
      incomeMax: 800000,
      occupationCategory: [],
      genderRestriction: 'female',
      categoryRestriction: [],
      additionalConditions: [
        { field: 'isDegreeLevelTechnicalCourse', operator: 'equals', value: true },
        DEGREE_ENTRY,
        AICTE_INSTITUTION,
        ADMISSION_GAP,
        { field: 'girlChildrenReceivingPragati', operator: 'lte', value: 2 }
      ]
    },
    eligibilitySummaryPlain:
      'The applicant must be a girl admitted to the first year of an AICTE-approved degree course or the second year through lateral entry. Family income from all sources must not exceed ₹8 lakh in the current financial year. No more than two girl children per family may receive this scholarship. The gap between passing the qualifying examination and admission must not exceed two years. State/UT allocations and selection apply; meeting these conditions does not guarantee an award.',
    requiredDocuments: [INCOME_DOCUMENT],
    applicationMode: 'online',
    officialPortalUrl: NSP,
    applicationFields: [],
    commonMistakes: COMMON_APPLICATION_NOTES,
    deadline: '2026-10-31',
    status: 'open',
    lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
    sourceRef: 'https://scholarships.gov.in/public/schemeGuidelines/AICTE/AICTE_2010_G.pdf',
    extractionConfidence: 1,
    dataReviewStatus: 'verified'
  },
  'psgs-dip': {
    name: 'AICTE Pragati Scholarship for Girl Students (Technical Diploma)',
    department: 'All India Council for Technical Education, Ministry of Education',
    shortDescription:
      'A scholarship of ₹50,000 per year for eligible girl students entering the first year of an AICTE-approved technical diploma or the second year through lateral entry.',
    fullDescription:
      'AICTE Pragati supports girls pursuing technical education. The student must be admitted to the first year of a diploma course or the second year through lateral entry at an AICTE-approved institution. Family income from all sources must not exceed ₹8 lakh in the current financial year, no more than two girl children per family may receive the scholarship, and the gap between qualifying examination and admission must not exceed two years. The award is ₹50,000 per year, for up to three years after first-year admission or two years after second-year lateral-entry admission. Scholarships are distributed under the scheme guidelines, including State/UT allocations; meeting the criteria does not guarantee selection. Apply through NSP when the annual window opens.',
    targetSegments: ['student', 'girl_student'],
    benefitSummary:
      '₹50,000 per year as a lump sum toward study-related costs. The maximum duration is three years for first-year diploma admission or two years for second-year lateral entry. Scholarship numbers are allocated under the AICTE guidelines; this is not a guaranteed award.',
    eligibilityRules: {
      ageMin: null,
      ageMax: null,
      incomeMax: 800000,
      occupationCategory: [],
      genderRestriction: 'female',
      categoryRestriction: [],
      additionalConditions: [
        { field: 'isDiplomaLevelTechnicalCourse', operator: 'equals', value: true },
        { field: 'isFirstYearOrSecondYearLateralEntry', operator: 'equals', value: true },
        { field: 'isAICTEApprovedInstitution', operator: 'equals', value: true },
        ADMISSION_GAP,
        { field: 'girlChildrenReceivingPragati', operator: 'lte', value: 2 }
      ]
    },
    eligibilitySummaryPlain:
      'The applicant must be a girl admitted to the first year of an AICTE-approved diploma course or the second year through lateral entry. Family income from all sources must not exceed ₹8 lakh in the current financial year. No more than two girl children per family may receive this scholarship. The gap between passing the qualifying examination and admission must not exceed two years. State/UT allocations and selection apply; meeting these conditions does not guarantee an award.',
    requiredDocuments: [INCOME_DOCUMENT],
    applicationMode: 'online',
    officialPortalUrl: NSP,
    applicationFields: [],
    commonMistakes: COMMON_APPLICATION_NOTES,
    deadline: '2026-10-31',
    status: 'open',
    lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
    sourceRef: 'https://scholarships.gov.in/public/schemeGuidelines/AICTE/AICTE_2011_G.pdf',
    extractionConfidence: 1,
    dataReviewStatus: 'verified'
  }
};

/** This diploma-level Pragati record is present in the current NSP catalogue
 * but was missing from the imported myScheme supplement. */
export const newReviewedAiCTEScholarships: Scheme[] = [
  {
    name: 'AICTE Pragati Scholarship for Girl Students (Technical Diploma)',
    slug: 'psgs-dip',
    department: 'All India Council for Technical Education, Ministry of Education',
    level: 'central',
    state: null,
    shortDescription:
      'A scholarship of ₹50,000 per year for eligible girl students entering the first year of an AICTE-approved technical diploma or the second year through lateral entry.',
    fullDescription:
      'AICTE Pragati supports girls pursuing technical education. The student must be admitted to the first year of a diploma course or the second year through lateral entry at an AICTE-approved institution. Family income from all sources must not exceed ₹8 lakh in the current financial year, no more than two girl children per family may receive the scholarship, and the gap between qualifying examination and admission must not exceed two years. The award is ₹50,000 per year, for up to three years after first-year admission or two years after second-year lateral-entry admission. Scholarships are distributed under the scheme guidelines, including State/UT allocations; meeting the criteria does not guarantee selection. Apply through NSP when the annual window opens.',
    targetSegments: ['student', 'girl_student'],
    benefitType: 'cash',
    benefitSummary:
      '₹50,000 per year as a lump sum toward study-related costs. The maximum duration is three years for first-year diploma admission or two years for second-year lateral entry. Scholarship numbers are allocated under the AICTE guidelines; this is not a guaranteed award.',
    eligibilityRules: {
      ageMin: null,
      ageMax: null,
      incomeMax: 800000,
      occupationCategory: [],
      genderRestriction: 'female',
      categoryRestriction: [],
      additionalConditions: [
        { field: 'isDiplomaLevelTechnicalCourse', operator: 'equals', value: true },
        { field: 'isFirstYearOrSecondYearLateralEntry', operator: 'equals', value: true },
        { field: 'isAICTEApprovedInstitution', operator: 'equals', value: true },
        ADMISSION_GAP,
        { field: 'girlChildrenReceivingPragati', operator: 'lte', value: 2 }
      ]
    },
    eligibilitySummaryPlain:
      'The applicant must be a girl admitted to the first year of an AICTE-approved diploma course or the second year through lateral entry. Family income from all sources must not exceed ₹8 lakh in the current financial year. No more than two girl children per family may receive this scholarship. The gap between passing the qualifying examination and admission must not exceed two years. State/UT allocations and selection apply; meeting these conditions does not guarantee an award.',
    requiredDocuments: [INCOME_DOCUMENT],
    applicationMode: 'online',
    officialPortalUrl: NSP,
    applicationFields: [],
    commonMistakes: COMMON_APPLICATION_NOTES,
    deadline: '2026-10-31',
    status: 'open',
    translations: {},
    lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
    sourceRef: 'https://scholarships.gov.in/public/schemeGuidelines/AICTE/AICTE_2011_G.pdf',
    extractionConfidence: 1,
    dataReviewStatus: 'verified'
  }
];
