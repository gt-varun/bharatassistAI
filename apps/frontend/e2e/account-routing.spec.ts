import { expect, test } from '@playwright/test';

test('a signed-in user opening signup receives a notice and keeps the session', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('access_token', 'test-session');
    localStorage.setItem('bharatassist_user', JSON.stringify({ _id: 'test-user' }));
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
    localStorage.setItem('bharatassist_language', 'en');
  });
  await page.route(url => url.pathname.startsWith('/api/'), route => route.fulfill({
    json: { success: true, data: route.request().url().endsWith('/profile')
      ? { currentState: 'Karnataka' }
      : route.request().url().includes('/recommendations') ? { recommendations: [] } : [] }
  }));
  await page.goto('/signup');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('You already have an account and are signed in.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBe('test-session');
});

for (const scenario of [
  { path: '/login', target: '/signup', code: 'ACCOUNT_NOT_FOUND', message: /Please sign up first/ },
  { path: '/signup', target: '/login', code: 'ACCOUNT_EXISTS', message: /Please sign in/ }
]) {
  test(`account notice redirects ${scenario.path} to ${scenario.target}`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('bharatassist_interaction_mode', 'typing');
      localStorage.setItem('bharatassist_access_setup_completed', '1');
      localStorage.setItem('bharatassist_language', 'en');
    });
    await page.route('**/api/auth/send-otp', route => route.fulfill({ json: { success: true } }));
    await page.route('**/api/auth/verify-otp', route => route.fulfill({ status: 409,
      json: { success: false, error: { code: scenario.code } } }));
    await page.goto(scenario.path);
    await page.getByLabel('Mobile number', { exact: true }).fill('9876543210');
    await page.getByRole('button', { name: 'Send code', exact: true }).click();
    await page.getByLabel('6-digit code', { exact: true }).fill('123456');
    await page.getByRole('button', { name: scenario.path === '/login' ? 'Sign in' : 'Create account', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(scenario.target + '$'));
    await expect(page.getByRole('alert')).toContainText(scenario.message);
    await expect(page.getByLabel('Mobile number', { exact: true })).toHaveValue('9876543210');
    await expect(page.getByLabel('6-digit code', { exact: true })).toHaveCount(0);
  });
}
