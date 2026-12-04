import type { Scheme } from '@bharatassist/shared-types';

/** Reviewed against MoHUA's PMAY-U 2.0 Operational Guidelines (Sep 2024). */
export const reviewedPMAYUrban: Partial<Scheme> = {
  name: 'Pradhan Mantri Awas Yojana – Urban 2.0 (PMAY-U 2.0)',
  department: 'Ministry of Housing and Urban Affairs',
  shortDescription:
    'Support for eligible urban households through home construction, affordable housing, rental housing, or an interest subsidy on a home loan.',
  fullDescription:
    'PMAY-U 2.0 supports eligible households in covered urban areas through four routes: Beneficiary Led Construction (BLC), Affordable Housing in Partnership (AHP), Affordable Rental Housing (ARH), and the Interest Subsidy Scheme (ISS). Eligibility and assistance depend on the route, household income, state or Union Territory, and local implementation. EWS households may qualify for BLC or AHP; ISS covers EWS, LIG, and MIG households with annual household income up to ₹9 lakh, subject to loan, property-value, carpet-area, and other conditions. A beneficiary must not own a pucca house anywhere in India, and a household that received a house under a government housing scheme in the preceding 20 years is generally not eligible. The Urban Local Body (ULB) or authorized application channel verifies the final eligibility and selection.',
  targetSegments: ['general'],
  benefitType: 'subsidy',
  benefitSummary:
    'Assistance depends on the route and state. Under ISS, an eligible home-loan borrower may receive an interest subsidy of up to ₹1.80 lakh in actual release (₹1.50 lakh NPV); the rules include annual household income up to ₹9 lakh, loan up to ₹25 lakh, property value up to ₹35 lakh, and subsidy on the first ₹8 lakh of principal. BLC/AHP assistance varies by state/UT and project. This is not a guaranteed cash payment to every applicant.',
  eligibilitySummaryPlain:
    'The household must live in a covered urban area and must not own a pucca house anywhere in India. A household that received a house under a government housing scheme in the previous 20 years is generally ineligible. Annual household income must be no more than ₹9 lakh for ISS. BLC and AHP are for EWS households (income up to ₹3 lakh); LIG is ₹3–6 lakh and MIG is ₹6–9 lakh, with route-specific conditions. The local authority confirms the applicable route and final eligibility.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: 900000,
    occupationCategory: [],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'ownsPuccaHouseAnywhereIndia', operator: 'equals', value: false },
      { field: 'receivedHousingBenefitWithin20Years', operator: 'equals', value: false },
      { field: 'livesInCoveredUrbanArea', operator: 'equals', value: true }
    ]
  },
  requiredDocuments: [
    {
      label: 'Household income proof',
      howToObtain: 'Ask the local Urban Local Body (ULB) or check the current PMAY-U 2.0 application instructions for accepted proof.',
      mandatory: true
    },
    {
      label: 'Household and housing ownership declaration',
      howToObtain: 'Complete the declaration requested through the official PMAY-U 2.0 application channel.',
      mandatory: true
    },
    {
      label: 'Land or home-loan documents, if applicable',
      howToObtain: 'BLC requires eligible land documentation; ISS requires documents from the participating lender. Requirements depend on the route.',
      mandatory: false
    }
  ],
  applicationMode: 'both',
  officialPortalUrl: 'https://pmaymis.gov.in/',
  commonMistakes: [
    'PMAY-U 2.0 has four routes; eligibility and assistance differ by route. Ask the ULB which route applies before relying on a benefit amount.',
    'BLC/AHP are for EWS households. The higher LIG/MIG income bands apply to the Interest Subsidy Scheme, which has separate loan and property limits.',
    'A household that received a government housing benefit in the last 20 years is generally excluded. The ULB checks the household and prior-benefit records.',
    'Never send Aadhaar details or identity documents to BharatAssist. Provide documents only through the official portal, an authorized CSC, or the responsible ULB.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://pmay-urban.gov.in/uploads/guidelines/Operational-Guidelines-of-PMAY-U-2.pdf',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
