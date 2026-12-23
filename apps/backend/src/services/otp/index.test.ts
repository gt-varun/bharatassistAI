import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockOtpProvider } from './index.js';

describe('MockOtpProvider local development behavior', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('allows the local fixed code on repeated attempts without an in-memory request', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const provider = new MockOtpProvider();
    const phone = '+917890123456';
    await expect(provider.verifyOtp(phone, '654321')).resolves.toBe(false);
    await expect(provider.verifyOtp(phone, '123456')).resolves.toBe(true);
    await expect(provider.verifyOtp(phone, '123456')).resolves.toBe(true);
    await expect(new MockOtpProvider().verifyOtp(phone, '123456')).resolves.toBe(true);
  });

  it('does not enable the development shortcut in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(new MockOtpProvider().verifyOtp('+919876540001', '123456')).resolves.toBe(false);
  });

  it('uses the fixed local OTP for each phone number after requesting a code', async () => {
    const provider = new MockOtpProvider();
    const firstPhone = '+919876543210';
    const secondPhone = '+919123456789';

    await provider.sendOtp(firstPhone, 'random-code-one');
    await provider.sendOtp(secondPhone, 'random-code-two');

    await expect(provider.verifyOtp(firstPhone, '123456')).resolves.toBe(true);
    await expect(provider.verifyOtp(secondPhone, '123456')).resolves.toBe(true);
    await expect(provider.verifyOtp(firstPhone, '654321')).resolves.toBe(false);
  });
});
