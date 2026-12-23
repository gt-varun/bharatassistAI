import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { validate } from '../../middlewares/validate.js';
import { UserModel } from '../../models/User.js';
import { sendSuccess, sendError } from '../../utils/response.js';
import { generateTokens, verifyRefreshToken, authenticate, AuthRequest } from '../../middlewares/auth.js';
import { normalizePhone, OtpProviderUnavailableError, otpService } from '../../services/otp/index.js';
import { logger } from '../../utils/logger.js';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';

const passkeyRegistrationChallenges = new Map<string, string>();
const passkeyAuthenticationChallenges = new Map<string, string>();
const passkeySignupChallenges = new Map<string, string>();
const discoverablePasskeyChallenges = new Set<string>();
const relyingParty = (req: any) => ({ origin: String(req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:5173'), id: new URL(String(req.headers.origin || process.env.FRONTEND_URL || 'http://localhost:5173')).hostname });
const responseChallenge = (response: any): string | null => {
  try { return JSON.parse(Buffer.from(response.response.clientDataJSON, 'base64url').toString('utf8')).challenge || null; }
  catch { return null; }
};

const router = Router();

/** A reset link that never expires is a password that never changes. */
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const hashResetToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const sendOtpSchema = z.object({
  body: z.object({
    phone: z.string().min(10).max(24)
  })
});

const verifyOtpSchema = z.object({
  body: z.object({
    phone: z.string().min(10).max(24),
    otp: z.string().length(6),
    intent: z.enum(['signin', 'signup']).optional(),
    preferredLanguage: z.enum(['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'gu', 'bn', 'pa', 'ur']).optional()
  })
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
    preferredLanguage: z.enum(['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'gu', 'bn', 'pa', 'ur']).optional()
  })
});

const registerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(6),
    preferredLanguage: z.enum(['en', 'hi', 'kn', 'ta', 'te', 'ml', 'mr', 'gu', 'bn', 'pa', 'ur']).optional()
  })
});

const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string()
  })
});

const resetRequestSchema = z.object({
  body: z.object({
    email: z.string().email()
  })
});

const resetConfirmSchema = z.object({
  body: z.object({
    token: z.string().min(16),
    password: z.string().min(6)
  })
});

