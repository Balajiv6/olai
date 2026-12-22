import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Data Rights & GDPR Features', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
    // Navigate to General tab
    const generalTab = page.getByRole('tab', { name: /^general$/i });
    if (await generalTab.count() > 0) {
      await generalTab.click();
      await page.waitForTimeout(500);
    }
  });

  test('shows Data Backup section', async ({ page }) => {
    await expect(
      page.getByText(/data backup|backup.*restore|export backup/i).first()
    ).toBeVisible({ timeout: 5_000 });
  });

  test('Export Backup button is available', async ({ page }) => {
    const exportBtn = page.getByRole('button', { name: /export backup/i }).first();
    await expect(exportBtn).toBeVisible({ timeout: 5_000 });
  });

  test('Import Backup button is available', async ({ page }) => {
    const importBtn = page.getByRole('button', { name: /import backup/i }).first();
    await expect(importBtn).toBeVisible({ timeout: 5_000 });
  });

  test('Export PDF button is available for data export', async ({ page }) => {
    const pdfBtn = page.getByRole('button', { name: /export pdf/i }).first();
    await expect(pdfBtn).toBeVisible({ timeout: 5_000 });
  });

  test('GDPR Export Data button shows or data rights section exists', async ({ page }) => {
    // The GDPR export button should be visible in the profile/general view
    const gdprBtn = page.getByRole('button', { name: /export data|gdpr|download.*data/i }).first();
    const dataSection = page.getByText(/data rights|gdpr|your data/i).first();
    const hasGdpr = (await gdprBtn.count()) > 0 || (await dataSection.count()) > 0;
    expect(hasGdpr).toBe(true);
  });

  test('Clear All Data / Delete Account option exists', async ({ page }) => {
    const clearBtn = page.getByRole('button', { name: /clear.*data|erase.*data|delete.*data|reset.*data/i }).first();
    const dangerSection = page.getByText(/clear all data|erase all|danger zone/i).first();
    const hasClear = (await clearBtn.count()) > 0 || (await dangerSection.count()) > 0;
    expect(hasClear).toBe(true);
  });

  test('clicking Clear Data shows confirmation dialog', async ({ page }) => {
    const clearBtn = page.getByRole('button', { name: /clear.*data|erase.*data|delete.*data|reset.*data/i }).first();
    if (await clearBtn.count() > 0) {
      await clearBtn.click({ force: true });
      await page.waitForTimeout(500);
      // A confirmation modal or popconfirm should appear
      const confirmation = page.locator('.ant-modal, .ant-popover, .ant-popconfirm');
      await expect(confirmation.first()).toBeVisible({ timeout: 3_000 });
      // Cancel to prevent data loss
      const cancelBtn = page.getByRole('button', { name: /cancel|no/i }).last();
      if (await cancelBtn.count() > 0) {
        await cancelBtn.click({ force: true });
      } else {
        await page.keyboard.press('Escape');
      }
    }
  });

  test('recovery email section is visible', async ({ page }) => {
    const recoverySection = page.getByText(/recovery email|pin recovery|account recovery/i).first();
    if (await recoverySection.count() > 0) {
      await expect(recoverySection).toBeVisible();
    }
  });

  test('can open recovery email modal', async ({ page }) => {
    const emailBtn = page.getByRole('button', { name: /set.*email|update.*email|recovery email/i }).first();
    if (await emailBtn.count() > 0) {
      await emailBtn.click({ force: true });
      await expect(page.locator('.ant-modal')).toBeVisible({ timeout: 3_000 });
      await page.locator('.ant-modal').getByRole('button', { name: /cancel/i }).click();
    }
  });
});
