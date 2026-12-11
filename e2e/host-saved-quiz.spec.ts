import { expect, test, type Page } from '@playwright/test';

const OPTIONS = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
const REVEAL_TIMEOUT_MS = 30_000;

async function fillQuestion(page: Page, n: number, prompt: string, correct: 'A' | 'B') {
  await page.getByLabel(`Question ${n} prompt`).fill(prompt);
  for (const [i, text] of OPTIONS.entries()) {
    await page.getByLabel(`Question ${n} option ${'ABCD'[i]}`).fill(`${text} ${n}`);
  }
  await page.getByLabel(`Option ${correct} is the correct answer`).nth(n - 1).check();
  await page.getByLabel('Time limit').nth(n - 1).selectOption('10000');
}

// Counts shown next to each option of one question section on the results page.
async function lockIn(page: Page) {
  const button = page.getByRole('button', { name: 'Lock in' });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByText('Answer locked in')).toBeVisible();
}

const counts = async (page: Page, prompt: string) => {
  const rows = await page.locator('section:not(:has(section))', { has: page.getByRole('heading', { name: prompt }) }).locator('li').allInnerTexts();
  return rows.map((r) => Number(r.trim().split(/\s+/).pop()));
};

test('host a saved quiz and read its results', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const ana = await (await browser.newContext()).newPage();

  // Dev sign-up
  await host.goto('/signin');
  await host.getByPlaceholder('Name').fill('Host');
  await host.getByPlaceholder('Email').fill(`host-${Date.now()}@example.test`);
  await host.getByPlaceholder('Password (8+ chars)').fill('e2e-password-1');
  await host.getByRole('button', { name: 'Sign in', exact: true }).click();
  await host.waitForURL('**/dashboard');

  // Quiz with four questions: two multiple choice, a number and an order
  await host.getByRole('link', { name: 'New quiz' }).click();
  await host.waitForURL('**/quizzes/new');
  await host.getByLabel('Title', { exact: true }).fill('E2E Quiz');
  await fillQuestion(host, 1, 'First question?', 'A');
  await host.getByRole('button', { name: 'Add question' }).click();
  await fillQuestion(host, 2, 'Second question?', 'B');

  await host.getByRole('button', { name: 'Add question' }).click();
  await host.getByLabel('Question 3 type').selectOption('number');
  await host.getByLabel('Question 3 prompt').fill('Pick a number?');
  await host.locator('#q2-answer').fill('42'); // default range 0 to 100
  await host.getByLabel('Time limit').nth(2).selectOption('10000');

  await host.getByRole('button', { name: 'Add question' }).click();
  await host.getByLabel('Question 4 type').selectOption('order');
  await host.getByLabel('Question 4 prompt').fill('Order these?');
  for (const [i, item] of ['First', 'Second', 'Third'].entries()) await host.getByLabel(`Question 4 item ${i + 1}`).fill(item);
  await host.getByLabel('Time limit').nth(3).selectOption('10000');
  await host.getByRole('button', { name: 'Save' }).click();
  await host.waitForURL('**/dashboard');
  await expect(host.getByRole('heading', { name: 'E2E Quiz' })).toBeVisible();

  // Host it
  await host.getByRole('button', { name: 'Host' }).click();
  await host.waitForURL(/\/host\/[A-Z0-9]+$/);
  const code = host.url().split('/').pop()!;

  await ana.goto(`/play/${code}`);
  await ana.getByLabel('Nickname').fill('Ana');
  await ana.getByRole('button', { name: 'Let me in' }).click();
  await expect(ana.getByText("You're in")).toBeVisible();
  await expect(host.getByText('Ana', { exact: true })).toBeVisible();

  await host.getByLabel('Bots').selectOption('3');
  await host.getByRole('button', { name: 'Add bots' }).click();
  await expect(host.getByText('4 in the room')).toBeVisible();
  await host.getByRole('button', { name: 'Start game' }).click();

  // Q1: Ana answers A (correct)
  const first = ana.locator('button[aria-pressed]').nth(0);
  await expect(first).toBeEnabled();
  await first.click();
  await expect(ana.getByText('Answer locked in')).toBeVisible();
  await host.getByRole('button', { name: 'Show leaderboard' }).click({ timeout: REVEAL_TIMEOUT_MS });
  await host.getByRole('button', { name: 'Next question' }).click();

  // Q2: Ana stays silent, the 10 s clock ends it
  await host.getByRole('button', { name: 'Show leaderboard' }).click({ timeout: REVEAL_TIMEOUT_MS });
  await host.getByRole('button', { name: 'Next question' }).click();

  // Q3: number, Ana types the exact answer
  await ana.getByLabel('Your answer').fill('42');
  await lockIn(ana);
  await expect(host.getByText('Answer 42')).toBeVisible({ timeout: REVEAL_TIMEOUT_MS });
  await expect(ana.getByText('Spot on', { exact: true })).toBeVisible();
  await host.getByRole('button', { name: 'Show leaderboard' }).click();
  await host.getByRole('button', { name: 'Next question' }).click();

  // Q4: order, Ana submits the displayed (shuffled) order, whatever it scores
  await lockIn(ana);
  await host.getByRole('button', { name: 'Show leaderboard' }).click({ timeout: REVEAL_TIMEOUT_MS });
  await host.getByRole('button', { name: 'Final podium' }).click();
  await expect(host.getByRole('heading', { name: 'Podium' })).toBeVisible();

  // Past games -> results
  // saving is fire-and-forget: reload until the past game shows up
  await expect(async () => {
    await host.goto('/dashboard');
    await expect(host.getByRole('link', { name: 'E2E Quiz' })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await host.getByRole('link', { name: 'E2E Quiz' }).click();
  await host.waitForURL(/\/games\/[0-9a-f-]+$/);

  const ranking = host.getByRole('listitem').filter({ hasText: 'Ana' }); // only real players are ranked
  await expect(ranking).toHaveCount(1);
  await expect(ranking.locator('span').first()).toHaveText('1');
  expect(await counts(host, 'First question?')).toEqual([1, 0, 0, 0]);
  expect(await counts(host, 'Second question?')).toEqual([0, 0, 0, 0]);
  const section = (prompt: string) => host.locator('section:not(:has(section))', { has: host.getByRole('heading', { name: prompt }) });
  await expect(section('Pick a number?').getByText('Answer 42')).toBeVisible();
  await expect(section('Order these?').getByText(/\d+ of \d+ placed this right/).first()).toBeVisible();
  await expect(host.getByText(/bot/i)).toHaveCount(0);
});
