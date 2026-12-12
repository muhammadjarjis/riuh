import { expect, test, type Page } from '@playwright/test';
import { demoQuiz } from '@riuh/shared';

const REVEAL_TIMEOUT_MS = 30_000;
const WAKE_TIMEOUT_MS = 120_000; // Render free wakes in about a minute

test('guest demo plays to the podium', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const player = await (await browser.newContext()).newPage();

  await host.goto('/');
  await host.getByRole('button', { name: 'Try a demo' }).click();
  await host.waitForURL(/\/host\/[A-Z0-9]+$/, { timeout: WAKE_TIMEOUT_MS });
  await expect(host.getByText('Waking the server…')).toHaveCount(0, { timeout: WAKE_TIMEOUT_MS });
  const code = host.url().split('/').pop()!;

  await player.goto(`/play/${code}?map=fallback`);
  await player.getByLabel('Nickname').fill('Smoke');
  await player.getByRole('button', { name: 'Let me in' }).click();
  await expect(player.getByText("You're in")).toBeVisible({ timeout: WAKE_TIMEOUT_MS });
  await host.getByRole('button', { name: 'Start game' }).click();

  // A solo player's lock-in ends the question at once, so the 'locked' text may already be gone; the host reveal is the check.
  const lockIn = async (p: Page) => {
    const b = p.getByRole('button', { name: 'Lock in' });
    await expect(b).toBeEnabled();
    await b.click();
  };

  const last = demoQuiz.questions.length - 1;
  for (const [q, question] of demoQuiz.questions.entries()) {
    // Cheapest valid answer per type; the first option for multiple choice.
    if (question.type === 'multiple_choice') {
      const option = player.locator('button[aria-pressed]').first();
      await expect(option).toBeEnabled();
      await option.click();
    } else if (question.type === 'number') {
      await player.getByLabel('Your answer').fill(String(question.min));
      await lockIn(player);
    } else {
      await lockIn(player); // map centre / shuffled order as shown
    }
    await expect(host.getByRole('button', { name: 'Show leaderboard' })).toBeVisible({ timeout: REVEAL_TIMEOUT_MS });
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    await host.getByRole('button', { name: q === last ? 'Final podium' : 'Next question' }).click();
  }

  await expect(host.getByRole('heading', { name: 'Podium' })).toBeVisible();
  await expect(player.getByText(/^You finished #\d+$/)).toBeVisible();
});

test('signed-out host routes go to sign-in', async ({ page }) => {
  for (const path of ['/dashboard', '/quizzes/generate']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/signin/);
  }
});

test('no dev switches in production', async ({ page }) => {
  await page.goto('/signin');
  await expect(page.getByText('Sign in with GitHub')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dev sign-in' })).toHaveCount(0);
});
