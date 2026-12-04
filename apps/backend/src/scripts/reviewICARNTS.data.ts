import type { Scheme } from '@bharatassist/shared-types';

/** Checked against ICAR's 2026 counselling brochures and the 2026-27 NSP listing. */
export const reviewedICARNTSUG: Partial<Scheme> = {
  name: 'ICAR National Talent Scholarship (Undergraduate)',
  department: 'Indian Council of Agricultural Research (ICAR), Department of Agricultural Research and Education',
  shortDescription:
    'Monthly scholarship for eligible agriculture and allied-science bachelor’s students admitted to an ICAR quota seat outside their domicile state.',
  fullDescription:
    'ICAR’s National Talent Scholarship (UG) supports students admitted to a bachelor’s programme in agriculture or allied sciences on an ICAR quota seat at an Agricultural University in a State different from their State of domicile. Admission is through CUET (ICAR-UG) and online ICAR counselling; the award follows counselling and university verification. The 2026 ICAR counselling brochure lists the award at ₹3,000 per month, paid through the Agricultural University. Continuation depends on ICAR and university rules. The National Scholarship Portal lists this scheme for the 2026–27 cycle.',
  targetSegments: ['student'],
  benefitType: 'cash',
  benefitSummary: '₹3,000 per month through the admitting Agricultural University, subject to ICAR and university verification and continuation rules.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    occupationCategory: ['student'],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isAgricultureBachelorStudent', operator: 'equals', value: true },
      { field: 'admittedThroughIcarUgCounselling', operator: 'equals', value: true },
      { field: 'admittedOnIcarQuotaSeat', operator: 'equals', value: true },
      { field: 'studiesOutsideDomicileState', operator: 'equals', value: true }
    ]
  },
  eligibilitySummaryPlain:
    'You must be studying a bachelor’s degree in agriculture or an allied science, have been admitted through CUET (ICAR-UG) and ICAR counselling on an ICAR quota seat, and attend an Agricultural University in a different State from your State of domicile. The university verifies admission before the award.',
  requiredDocuments: [],
  applicationMode: 'online',
  officialPortalUrl: 'https://scholarships.gov.in/',
  applicationFields: [],
  commonMistakes: [
    'A university seat outside your home State is not enough by itself: the current ICAR brochure specifies an ICAR quota seat and admission through ICAR counselling.',
    'The 2026 ICAR brochure lists ₹3,000 per month. The award is made after counselling and verification by the admitting university.',
    'Check the current National Scholarship Portal and ICAR counselling notices for the open cycle and continuation requirements.'
  ],
  deadline: '2026-10-31',
  status: 'open',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://icarcounseling.com/Images/Notifications/26.PDF?a=20260727124849',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};

export const reviewedICARNTS_PG: Partial<Scheme> = {
  name: 'ICAR National Talent Scholarship (Postgraduate)',
  department: 'Indian Council of Agricultural Research (ICAR), Department of Agricultural Research and Education',
  shortDescription:
    'Two-year monthly scholarship for eligible agriculture master’s students admitted to an Agricultural University outside their domicile state who are not awarded an ICAR PG Scholarship.',
  fullDescription:
    'ICAR’s National Talent Scholarship (PG) is for eligible students admitted to an agriculture or allied-sciences master’s programme at an Agricultural University in a State different from their State of domicile. The 2026 ICAR AIEEA (PG) counselling brochure says candidates who do not receive an ICAR PG Scholarship may receive NTS (PG) at ₹5,000 per month for two years, provided they join an Agricultural University outside their domicile State. Admission is through the ICAR AIEEA (PG) examination and online counselling. The university verifies admission, and ICAR rules govern continuation. The National Scholarship Portal lists the scheme for the 2026–27 cycle.',
  targetSegments: ['student'],
  benefitType: 'cash',
  benefitSummary: '₹5,000 per month for two years through the admitting Agricultural University, for qualifying students who are not awarded an ICAR PG Scholarship.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    occupationCategory: ['student'],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isAgricultureMastersStudent', operator: 'equals', value: true },
      { field: 'admittedThroughIcarPgCounselling', operator: 'equals', value: true },
      { field: 'studiesOutsideDomicileState', operator: 'equals', value: true },
      { field: 'awardedIcarPgScholarship', operator: 'equals', value: false }
    ]
  },
  eligibilitySummaryPlain:
    'You must be admitted through ICAR AIEEA (PG) counselling to an agriculture or allied-sciences master’s programme at an Agricultural University in a State different from your State of domicile. You must not have been awarded an ICAR PG Scholarship. Eligible NTS (PG) candidates can receive ₹5,000 per month for two years, subject to university verification and ICAR rules.',
  requiredDocuments: [],
  applicationMode: 'online',
  officialPortalUrl: 'https://scholarships.gov.in/',
  applicationFields: [],
  commonMistakes: [
    'NTS (PG) is for qualifying candidates who are not awarded an ICAR PG Scholarship; it is not an additional payment on top of that award.',
    'The Agricultural University must be in a State different from your State of domicile.',
    'The 2026 ICAR brochure lists ₹5,000 per month for two years. Confirm current counselling, NSP, and university instructions before applying.'
  ],
  deadline: '2026-10-31',
  status: 'open',
  translations: {},
  lastVerifiedAt: new Date('2026-10-31T00:00:00.000Z'),
  sourceRef: 'https://icarcounseling.com/Images/Notifications/33.PDF',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
