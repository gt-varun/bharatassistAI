import { describe, expect, it } from 'vitest';
import { MockOtpProvider } from './index.js';

describe('MockOtpProvider local development behavior', () => {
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
