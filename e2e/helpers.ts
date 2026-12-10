import { type Locator, type Page, expect } from '@playwright/test';

/** Opens the demo with a fresh purchase order flow (ignores anything saved in localStorage). */
export async function openDemo(page: Page, query = 'fresh'): Promise<void> {
  await page.goto(`/?${query}`);
  await expect(page.getByRole('tree', { name: 'Approval flow' })).toBeVisible();
}

/**
 * Drags with real pointer events in small steps, the way a user does, so dnd-kit's
 * activation distance, collision detection and auto-scroll all run.
 */
export async function dragTo(
  page: Page,
  source: Locator,
  target: Locator,
  options: { targetOffsetY?: number } = {},
): Promise<void> {
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('drag source or target is not visible');
  const startX = from.x + Math.min(from.width / 2, 40);
  const startY = from.y + Math.min(from.height / 2, 18);
  const endX = to.x + to.width / 2;
  const endY = to.y + (options.targetOffsetY ?? to.height / 2);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 8, startY + 8, { steps: 4 });
  await page.mouse.move(endX, endY, { steps: 20 });
  await page.waitForTimeout(120);
  await page.mouse.move(endX, endY + 1, { steps: 2 });
  await page.mouse.up();
}

export const treeItem = (page: Page, name: string | RegExp): Locator =>
  page.getByRole('treeitem', { name, exact: typeof name === 'string' });

/** Names of the stages in document order. */
export async function stageTitles(page: Page): Promise<string[]> {
  return page
    .locator('[data-raf-node-kind="stage"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
}
