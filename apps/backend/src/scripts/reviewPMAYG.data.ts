import type { Scheme } from '@bharatassist/shared-types';

/** Reviewed against Ministry of Rural Development / PIB PMAY-G guidance (2024–2026). */
export const reviewedPMAYG: Partial<Scheme> = {
  name: 'Pradhan Mantri Awaas Yojana – Gramin (PMAY-G)',
  department: 'Department of Rural Development, Ministry of Rural Development',
  shortDescription:
    'Housing assistance for selected rural households that are houseless or live in eligible kutcha houses.',
  fullDescription:
    'PMAY-G supports eligible rural households to build a pucca house with basic amenities. Beneficiaries are identified from the SECC 2011 Permanent Wait List and updated Awaas+ survey lists, using housing-deprivation and exclusion criteria; the Gram Sabha verifies the list and an appeal process follows. The current approved phase covers FY 2024–25 through FY 2028–29. Unit assistance remains ₹1.20 lakh in plain areas and ₹1.30 lakh in North-Eastern and designated hill areas. Construction support may converge with MGNREGS wage employment and other basic-amenity programmes, subject to their rules. A household cannot qualify merely by filling this app’s form: the official list, survey, verification, and available state/area targets determine selection.',
  targetSegments: ['general'],
  benefitType: 'subsidy',
  benefitSummary:
    'Unit assistance of ₹1.20 lakh in plain areas or ₹1.30 lakh in North-Eastern and designated hill areas, paid in instalments. Eligible construction also converges with MGNREGS wage employment and other basic-amenity programmes where applicable. Final amount and release depend on official sanction and local implementation.',
  eligibilitySummaryPlain:
    'For rural households that are houseless or live in an eligible kutcha house (including zero, one, or two-room kutcha housing under the published beneficiary criteria). Beneficiaries are selected from the SECC 2011 Permanent Wait List and updated Awaas+ survey lists using housing-deprivation and exclusion criteria, then verified by the Gram Sabha with an appeal process. Final selection follows the official list and applicable exclusion criteria; a local authority must confirm whether a household is eligible.',
  eligibilityRules: {
    state: [],
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    occupationCategory: [],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isRuralHousehold', operator: 'equals', value: true },
      { field: 'isHouselessOrLivesInEligibleKutchaHouse', operator: 'equals', value: true },
      { field: 'listedInEligibleAwaasOrSECCRecords', operator: 'equals', value: true },
      { field: 'verifiedByGramSabhaOrAppealProcess', operator: 'equals', value: true }
    ]
  },
  requiredDocuments: [
    {
      label: 'Household and housing details for the official survey',
      howToObtain: 'The authorized Awaas+ surveyor or Gram Panchayat can explain the current survey and verification process.',
      mandatory: true
    },
    {
      label: 'Aadhaar-based e-KYC, if requested in the official process',
      howToObtain: 'Complete it only through an authorized official Awaas+ or PMAY-G process. Never send Aadhaar details or identity documents to BharatAssist.',
      mandatory: false
    },
    {
      label: 'Bank account details for sanctioned payments',
      howToObtain: 'Provide details only to the responsible government office or official PMAY-G process after verifying the request.',
      mandatory: false
    }
  ],
  applicationMode: 'both',
  officialPortalUrl: 'https://pmayg.nic.in/',
  commonMistakes: [
    'An app-based eligibility check is not a house sanction. Selection depends on the official SECC/Awaas+ lists, housing-deprivation criteria, Gram Sabha verification, and the appeal process.',
    'Assistance is ₹1.20 lakh in plain areas and ₹1.30 lakh in North-Eastern and designated hill areas; state and local officials confirm the applicable amount and instalments.',
    'Never share Aadhaar or bank details with BharatAssist. Give them only through an authorized official process after confirming the request.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2148468&lang=2&reg=48',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
