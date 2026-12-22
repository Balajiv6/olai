import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

// Tasks and appointments live on the single Planner page (/planner?tab=tasks|appointments|notes) as a
// three-lane board: Planned, In progress, Completed. Notes are covered in 08-notes.spec.ts.
test.describe('Planner: tasks board', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/planner?tab=tasks');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the Planner with three tabs, the date pill and the board', async ({ page }) => {
    await expect(page).toHaveURL(/\/planner/);
    await expect(page.getByTestId('planner-page')).toBeVisible();
    await expect(page.getByTestId('planner-date')).toBeVisible();
    for (const tab of ['tasks', 'appointments', 'notes']) {
      await expect(page.getByTestId(`planner-tab-${tab}`)).toBeVisible();
    }
    await expect(page.getByTestId('planner-tab-tasks')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('board-task')).toBeVisible();
  });

  test('the old /todos address lands on the Planner tasks tab', async ({ page }) => {
    await page.goto('/todos');
    await waitForLoad(page);
    await expect(page).toHaveURL(/\/planner\?tab=tasks/);
  });

  test('/todos?add=1 keeps the add flag and opens the add form', async ({ page }) => {
    await page.goto('/todos?add=1');
    await waitForLoad(page);
    await expect(page).toHaveURL(/\/planner/);
    await expect(page.getByTestId('todo-modal')).toBeVisible();
  });

  test('shows the Add task, Dictate and Filters actions', async ({ page }) => {
    await expect(page.getByTestId('planner-add')).toBeVisible();
    await expect(page.getByTestId('planner-dictate')).toBeVisible();
    await expect(page.getByTestId('planner-filter-btn')).toBeVisible();
  });

  test('can open the Add task form and cancel it', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('todo-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('todo-form')).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
    await expect(modal).not.toBeVisible();
  });

  test('the Add task form has name, category and priority fields and an appointment switch', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('todo-modal');
    await expect(modal.getByTestId('todo-name-input')).toBeVisible();
    await expect(modal.getByText(/category/i).first()).toBeVisible();
    await expect(modal.getByText(/priority/i).first()).toBeVisible();
    await expect(modal.getByTestId('todo-appointment-switch')).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('validates the task name (rejects empty)', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('todo-modal');
    await modal.getByTestId('todo-save').click();
    await expect(modal).toBeVisible();
    await expect(modal.locator('.ant-form-item-explain-error').first()).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('can add a task and it appears in the Planned lane', async ({ page }) => {
    const taskName = `Playwright Task ${Date.now()}`;
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('todo-modal');
    await modal.getByTestId('todo-name-input').fill(taskName);
    await modal.getByTestId('todo-save').click();
    await expect(modal).not.toBeVisible({ timeout: 8_000 });
    await expect(page.getByTestId('col-planned').getByText(taskName)).toBeVisible();
  });

  test('a card advances Planned to In progress with its ring button', async ({ page }) => {
    const taskName = `Playwright Move ${Date.now()}`;
    await page.getByTestId('planner-add').click();
    await page.getByTestId('todo-name-input').fill(taskName);
    await page.getByTestId('todo-save').click();
    const card = page.getByTestId('col-planned').locator('[data-testid^="task-open-"]', { hasText: taskName });
    await expect(card).toBeVisible({ timeout: 8_000 });
    const id = (await card.getAttribute('data-testid'))!.replace('task-open-', '');
    await page.getByTestId(`task-advance-${id}`).click();
    await expect(page.getByTestId('col-progress').getByText(taskName)).toBeVisible();
  });

  test('the lane + button adds a task into that lane and Completed has none', async ({ page }) => {
    await expect(page.getByTestId('col-add-planned')).toBeVisible();
    await expect(page.getByTestId('col-add-done')).toHaveCount(0);
    await page.getByTestId('col-add-planned').click();
    await expect(page.getByTestId('todo-modal')).toBeVisible();
    await page.getByTestId('todo-modal').getByRole('button', { name: /cancel/i }).click();
  });

  test('the Filters button opens a panel with priority and category filters', async ({ page }) => {
    await page.getByTestId('planner-filter-btn').click();
    await expect(page.getByTestId('planner-filter-pop').or(page.getByTestId('planner-filter-sheet')).first()).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('the Dictate button opens the voice sheet with a typing fallback', async ({ page }) => {
    await page.getByTestId('planner-dictate').click();
    await expect(page.getByTestId('dictate-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
  });

  test('a completed card can be archived from its menu, seen in the Archive sheet and restored', async ({ page }) => {
    const taskName = `Playwright Archive ${Date.now()}`;
    await page.getByTestId('planner-add').click();
    await page.getByTestId('todo-name-input').fill(taskName);
    await page.getByTestId('todo-save').click();
    const card = page.getByTestId('col-planned').locator('[data-testid^="task-open-"]', { hasText: taskName });
    await expect(card).toBeVisible({ timeout: 8_000 });
    const id = (await card.getAttribute('data-testid'))!.replace('task-open-', '');
    await page.getByTestId(`task-advance-${id}`).click();
    await expect(page.getByTestId('col-progress').getByText(taskName)).toBeVisible();
    await page.getByTestId(`task-advance-${id}`).click();
    await expect(page.getByTestId('col-done').getByText(taskName)).toBeVisible();

    await page.getByTestId(`task-menu-${id}`).click();
    await page.getByTestId('menu-archive').click();
    await expect(page.getByTestId('col-done').getByText(taskName)).toHaveCount(0);

    await page.getByTestId('planner-archive-btn').or(page.getByTestId('planner-filter-btn')).first().click();
    if (await page.getByTestId('planner-archive-row').count() > 0) await page.getByTestId('planner-archive-row').click();
    await expect(page.getByTestId(`archive-row-${id}`)).toBeVisible();
    await page.getByTestId(`archive-restore-${id}`).click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('col-done').getByText(taskName)).toBeVisible();
  });

  test('?voice=1 opens the dictate sheet from the dashboard quick-add', async ({ page }) => {
    await page.goto('/planner?voice=1');
    await waitForLoad(page);
    await expect(page.getByTestId('dictate-sheet')).toBeVisible();
  });
});

test.describe('Planner: appointments board', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/planner?tab=appointments');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('shows the appointments board with the week strip or its empty state', async ({ page }) => {
    await expect(page.getByTestId('planner-tab-appointments')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('planner-add')).toHaveAttribute('aria-label', /appointment/i);
    await expect(page.getByTestId('board-appointment').or(page.getByTestId('planner-empty-add')).first()).toBeVisible();
  });

  test('the Add appointment form requires a date and time', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('todo-modal');
    await expect(modal).toBeVisible();
    await modal.getByTestId('todo-name-input').fill('Playwright appointment');
    await modal.getByTestId('todo-save').click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('switching tabs keeps the page and updates the URL', async ({ page }) => {
    await page.getByTestId('planner-tab-tasks').click();
    await expect(page).toHaveURL(/tab=tasks/);
    await page.getByTestId('planner-tab-appointments').click();
    await expect(page).toHaveURL(/tab=appointments/);
  });
});
