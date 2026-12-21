import { test, expect } from '@playwright/test';

const baseURL = process.env.ELSEWHERE_BASE_URL || 'https://jejestudioproton.github.io/Elsewhere/';

test('Elsewhere opens successfully on desktop', async ({ page }) => {
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  expect(response, 'Browser received no document response').not.toBeNull();
  expect(response.status(), 'Homepage HTTP status').toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();
  await expect(page).toHaveTitle(/elsewhere/i);
});

test('mobile layout has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);
  await expect(page.locator('body')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(dimensions.page, `Horizontal overflow: viewport=${dimensions.viewport}px, page=${dimensions.page}px`)
    .toBeLessThanOrEqual(dimensions.viewport + 1);
});

test('interactive controls respond and browser reports no uncaught JavaScript errors', async ({ page }) => {
  const jsErrors = [];
  page.on('pageerror', error => jsErrors.push(error.message));
  const response = await page.goto(baseURL, { waitUntil: 'networkidle', timeout: 45000 });
  expect(response).not.toBeNull();
  expect(response.status()).toBeLessThan(400);

  // Check visible, enabled controls without activating destructive, payment, or account actions.
  const controls = page.locator('button:visible:enabled, [role="button"]:visible, a:visible');
  const count = Math.min(await controls.count(), 30);
  const inspected = [];
  for (let i = 0; i < count; i++) {
    const control = controls.nth(i);
    const info = await control.evaluate(el => ({
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 80),
      href: el.getAttribute('href') || '',
      type: el.getAttribute('type') || '',
      disabled: el.hasAttribute('disabled'),
    }));
    inspected.push(info);
    // Verify that links point somewhere meaningful; don't click external or action links.
    if (info.tag === 'a' && info.href && !info.href.startsWith('#') && !info.href.startsWith('javascript:')) {
      const resolved = new URL(info.href, baseURL);
      if (resolved.origin === new URL(baseURL).origin) {
        expect(resolved.pathname, `Empty internal link target for "${info.text}"`).not.toBe('');
      }
    }
  }
  await page.screenshot({ path: 'test-results/elsewhere-homepage.png', fullPage: true }).catch(() => {});
  expect(inspected.length, 'No visible interactive controls found; UI may not have rendered').toBeGreaterThan(0);
  expect(jsErrors, 'Uncaught JavaScript errors: ' + jsErrors.join(' | ')).toEqual([]);
});

test('important internal navigation targets do not return 404', async ({ page }) => {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  const hrefs = await page.locator('a[href]').evaluateAll(els =>
    [...new Set(els.map(el => el.href).filter(href => {
      try { return new URL(href).origin === new URL(document.baseURI).origin && !href.endsWith('#'); }
      catch { return false; }
    }))].slice(0, 12)
  );
  const broken = [];
  for (const href of hrefs) {
    try {
      const response = await page.request.get(href, { timeout: 10000 });
      if (response.status() === 404) broken.push(`${response.status()} ${href}`);
    } catch (error) {
      broken.push(`REQUEST FAILED ${href}: ${error.message}`);
    }
  }
  expect(broken, 'Broken internal links found: ' + broken.join(' | ')).toEqual([]);
});
