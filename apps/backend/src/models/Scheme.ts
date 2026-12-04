import { createPostgresModel } from './postgres.js';
export interface SchemeDocument extends Record<string, any> {}
export const SchemeModel = createPostgresModel('schemes', {
  // New catalogue rows must be reviewed before they can influence eligibility
  // results. An absent verification date means “not yet verified”, never now.
  defaults: () => ({ state: null, requiredDocuments: [], applicationFields: [], commonMistakes: [], deadline: null, translations: {}, lastVerifiedAt: new Date(0), extractionConfidence: null, dataReviewStatus: 'needs_review' })
});
