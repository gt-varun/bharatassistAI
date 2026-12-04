import { createPostgresModel } from './postgres.js';
export interface SchemeVersionDocument extends Record<string, any> {}
export const SchemeVersionModel = createPostgresModel('schemeVersions', { defaults: () => ({ changedFields: [], createdAt: new Date() }), timestamps: false });