// Passkeys use the phone's biometric or screen lock. The site only stores
// public keys; it never receives a fingerprint, PIN, or unlock pattern.
router.post('/passkey/signup/options', async (req, res, next) => {
  try {
    const rp = relyingParty(req);
    // The existing users table uses 24-character IDs, like other project records.
    const userId = crypto.randomBytes(12).toString('hex');
    const options = await generateRegistrationOptions({ rpName: 'BharatAssist', rpID: rp.id,
      userName: `citizen-${userId.slice(0, 8)}`, userID: new TextEncoder().encode(userId),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' } });
    passkeySignupChallenges.set(options.challenge, userId);
    return sendSuccess(res, options);
  } catch (error) { return next(error); }
});

router.post('/passkey/signup/verify', async (req, res, next) => {
  try {
    const challenge = responseChallenge(req.body);
    const userId = challenge ? passkeySignupChallenges.get(challenge) : undefined;
    if (!challenge || !userId) return sendError(res, 'Start passkey signup again.', 400, 'PASSKEY_CHALLENGE_EXPIRED');
    const rp = relyingParty(req);
    const verification = await verifyRegistrationResponse({ response: req.body, expectedChallenge: challenge,
      expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true });
    passkeySignupChallenges.delete(challenge);
    if (!verification.verified || !verification.registrationInfo) return sendError(res, 'Passkey signup failed.', 400, 'PASSKEY_INVALID');
    const credential = verification.registrationInfo.credential;
    const user = await UserModel.create({ _id: userId, preferredLanguage: req.body.preferredLanguage || 'en',
      passkeys: [{ id: credential.id, publicKey: Buffer.from(credential.publicKey).toString('base64url'), counter: credential.counter, transports: credential.transports }] });
    return sendSuccess(res, { user, ...generateTokens({ _id: user._id, refreshTokenVersion: Number(user.refreshTokenVersion ?? 0) }) });
  } catch (error) { return next(error); }
});

router.post('/passkey/discover/options', async (req, res, next) => {
  try {
    const options = await generateAuthenticationOptions({ rpID: relyingParty(req).id, userVerification: 'required' });
    discoverablePasskeyChallenges.add(options.challenge);
    return sendSuccess(res, options);
  } catch (error) { return next(error); }
});

router.post('/passkey/discover/verify', async (req, res, next) => {
  try {
    const challenge = responseChallenge(req.body);
    if (!challenge || !discoverablePasskeyChallenges.has(challenge)) return sendError(res, 'Start passkey sign-in again.', 400, 'PASSKEY_CHALLENGE_EXPIRED');
    discoverablePasskeyChallenges.delete(challenge);
    const users = await UserModel.find({}).lean();
    const user = users.find((candidate: any) => candidate.passkeys?.some((item: any) => item.id === req.body.id));
    const key = user?.passkeys?.find((item: any) => item.id === req.body.id);
    if (!user || !key) return sendError(res, 'Passkey not recognized.', 401, 'PASSKEY_INVALID');
    const rp = relyingParty(req);
    const verification = await verifyAuthenticationResponse({ response: req.body, expectedChallenge: challenge,
      expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64url')), counter: key.counter, transports: key.transports } });
    if (!verification.verified) return sendError(res, 'Passkey verification failed.', 401, 'PASSKEY_INVALID');
    key.counter = verification.authenticationInfo.newCounter;
    await user.save();
    return sendSuccess(res, { user, ...generateTokens(user) });
  } catch (error) { return next(error); }
});

router.post('/passkey/register/options', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const user = await UserModel.findById(req.user!.userId);
    if (!user) return sendError(res, 'Account not found', 404, 'USER_NOT_FOUND');
    const rp = relyingParty(req);
    const options = await generateRegistrationOptions({ rpName: 'BharatAssist', rpID: rp.id,
      userName: String(user.phone || user.email || user._id), userID: new TextEncoder().encode(String(user._id)),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: (user.passkeys || []).map((key: any) => ({ id: key.id, transports: key.transports })) });
    passkeyRegistrationChallenges.set(String(user._id), options.challenge);
    return sendSuccess(res, options);
  } catch (error) { return next(error); }
});

router.post('/passkey/register/verify', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const user = await UserModel.findById(req.user!.userId);
    const challenge = passkeyRegistrationChallenges.get(req.user!.userId);
    if (!user || !challenge) return sendError(res, 'Start passkey setup again.', 400, 'PASSKEY_CHALLENGE_EXPIRED');
    const rp = relyingParty(req);
    const verification = await verifyRegistrationResponse({ response: req.body, expectedChallenge: challenge,
      expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true });
    passkeyRegistrationChallenges.delete(req.user!.userId);
    if (!verification.verified || !verification.registrationInfo) return sendError(res, 'Passkey setup failed.', 400, 'PASSKEY_INVALID');
    const credential = verification.registrationInfo.credential;
    user.passkeys = [...(user.passkeys || []), { id: credential.id, publicKey: Buffer.from(credential.publicKey).toString('base64url'), counter: credential.counter, transports: credential.transports }];
    await user.save();
    return sendSuccess(res, { registered: true });
  } catch (error) { return next(error); }
});

router.post('/passkey/auth/options', async (req, res, next) => {
  try {
    const phone = normalizePhone(String(req.body.phone || ''));
    const user = phone ? await UserModel.findOne({ phone }) : null;
    if (!user?.passkeys?.length) return sendError(res, 'No passkey is set up for this phone. Sign in with a code first.', 404, 'PASSKEY_NOT_FOUND');
    const options = await generateAuthenticationOptions({ rpID: relyingParty(req).id, userVerification: 'required',
      allowCredentials: user.passkeys.map((key: any) => ({ id: key.id, transports: key.transports })) });
    passkeyAuthenticationChallenges.set(phone!, `${user._id}:${options.challenge}`);
    return sendSuccess(res, options);
  } catch (error) { return next(error); }
});

