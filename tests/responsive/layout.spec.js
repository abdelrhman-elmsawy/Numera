import { expect, test } from '@playwright/test';

async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(Math.max(dimensions.document, dimensions.body)).toBeLessThanOrEqual(dimensions.viewport);
}

test('branding, navigation, ODE/PDE workflows, and large grids fit the viewport without errors', async ({ page }) => {
  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', err => consoleErrors.push(err.message));

  await page.goto('./');
  await expect(page.locator('.brand-logo')).toBeVisible();
  const logoLoads = await page.locator('.brand-logo').evaluate(img => img.complete && img.naturalWidth > 0);
  expect(logoLoads).toBeTruthy();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Make complex math/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Numera on GitHub' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Dark mode updates <html> data-theme and color-scheme so native scrollbars/controls match
  await page.getByRole('button', { name: /Switch to dark theme/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const colorScheme = await page.evaluate(() => document.documentElement.style.colorScheme);
  expect(colorScheme).toBe('dark');
  await page.getByRole('button', { name: /Switch to light theme/ }).click();

  // ODE workflow: default RK4 completes in exactly 10 steps (no phantom 11th step) and preserves custom inputs across method switch
  await page.locator('.nav-link').filter({ hasText: 'ODE solver' }).click();
  await expect(page.getByRole('heading', { name: /ODE solver/ })).toBeVisible();
  await page.locator('.calculate-button').click();
  await expect(page.locator('.answer-banner')).toBeVisible();
  await expect(page.locator('.result-header p')).toContainText('10 steps calculated');
  await expectNoHorizontalOverflow(page);

  const exprInput = page.getByLabel(/RIGHT-HAND SIDE/);
  await exprInput.fill('sin(x) + y');
  await page.getByLabel('NUMERICAL METHOD').selectOption('euler');
  await expect(exprInput).toHaveValue('sin(x) + y');

  // PDE workflow: default grid + 20x20 grid stay within viewport and use consistent 1-based node indexing
  await page.locator('.nav-link').filter({ hasText: 'Elliptic PDE' }).click();
  await expect(page.getByRole('heading', { name: /Elliptic PDE/ })).toBeVisible();
  await page.locator('.calculate-button').click();
  await expect(page.locator('.grid-card')).toBeVisible();
  await expect(page.locator('.heatmap')).toContainText('u(1,1)');
  await expect(page.locator('.table-card')).toContainText('u(1,1)');
  await expectNoHorizontalOverflow(page);

  await page.getByLabel('Interior columns').fill('20');
  await page.getByLabel('Interior rows').fill('20');
  await page.locator('.calculate-button').click();
  await expect(page.locator('.grid-card')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  expect(consoleErrors).toEqual([]);
});

test('favicon assets are served from the deployed base path', async ({ page, request }) => {
  await page.goto('./');

  const svgHref = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href');
  expect(svgHref).toContain('/Numera/favicon.svg');
  const svgResponse = await request.get(new URL(svgHref, page.url()).toString());
  expect(svgResponse.ok()).toBeTruthy();
  expect(svgResponse.headers()['content-type']).toContain('image/svg+xml');

  const appleTouchHref = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(appleTouchHref).toContain('/Numera/apple-touch-icon.png');
  const appleTouchResponse = await request.get(new URL(appleTouchHref, page.url()).toString());
  expect(appleTouchResponse.ok()).toBeTruthy();
  expect(appleTouchResponse.headers()['content-type']).toContain('image/png');
});
