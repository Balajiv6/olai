import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Expenses Page', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/expenses');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the page with the month pill, 12-month strip, hero and list', async ({ page }) => {
    await expect(page).toHaveURL(/\/expenses/);
    await expect(page.getByTestId('expenses-page')).toBeVisible();
    await expect(page.getByTestId('expenses-month')).toBeVisible();
    await expect(page.getByTestId('expenses-strip')).toBeVisible();
    await expect(page.locator('[data-testid^="strip-month-"]')).toHaveCount(12);
    await expect(page.getByTestId('expenses-hero')).toBeVisible();
    await expect(page.getByTestId('expenses-list')).toBeVisible();
  });

  test('shows planned and actual in the hero', async ({ page }) => {
    await expect(page.getByTestId('expenses-stat-planned')).toBeVisible();
    await expect(page.getByTestId('expenses-stat-actual')).toBeVisible();
    await expect(page.getByTestId('expenses-stat-diff')).toBeVisible();
  });

  test('month navigation: previous, next and back to this month', async ({ page }) => {
    const label = page.getByTestId('month-label');
    const current = await label.textContent();
    await page.getByTestId('month-prev').click();
    await expect(label).not.toHaveText(current ?? '');
    await expect(page.getByTestId('month-today')).toBeVisible();
    await page.getByTestId('month-today').click();
    await expect(label).toHaveText(current ?? '');
    await expect(page.getByTestId('month-today')).toHaveCount(0);
  });

  test('selecting a month in the strip updates the month label', async ({ page }) => {
    const items = page.locator('[data-testid^="strip-month-"]');
    const first = items.first();
    const iso = (await first.getAttribute('data-testid'))!.replace('strip-month-', '');
    await first.click();
    await expect(first).toHaveAttribute('aria-current', 'true');
    const [year, month] = iso.split('-').map(Number);
    const expected = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
    await expect(page.getByTestId('month-label')).toHaveText(expected);
  });

  test('income expands from the hero and Add income opens the modal', async ({ page }) => {
    const toggle = page.getByTestId('income-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('income-panel')).toHaveAttribute('data-open', 'true');
    await page.getByTestId('income-add').click();
    await expect(page.getByTestId('income-modal')).toBeVisible();
    await page.getByTestId('income-modal').getByRole('button', { name: /cancel/i }).click();
    await expect(page.getByTestId('income-modal')).not.toBeVisible();
  });

  test('can open Add Income from the header', async ({ page }) => {
    await page.getByTestId('add-income').click();
    await expect(page.getByTestId('income-modal')).toBeVisible();
    await page.getByTestId('income-modal').getByRole('button', { name: /cancel/i }).click();
    await expect(page.getByTestId('income-modal')).not.toBeVisible();
  });

  test('Add Income modal validates the name field (letters only)', async ({ page }) => {
    await page.getByTestId('add-income').click();
    const modal = page.getByTestId('income-modal');
    await modal.getByTestId('income-name').fill('123Invalid');
    await page.getByTestId('income-save').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('alert').first()).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('can open Add Expense and validates an empty form', async ({ page }) => {
    await page.getByTestId('add-expense').click();
    const modal = page.getByTestId('expense-modal');
    await expect(modal).toBeVisible();
    await page.getByTestId('expense-save').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('alert').first()).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
    await expect(modal).not.toBeVisible();
  });

  test('add, edit and delete an expense through the modals', async ({ page }) => {
    const name = `E2E Expense ${Date.now()}`;
    await page.getByTestId('add-expense').click();
    await page.getByTestId('expense-name').fill(name);
    await page.getByTestId('expense-r1').fill('111');
    await page.getByTestId('expense-save').click();
    await expect(page.getByTestId('expense-modal')).not.toBeVisible({ timeout: 8000 });

    // A name without a keyword is suggested into the "other" group. Groups are collapsed by default unless
    // they hold a problem (over or overdue), so expand it first when needed.
    const toggle = page.getByTestId('group-toggle-other');
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
    const row = page.getByTestId(`expense-card-${name}`);
    await expect(row).toBeVisible();
    // Nothing entered yet: "notEntered" before the due day of the month, "overdue" after it.
    await expect(row).toHaveAttribute('data-status', /^(notEntered|overdue)$/);

    await row.click();
    await page.getByTestId('expense-actual').fill('150');
    await page.getByTestId('expense-save').click();
    await expect(page.getByTestId('expense-modal')).not.toBeVisible({ timeout: 8000 });
    await expect(row).toHaveAttribute('data-status', 'over');
    await expect(row).toContainText(/over by/i);

    await row.click();
    await page.getByTestId('expense-delete').click();
    await page.locator('.ant-modal-confirm-btns .ant-btn-dangerous').click();
    await expect(page.getByTestId(`expense-card-${name}`)).toHaveCount(0);
  });

  test('expense rows live in collapsible groups that can be toggled', async ({ page }) => {
    const toggles = page.locator('[data-testid^="group-toggle-"]');
    if (await toggles.count() === 0) test.skip(true, 'no expenses in the test data');
    const first = toggles.first();
    const before = await first.getAttribute('aria-expanded');
    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', before === 'true' ? 'false' : 'true');
    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', before ?? 'false');
  });

  test('the needs-attention chip, when shown, filters the list to groups with problems', async ({ page }) => {
    const chip = page.getByTestId('attention-filter');
    if (await chip.count() === 0) test.skip(true, 'nothing over or overdue this month');
    await expect(chip).toHaveAttribute('aria-pressed', 'false');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid^="group-"][data-status="onTrack"]')).toHaveCount(0);
  });

  test('region filter in the list header shows a filtered subtotal', async ({ page }) => {
    const tabs = page.getByTestId('expenses-region-tabs');
    if (await tabs.count() === 0) test.skip(true, 'single-region data');
    await tabs.getByRole('tab').first().click();
    await expect(page.getByTestId('expenses-region-total')).toBeVisible();
  });

  test('PDF export button exists on the Expenses page', async ({ page }) => {
    await expect(page.getByTestId('expenses-pdf')).toBeVisible();
  });

  // Recurring expense rules were intentionally removed from the Expenses page (PRD P1-6), and the
  // monthly budget management UI is not part of the page any more. Re-enable these when that UI returns.
  test.fixme('recurring expense rules section (feature removed, PRD P1-6)', async () => {});
  test.fixme('monthly budgets management section (UI not present)', async () => {});
});
