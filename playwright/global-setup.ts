import { resetLockout, API_URL, DEFAULT_PIN, DEFAULT_USER } from './helpers/auth';
import { resetE2EData } from './helpers/testDataCleanup';

/**
 * Global setup runs once before all tests.
 * 1. Resets account lockout
 * 2. Ensures the test user's app data has setupCompleted=true so the
 *    Region Setup Screen does not block all page tests.
 */
async function globalSetup() {
  console.log('🔧 Running global setup: resetting throwaway e2e data...');
  await resetE2EData();
  await ensureAccount();
  console.log('✅ Fresh e2e account created.');

  console.log('🔧 Running global setup: resetting account lockout...');
  await resetLockout();
  console.log('✅ Account lockout reset complete.');

  console.log('🔧 Running global setup: ensuring setupCompleted=true in app data...');
  await ensureSetupCompleted();
  console.log('✅ App setup state configured.');
}

/** Create the test account (PIN + user name) on the isolated e2e server. */
async function ensureAccount(): Promise<void> {
  const resp = await fetch(`${API_URL}/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin: DEFAULT_PIN, userName: DEFAULT_USER }),
  });
  if (!resp.ok && resp.status !== 400) {
    throw new Error(`E2E account setup failed: ${resp.status} ${await resp.text()}`);
  }
}

async function ensureSetupCompleted(): Promise<void> {
  try {
    // Log in to get a session cookie
    const loginResp = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: DEFAULT_PIN, name: DEFAULT_USER }),
    });
    if (!loginResp.ok) {
      console.warn(`Global setup login failed: ${loginResp.status} ${await loginResp.text()}`);
      return;
    }

    // Extract session cookie
    const setCookie = loginResp.headers.get('set-cookie') || '';
    const cookieHeader = setCookie.split(';')[0]; // "connect.sid=<value>"

    // Update app data to mark setup as complete with basic region configuration
    const dataResp = await fetch(`${API_URL}/data`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Cookie': cookieHeader,
      },
      body: JSON.stringify({
        settings: {
          setupCompleted: true,
          userName: 'Test User',
          eurToInrRate: 100,
          displayCurrency: 'EUR',
        },
      }),
    });
    if (!dataResp.ok) {
      console.warn(`Global setup data update failed: ${dataResp.status} ${await dataResp.text()}`);
    }
  } catch (error) {
    console.warn('Global setup ensureSetupCompleted failed:', error);
  }
}

export default globalSetup;
