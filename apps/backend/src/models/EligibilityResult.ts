import { createPostgresModel } from './postgres.js';
export interface EligibilityResultDocument extends Record<string, any> {}
export const EligibilityResultModel = createPostgresModel('eligibilityResults', {
  defaults: () => ({ reasons: [], missingRequirements: [], alternativeSchemeIds: [], answeredAt: new Date() }),
  timestamps: false
});
