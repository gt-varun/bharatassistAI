import { expect, test } from '@playwright/test';

test('voice login takes live digits, confirms once and continues hands-free', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bharatassist_interaction_mode', 'voice');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
    localStorage.setItem('bharatassist_language', 'en');
    const prompts: string[] = [];
    let listening: Recognition | undefined;
    let overlap = false;
    class Recognition {
      onresult?: (event: unknown) => void;
      onend?: () => void;
      start() {
        if (listening) overlap = true;
        listening = this;
      }
      stop() {
        if (listening === this) listening = undefined;
        this.onend?.();
      }
    }
    Object.assign(window, { SpeechRecognition: Recognition });
    Object.defineProperty(window, 'speechSynthesis', { value: {
      cancel() {},
      getVoices: () => [],
      speak(utterance: SpeechSynthesisUtterance) {
        if (listening) overlap = true;
        prompts.push(utterance.text);
        setTimeout(() => utterance.dispatchEvent(new Event('end')), 30);
      }
    } });
    document.addEventListener('test-speech', event => {
      const transcript = (event as CustomEvent).detail;
      listening?.onresult?.({ resultIndex: 0, results: [{ 0: { transcript }, isFinal: false }] });
    });
    Object.defineProperty(window, 'voiceTest', { get: () => ({ prompts, overlap, ready: !!listening }) });
  });
  const send: string[] = [];
  await page.route('**/api/auth/send-otp', route => {
    send.push(route.request().postDataJSON().phone);
    return route.fulfill({ json: { success: true, data: {} } });
  });
  await page.goto('/login');
  const status = () => page.evaluate(() => Reflect.get(window, 'voiceTest'));
  const respond = async (text: string) => {
    await expect.poll(async () => (await status()).ready).toBe(true);
    await page.evaluate(detail => document.dispatchEvent(new CustomEvent('test-speech', { detail })), text);
  };
  const phone = page.getByLabel('Mobile number', { exact: true });
  await respond('seven eight');
  await expect(phone).toHaveValue('78', { timeout: 1000 });
  await respond('seven eight ९');
  await expect(phone).toHaveValue('789', { timeout: 1000 });
  await expect(page.getByText('3/10')).toBeVisible();
  await page.waitForTimeout(2200);
  expect((await status()).prompts).toHaveLength(1);
  await respond('zero 123 four five six');
  await expect(phone).toHaveValue('7890123456', { timeout: 1000 });
  await expect.poll(async () => (await status()).prompts).toHaveLength(2);
  expect(send).toEqual([]);
  await respond('yes');
  await expect(page.getByLabel('6-digit code', { exact: true })).toBeVisible();
  await respond('zero one');
  await expect(page.getByLabel('6-digit code', { exact: true })).toHaveValue('01', { timeout: 1000 });
  expect(send).toEqual(['7890123456']);
  expect(await status()).toEqual({
    overlap: false,
    ready: true,
    prompts: [
      'Enter the 10-digit mobile number registered with you.',
      expect.stringContaining('seven, eight, nine, zero, one, two, three, four, five, six'),
      '6-digit code'
    ]
  });
  const attempts: string[] = [];
  await page.route('**/api/auth/verify-otp', route => {
    attempts.push(route.request().postDataJSON().otp);
    return route.fulfill({ status: 400, json: { success: false, error: { message: 'Invalid or expired OTP' } } });
  });
  await page.waitForTimeout(2200);
  await respond('zero one zero one');
  await expect.poll(() => attempts.length).toBe(1);
  await expect(page.getByLabel('6-digit code', { exact: true })).toHaveValue('');
  await respond('one two three four five six');
  await expect.poll(() => attempts).toEqual(['010101', '123456']);
});
