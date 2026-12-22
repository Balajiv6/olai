import { Page, APIRequestContext } from '@playwright/test';

import { E2E_API_URL } from './env';

export const API_URL = E2E_API_URL;
export const DEFAULT_PIN = '1234';
export const DEFAULT_USER = 'testuser';

/**
 * Reset account lockout (test-only endpoint).
 * Call this before running test suites to clear any lockout state.
 */
export async function resetLockout(): Promise<void> {
  try {
    const response = await fetch(`${API_URL}/auth/test/reset-lockout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: DEFAULT_USER }),
    });
    if (!response.ok) {
      console.warn(`Failed to reset lockout: ${response.status} ${await response.text()}`);
    }
  } catch (error) {
    console.warn('Failed to reset lockout:', error);
  }
}

/**
 * Enter a PIN using the custom numeric keypad on the auth screen.
 * Waits for the OK button to appear then clicks OK (or auto-submits at 4 digits).
 */
export async function enterPin(page: Page, pin: string): Promise<void> {
  for (const digit of pin.split('')) {
    const btn = page.getByRole('button', { name: new RegExp(`^${digit}$`) });
    await btn.first().click();
  }
  // PIN auto-submits at 4 digits; click OK only if still visible
  const okBtn = page.getByRole('button', { name: /^OK$/i });
  if (await okBtn.isVisible().catch(() => false)) {
    await okBtn.click();
  }
}

/**
 * Log in via the UI (PIN numpad).
 * Navigates to "/" and enters the PIN, then waits for the dashboard.
 */
export async function loginViaUI(page: Page, pin = DEFAULT_PIN): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await enterPin(page, pin);
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
}

/**
 * Log in via direct API call (faster, bypasses PIN UI).
 * Uses the server session cookie so subsequent page navigations are authenticated.
 */
export async function loginViaApi(
  request: APIRequestContext,
  page: Page,
  pin = DEFAULT_PIN,
  name = DEFAULT_USER,
): Promise<void> {
  const resp = await request.post(`${API_URL}/auth/login`, {
    data: { pin, name },
    failOnStatusCode: false,
  });
  const status = resp.status();
  if (status !== 200 && status !== 201) {
    throw new Error(`loginViaApi failed with status ${status}: ${await resp.text()}`);
  }
  // Set the session cookie on the browser context
  const cookies = resp.headers()['set-cookie'];
  if (cookies) {
    const parsed = cookies.split(';')[0].split('=');
    await page.context().addCookies([
      {
        name: parsed[0].trim(),
        value: parsed.slice(1).join('=').trim(),
        domain: 'localhost',
        path: '/',
      },
    ]);
  }
}

/**
 * Wait for an Ant Design spinner to disappear (page fully loaded).
 */
export async function waitForLoad(page: Page): Promise<void> {
  try {
    await page.locator('.ant-spin').waitFor({ state: 'detached', timeout: 10_000 });
  } catch {
    // spinner may never appear – that's fine
  }
}

/**
 * Open an Ant Design Select dropdown and pick an option.
 */
export async function antSelect(page: Page, selector: string, value: string): Promise<void> {
  await page.locator(selector).click();
  await page.locator('.ant-select-dropdown').waitFor({ state: 'visible' });
  await page.locator('.ant-select-item-option').filter({ hasText: value }).first().click();
}
