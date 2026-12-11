import { expect, test, type Page } from '@playwright/test';
import { demoQuiz } from '@riuh/shared';

const QUESTIONS = demoQuiz.questions.length;
const REVEAL_TIMEOUT_MS = 30_000; // question limit is 20 s; bots may delay the early finish

async function join(page: Page, code: string, nick: string) {
  await page.goto(`/play/${code}`);
  await page.getByLabel('Nickname').fill(nick);
  await page.getByRole('button', { name: 'Let me in' }).click();
  await expect(page.getByText("You're in")).toBeVisible();
}

// Option buttons are the only aria-pressed buttons; they enable once the clock offset is ready.
async function answer(page: Page, choice: number) {
  const option = page.locator('button[aria-pressed]').nth(choice);
  await expect(option).toBeEnabled();
  await option.click();
  await expect(page.getByText('Answer locked in')).toBeVisible();
}

const score = async (page: Page) => Number((await page.getByText(/^Score \d+$/).innerText()).replace('Score ', ''));

test('full game with reconnect', async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const ana = await (await browser.newContext()).newPage();
  const budiCtx = await browser.newContext();
  let budi = await budiCtx.newPage();

  await host.goto('/');
  await host.getByRole('button', { name: 'Try a demo' }).click();
  await host.waitForURL(/\/host\/[A-Z0-9]+$/);
  const code = host.url().split('/').pop()!;

  await join(ana, code, 'Ana');
  await join(budi, code, 'Budi');
  await expect(host.getByText('Ana', { exact: true })).toBeVisible();
  await expect(host.getByText('Budi', { exact: true })).toBeVisible();

  await host.getByLabel('Bots').selectOption('3');
  await host.getByRole('button', { name: 'Add bots' }).click();
  await expect(host.getByText('5 in the room')).toBeVisible();
  await host.getByRole('button', { name: 'Start game' }).click();

  let budiBefore = 0;
  let budiAfter = 0;
  for (let q = 0; q < QUESTIONS; q++) {
    const correct = demoQuiz.questions[q]!.correctIndex;
    if (q === 1) {
      // Budi drops mid-question, then resumes the same seat from the same storage.
      await budi.close();
      budi = await budiCtx.newPage();
      await budi.goto(`/play/${code}`);
      await expect(budi.locator('button[aria-pressed]').first()).toBeVisible(); // resumed into the live question
      await expect(budi.getByLabel('Nickname')).toHaveCount(0);
    }
    // Budi is always right, so his score is > 0 and a fresh seat could not match it. Ana always picks A.
    await Promise.all([answer(ana, 0), answer(budi, correct)]);
    await expect(host.getByRole('button', { name: 'Show leaderboard' })).toBeVisible({ timeout: REVEAL_TIMEOUT_MS });
    if (q === 0) {
      budiBefore = await score(budi);
      expect(budiBefore).toBeGreaterThan(0);
    }
    if (q === 1) {
      const gained = Number((await budi.getByText(/^\+\d+$/).innerText()).slice(1));
      expect(gained).toBeGreaterThan(0);
      budiAfter = await score(budi);
      expect(budiAfter).toBe(budiBefore + gained);
    }
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    if (q === 1) {
      const rows = host.getByRole('listitem').filter({ hasText: 'Budi' });
      await expect(rows).toHaveCount(1); // no duplicate seat
      await expect(rows).toContainText(String(budiAfter));
    }
    if (q === QUESTIONS - 1) {
      for (const name of ['Ana', 'Budi']) await expect(host.getByRole('listitem').filter({ hasText: name })).toHaveCount(1);
    }
    await host.getByRole('button', { name: q === QUESTIONS - 1 ? 'Final podium' : 'Next question' }).click();
  }

  await expect(host.getByRole('heading', { name: 'Podium' })).toBeVisible();
  await expect(ana.getByText(/^You finished #\d$/)).toBeVisible();
  await expect(budi.getByText(/^You finished #\d$/)).toBeVisible();
});
