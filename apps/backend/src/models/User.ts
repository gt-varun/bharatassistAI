import { createPostgresModel } from './postgres.js';
export interface UserDocument extends Record<string, any> {}
export const UserModel = createPostgresModel('users', {
  defaults: { phone: null, email: null, passwordHash: null, passkeys: [], preferredLanguage: 'en', refreshTokenVersion: 0, notificationsEnabled: true, passwordResetTokenHash: null, passwordResetExpiresAt: null },
  toJSON: (value) => {
    delete value.passwordHash;
    delete value.passwordResetTokenHash;
    delete value.passwordResetExpiresAt;
    delete value.passkeys;
    delete value.refreshTokenVersion;
    return value;
  }
});
