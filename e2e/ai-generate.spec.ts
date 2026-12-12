import { expect, test } from '@playwright/test';

test('generate a quiz with AI, edit the draft, save it', async ({ page }) => {
  await page.goto('/signin');
  await page.getByPlaceholder('Name').fill('Gen Host');
  await page.getByPlaceholder('Email').fill(`gen-${Date.now()}@example.test`);
  await page.getByPlaceholder('Password (8+ chars)').fill('e2e-password-1');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');

  await page.getByRole('link', { name: 'Generate with AI' }).click();
  await page.waitForURL('**/quizzes/generate');
  // A rejected request keeps what the host typed
  await page.getByLabel('A web page').check();
  await page.getByLabel('Page URL').fill('http://localhost/');
  await page.getByLabel('Number of questions').fill('6');
  await page.getByLabel('Map').uncheck();
  await page.getByRole('button', { name: 'Generate quiz' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not read that page' })).toBeVisible();
  await expect(page.getByLabel('Page URL')).toHaveValue('http://localhost/');
  await expect(page.getByLabel('Number of questions')).toHaveValue('6');
  await expect(page.getByLabel('Map')).not.toBeChecked();
  await page.getByLabel('A topic').check();
  await page.getByLabel('Map').check();

  await page.getByLabel('Topic', { exact: true }).fill('Volcanoes of Java');
  await page.getByLabel('Number of questions').fill('8');
  await page.getByRole('button', { name: 'Generate quiz' }).click();

  await expect(page.getByText('AI draft — check every question before saving.')).toBeVisible();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Fake quiz about Volcanoes of Java');
  // 8 questions cycle through the four types, two of each
  const types = await page.locator('select[aria-label$=" type"]').evaluateAll((els) => els.map((e) => (e as HTMLSelectElement).value));
  expect(types.sort()).toEqual(['map', 'map', 'multiple_choice', 'multiple_choice', 'number', 'number', 'order', 'order']);

  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForURL('**/dashboard');
  await expect(page.getByRole('heading', { name: 'Fake quiz about Volcanoes of Java' })).toBeVisible();
});
