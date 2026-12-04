import type { Scheme } from '@bharatassist/shared-types';

/** Reviewed against the Apprenticeship (Amendment) Rules, 2025 and NATS 2.0 guidance. */
export const reviewedNATS: Partial<Scheme> = {
  name: 'National Apprenticeship Training Scheme (NATS 2.0)',
  department: 'Department of Higher Education, Ministry of Education',
  shortDescription:
    'Paid, supervised workplace training for eligible recent graduates and diploma holders, with apprenticeship openings listed by participating establishments.',
  fullDescription:
    'NATS 2.0 connects eligible recent graduates and diploma holders with apprenticeship training in participating establishments. Current Ministry guidance includes engineering and technology as well as general-stream qualifications; the NATS student guidance also includes vocational courses. Applicants generally need to have completed the relevant qualification within the previous five years. Training is tied to a registered apprenticeship contract and an available establishment opening; registration does not guarantee selection or a job. Training commonly runs from six months to one year, depending on the contract and applicable rules. The minimum monthly stipend rates in the Apprenticeship (Amendment) Rules, 2025 are ₹12,300 for graduate/degree apprentices, ₹10,900 for technician/diploma apprentices, and ₹9,600 for technician-vocational apprentices and certain vocational/sandwich categories. The establishment pays the apprentice; any Government share is governed separately by the applicable scheme conditions.',
  targetSegments: ['student'],
  benefitType: 'cash',
  benefitSummary:
    'Minimum prescribed monthly stipend under the 2025 Apprenticeship Rules: ₹12,300 for graduate/degree apprentices; ₹10,900 for technician/diploma apprentices; ₹9,600 for technician-vocational apprentices and certain vocational/sandwich categories. Establishments may pay more. The Government share, if applicable, is separate from the apprentice’s total stipend and depends on scheme conditions.',
  eligibilitySummaryPlain:
    'Recent graduates and diploma holders in engineering/technology or general-stream subjects can apply; NATS 2.0 guidance also includes vocational qualifications. The relevant qualification generally must have been completed within the last five years. Specific openings may set additional subject, marks, location, and contract conditions. Selection depends on available apprenticeship vacancies.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    occupationCategory: [],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'hasNatsEligibleQualification', operator: 'equals', value: true },
      { field: 'completedNatsQualificationWithinFiveYears', operator: 'equals', value: true }
    ]
  },
  requiredDocuments: [
    {
      label: 'Degree, diploma, or vocational qualification records',
      howToObtain: 'Use the certificates and marks records requested by the NATS portal or the specific apprenticeship advertisement.',
      mandatory: true
    },
    {
      label: 'Bank account details for stipend',
      howToObtain: 'Provide these only through the official NATS portal and the registered apprenticeship process.',
      mandatory: true
    }
  ],
  applicationMode: 'online',
  officialPortalUrl: 'https://nats.education.gov.in/',
  commonMistakes: [
    'NATS registration does not guarantee an apprenticeship. Apply to a specific opening and check its subject, location, and contract conditions.',
    'The stipend varies by apprentice qualification. The 2025 statutory minimum rates are higher than older NATS pages and old advertisements may show superseded amounts.',
    'The full stipend paid by an establishment and the Government’s contribution to that payment are different amounts; the Government share depends on applicable scheme conditions.',
    'Never send Aadhaar, bank details, or original certificates to BharatAssist. Enter sensitive details only in the official NATS portal or with an authorized establishment.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://egazette.gov.in/WriteReadData/2025/266074.pdf',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
