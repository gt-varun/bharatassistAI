import { createPostgresModel } from './postgres.js';
export interface SchemeEmbeddingDocument extends Record<string, any> {}
export const SchemeEmbeddingModel = createPostgresModel('schemeEmbeddings', { defaults: () => ({ updatedAt: new Date() }), timestamps: false });
