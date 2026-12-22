import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Savings Goals Page', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/savings');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the savings page with its header and Add goal button', async ({ page }) => {
    await expect(page).toHaveURL(/\/savings/);
    await expect(page.getByTestId('savings-page')).toBeVisible();
    await expect(page.getByTestId('savings-header')).toBeVisible();
    await expect(page.getByTestId('add-goal')).toBeVisible();
  });

  test('can open the Add goal pop-up and cancel it', async ({ page }) => {
    await page.getByTestId('add-goal').click();
    const sheet = page.getByTestId('goal-sheet');
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: /cancel/i }).click();
    await expect(sheet).not.toBeVisible();
  });

  test('?add=1 opens the Add goal pop-up (dashboard quick-add)', async ({ page }) => {
    await page.goto('/savings?add=1');
    await waitForLoad(page);
    await expect(page.getByTestId('goal-sheet')).toBeVisible();
  });

  test('Add goal validates an empty title', async ({ page }) => {
    await page.getByTestId('add-goal').click();
    const sheet = page.getByTestId('goal-sheet');
    await sheet.getByTestId('goal-save').click();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.ant-form-item-explain-error').first()).toBeVisible({ timeout: 5_000 });
    await sheet.getByRole('button', { name: /cancel/i }).click();
  });

  test('Add goal rejects a negative target amount', async ({ page }) => {
    await page.getByTestId('add-goal').click();
    const sheet = page.getByTestId('goal-sheet');
    await sheet.getByLabel(/goal name/i).fill('Test Goal');
    await sheet.getByLabel(/target amount/i).fill('-100');
    await sheet.getByTestId('goal-save').click();
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: /cancel/i }).click();
  });

  test('can add a new savings goal and see its card', async ({ page }) => {
    const title = `Playwright Test Goal ${Date.now()}`;
    await page.getByTestId('add-goal').click();
    const sheet = page.getByTestId('goal-sheet');
    await sheet.getByLabel(/goal name/i).fill(title);
    await sheet.getByLabel(/target amount/i).fill('5000');
    await sheet.getByTestId('goal-save').click();
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 6_000 });
  });

  test('a goal card opens the goal sheet with the plan tab', async ({ page }) => {
    const card = page.locator('[data-testid^="goal-card-"]').first();
    if (await card.count() === 0) test.skip(true, 'no goals in the test data');
    await card.click();
    const sheet = page.getByTestId('goal-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('goal-summary')).toBeVisible();
    await sheet.getByTestId('segmented-tab-edit').click();
    await expect(sheet.getByTestId('goal-form')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('shows the month plan grid with 16 tiles and pages by a year', async ({ page }) => {
    const grid = page.getByTestId('plan-grid');
    if (await grid.count() === 0) test.skip(true, 'no goals in the test data');
    await expect(grid.locator('[data-testid^="plan-tile-"]')).toHaveCount(16);
    await expect(grid.locator('[data-rel="current"]')).toHaveCount(1);
    const range = page.getByTestId('plan-range');
    const before = await range.textContent();
    const next = page.getByTestId('plan-pager-next');
    if (await next.isEnabled()) {
      await next.click();
      await expect(range).not.toHaveText(before ?? '');
      await page.getByTestId('plan-today').click();
      await expect(range).toHaveText(before ?? '');
    }
  });

  test('a month tile opens the month sheet with save', async ({ page }) => {
    const tile = page.locator('[data-testid^="plan-tile-"][data-rel="current"]');
    if (await tile.count() === 0) test.skip(true, 'no goals in the test data');
    await tile.click();
    const sheet = page.getByTestId('month-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('month-planned')).toBeVisible();
    await expect(sheet.getByTestId('month-saved')).toBeVisible();
    await sheet.getByTestId('month-save').click();
    await expect(sheet).not.toBeVisible();
  });

  test('"I saved this month" opens the quick save sheet and cancels', async ({ page }) => {
    const log = page.getByTestId('log-saving');
    if (await log.count() === 0) test.skip(true, 'no open goals in the test data');
    await log.click();
    const sheet = page.getByTestId('quick-save-sheet');
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: /cancel/i }).click();
    await expect(sheet).not.toBeVisible();
  });

  test('the timeline sits behind a disclosure toggle', async ({ page }) => {
    const toggle = page.getByTestId('timeline-toggle');
    if (await toggle.count() === 0) test.skip(true, 'no goal has a monthly plan');
    const before = await toggle.getAttribute('aria-expanded');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true');
  });

  test('has an export PDF action when goals exist', async ({ page }) => {
    if (await page.locator('[data-testid^="goal-card-"]').count() === 0) test.skip(true, 'no goals in the test data');
    await expect(page.getByTestId('savings-pdf')).toBeVisible();
  });
});
