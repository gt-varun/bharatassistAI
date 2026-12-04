import type { Scheme } from '@bharatassist/shared-types';

/** Source-checked against the latest PIB explainer and the PM-KMY guidelines. */
export const reviewedPMKMY: Partial<Scheme> = {
  name: 'Pradhan Mantri Kisan Maandhan Yojana (PM-KMY)',
  department: 'Department of Agriculture and Farmers Welfare, Ministry of Agriculture and Farmers Welfare',
  shortDescription:
    'A voluntary pension for eligible small and marginal farmers: the farmer and Government each contribute monthly, and the subscriber receives an assured ₹3,000 per month from age 60.',
  fullDescription:
    'PM-KMY is a voluntary, contributory old-age pension scheme for small and marginal farmers. Eligible farmers enrol between ages 18 and 40, contribute monthly according to their entry age, and receive an equal Government contribution. The farmer contribution ranges from ₹55 to ₹200 per month. After age 60, the subscriber receives an assured pension of ₹3,000 per month. If a subscriber dies while receiving the pension, the spouse may receive a family pension of 50% (₹1,500 per month), subject to the scheme conditions. Enrolment is completed with assistance at a Common Service Centre (CSC).',
  targetSegments: ['farmer'],
  benefitSummary:
    'Assured pension of ₹3,000 per month from age 60. The subscriber contributes ₹55–₹200 per month according to entry age, and the Government makes an equal contribution. If the subscriber dies while receiving the pension, the eligible spouse may receive 50% of the pension (₹1,500 per month), if the spouse is not already a PM-KMY beneficiary.',
  eligibilityRules: {
    ageMin: 18,
    ageMax: 40,
    incomeMax: null,
    occupationCategory: ['farmer'],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isIndianCitizen', operator: 'equals', value: true },
      // 2 hectares = 4.9421 acres; use the 2019 record rather than current land.
      { field: 'cultivableLandAcresAsOf2019', operator: 'lte', value: 4.9421 },
      { field: 'landRecordsAsOf2019', operator: 'equals', value: true },
      { field: 'hasAadhaar', operator: 'equals', value: true },
      { field: 'hasSavingsBankAccount', operator: 'equals', value: true },
      { field: 'coveredByOtherPensionScheme', operator: 'equals', value: false },
      { field: 'institutionalLandholder', operator: 'equals', value: false },
      { field: 'publicOfficeHolder', operator: 'equals', value: false },
      { field: 'excludedGovernmentEmployee', operator: 'equals', value: false },
      { field: 'paidIncomeTaxLastAssessmentYear', operator: 'equals', value: false },
      { field: 'registeredPractisingProfessional', operator: 'equals', value: false }
    ]
  },
  eligibilitySummaryPlain:
    'The applicant must be an Indian citizen and a small or marginal farmer with cultivable landholding of no more than 2 hectares (about 4.94 acres), aged 18–40 at enrolment. The applicant’s name must have appeared in State or Union Territory land records on 1 August 2019. Aadhaar and a savings bank or PM-KISAN account are needed to enrol. Exclusions include people covered by NPS, EPFO, ESIC, PM-SYM or PM-LVM; institutional landholders; current or former constitutional/public office holders listed in the scheme rules; specified serving or retired government, public-sector and local-body employees (with an exception for MTS, Class IV and Group D employees); people who paid income tax in the last assessment year; and registered professionals practising as doctors, engineers, lawyers, chartered accountants or architects. State or Union Territory authorities certify eligibility based on self-declaration.',
  requiredDocuments: [
    {
      label: 'Aadhaar card',
      howToObtain: 'Use your Aadhaar card for assisted registration at a Common Service Centre (CSC). Do not share the Aadhaar number in BharatAssist.',
      mandatory: true
    },
    {
      label: 'Savings bank account details',
      howToObtain: 'Bring your bank passbook or another document showing the account number and IFSC.',
      mandatory: true
    }
  ],
  applicationMode: 'online',
  officialPortalUrl: 'https://pmkmy.gov.in/',
  applicationFields: [],
  commonMistakes: [
    'The landholding limit is 2 hectares. The eligibility questions use acres, so report the cultivable land shown in your land records.',
    'Land records must show the applicant’s name on 1 August 2019; later changes do not replace this cut-off condition.',
    'MTS, Class IV and Group D government employees are exempt from the government-employee exclusion in the scheme rules.',
    'The exclusions are detailed. Confirm your answers and eligibility declaration with a Common Service Centre before enrolling.',
    'The monthly contribution depends on your age when joining; the Government matches the subscriber contribution.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=159959&lang=1&reg=48',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
