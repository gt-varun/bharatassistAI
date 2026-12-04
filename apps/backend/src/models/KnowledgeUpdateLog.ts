import { createPostgresModel } from './postgres.js';
export interface KnowledgeUpdateLogDocument extends Record<string, any> {}
export const KnowledgeUpdateLogModel = createPostgresModel('knowledgeUpdateLog', { defaults: () => ({ reviewedBy: null, runAt: new Date() }), timestamps: false });
