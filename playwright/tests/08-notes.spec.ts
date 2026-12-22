import { test, expect } from '@playwright/test';
import { loginViaApi, waitForLoad } from '../helpers/auth';

// Notes are the third tab of the Planner (/planner?tab=notes). The old /notes address redirects there.
test.describe('Planner: notes tab', () => {
  test.beforeEach(async ({ page, request }) => {
    await loginViaApi(request, page);
    await page.goto('/planner?tab=notes');
    await page.waitForLoadState('networkidle');
    await waitForLoad(page);
  });

  test('renders the notes tab with its panel', async ({ page }) => {
    await expect(page).toHaveURL(/\/planner\?tab=notes/);
    await expect(page.getByTestId('planner-tab-notes')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('notes-panel')).toBeVisible();
  });

  test('the old /notes address lands on the notes tab', async ({ page }) => {
    await page.goto('/notes');
    await waitForLoad(page);
    await expect(page).toHaveURL(/\/planner\?tab=notes/);
  });

  test('/notes?add=1 keeps the add flag and opens the note editor', async ({ page }) => {
    await page.goto('/notes?add=1');
    await waitForLoad(page);
    await expect(page).toHaveURL(/\/planner/);
    await expect(page.getByTestId('note-modal')).toBeVisible();
  });

  test('shows the Add note action and no task filter button', async ({ page }) => {
    await expect(page.getByTestId('planner-add')).toHaveAttribute('aria-label', /add note/i);
    await expect(page.getByTestId('planner-filter-btn')).toHaveCount(0);
  });

  test('can open the Add note editor and cancel it', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
    await expect(modal).not.toBeVisible();
  });

  test('the note editor has title, content and a voice button', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await expect(modal.getByLabel(/title/i).first()).toBeVisible();
    await expect(modal.getByLabel(/content/i).first()).toBeVisible();
    await expect(modal.getByTestId('note-voice-btn')).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('validates an empty title', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await modal.locator('#note-title').fill('');
    await modal.getByTestId('note-save').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('alert').first()).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('validates empty content', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await modal.locator('#note-title').fill('Title Only');
    await modal.getByTestId('note-save').click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('can add a new note and see its card', async ({ page }) => {
    const title = `Playwright Test Note ${Date.now()}`;
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await modal.locator('#note-title').fill(title);
    await modal.locator('#note-content').fill('This note was created by Playwright.');
    await modal.getByTestId('note-save').click();
    await expect(modal).not.toBeVisible({ timeout: 8_000 });
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 6_000 });
  });

  test('errors reset when opening the editor again', async ({ page }) => {
    await page.getByTestId('planner-add').click();
    const modal = page.getByTestId('note-modal');
    await modal.locator('#note-title').fill('');
    await modal.getByTestId('note-save').click();
    await modal.getByRole('button', { name: /cancel/i }).click();
    await page.getByTestId('planner-add').click();
    await expect(modal).toBeVisible();
    await expect(modal.getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Escape');
  });

  test('a note card opens the editor with a Delete button', async ({ page }) => {
    const card = page.locator('[data-testid^="note-card-"]').first();
    if (await card.count() === 0) test.skip(true, 'no notes in the test data');
    await card.click();
    const modal = page.getByTestId('note-modal');
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId('note-delete')).toBeVisible();
    await modal.getByRole('button', { name: /cancel/i }).click();
  });

  test('the search box filters notes', async ({ page }) => {
    const search = page.getByTestId('notes-search');
    if (await search.count() === 0) test.skip(true, 'search is only shown when notes exist');
    await search.locator('input').fill('zzzz-no-such-note');
    await expect(page.locator('[data-testid^="note-card-"]')).toHaveCount(0);
  });
});
