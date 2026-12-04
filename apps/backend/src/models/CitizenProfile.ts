import { createPostgresModel } from './postgres.js';
export interface CitizenProfileDocument extends Record<string, any> {}
export const CitizenProfileModel = createPostgresModel('citizenProfiles', {
  defaults: { fullName: null, district: null, age: null, gender: null, occupationCategory: null, incomeBand: null, educationLevel: null, category: null, disabilityStatus: null, parentIncomeTaxPayer: null, maritalStatus: null, landOwnershipAcres: null, businessType: null },
  timestamps: 'updated-only'
});
