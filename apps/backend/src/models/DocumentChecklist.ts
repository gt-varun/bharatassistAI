import { createPostgresModel } from './postgres.js';
export interface DocumentChecklistDocument extends Record<string, any> {}
export const DocumentChecklistModel = createPostgresModel('documentChecklists', {
  defaults: () => ({ items: [], updatedAt: new Date() }),
  timestamps: 'updated-only'
});
