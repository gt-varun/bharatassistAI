import { expect, test } from '@playwright/test';

test('landing page stays within the viewport and loads its hero image', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_language', 'en');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const heroImage = page.getByRole('img', { name: /older farmer and his daughter/i });
  await expect(heroImage).toBeVisible();
  await expect.poll(() => heroImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

  const widths = [320, 360, 390, 430, 768, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const categoryCards = await page.locator('#who li').evaluateAll((items) => items.map((item) => {
      const { left, right, top, bottom } = item.getBoundingClientRect();
      return { left, right, top, bottom };
    }));
    for (let first = 0; first < categoryCards.length; first += 1) {
      for (let second = first + 1; second < categoryCards.length; second += 1) {
        const a = categoryCards[first];
        const b = categoryCards[second];
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
      }
    }
  }
});

test('first visit lets a user select a language and interaction mode', async ({ page }) => {
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.x).toBeGreaterThanOrEqual(0);
  expect(dialogBox!.y).toBeGreaterThanOrEqual(0);
  await page.getByRole('button', { name: /English/ }).first().click();
  await expect(dialog.getByRole('heading', { name: /How would you like to answer/i })).toBeVisible();
  await page.getByRole('button', { name: /Type/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bharatassist_interaction_mode'))).toBe('typing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('first visit in voice mode continues toward profile setup', async ({ page }) => {
  await page.goto('/');
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: /தமிழ்/ }).first().click();
  await expect(dialog.getByRole('heading', { name: /எப்படிப் பதிலளிக்க விரும்புகிறீர்கள்/i })).toBeVisible();
  await page.getByRole('button', { name: /பேசிப் பதிலளிக்கிறேன்/i }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('bharatassist_interaction_mode'))).toBe('voice');
});

test('a previously selected mode resumes the unfinished first-visit flow', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bharatassist_interaction_mode', 'voice'));
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});

test('primary search navigation opens the scheme search route', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Find schemes/i }).first().click();
  await expect(page).toHaveURL(/\/search/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('sign-in and sign-up are separate pages with working cross-navigation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
  });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /Pick up where you left off/i })).toBeVisible();
  await page.getByRole('link', { name: /New here\? Create an account/i }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible();
  await page.getByRole('link', { name: /Already have an account\? Sign in/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: /Pick up where you left off/i })).toBeVisible();
});

test('public routes render without horizontal overflow at phone and tablet widths', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('bharatassist_interaction_mode', 'typing');
    localStorage.setItem('bharatassist_access_setup_completed', '1');
  });

  for (const path of ['/login', '/signup', '/search', '/categories', '/assistant']) {
    await page.goto(path);
    await expect.poll(() => page.locator('#root').innerText()).not.toBe('');
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  }
});
