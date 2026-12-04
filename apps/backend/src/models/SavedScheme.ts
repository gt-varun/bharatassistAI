import { createPostgresModel } from './postgres.js';
export interface SavedSchemeDocument extends Record<string, any> {}
export const SavedSchemeModel = createPostgresModel('savedSchemes', {
  defaults: () => ({ status: 'saved', savedAt: new Date() }),
  timestamps: false
});
