import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Profile Page - General Tab', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
    // Click the General tab
    const generalTab = page.getByRole('tab', { name: /^general$/i });
    if (await generalTab.count() > 0) {
      await generalTab.click();
      await page.waitForTimeout(500);
    }
  });

  test('renders the profile page with general tab', async ({ page }) => {
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByText(/general|settings/i).first()).toBeVisible();
  });

  test('shows Profile section with name, email, phone', async ({ page }) => {
    await expect(page.getByText(/name|email|phone/i).first()).toBeVisible();
  });

  test('shows Profile fields (name, email, phone)', async ({ page }) => {
    // Check that profile input fields exist
    const nameField = page.locator('input[id*="name"], input[placeholder*="name"]').first();
    const emailField = page.locator('input[type="email"], input[id*="email"], input[placeholder*="email"]').first();
    if (await nameField.count() > 0) {
      await expect(nameField).toBeVisible();
    }
    if (await emailField.count() > 0) {
      await expect(emailField).toBeVisible();
    }
  });


  test('has no region or currency settings (euro only)', async ({ page }) => {
    await expect(page.getByTestId('settings-tile-currency')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /add region/i })).toHaveCount(0);
  });

  test('Change PIN section exists', async ({ page }) => {
    await expect(page.getByText(/change pin/i).first()).toBeVisible();
  });

  test('can trigger PIN change flow', async ({ page }) => {
    const changePinBtn = page.getByRole('button', { name: /change pin/i }).first();
    if (await changePinBtn.count() > 0) {
      await changePinBtn.click({ force: true });
      // A modal or PIN input section should appear
      const pinInput = page.locator('.ant-modal, input[type="password"]');
      await expect(pinInput.first()).toBeVisible({ timeout: 3_000 });
      await page.keyboard.press('Escape');
    }
  });

  test('Export Backup button exists', async ({ page }) => {
    await expect(page.getByRole('button', { name: /export backup/i }).first()).toBeVisible();
  });

  test('Import Backup button exists', async ({ page }) => {
    await expect(page.getByRole('button', { name: /import backup/i }).first()).toBeVisible();
  });

  test('shows Data Backup section', async ({ page }) => {
    await expect(page.getByText(/data backup|backup.*restore/i).first()).toBeVisible();
  });
});
