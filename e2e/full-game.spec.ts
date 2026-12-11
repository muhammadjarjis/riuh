import { expect, test, type Page } from '@playwright/test';

const QUESTIONS = 6;

async function join(page: Page, code: string, nick: string) {
  await page.goto(`/play/${code}`);
  await page.getByLabel('Nickname').fill(nick);
  await page.getByRole('button', { name: 'Let me in' }).click();
  await expect(page.getByText("You're in")).toBeVisible();
}

// Option buttons are the only aria-pressed buttons; they enable once the clock offset is ready.
async function answer(page: Page) {
  const option = page.locator('button[aria-pressed]').first();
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
  for (let q = 0; q < QUESTIONS; q++) {
    if (q === 1) {
      // Budi drops mid-question, then resumes the same seat from the same storage.
      await budi.close();
      budi = await budiCtx.newPage();
      await budi.goto(`/play/${code}`);
      await expect(budi.getByLabel('Nickname')).toHaveCount(0);
    }
    await Promise.all([answer(ana), answer(budi)]);
    await expect(host.getByRole('button', { name: 'Show leaderboard' })).toBeVisible({ timeout: 30_000 });
    if (q === 0) budiBefore = await score(budi);
    if (q === 1) {
      const gained = Number((await budi.getByText(/^\+\d+$/).innerText()).slice(1));
      expect(await score(budi)).toBe(budiBefore + gained);
    }
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    if (q === 1) await expect(host.getByText('Budi', { exact: true })).toBeVisible();
    await host.getByRole('button', { name: q === QUESTIONS - 1 ? 'Final podium' : 'Next question' }).click();
  }

  await expect(host.getByRole('heading', { name: 'Podium' })).toBeVisible();
  await expect(ana.getByText(/^You finished #\d$/)).toBeVisible();
  await expect(budi.getByText(/^You finished #\d$/)).toBeVisible();
});
