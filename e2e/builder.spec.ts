import { expect, test } from '@playwright/test';

import { dragTo, openDemo, stageTitles, treeItem } from './helpers';

test.describe('drag and drop', () => {
  test('drags an Approval step from the palette into a stage', async ({ page }) => {
    await openDemo(page);
    const intake = treeItem(page, 'Stage "Intake"');
    await expect(intake.getByRole('treeitem')).toHaveCount(1);

    await dragTo(page, page.locator('[data-raf-palette-item="approval"]'), intake);

    await expect(intake.getByRole('treeitem')).toHaveCount(2);
    await expect(intake.getByRole('treeitem').nth(1)).toHaveAttribute('aria-label', 'Approval "Approval"');
    // The new step is selected and open in the inspector.
    await expect(page.getByRole('complementary', { name: 'Inspector' }).getByLabel('Caption')).toHaveValue('Approval');
  });

  test('drags a stage below the decision', async ({ page }) => {
    await openDemo(page);
    expect((await stageTitles(page))[0]).toBe('Stage "Intake"');
    // Zoom out so the whole flow (and the drop target) is on screen.
    await page.getByRole('button', { name: 'Fit to screen' }).click();
    const header = treeItem(page, 'Stage "Intake"').locator('div').first();
    // The connector right after the decision, in the root path, is slot "2".
    await dragTo(page, header, page.locator('[data-raf-slot="2"]'));

    const titles = await stageTitles(page);
    expect(titles.indexOf('Stage "Intake"')).toBeGreaterThan(titles.indexOf('Stage "Executive approval"'));
    const rootOrder = await page
      .locator('[data-raf-tree] > [role="treeitem"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(rootOrder).toEqual(['Decision "Order amount"', 'Stage "Intake"', 'Stage "Release"']);
  });

  test('reorders branches within a decision', async ({ page }) => {
    await openDemo(page);
    const branches = () =>
      page.locator('[data-raf-branch]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(await branches()).toEqual(['branch "Small orders"', 'branch "Medium orders"', 'branch "Large orders"']);

    const small = treeItem(page, 'branch "Small orders"').locator('div').nth(1);
    const large = treeItem(page, 'branch "Large orders"').locator('div').nth(1);
    await dragTo(page, small, large);

    expect(await branches()).toEqual(['branch "Medium orders"', 'branch "Large orders"', 'branch "Small orders"']);
  });

  test('shows a not-allowed state for invalid targets', async ({ page }) => {
    await openDemo(page);
    const source = page.locator('[data-raf-palette-item="approval"]');
    const slot = page.locator('[data-raf-slot="1"]');
    const from = await source.boundingBox();
    const to = await slot.boundingBox();
    if (!from || !to) throw new Error('not visible');
    await page.mouse.move(from.x + 20, from.y + 15);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y + 25, { steps: 3 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
    await expect(slot).toHaveAttribute('data-raf-drop-state', 'invalid');
    await expect(page.locator('[data-raf-drag-preview]')).toHaveAttribute('data-raf-drag-preview', 'rejected');
    await page.keyboard.press('Escape');
    await page.mouse.up();
  });
});

test.describe('export', () => {
  test('exports the purchase order flow as amount bands', async ({ page }) => {
    await openDemo(page);
    await page.getByRole('button', { name: 'Export bands' }).click();
    const dialog = page.getByRole('dialog', { name: 'Export bands' });
    await expect(dialog).toBeVisible();
    const json = JSON.parse((await dialog.locator('[data-raf-code]').textContent()) ?? '{}') as {
      bands: { amountMin: string; amountMax: string | null; steps: { caption: string }[] }[];
    };
    expect(json.bands.map((b) => [b.amountMin, b.amountMax, b.steps.length])).toEqual([
      ['0.00', '5000.00', 1],
      ['5000.00', '20000.00', 2],
      ['20000.00', null, 3],
    ]);
    await expect(dialog).toContainText('left out');
  });

  test('explains why a flow cannot be exported as bands', async ({ page }) => {
    await openDemo(page);
    await page.locator('[data-raf-branch]').first().getByText('Small orders').click();
    const inspector = page.getByRole('complementary', { name: 'Inspector' });
    await inspector.getByLabel('Field', { exact: true }).selectOption('priority');
    await page.getByRole('button', { name: 'Export bands' }).click();
    await expect(page.getByRole('dialog').locator('[data-raf-bands-error]')).toHaveAttribute(
      'data-raf-bands-error',
      'NOT_AN_AMOUNT_DECISION',
    );
  });
});

test.describe('keyboard', () => {
  test('moves selection with arrows, reorders with Alt+Arrow, deletes and undoes', async ({ page }) => {
    await openDemo(page);
    await treeItem(page, 'Stage "Intake"').getByText('Intake', { exact: true }).click();
    await expect(treeItem(page, 'Stage "Intake"')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(treeItem(page, 'Background task "Reserve budget"')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Alt+ArrowDown');
    const rootOrder = () =>
      page
        .locator('[data-raf-tree] > [role="treeitem"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(await rootOrder()).toEqual(['Decision "Order amount"', 'Stage "Intake"', 'Stage "Release"']);
    await page.keyboard.press('Delete');
    expect(await rootOrder()).toEqual(['Decision "Order amount"', 'Stage "Release"']);
    await page.keyboard.press('Control+z');
    expect(await rootOrder()).toEqual(['Decision "Order amount"', 'Stage "Intake"', 'Stage "Release"']);
  });

  test('picks up and drops a step with the keyboard', async ({ page }) => {
    await openDemo(page);
    const step = treeItem(page, 'Background task "Reserve budget"');
    await step.click();
    await page.keyboard.press('Space');
    await page.waitForTimeout(100);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(100);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(100);
    await page.keyboard.press('Space');
    await expect(treeItem(page, 'Stage "Intake"').getByRole('treeitem')).toHaveCount(0);
  });
});

test('persists the flow across reloads', async ({ page }) => {
  await openDemo(page);
  await page.getByLabel('Flow name', { exact: true }).first().fill('Capex policy');
  await page.goto('/');
  await expect(page.getByLabel('Flow name', { exact: true }).first()).toHaveValue('Capex policy');
});
