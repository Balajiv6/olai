import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Profile Page - Personal Info & Credentials Tabs', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the profile page', async ({ page }) => {
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('shows personal info sections', async ({ page }) => {
    // Click on Personal Info tab first
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(500);
    }
    await expect(
      page.getByText(/personal|bank|credential|insurance/i).first(),
    ).toBeVisible();
  });

  test('shows bank info section', async ({ page }) => {
    // Navigate to the Personal Info tab where bank/financial info is listed
    const personalInfoTab = page.getByRole('tab', { name: /personal info/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
    }
    await expect(page.getByText(/bank|personal info|credential/i).first()).toBeVisible();
  });

  test('can open Add Info modal', async ({ page }) => {
    const addBtn = page.getByRole('button', { name: /add/i }).first();
    if (await addBtn.count() > 0) {
      await addBtn.click({ force: true });
      const modal = page.locator('.ant-modal');
      await expect(modal).toBeVisible();
      await modal.getByRole('button', { name: /cancel/i }).click();
    }
  });

  test('bank info modal shows country-aware template fields', async ({ page }) => {
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(400);
    }

    const addBtn = page.getByRole('button', { name: /add/i }).first();
    await addBtn.click({ force: true });

    const modal = page.locator('.ant-modal');
    await expect(modal).toBeVisible();

    // Switch to bank template mode
    const typeField = modal.getByText('Type').locator('xpath=..').locator('input').first();
    await typeField.fill('Bank info');

    // Default template should expose country and routing field label
    await expect(modal.getByText(/^Country$/)).toBeVisible();
    await expect(modal.getByText(/^IFSC Code$/)).toBeVisible();

    // Switch country and verify template-specific label/fields
    const countryField = modal.getByText('Country').locator('xpath=..').locator('input').first();
    await countryField.fill('Belgium');
    await expect(modal.getByText(/^National Bank Code$/)).toBeVisible();
    await expect(modal.getByText(/^IBAN$/)).toBeVisible();
    await expect(modal.getByText(/^SWIFT \/ BIC$/)).toBeVisible();

    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('bank info modal blocks invalid IFSC format', async ({ page }) => {
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(400);
    }

    const addBtn = page.getByRole('button', { name: /add/i }).first();
    await addBtn.click({ force: true });

    const modal = page.locator('.ant-modal');
    await expect(modal).toBeVisible();

    const nameField = modal.getByText('Name *').locator('xpath=..').locator('input').first();
    const typeField = modal.getByText('Type').locator('xpath=..').locator('input').first();
    const routingField = modal.getByText(/^IFSC Code$/).locator('xpath=..').locator('input').first();

    await nameField.fill('Validation Bank Entry');
    await typeField.fill('Bank info');
    await routingField.fill('ABC123');

    await modal.getByRole('button', { name: /^add$/i }).click();

    // Save should be rejected and modal must remain open
    await expect(modal).toBeVisible();

    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('credentials section visible', async ({ page }) => {
    // Click on Credentials tab
    const credentialsTab = page.getByRole('tab', { name: /^credentials$/i });
    if (await credentialsTab.count() > 0) {
      await credentialsTab.click();
      await page.waitForTimeout(500);
    }
    await expect(page.getByText(/credential|password|wifi|eb/i).first()).toBeVisible();
  });

  test('credentials tab shows PIN verification message', async ({ page }) => {
    // Navigate to Credentials tab
    const credentialsTab = page.getByRole('tab', { name: /^credentials$/i });
    if (await credentialsTab.count() > 0) {
      await credentialsTab.click();
      await page.waitForTimeout(500);
    }
    // Check for PIN verification message
    await expect(page.getByText(/passwords are hidden|verify pin/i).first()).toBeVisible();
  });

  test('credentials tab has Add and PDF buttons', async ({ page }) => {
    // Navigate to Credentials tab
    const credentialsTab = page.getByRole('tab', { name: /^credentials$/i });
    if (await credentialsTab.count() > 0)  {
      await credentialsTab.click();
      await page.waitForTimeout(500);
    }
    // Check for action buttons
    await expect(page.getByRole('button', { name: /add/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /pdf/i }).first()).toBeVisible();
  });

  test('credential type gating shows card PIN only for card types', async ({ page }) => {
    const credentialsTab = page.getByRole('tab', { name: /^credentials$/i });
    if (await credentialsTab.count() > 0) {
      await credentialsTab.click();
      await page.waitForTimeout(400);
    }

    const addBtn = page.getByRole('button', { name: /add/i }).first();
    await addBtn.click({ force: true });

    const modal = page.locator('.ant-modal');
    await expect(modal).toBeVisible();

    const typeInput = modal.getByText('Type').locator('xpath=..').locator('input').first();

    // Non-card type: username/password visible, PIN hidden
    await typeInput.fill('WIFI');
    await expect(modal.getByText(/^Username$/)).toBeVisible();
    await expect(modal.getByText(/^Password$/)).toBeVisible();
    await expect(modal.getByText(/^PIN$/)).toHaveCount(0);

    // Card type: card fields + PIN visible, username/password hidden
    await typeInput.fill('Debit Card');
    await expect(modal.getByText(/^Card Number$/)).toBeVisible();
    await expect(modal.getByText(/^Expiry Date$/)).toBeVisible();
    await expect(modal.getByText(/^CVV$/)).toBeVisible();
    await expect(modal.getByText(/^PIN$/)).toBeVisible();
    await expect(modal.getByText(/^Username$/)).toHaveCount(0);

    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('can export PDF', async ({ page }) => {
    // Navigate to Personal Info tab
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(500);
    }
    const pdfBtn = page.getByRole('button', { name: /pdf|export/i }).first();
    if (await pdfBtn.count() > 0) {
      await expect(pdfBtn).toBeVisible();
    }
  });

  test('personal info tab has expand/collapse controls', async ({ page }) => {
    // Navigate to Personal Info tab
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(500);
    }
    // Check for expand/collapse buttons
    const expandBtn = page.getByRole('button', { name: /expand all|collapse all/i }).first();
    if (await expandBtn.count() > 0) {
      await expect(expandBtn).toBeVisible();
    }
  });

  test('can bulk delete selected personal info items with confirmation', async ({ page }) => {
    const personalInfoTab = page.getByRole('tab', { name: /^personal info$/i });
    if (await personalInfoTab.count() > 0) {
      await personalInfoTab.click();
      await page.waitForTimeout(300);
    }

    const expandBtn = page.getByRole('button', { name: /expand all/i }).first();
    if (await expandBtn.count() > 0) {
      await expandBtn.click();
    }

    const ownerGroup = page.locator('.ant-collapse-item').first();
    const rows = ownerGroup.locator('.ant-table-tbody tr');
    const rowCount = await rows.count();
    if (rowCount < 2) {
      return;
    }

    await rows.nth(0).locator('input.ant-checkbox-input').check({ force: true });
    await rows.nth(1).locator('input.ant-checkbox-input').check({ force: true });

    const bulkDelete = ownerGroup.getByRole('button', { name: /delete selected/i });
    await expect(bulkDelete).toContainText('(2)');
    await bulkDelete.click();

    const popconfirm = page.locator('.ant-popconfirm');
    await expect(popconfirm).toBeVisible();
    await popconfirm.getByRole('button', { name: /no|cancel/i }).click();
  });

  test('can bulk delete selected credentials with confirmation', async ({ page }) => {
    const credentialsTab = page.getByRole('tab', { name: /^credentials$/i });
    if (await credentialsTab.count() > 0) {
      await credentialsTab.click();
      await page.waitForTimeout(300);
    }

    const expandBtn = page.getByRole('button', { name: /expand all/i }).first();
    if (await expandBtn.count() > 0) {
      await expandBtn.click();
    }

    const ownerGroup = page.locator('.ant-collapse-item').first();
    const rows = ownerGroup.locator('.ant-table-tbody tr');
    const rowCount = await rows.count();
    if (rowCount < 2) {
      return;
    }

    await rows.nth(0).locator('input.ant-checkbox-input').check({ force: true });
    await rows.nth(1).locator('input.ant-checkbox-input').check({ force: true });

    const bulkDelete = ownerGroup.getByRole('button', { name: /delete selected/i });
    await expect(bulkDelete).toContainText('(2)');
    await bulkDelete.click();

    const popconfirm = page.locator('.ant-popconfirm');
    await expect(popconfirm).toBeVisible();
    await popconfirm.getByRole('button', { name: /no|cancel/i }).click();
  });
});
