import { expect, test } from '@playwright/test';

async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(Math.max(dimensions.document, dimensions.body)).toBeLessThanOrEqual(dimensions.viewport);
}

test('branding, navigation, and ODE/PDE workflows fit the viewport', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('.brand-logo')).toBeVisible();
  const logoLoads = await page.locator('.brand-logo').evaluate(img => img.complete && img.naturalWidth > 0);
  expect(logoLoads).toBeTruthy();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Make complex math/ })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.locator('.nav-link').filter({ hasText: 'ODE solver' }).click();
  await expect(page.getByRole('heading', { name: /ODE solver/ })).toBeVisible();
  await page.locator('.calculate-button').click();
  await expect(page.locator('.answer-banner')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.locator('.nav-link').filter({ hasText: 'Elliptic PDE' }).click();
  await expect(page.getByRole('heading', { name: /Elliptic PDE/ })).toBeVisible();
  await page.locator('.calculate-button').click();
  await expect(page.locator('.grid-card')).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('favicon is served from the deployed base path', async ({ page, request }) => {
  await page.goto('./');
  const faviconHref = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(faviconHref).toContain('/Numera/favicon.svg');
  const response = await request.get(new URL(faviconHref, page.url()).toString());
  expect(response.ok()).toBeTruthy();
  expect(response.headers()['content-type']).toContain('image/svg+xml');
});
