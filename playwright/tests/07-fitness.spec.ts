import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

// Fitness is ONE page (/fitness): header, quick bar, today rings, coach strip, today's plan, weight card and
// week card. Steps, Water, Weight, Diet, Workout, Targets and Reminders are bottom sheets opened with
// /fitness?sheet=<name>. There are no tabs.
test.describe('Fitness Page', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);

    // Precondition: the profile has a full name (the fitness model is single-person and warns without it).
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    const fullNameInput = page.getByPlaceholder(/your full name/i).first();
    if (await fullNameInput.count() > 0) {
      const currentName = await fullNameInput.inputValue();
      if (!currentName.trim()) {
        await fullNameInput.fill('Test User');
      }
    }

    await page.goto('/fitness');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders one screen with header, quick bar, rings, plan, weight and week, and no tabs', async ({ page }) => {
    await expect(page).toHaveURL(/\/fitness/);
    await expect(page.getByTestId('fitness-page')).toBeVisible();
    await expect(page.getByTestId('fitness-header')).toBeVisible();
    await expect(page.getByTestId('fitness-quick')).toBeVisible();
    await expect(page.getByTestId('today-rings')).toBeVisible();
    await expect(page.getByTestId('fitness-plan')).toBeVisible();
    await expect(page.getByTestId('fitness-weight')).toBeVisible();
    await expect(page.getByTestId('fitness-week')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
  });

  test('the quick bar has Water, Walk, Weight and Meal', async ({ page }) => {
    for (const id of ['quick-water', 'quick-walk', 'quick-weight', 'quick-meal']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test('Water adds a glass with an Undo toast', async ({ page }) => {
    await page.getByTestId('quick-water').click();
    const undo = page.getByTestId('water-toast-undo');
    await expect(undo).toBeVisible();
    await undo.click();
    await expect(undo).not.toBeVisible();
  });

  test('Weight opens the weight sheet with the quick weigh-in', async ({ page }) => {
    await page.getByTestId('quick-weight').click();
    const sheet = page.getByTestId('weight-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('weight-quick-input')).toBeVisible();
    await expect(page).toHaveURL(/sheet=weight/);
    await page.keyboard.press('Escape');
    await expect(sheet).not.toBeVisible();
  });

  test('the weight sheet rejects an out-of-range weight', async ({ page }) => {
    await page.goto('/fitness?sheet=weight');
    await waitForLoad(page);
    const sheet = page.getByTestId('weight-sheet');
    await sheet.getByTestId('weight-quick-input').fill('900');
    await sheet.getByTestId('weight-quick-save').click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('Meal opens the Diet sheet', async ({ page }) => {
    await page.getByTestId('quick-meal').click();
    await expect(page.getByTestId('diet-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('Walk opens the Steps sheet', async ({ page }) => {
    await page.getByTestId('quick-walk').click();
    await expect(page.getByTestId('steps-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('the header opens the Targets and Reminders sheets', async ({ page }) => {
    await page.getByTestId('fitness-targets-open').click();
    await expect(page.getByTestId('targets-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByTestId('fitness-reminders-open').click();
    await expect(page.getByTestId('reminders-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('the Targets sheet shows the calorie estimate fields', async ({ page }) => {
    await page.goto('/fitness?sheet=targets');
    await waitForLoad(page);
    const sheet = page.getByTestId('targets-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('targets-save')).toBeVisible();
    await expect(sheet.getByTestId('t-weight')).toBeVisible();
  });

  test('the Reminders sheet has a master switch and per-reminder toggles', async ({ page }) => {
    await page.goto('/fitness?sheet=reminders');
    await waitForLoad(page);
    const sheet = page.getByTestId('reminders-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('rem-master')).toBeVisible();
  });

  test('deep links open each sheet and unknown values are ignored', async ({ page }) => {
    for (const name of ['steps', 'water', 'weight', 'diet', 'workout', 'targets', 'reminders']) {
      await page.goto(`/fitness?sheet=${name}`);
      await waitForLoad(page);
      await expect(page.getByTestId(`${name}-sheet`)).toBeVisible();
    }
    await page.goto('/fitness?sheet=bogus');
    await waitForLoad(page);
    await expect(page.getByTestId('fitness-page')).toBeVisible();
    await expect(page.locator('[data-testid$="-sheet"]')).toHaveCount(0);
  });

  test('the old fitness addresses redirect to the matching sheet', async ({ page }) => {
    const cases: [string, RegExp][] = [
      ['/fitness/steps', /sheet=steps/],
      ['/fitness/measurements', /sheet=weight/],
      ['/fitness/workout-plans', /sheet=workout/],
    ];
    for (const [from, to] of cases) {
      await page.goto(from);
      await waitForLoad(page);
      await expect(page).toHaveURL(to);
    }
  });

  test('today meals and the workout can be ticked from the plan card when present', async ({ page }) => {
    const tick = page.locator('[data-testid^="plan-tick-"]').first();
    if (await tick.count() === 0) test.skip(true, 'no meals or workout planned today');
    const before = await tick.getAttribute('aria-checked');
    await tick.click();
    await expect(tick).not.toHaveAttribute('aria-checked', before ?? '');
    await tick.click();
    await expect(tick).toHaveAttribute('aria-checked', before ?? 'false');
  });
});
