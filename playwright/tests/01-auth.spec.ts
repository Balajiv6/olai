import { test, expect } from '@playwright/test';
import { enterPin, loginViaUI, resetLockout, waitForLoad } from '../helpers/auth';

test.describe('Authentication Flow', () => {
  // Reset lockout after all auth tests complete (in case lockout test runs)
  test.afterAll(async () => {
    await resetLockout();
  });

  test('shows the login screen on first visit', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Olai/i);
    await expect(page.locator('body')).toBeVisible();
  });

  test('shows PIN numpad on login screen', async ({ page }) => {
    await page.goto('/');
    // Digit buttons 1-9 and OK should be visible
    await expect(page.getByRole('button', { name: /^1$/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^OK$/i }).first()).toBeVisible();
  });

  test('rejects wrong PIN and shows error message', async ({ page }) => {
    await page.goto('/');
    await enterPin(page, '9999');
    const notice = page.locator('.ant-message-notice, .ant-alert');
    await expect(notice.first()).toBeVisible({ timeout: 6_000 });
  });

  test('logs in successfully with correct PIN', async ({ page }) => {
    await loginViaUI(page, '1234');
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('shows dashboard content after login', async ({ page }) => {
    await loginViaUI(page, '1234');
    await waitForLoad(page);
    await expect(
      page.locator('body').filter({ hasText: /dashboard|income|savings|expense/i }),
    ).toBeVisible({ timeout: 8_000 });
  });

  test('can log out', async ({ page }) => {
    await loginViaUI(page, '1234');
    // Desktop: the avatar menu in the top bar holds Log out.
    await page.getByTestId('avatar-menu-trigger').click();
    await page.getByTestId('avatar-menu-logout').click();
    // PIN keypad should reappear
    await expect(page.getByRole('button', { name: /^OK$/i }).first()).toBeVisible({ timeout: 8_000 });
  });

  test('locks out after multiple failed attempts', async ({ page }) => {
    await page.goto('/');
    for (let i = 0; i < 5; i++) {
      await enterPin(page, '0000');
      await page.waitForTimeout(300);
    }
    await expect(
      page.locator('body').filter({ hasText: /locked|too many|attempts/i }),
    ).toBeVisible({ timeout: 6_000 });
  });
});
