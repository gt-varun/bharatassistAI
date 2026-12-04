import { createPostgresModel } from './postgres.js';
export interface ConversationDocument extends Record<string, any> {}
export const ConversationModel = createPostgresModel('conversations', { defaults: () => ({ userId: null, messages: [], language: 'en' }) });
