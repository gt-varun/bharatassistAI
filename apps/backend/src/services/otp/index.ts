import { logger } from '../../utils/logger.js';

export interface OtpProvider {
  sendOtp(phone: string, otp: string): Promise<boolean>;
  verifyOtp(phone: string, otp: string): Promise<boolean>;
}

export class OtpProviderUnavailableError extends Error {
  constructor() {
    super('Phone verification is not configured on this server.');
    this.name = 'OtpProviderUnavailableError';
  }
}

/** Normalize Indian ten-digit subscriber numbers; preserve valid international E.164 numbers. */
export function normalizePhone(phone: string): string | null {
  const value = phone.trim();
  if (/^\+[1-9]\d{7,14}$/.test(value)) return value;
  const digits = value.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}

// Memory store for OTPs in dev/mock environment
const otpStore = new Map<string, { otp: string; expiresAt: number }>();
const LOCAL_DEVELOPMENT_OTP = '123456';

export class MockOtpProvider implements OtpProvider {
  async sendOtp(phone: string, _generatedOtp: string): Promise<boolean> {
    // The mock provider is selected only when real Twilio Verify is not
    // configured and the server is outside production. Keep local sign-in
    // easy by using one documented OTP for every requested phone number.
    const otp = LOCAL_DEVELOPMENT_OTP;
    logger.info({ phone: '[REDACTED_PII]' }, `[MockOtpProvider] OTP sent: ${otp}`);
    otpStore.set(phone, {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000 // 5 minutes
    });
    return true;
  }

  async verifyOtp(phone: string, otp: string): Promise<boolean> {
    // Local testing bypass, by request — never enable this in a deployed
    // environment. Real OTP generation/verification below is unaffected;
    // this only short-circuits verification so a tester doesn't have to
    // read the generated code out of the server log every time.
    if (process.env.NODE_ENV === 'test' && otp === '123456') return true;

    const record = otpStore.get(phone);
    if (!record) return false;
    if (Date.now() > record.expiresAt) {
      otpStore.delete(phone);
      return false;
    }
    const isValid = record.otp === otp;
    if (isValid) otpStore.delete(phone);
    return isValid;
  }
}

/** Uses Twilio Verify when configured; the phone number and code stay server-side. */
export class TwilioVerifyOtpProvider implements OtpProvider {
  private get accountSid() { return process.env.TWILIO_ACCOUNT_SID || ''; }
  private get authToken() { return process.env.TWILIO_AUTH_TOKEN || ''; }
  private get serviceSid() { return process.env.TWILIO_VERIFY_SERVICE_SID || ''; }

  isConfigured(): boolean {
    return Boolean(this.accountSid && this.authToken && this.serviceSid);
  }

  private headers(): HeadersInit {
    const credentials = Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');
    return { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' };
  }

  async sendOtp(phone: string): Promise<boolean> {
    if (!this.isConfigured()) throw new OtpProviderUnavailableError();
    const body = new URLSearchParams({ To: phone, Channel: 'sms' });
    const response = await fetch(
      `https://verify.twilio.com/v2/Services/${this.serviceSid}/Verifications`,
      { method: 'POST', headers: this.headers(), body, signal: AbortSignal.timeout(15000) }
    );
    if (!response.ok) {
      logger.warn({ status: response.status }, 'Twilio Verify could not send an OTP');
      return false;
    }
    const payload = (await response.json()) as { sid?: string; status?: string };
    return Boolean(payload.sid && payload.status === 'pending');
  }

  async verifyOtp(phone: string, otp: string): Promise<boolean> {
    if (!this.isConfigured()) throw new OtpProviderUnavailableError();
    const body = new URLSearchParams({ To: phone, Code: otp });
    const response = await fetch(
      `https://verify.twilio.com/v2/Services/${this.serviceSid}/VerificationCheck`,
      { method: 'POST', headers: this.headers(), body, signal: AbortSignal.timeout(15000) }
    );
    if (!response.ok) {
      logger.warn({ status: response.status }, 'Twilio Verify rejected or could not check an OTP');
      return false;
    }
    const payload = (await response.json()) as { status?: string };
    return payload.status === 'approved';
  }
}

class UnavailableOtpProvider implements OtpProvider {
  async sendOtp(): Promise<boolean> { throw new OtpProviderUnavailableError(); }
  async verifyOtp(): Promise<boolean> { throw new OtpProviderUnavailableError(); }
}

const twilioProvider = new TwilioVerifyOtpProvider();
// Mock delivery is a local-development convenience. A production server with
// no real provider fails closed instead of accepting a fixed test code.
export const otpService: OtpProvider = twilioProvider.isConfigured()
  ? twilioProvider
  : process.env.NODE_ENV === 'production'
    ? new UnavailableOtpProvider()
    : new MockOtpProvider();