router.post('/passkey/auth/verify', async (req, res, next) => {
  try {
    const phone = normalizePhone(String(req.body.phone || ''));
    const pending = phone ? passkeyAuthenticationChallenges.get(phone) : undefined;
    if (!phone || !pending) return sendError(res, 'Start passkey sign-in again.', 400, 'PASSKEY_CHALLENGE_EXPIRED');
    const [userId, challenge] = pending.split(':');
    const user = await UserModel.findById(userId);
    const key = user?.passkeys?.find((item: any) => item.id === req.body.id);
    if (!user || !key) return sendError(res, 'Passkey not recognized.', 401, 'PASSKEY_INVALID');
    const rp = relyingParty(req);
    const verification = await verifyAuthenticationResponse({ response: req.body, expectedChallenge: challenge,
      expectedOrigin: rp.origin, expectedRPID: rp.id, requireUserVerification: true,
      credential: { id: key.id, publicKey: new Uint8Array(Buffer.from(key.publicKey, 'base64url')), counter: key.counter, transports: key.transports } });
    passkeyAuthenticationChallenges.delete(phone);
    if (!verification.verified) return sendError(res, 'Passkey verification failed.', 401, 'PASSKEY_INVALID');
    key.counter = verification.authenticationInfo.newCounter;
    await user.save();
    return sendSuccess(res, { user, ...generateTokens(user) });
  } catch (error) { return next(error); }
});

// POST /api/auth/send-otp  (alias: /api/auth/otp/request — the name in the spec)
router.post(['/send-otp', '/otp/request'], validate(sendOtpSchema), async (req, res, next) => {
  try {
    const phone = normalizePhone(req.body.phone as string);
    if (!phone) return sendError(res, 'Enter a valid Indian mobile number.', 400, 'INVALID_PHONE');
    const otp = crypto.randomInt(100000, 1000000).toString(); // Dynamic 6-digit OTP
    const sent = await otpService.sendOtp(phone, otp);
    if (!sent) return sendError(res, 'Could not send a verification code. Try again shortly.', 502, 'OTP_SEND_FAILED');
    return sendSuccess(res, { message: 'OTP sent successfully' });
  } catch (error) {
    if (error instanceof OtpProviderUnavailableError) {
      return sendError(res, error.message, 503, 'OTP_NOT_CONFIGURED');
    }
    next(error);
  }
});

// POST /api/auth/verify-otp  (alias: /api/auth/otp/verify)
router.post(['/verify-otp', '/otp/verify'], validate(verifyOtpSchema), async (req, res, next) => {
  try {
    const phone = normalizePhone(req.body.phone as string);
    if (!phone) return sendError(res, 'Enter a valid Indian mobile number.', 400, 'INVALID_PHONE');
    const { otp, preferredLanguage } = req.body;
    const isValid = await otpService.verifyOtp(phone, otp);
    if (!isValid) {
      return sendError(res, 'Invalid or expired OTP', 400, 'INVALID_OTP');
    }

    let user = await UserModel.findOne({ phone });
    if (!user && req.body.intent === 'signin') {
      return sendError(res, 'No account is linked to this number. Create an account first.', 404, 'ACCOUNT_NOT_FOUND');
    }
    if (user && req.body.intent === 'signup') {
      return sendError(res, 'An account already exists for this number. Sign in instead.', 409, 'ACCOUNT_EXISTS');
    }
    if (!user) {
      user = await UserModel.create({
        phone,
        preferredLanguage: preferredLanguage || 'en',
        refreshTokenVersion: 0
      });
    } else if (preferredLanguage && user.preferredLanguage !== preferredLanguage) {
      user.preferredLanguage = preferredLanguage;
      await user.save();
    }

    const tokens = generateTokens(user);
    return sendSuccess(res, { user, ...tokens });
  } catch (error) {
    if (error instanceof OtpProviderUnavailableError) {
      return sendError(res, error.message, 503, 'OTP_NOT_CONFIGURED');
    }
    next(error);
  }
});

