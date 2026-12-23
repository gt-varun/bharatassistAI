import { expect, test } from '@playwright/test';
for (const mode of ['voice', 'typing'] as const) {
  test(`${mode} onboarding speaks once per turn and always accepts typing`, async ({ page }) => {
  await page.addInitScript((mode) => {
    localStorage.setItem('bharatassist_interaction_mode', mode);
    localStorage.setItem('access_token', 'test');
    localStorage.setItem('bharatassist_user', JSON.stringify({ _id: 'test' }));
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
  }, mode);

    await page.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({ json: { success: true, data: null } }));
    await page.goto('/welcome/ai');
    const name = page.getByPlaceholder('Your name');
    await expect(name).toBeVisible();
    const status = () => page.evaluate(() => Reflect.get(window, 'voiceTest'));
    if (mode === 'voice') await expect.poll(async () => (await status()).ready).toBe(true);
    await name.fill('Anita');
    await page.waitForTimeout(300);
    expect((await status()).prompts).toHaveLength(mode === 'voice' ? 1 : 0);
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    const yes = page.getByRole('button', { name: 'Yes, correct' });
    await expect(yes).toBeVisible();
    if (mode === 'voice') await expect.poll(async () => (await status()).prompts).toHaveLength(2);
    await yes.click();
    await expect(page.getByPlaceholder('Search your state...')).toBeVisible();
    if (mode === 'voice') await expect.poll(async () => (await status()).prompts).toHaveLength(3);
    await page.waitForTimeout(500);
    expect((await status()).prompts).toHaveLength(mode === 'voice' ? 3 : 0);
  });
}
