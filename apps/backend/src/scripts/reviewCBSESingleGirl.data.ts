import type { Scheme } from '@bharatassist/shared-types';

/** Checked against CBSE's latest published SGC guidelines (2025 cycle). */
export const reviewedCBSESingleGirl: Partial<Scheme> = {
  name: 'CBSE Merit Scholarship Scheme for Single Girl Child',
  department: 'Central Board of Secondary Education (CBSE), Department of School Education and Literacy',
  shortDescription:
    'A merit scholarship of ₹1,000 per month for up to two years for eligible single girl students continuing in CBSE-affiliated Classes XI and XII.',
  fullDescription:
    'CBSE awards this scholarship to meritorious single girl students to encourage continuation of school education. The latest guidelines on CBSE’s scholarship page are for Academic Year 2024–25, for students who passed Class X in 2025. Fresh applicants need at least 70% in CBSE Class X and must study Classes XI and XII in a CBSE-affiliated school. The applicant must be the only child of her parents; multiple births are treated as a single girl child. Class X tuition must not exceed ₹2,500 per month, and Class XI/XII tuition must not exceed ₹3,000 per month. Gross parental/family income must be at most ₹8 lakh per year, and the applicant must be an Indian national. The scholarship is ₹1,000 per month for up to two years. Renewal is for one year after successful completion of Class XI with at least 70% and promotion to Class XII, and requires having received the scholarship in the previous year. CBSE’s latest published application cycle is 2025 and has closed; no 2026–27 dates are currently listed on the scholarship page.',
  targetSegments: ['student'],
  benefitType: 'cash',
  benefitSummary: '₹1,000 per month for up to two years (Classes XI and XII), subject to selection and annual renewal conditions.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: 800000,
    occupationCategory: ['student'],
    genderRestriction: 'female',
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isIndianNational', operator: 'equals', value: true },
      { field: 'isOnlyGirlChild', operator: 'equals', value: true },
      { field: 'passedClassXFromCbse', operator: 'equals', value: true },
      { field: 'studyingInCbseClassXIorXII', operator: 'equals', value: true },
      { field: 'meetsSgcFreshOrRenewalMarksRule', operator: 'equals', value: true },
      { field: 'classXTuitionFeeMonthly', operator: 'lte', value: 2500 },
      { field: 'currentTuitionFeeMonthly', operator: 'lte', value: 3000 }
    ]
  },
  eligibilitySummaryPlain:
    'The latest published (2025) criteria require an Indian girl student who is the only child of her parents (multiple births count as a single girl child), passed CBSE Class X, and studies in Classes XI or XII at a CBSE-affiliated school. Fresh applicants need at least 70% in Class X; renewals must have received this scholarship in the prior year, completed Class XI with at least 70%, and been promoted to Class XII. Family income must not exceed ₹8 lakh per year. Class X tuition must be at most ₹2,500 per month and current Class XI/XII tuition at most ₹3,000 per month. The current 2025 application cycle is closed; confirm the next cycle with CBSE.',
  requiredDocuments: [
    {
      label: 'CBSE Class X marksheet',
      howToObtain: 'Use the marksheet issued for the CBSE Class X examination. Renewal applicants also need their Class XI result for school verification.',
      mandatory: true
    },
    {
      label: 'Parent or guardian income affidavit',
      howToObtain: 'The 2025 guidelines require a family-income self-declaration on non-judicial stamp paper, notarized by a parent or guardian. Submit it only through CBSE’s official process; do not share Aadhaar numbers or identity documents with BharatAssist.',
      mandatory: true
    },
    {
      label: 'Verified first-quarter school fee slip',
      howToObtain: 'Obtain a copy of the first quarterly fee slip verified by the school principal.',
      mandatory: true
    }
  ],
  applicationMode: 'online',
  officialPortalUrl: 'https://www.cbse.gov.in/cbsenew/scholar.html',
  applicationFields: [],
  commonMistakes: [
    'CBSE defines a single girl child as the only child of her parents with no siblings; children born together are treated as a single girl child.',
    'The 2025 guidelines set the family income ceiling at ₹8 lakh per year and separate tuition limits for Class X and Classes XI/XII.',
    'Renewal is not automatic: the student must have received the award in the previous year, scored at least 70% in Class XI, and been promoted to Class XII.',
    'CBSE’s latest published guidelines are for the 2025 application cycle, which is closed. Check CBSE for a new cycle before applying.'
  ],
  deadline: null,
  status: 'closed',
  translations: {},
  lastVerifiedAt: new Date('2026-10-30T00:00:00.000Z'),
  sourceRef: 'https://www.cbse.gov.in/cbsenew/scholar/Guidelines_SGC_2025.pdf',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
