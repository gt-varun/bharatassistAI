import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('access_token', 'test-session');
    localStorage.setItem('bharatassist_user', JSON.stringify({ _id: 'test-citizen' }));
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
    localStorage.setItem('bharatassist_language', 'en');
  });
  await page.route(url => url.pathname.startsWith('/api/'), route =>
    route.fulfill({ json: { success: true, data: null } }));
});

test('one field at a time, browser and app history, review, edit and save', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 700 });
  const saved: unknown[] = [];
  await page.route('**/api/profile', route => {
    if (route.request().method() === 'PUT') saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true, data: saved[0] ?? null } });
  });
  await page.goto('/categories');
  await page.goto('/saved');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  const next = page.getByRole('button', { name: 'Next', exact: true });
  const yes = page.getByRole('button', { name: 'Yes, correct' });
  const name = page.getByPlaceholder('Your name');
  const state = page.getByPlaceholder(/Search your state/);
  const age = page.getByRole('spinbutton');
  const fits = async () => {
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await expect(name).toBeVisible();
  await expect(page.locator('main input, main textarea')).toHaveCount(1);
  await fits();
  await back.click();
  await page.getByRole('button', { name: 'Type my answers' }).click();
  await yes.click();
  await name.fill('Anita');
  await next.click();
  await fits();
  await yes.click();
  await expect(state).toBeVisible();
  await expect(page.locator('main input, main textarea')).toHaveCount(1);
  await fits();
  await state.fill('Karnataka');
  await next.click();
  await yes.click();
  await expect(age).toBeVisible();
  await fits();
  await page.goBack();
  await expect(state).toHaveValue('Karnataka');
  await back.click();
  await expect(name).toHaveValue('Anita');
  await page.goForward();
  await expect(state).toHaveValue('Karnataka');
  await page.goForward();
  await age.fill('35');
  await next.click();
  await yes.click();
  await expect(page.getByRole('heading', { name: 'You are' })).toBeVisible();
  await expect(page.locator('main input, main textarea')).toHaveCount(0);
  await back.click();
  await expect(age).toHaveValue('35');
  await page.getByRole('button', { name: /Continue with state only/ }).click();
  const review = page.getByRole('heading', { name: /Here is what we understood/ });
  await expect(review).toBeVisible();
  await fits();
  await page.goBack();
  await expect(age).toHaveValue('35');
  await page.goForward();
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await expect(name).toHaveValue('Anita');
  await name.fill('Anita Rao');
  await next.click();
  await yes.click();
  await expect(review).toBeVisible();
  await page.getByRole('button', { name: /Confirm & Find My Schemes/ }).click();
  await expect(page).toHaveURL(/\/saved$/);
  expect(saved).toEqual([{ fullName: 'Anita Rao', currentState: 'Karnataka', age: 35 }]);
  await page.goBack();
  await expect(page).toHaveURL(/\/categories$/);
});
