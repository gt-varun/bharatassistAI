import { createPostgresModel } from './postgres.js';
export interface ExtractionCorrectionDocument extends Record<string, any> {}
export const ExtractionCorrectionModel = createPostgresModel('extractionCorrections', { defaults: () => ({ correctedAt: new Date() }), timestamps: false });
