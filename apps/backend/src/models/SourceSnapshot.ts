import { createPostgresModel } from './postgres.js';
export interface SourceSnapshotDocument extends Record<string, any> {}
export const SourceSnapshotModel = createPostgresModel('sourceSnapshots', {
  defaults: () => ({ schemeSlug: null, lastFetchedAt: new Date(), consecutiveFailures: 0, lastSuccessAt: null, lastFetchMs: null, totalRuns: 0, totalFailures: 0 }),
  timestamps: false
});
