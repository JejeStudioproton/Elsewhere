import { test, expect } from '@playwright/test';

const baseURL = process.env.ELSEWHERE_BASE_URL || 'https://jejestudioproton.github.io/Elsewhere/';

test('Elsewhere public entry point loads', async ({ page }) => {
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  expect(response, 'The browser should receive a document response').not.toBeNull();
  expect(response.status(), 'The homepage should respond successfully').toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();
  await expect(page).toHaveTitle(/elsewhere/i);
});

test('login route loads directly on mobile without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const response = await page.goto(new URL('login', baseURL).toString(), {
    waitUntil: 'domcontentloaded',
  });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(
    dimensions.page,
    `Unexpected horizontal overflow: viewport=${dimensions.viewport}px, page=${dimensions.page}px`,
  ).toBeLessThanOrEqual(dimensions.viewport + 1);
});