// POST /api/auth/login
router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password, preferredLanguage } = req.body;
    const user = await UserModel.findOne({ email });
    if (!user) {
      return sendError(res, 'No account is linked to this email. Create an account first.', 404, 'ACCOUNT_NOT_FOUND');
    }
    if (!user.passwordHash) {
      return sendError(res, 'Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return sendError(res, 'Invalid credentials', 401, 'INVALID_CREDENTIALS');
    }

    if (preferredLanguage && user.preferredLanguage !== preferredLanguage) {
      user.preferredLanguage = preferredLanguage;
      await user.save();
    }

    const tokens = generateTokens(user);
    return sendSuccess(res, { user, ...tokens });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/register
router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { email, password, preferredLanguage } = req.body;
    
    // Check if user exists
    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return sendError(res, 'Email already in use', 400, 'USER_EXISTS');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await UserModel.create({
      email,
      passwordHash,
      preferredLanguage: preferredLanguage || 'en',
      refreshTokenVersion: 0
    });

    const tokens = generateTokens({
      _id: String(user._id),
      refreshTokenVersion: Number(user.refreshTokenVersion ?? 0)
    });
    return sendSuccess(res, { user, ...tokens });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/refresh
router.post('/refresh', validate(refreshSchema), async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const payload = verifyRefreshToken(refreshToken);
    const user = await UserModel.findById(payload.userId);

    if (!user || user.refreshTokenVersion !== payload.refreshTokenVersion) {
      return sendError(res, 'Invalid refresh token', 401, 'INVALID_TOKEN');
    }

    // Refresh Token Rotation: Increment refreshTokenVersion
    user.refreshTokenVersion += 1;
    await user.save();

    const tokens = generateTokens(user);
    return sendSuccess(res, tokens);
  } catch (error) {
    return sendError(res, 'Invalid or expired refresh token', 401, 'INVALID_TOKEN');
  }
});

// POST /api/auth/password/reset/request
router.post('/password/reset/request', validate(resetRequestSchema), async (req, res, next) => {
  try {
    const { email } = req.body;
    const user = await UserModel.findOne({ email });

    // Answer identically whether or not the address is registered: the reply
    // to this endpoint must not become a way to enumerate our users.
    if (user) {
      const token = crypto.randomBytes(32).toString('hex');
      user.passwordResetTokenHash = hashResetToken(token);
      user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
      await user.save();

      // No mail provider is wired up yet, so the token goes to the logs the
      // same way OTPs do. Swap this line for the mailer when one exists.
      logger.info({ email: '[REDACTED_PII]' }, `[PasswordReset] reset token: ${token}`);
    }

    return sendSuccess(res, {
      message: 'If that email is registered, a reset link has been sent.'
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/password/reset/confirm
router.post('/password/reset/confirm', validate(resetConfirmSchema), async (req, res, next) => {
  try {
    const { token, password } = req.body;
    const user = await UserModel.findOne({
      passwordResetTokenHash: hashResetToken(token),
      passwordResetExpiresAt: { $gt: new Date() }
    });

    if (!user) {
      return sendError(res, 'Reset link is invalid or has expired', 400, 'INVALID_RESET_TOKEN');
    }

    const salt = await bcrypt.genSalt(10);
    user.passwordHash = await bcrypt.hash(password, salt);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    // Changing the password signs out every other device, per §3.2.
    user.refreshTokenVersion += 1;
    await user.save();

    const tokens = generateTokens(user);
    return sendSuccess(res, { user, ...tokens });
  } catch (error) {
    next(error);
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req: AuthRequest, res, next) => {
  try {
    if (req.user) {
      const user = await UserModel.findById(req.user.userId);
      if (user) {
        user.refreshTokenVersion += 1;
        await user.save();
      }
    }
    return sendSuccess(res, { message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
