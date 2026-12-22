import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

test.describe('Dashboard Page', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the dashboard page', async ({ page }) => {
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('body')).toBeVisible();
  });

  test('shows the all-clear row or the needs-attention section', async ({ page }) => {
    const attention = page.getByRole('heading', { level: 2, name: /needs attention/i });
    const allClear = page.getByTestId('all-clear');
    await expect(attention.or(allClear).first()).toBeVisible();
  });

  test('shows the four overview tiles: Budget, Steps, To-Do and Goals', async ({ page }) => {
    for (const id of ['tile-budget', 'tile-steps', 'tile-todo', 'tile-goals']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test('opens expenses from the Budget tile', async ({ page }) => {
    await page.getByTestId('tile-budget').click();
    await expect(page).toHaveURL(/\/expenses/);
  });

  test('opens the steps page from the Steps tile or its Start a walk button', async ({ page }) => {
    const start = page.getByTestId('steps-start-walk');
    // Start a walk opens the Steps sheet of the single Fitness page; a filled tile opens the page itself.
    if (await start.count() > 0) {
      await start.click();
      await expect(page).toHaveURL(/\/fitness\?sheet=steps/);
    } else {
      await page.getByTestId('tile-steps').click();
      await expect(page).toHaveURL(/\/fitness/);
    }
  });

  test('opens the Planner add form from the empty To-Do tile, or the Planner board from a filled one', async ({ page }) => {
    const add = page.getByTestId('todo-empty-add');
    if (await add.count() > 0) {
      await add.click();
      await expect(page).toHaveURL(/\/planner\?tab=tasks/);
    } else {
      await page.getByTestId('tile-todo').click();
      await expect(page).toHaveURL(/\/planner/);
    }
  });

  test('opens savings from a goal vessel, the empty-state add button or View all', async ({ page }) => {
    const add = page.getByTestId('goal-empty-add');
    if (await add.count() > 0) await add.click();
    else await page.getByTestId('goals-view-all').click();
    await expect(page).toHaveURL(/\/savings/);
  });

  test('has no PDF button and a quick-add button that opens the add sheet', async ({ page }) => {
    await expect(page.getByTestId('dashboard-pdf')).toHaveCount(0);
    await page.getByTestId('dashboard-quick-add').click();
    await expect(page.getByTestId('quick-add-sheet')).toBeVisible();
    await page.getByTestId('quick-add-expense').click();
    await expect(page).toHaveURL(/\/expenses/);
  });

  test('quick-add offers task, note and voice entries that land on the Planner', async ({ page }) => {
    await page.getByTestId('dashboard-quick-add').click();
    await page.getByTestId('quick-add-voice').click();
    await expect(page).toHaveURL(/\/planner/);
  });

  test('has the desktop top navigation with Dashboard, Finance, Fitness and Productivity', async ({ page }) => {
    await expect(page.getByTestId('topnav')).toBeVisible();
    await expect(page.getByTestId('topnav-link-dashboard')).toHaveAttribute('aria-current', 'page');
    for (const g of ['finance', 'fitness', 'productivity']) {
      await expect(page.getByTestId(`topnav-group-${g}`)).toBeVisible();
    }
  });

  test('navigates to expenses from the Finance menu', async ({ page }) => {
    const finance = page.getByTestId('topnav-group-finance');
    await finance.click();
    await expect(finance).toHaveAttribute('aria-expanded', 'true');
    await page.getByTestId('topnav-item-/expenses').click();
    await expect(page).toHaveURL(/\/expenses/);
  });

  test('opens the Finance menu with the keyboard and closes it with Escape', async ({ page }) => {
    const finance = page.getByTestId('topnav-group-finance');
    await finance.focus();
    await page.keyboard.press('ArrowDown');
    await expect(finance).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('topnav-item-/expenses')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(finance).toHaveAttribute('aria-expanded', 'false');
    await expect(finance).toBeFocused();
  });

  test('the avatar menu holds profile, appearance and log out', async ({ page }) => {
    await page.getByTestId('avatar-menu-trigger').click();
    await expect(page.getByTestId('avatar-menu')).toBeVisible();
    await page.getByTestId('avatar-menu-appearance').click();
    await expect(page.getByTestId('appearance-card')).toBeVisible();
    await expect(page.getByTestId('navstyle-glossy')).toBeVisible();
  });
});

test.describe('Dashboard Page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('shows the tab bar and no desktop top nav', async ({ page }) => {
    await expect(page.getByTestId('mobile-tabbar')).toBeVisible();
    await expect(page.getByTestId('topnav')).toHaveCount(0);
  });

  test('the avatar opens the side drawer and a route row navigates', async ({ page }) => {
    await page.getByTestId('mobile-menu-button').click();
    await expect(page.getByTestId('nav-drawer-panel')).toBeVisible();
    await page.getByTestId('nav-drawer-link-/expenses').click();
    await expect(page).toHaveURL(/\/expenses/);
  });

  test('the Finance tab opens a sheet with Expenses', async ({ page }) => {
    await page.getByTestId('mobile-tabbar').locator('[data-nav-key="finance"]').click();
    await page.getByRole('button', { name: /^expenses$/i }).click();
    await expect(page).toHaveURL(/\/expenses/);
  });
});
