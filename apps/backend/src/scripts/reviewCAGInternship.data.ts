import type { Scheme } from '@bharatassist/shared-types';

/** Checked against the CAG's 5 June 2026 headquarters and field-office SOP. */
export const reviewedCAGInternship: Partial<Scheme> = {
  name: 'CAG Internship Scheme',
  department: 'Comptroller and Auditor General of India (CAG)',
  shortDescription:
    'An unpaid, short-term internship at CAG headquarters or IAAD field offices for students meeting the published study and marks criteria.',
  fullDescription:
    'The Comptroller and Auditor General of India’s 2026 CAG Internship Scheme provides short-term exposure to government work and public-sector auditing and accounting. It supersedes earlier IA&AD internship schemes. The internship is unpaid and available throughout the year according to office requirements; the period is four weeks to six months. Eligible applicants are bonafide students of a recognized university or institution in India or abroad. Undergraduate applicants must have completed or appeared in the second year/fourth semester of a bachelor’s course and have at least 80% (or equivalent) in Class XII. Postgraduate students must have completed or appeared in the first year/second semester, or be pursuing research/PhD, and have at least 60% (or equivalent) in graduation. Applicants who have just completed graduation or postgraduate study and are waiting for higher-study admission may also qualify with at least 60% cumulative marks and an application within six months of result declaration. Apply by email between the 1st and 20th of a month: headquarters applications go to the Knowledge and Capacity Building Wing; field-office applications go to the relevant IAAD office. Selected applicants must provide original mark sheets and a no-objection certificate from their institution.',
  targetSegments: ['student'],
  benefitType: 'certificate',
  benefitSummary:
    'Unpaid internship lasting four weeks to six months. A completion certificate is issued after the required period; no stipend is provided.',
  eligibilityRules: {
    ageMin: null,
    ageMax: null,
    incomeMax: null,
    occupationCategory: ['student'],
    genderRestriction: null,
    categoryRestriction: [],
    additionalConditions: [
      { field: 'isRecognizedUniversityStudent', operator: 'equals', value: true },
      { field: 'meetsCagInternshipAcademicCriteria', operator: 'equals', value: true }
    ]
  },
  eligibilitySummaryPlain:
    'You must be a bonafide student at a recognized institution in India or abroad and meet one of CAG’s academic routes: (1) undergraduate study, having completed or appeared in year two/semester four, with at least 80% in Class XII; (2) postgraduate study, having completed or appeared in year one/semester two, or pursuing research/PhD, with at least 60% in graduation; or (3) recently completed graduation/postgraduation, with at least 60% cumulative marks and an application within six months of the result while waiting for higher-study admission. CAG may also set role-specific requirements.',
  requiredDocuments: [
    {
      label: 'Academic mark sheets',
      howToObtain: 'Keep the original mark sheets for the relevant school and university qualifications. The office verifies original marksheets at joining.',
      mandatory: true
    },
    {
      label: 'No-objection certificate from your institution',
      howToObtain: 'Request an NOC from your college or institution confirming it permits the internship and that you will not need to attend classes during that period.',
      mandatory: true
    }
  ],
  applicationMode: 'both',
  officialPortalUrl: 'https://cag.gov.in/en/student-internship-programme',
  applicationFields: [],
  commonMistakes: [
    'This scheme is unpaid. Older CAG Student Intern Programme records that mention a ₹12,000 monthly stipend or age limit of 25 were superseded by the 2026 CAG Internship Scheme.',
    'The internship is four weeks to six months and depends on office requirements; applying does not guarantee selection.',
    'Headquarters and field offices use different application email addresses. Apply between the 1st and 20th of the month to the correct office listed by CAG.',
    'Selected candidates need original mark sheets and an institutional NOC. Check the current CAG notice for role-specific requirements and contact details.'
  ],
  deadline: null,
  status: 'rolling',
  translations: {},
  lastVerifiedAt: new Date('2026-10-30T00:00:00.000Z'),
  sourceRef:
    'https://cag.gov.in/uploads/cms_pages_files/Revised-SoP-approved-CAG-Internship-Guidelines-06a27c7c8baeca0-39389950.pdf',
  extractionConfidence: 1,
  dataReviewStatus: 'verified'
};
