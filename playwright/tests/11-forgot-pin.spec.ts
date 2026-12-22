import { test, expect } from '@playwright/test';

test.describe('Forgot PIN Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('shows Forgot PIN link on login screen', async ({ page }) => {
    const forgotLink = page.getByRole('button', { name: /forgot pin/i })
      .or(page.getByText(/forgot pin/i).first());
    await expect(forgotLink.first()).toBeVisible({ timeout: 5_000 });
  });

  test('clicking Forgot PIN navigates to recovery screen', async ({ page }) => {
    const forgotLink = page.getByRole('button', { name: /forgot pin/i })
      .or(page.getByText(/forgot pin/i).first());
    await forgotLink.first().click({ force: true });
    // Should show email input field
    await expect(
      page.getByPlaceholder(/email/i).or(page.locator('input[type="email"]')).first()
    ).toBeVisible({ timeout: 5_000 });
  });

  test('shows error for invalid email in recovery flow', async ({ page }) => {
    const forgotLink = page.getByRole('button', { name: /forgot pin/i })
      .or(page.getByText(/forgot pin/i).first());
    await forgotLink.first().click({ force: true });

    const emailInput = page.getByPlaceholder(/email/i)
      .or(page.locator('input[type="email"]')).first();
    await emailInput.waitFor({ state: 'visible', timeout: 5_000 });
    await emailInput.fill('not-an-email');
    await page.getByRole('button', { name: /send recovery code|send code|continue|next/i }).first().click({ force: true });
    // Should show an error about invalid email
    await expect(
      page.getByText(/valid email|invalid email/i).first()
    ).toBeVisible({ timeout: 4_000 });
  });

  test('can go back to login from recovery screen', async ({ page }) => {
    const forgotLink = page.getByRole('button', { name: /forgot pin/i })
      .or(page.getByText(/forgot pin/i).first());
    await forgotLink.first().click({ force: true });

    await page.waitForTimeout(500);
    // Should have a back/cancel button
    const backBtn = page.getByRole('button', { name: /back|cancel/i }).first();
    await expect(backBtn).toBeVisible({ timeout: 4_000 });
    await backBtn.click({ force: true });

    // Should return to PIN login screen
    await expect(
      page.getByRole('button', { name: /^OK$/i }).first()
    ).toBeVisible({ timeout: 5_000 });
  });

  test('recovery screen shows recovery email step', async ({ page }) => {
    const forgotLink = page.getByRole('button', { name: /forgot pin/i })
      .or(page.getByText(/forgot pin/i).first());
    await forgotLink.first().click({ force: true });

    await expect(
      page.getByText(/recovery email|enter.*email|reset.*pin/i).first()
    ).toBeVisible({ timeout: 5_000 });
  });
});
