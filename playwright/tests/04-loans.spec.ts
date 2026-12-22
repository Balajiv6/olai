import { test, expect, type Page } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

/** The page shows either the empty state (no loan yet) or the hero with the flow, stats and summary. */
const hasLoan = async (page: Page) => (await page.getByTestId('loan-hero').count()) > 0;

test.describe('Loans / EMI Page', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/loans');
    await page.waitForLoadState('load');
    await waitForLoad(page);
  });

  test('renders the loans page with its header', async ({ page }) => {
    await expect(page).toHaveURL(/\/loans/);
    await expect(page.getByTestId('loans-page')).toBeVisible();
    await expect(page.getByTestId('loans-header')).toBeVisible();
  });

  test('without a loan it shows the empty state whose action opens the calculator', async ({ page }) => {
    if (await hasLoan(page)) test.skip(true, 'a loan exists in the test data');
    await expect(page.getByText(/no loan set up yet/i)).toBeVisible();
    await page.getByTestId('empty-state-action').click();
    await expect(page.getByTestId('loan-calc-modal')).toBeVisible();
  });

  test('the header Calculator button opens the EMI calculator with its fields', async ({ page }) => {
    await page.getByTestId('loan-calc-open').click();
    const modal = page.getByTestId('loan-calc-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByText(/principal/i).first()).toBeVisible();
    await expect(modal.getByText(/interest rate|annual rate/i).first()).toBeVisible();
    await expect(modal.getByText(/tenure/i).first()).toBeVisible();
    await expect(modal.getByText(/start date/i).first()).toBeVisible();
    await expect(page.getByTestId('loan-generate')).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
    await expect(modal).not.toBeVisible();
  });

  test('Generate on an empty calculator shows validation errors and keeps the modal open', async ({ page }) => {
    await page.getByTestId('loan-calc-open').click();
    await page.getByTestId('loan-generate').click();
    const modal = page.getByTestId('loan-calc-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('alert').first()).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('with a loan the hero shows the flow, status pill and the key stats', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await expect(page.getByTestId('loan-flow')).toBeVisible();
    await expect(page.getByTestId('loan-status-pill')).toBeVisible();
    await expect(page.getByTestId('loan-stat-paid')).toBeVisible();
  });

  test('with a loan the summary lists the facts and offers Edit', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await expect(page.getByTestId('loan-summary')).toBeVisible();
    await expect(page.getByTestId('loan-details-edit')).toBeVisible();
  });

  test('the header shows Past transactions, Schedule and PDF actions for a loan', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    for (const id of ['loan-past-open', 'loan-schedule-open', 'loan-pdf', 'loan-more']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test('Past transactions opens a read-only sheet grouped by year or type', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await page.getByTestId('loan-past-open').click();
    const modal = page.getByTestId('loan-past-modal');
    await expect(modal).toBeVisible();
    // Read-only: no add, edit or delete controls inside the sheet.
    await expect(modal.getByRole('button', { name: /add|edit|delete/i })).toHaveCount(0);
    const byType = modal.getByTestId('loan-past-tab-type');
    if (await byType.count() > 0) {
      await byType.click();
      await expect(modal).toBeVisible();
    }
    await page.keyboard.press('Escape');
  });

  test('the Schedule button opens the EMI schedule', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await page.getByTestId('loan-schedule-open').click();
    await expect(page.locator('.ant-modal, .ant-drawer').last()).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('the More menu is reachable for a loan', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await page.getByTestId('loan-more').click();
    await expect(page.locator('.ant-dropdown, .ant-modal, .ant-drawer').last()).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('More menu opens the Prepayments sheet and links to the schedule', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await page.getByTestId('loan-more').click();
    await page.getByTestId('loan-prepay-open').click();
    await expect(page.getByTestId('loan-prepay-to-schedule')).toBeVisible();
    await page.getByTestId('loan-prepay-to-schedule').click();
    await expect(page.locator('.ant-modal, .ant-drawer').last()).toBeVisible();
  });

  test('the schedule offers an Only prepayments switch when prepayments exist', async ({ page }) => {
    if (!(await hasLoan(page))) test.skip(true, 'no loan in the test data');
    await page.getByTestId('loan-schedule-open').click();
    const sw = page.getByTestId('sched-prepay-only');
    if (await sw.count() === 0) test.skip(true, 'no prepayments in the test data');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
  });
});
