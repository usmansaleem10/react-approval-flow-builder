import { type Page, expect, test } from '@playwright/test';

import { openDemo, treeItem } from './helpers';

// Regenerates the README images: `pnpm screenshots`. Skipped in normal test runs.
test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate docs/screenshots');
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

const shot = (page: Page, name: string) => page.screenshot({ path: `docs/screenshots/${name}.png` });

test('light: purchase order preset', async ({ page }) => {
  await openDemo(page, 'fresh&theme=light');
  await treeItem(page, 'Approval "Finance review"').first().click();
  await shot(page, 'light');
});

test('dark: purchase order preset', async ({ page }) => {
  await openDemo(page, 'fresh&theme=dark');
  await treeItem(page, 'Approval "CFO approval"').click();
  await shot(page, 'dark');
});

test('mid-drag: approval step from the palette onto a stage', async ({ page }) => {
  await openDemo(page, 'fresh&theme=light');
  const source = page.locator('[data-raf-palette-item="approval"]');
  const target = treeItem(page, 'Stage "Intake"');
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('not visible');
  await page.mouse.move(from.x + 30, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 25, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height - 30, { steps: 25 });
  await page.waitForTimeout(250);
  await shot(page, 'drag');
  await page.mouse.up();
});

test('validation: issues panel', async ({ page }) => {
  await openDemo(page, 'fresh&theme=light');
  // Break the policy: overlapping amount bands and a missing approver.
  await page.locator('[data-raf-branch]').nth(1).getByText('Medium orders').click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await inspector.getByLabel('From (inclusive)').fill('4000');
  await treeItem(page, 'Approval "CFO approval"').click();
  await inspector.getByRole('button', { name: 'Remove cfo' }).click();
  await page.getByRole('button', { name: /Validate/ }).click();
  await expect(page.locator('[data-raf-issue]').first()).toBeVisible();
  await shot(page, 'validation');
});

test('theming: brand preset in dark mode, compact', async ({ page }) => {
  await openDemo(page, 'fresh&theme=dark');
  await page.getByText('Ledger', { exact: true }).click();
  await page.getByText('Compact', { exact: true }).click();
  await shot(page, 'theme-ledger-dark');
});

test('export: amount bands', async ({ page }) => {
  await openDemo(page, 'fresh&theme=light');
  await page.getByRole('button', { name: 'Export bands' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'export-bands');
});
