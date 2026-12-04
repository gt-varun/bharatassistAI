import type { Scheme } from '@bharatassist/shared-types';

/** Source-checked against UGC's scheme page and the live 2026-27 NSP listing. */
export const reviewedNSPG: Partial<Scheme> = {
  name: 'National Scholarship for Post Graduate Studies',
  department: 'University Grants Commission (UGC), Ministry of Education',
  shortDescription:
    'Merit-based financial assistance for eligible students in the first year of a full-time postgraduate degree at a recognized institution.',
  fullDescription:
    'The University Grants Commission provides this scholarship to Indian students admitted to the first year of a regular, full-time postgraduate degree at an eligible university, college, or institution. The degree must be a recognized PG programme whose name and duration follow UGC degree specifications. For an integrated programme, support applies to its postgraduate component. UGC lists 10,000 awards per year, a two-year tenure, and assistance of ₹1,50,000 per year. Selection and application availability are handled through the National Scholarship Portal.',
  targetSegments: ['student'],
  benefitType: 'cash',
  benefitSummary: '₹1,50,000 per year for up to two years, subject to selection and programme conditions.',
  eligibilityRules: {
    ageMin: null,
    ageMax: 30,
    incomeMax: null,
    occupationCategory: ['student'],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isIndianCitizen', operator: 'equals', value: true },
      { field: 'isFirstYearPgStudent', operator: 'equals', value: true },
      { field: 'isFullTimePgStudent', operator: 'equals', value: true },
      { field: 'isRecognizedPgDegree', operator: 'equals', value: true }
    ]
  },
  eligibilitySummaryPlain:
    'You must be an Indian student, aged 30 or younger, admitted to the first year of a regular full-time postgraduate degree at an eligible university, college, or institution. The degree must be recognized under UGC specifications. For integrated programmes, only the postgraduate component is covered.',
  requiredDocuments: [],
  applicationMode: 'online',
  officialPortalUrl: 'https://scholarships.gov.in/',
  applicationFields: [],
  commonMistakes: [
    'The UGC lists assistance as ₹1,50,000 per year; the older imported amount of ₹15,000 per month was incorrect.',
    'The age limit is 30 years. Check the current NSP/UGC notice for how age is calculated for the application year.',
    'The programme must be a recognized postgraduate degree in regular, full-time mode; for an integrated course, only its PG component is covered.',
    'The 2026–27 NSP listing shows applications through 31 October 2026. Confirm the current cycle dates on NSP before applying.'
  ],
  deadline: '2026-10-31',
  status: 'open',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://www.ugc.gov.in/Scholarships/stu_Scholarship6',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
