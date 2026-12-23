import { test, expect, type Page } from '@playwright/test';
import { enterPin, DEFAULT_PIN } from '../helpers/auth';

// Fitness starts empty. One goal ("lose 5 kg") is turned into a daily target; the page then shows today's
// progress (steps, water, gym, weight), today's plan and the week. Everything else is a pop-up.

async function openFitness(page: Page) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await enterPin(page, DEFAULT_PIN);
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
  // Client-side navigation: a full reload would ask for the PIN again.
  await page.evaluate(() => { window.history.pushState({}, '', '/fitness'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByTestId('fitness-page')).toBeVisible();
}

const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

test.describe.configure({ mode: 'serial' });

test('lose 5 kg: add the goal, get the daily target, track the day', async ({ page }) => {
  // All seven days end up as gym days, so the Gym row is there whatever day the test runs.
  await openFitness(page);
  await expect(page.getByTestId('fitness-empty')).toBeVisible();
  await expect(page.getByTestId('today-progress')).toHaveCount(0);
  await shot(page, '1-empty');

  await page.getByTestId('goal-add').click();
  await page.getByTestId('goal-next').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByTestId('goal-current').fill('83.4');
  await page.getByTestId('goal-target').fill('78.4');
  await page.getByTestId('goal-sex-male').click();
  await page.getByTestId('goal-age').fill('36');
  await page.getByTestId('goal-height').fill('175');
  await page.getByTestId('goal-waist').fill('96');
  await shot(page, '2-goal-step1');
  await page.getByTestId('goal-next').click();

  for (const day of [2, 4, 6, 7]) await page.getByTestId(`goal-day-${day}`).click();
  await page.getByTestId('goal-walk-some').click();
  await page.getByTestId('goal-next').click();

  await expect(page.getByTestId('goal-food-chicken')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('goal-food-fish')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('goal-menu-mix').click();
  await page.getByTestId('goal-cheat-6').click();
  await shot(page, '3-goal-food');
  await page.getByTestId('goal-next').click();

  await expect(page.getByTestId('goal-result')).toContainText('12,000');
  await expect(page.getByTestId('goal-kcal')).not.toHaveText('');
  await shot(page, '4-daily-target');
  await page.getByTestId('goal-start').click();
  await expect(page.getByTestId('goal-card')).toContainText('Lose 5 kg');

  // In December the plan waits for 1 January.
  if (new Date().getMonth() === 11) {
    await expect(page.getByTestId('fitness-waiting')).toBeVisible();
    await shot(page, '5-starts-january');
    await page.getByTestId('goal-start-today').click();
  }

  const progress = page.getByTestId('today-progress');
  await expect(progress).toContainText('/ 12,000 steps');
  await expect(page.getByTestId('today-plan')).toBeVisible();
  await expect(page.getByTestId('week-card')).toBeVisible();

  await page.getByTestId('progress-water').click();
  await expect(page.getByTestId('row-water')).toContainText('0.25 L');

  await page.getByTestId('progress-walk').click();
  await expect(page.getByTestId('walk-start')).toBeVisible();
  await page.getByTestId('walk-manual').click();
  await page.getByTestId('walk-manual-input').fill('6500');
  await page.getByTestId('walk-manual-save').click();
  await shot(page, '6-walk');
  await page.getByTestId('walk-sheet-close').click();
  await expect(page.getByTestId('row-steps')).toContainText('6,500');

  const gym = page.getByTestId('progress-gym');
  await expect(gym).toHaveAttribute('class', /ant-btn-(color-default|default)/);
  await gym.click();
  await expect(gym).toHaveClass(/ant-btn-(color-primary|primary)/);

  await page.getByTestId('progress-weight').click();
  await page.getByTestId('weight-input').fill('82.9');
  await page.getByTestId('weight-save').click();
  await expect(page.getByTestId('row-weight')).toContainText('82.9 kg');
  await expect(page.getByTestId('goal-card')).toContainText('82.9 kg now');

  await expect(page.getByTestId('row-food')).toContainText('Protein');
  await expect(page.getByTestId('row-food')).toContainText('Fibre');
  await expect(page.getByTestId('row-gym')).toContainText('burned about');

  await page.getByTestId('today-plan').getByRole('button').first().click();
  await expect(page.getByTestId('plan-total')).toContainText('Protein');
  await expect(page.getByTestId('plan-meal')).toHaveCount(4);
  await expect(page.getByTestId('plan-workout')).toBeVisible();
  await page.getByTestId('plan-meal-eaten').first().click();
  await shot(page, '7-plan');
  // Tomorrow can be looked at, not ticked.
  await page.getByTestId('plan-day-1').click();
  await expect(page.getByTestId('plan-meal')).toHaveCount(4);
  await expect(page.getByTestId('plan-meal-eaten')).toHaveCount(0);
  await shot(page, '12-tomorrow');
  await page.getByTestId('plan-edit').click();
  await expect(page.getByTestId('diet-plan')).toContainText('Protein');
  await expect(page.getByTestId('diet-fibre')).toContainText('Fibre');
  await shot(page, '13-edit-plan');
  await page.getByTestId('plans-sheet-close').click();
  if (await page.getByTestId('plan-sheet-close').count()) await page.getByTestId('plan-sheet-close').click();
  await shot(page, '8-today');
});

test('on a phone the goal and its pop-ups fit the app layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFitness(page);
  // The goal from the first scenario is still there.
  await expect(page.getByTestId('today-progress')).toBeVisible();
  await shot(page, '9-phone-today');
  await page.getByTestId('goal-card').click();
  await expect(page.getByTestId('goal-daily')).toContainText('12,000');
  await shot(page, '10-phone-goal');
  await page.getByTestId('goal-delete').click();
  await page.locator('.ant-modal-confirm-btns .ant-btn-dangerous').click();
  await expect(page.getByTestId('fitness-empty')).toBeVisible();
  await shot(page, '11-phone-empty');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
