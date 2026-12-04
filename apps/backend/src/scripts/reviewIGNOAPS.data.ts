import type { Scheme } from '@bharatassist/shared-types';

/** Source-checked against the Ministry of Rural Development's NSAP explainer. */
export const reviewedIGNOAPS: Partial<Scheme> = {
  name: 'Indira Gandhi National Old Age Pension Scheme (IGNOAPS)',
  department: 'Ministry of Rural Development',
  shortDescription:
    'A monthly pension for people aged 60 or older in BPL households. The Central Government share is ₹200 for ages 60–79 and ₹500 from age 80; States and UTs may add a top-up.',
  fullDescription:
    'IGNOAPS is the old-age pension component of the National Social Assistance Programme (NSAP). It supports people aged 60 and above who belong to households classified Below Poverty Line (BPL) under Government of India criteria. The Central Government contribution is ₹200 per month for ages 60–79 and ₹500 per month from age 80. States and Union Territories may add their own contributions, so the total pension varies by location. Gram Panchayats and Municipalities help identify eligible people, while State/UT departments administer the scheme. Benefits are usually paid into a bank or post-office account.',
  targetSegments: ['senior_citizen'],
  benefitType: 'cash',
  benefitSummary:
    'Central share: ₹200 per month for ages 60–79, and ₹500 per month from age 80. A State or Union Territory may add a top-up; the total pension therefore varies. Confirm the local amount with your State/UT pension office or Gram Panchayat/Municipality.',
  eligibilityRules: {
    ageMin: 60,
    ageMax: null,
    incomeMax: null,
    occupationCategory: [],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isIndianCitizen', operator: 'equals', value: true },
      { field: 'isBplHousehold', operator: 'equals', value: true }
    ]
  },
  eligibilitySummaryPlain:
    'The applicant must be an Indian citizen, be at least 60 years old, and belong to a household classified Below Poverty Line (BPL) under Government of India criteria. State and Union Territory authorities identify beneficiaries and administer applications.',
  requiredDocuments: [],
  applicationMode: 'offline',
  officialPortalUrl: 'https://nsap.nic.in/',
  applicationFields: [],
  commonMistakes: [
    'The ₹200 and ₹500 amounts are the Central Government share only. Your State or Union Territory may add a separate top-up.',
    'BPL status must be confirmed under the applicable Government of India criteria; income alone does not establish BPL status.',
    'Ask your Gram Panchayat, Municipality, or State/UT pension office for its application steps and document list.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef:
    'https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=155928&lang=2&reg=48',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
