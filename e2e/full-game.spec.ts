import { expect, test, type Page } from '@playwright/test';
import { demoQuiz } from '@riuh/shared';

const QUESTIONS = demoQuiz.questions.length;
const REVEAL_TIMEOUT_MS = 30_000; // question limit is 20 s; bots may delay the early finish

async function join(page: Page, code: string, nick: string, query = '') {
  await page.goto(`/play/${code}${query}`);
  await page.getByLabel('Nickname').fill(nick);
  await page.getByRole('button', { name: 'Let me in' }).click();
  await expect(page.getByText("You're in")).toBeVisible();
}

const locked = (page: Page) => expect(page.getByText('Answer locked in')).toBeVisible();

async function lockIn(page: Page) {
  const button = page.getByRole('button', { name: 'Lock in' });
  await expect(button).toBeEnabled(); // enables once the clock offset is ready
  await button.click();
  await locked(page);
}

// Option buttons are the only aria-pressed buttons; they enable once the clock offset is ready.
async function chooseOption(page: Page, choice: number) {
  const option = page.locator('button[aria-pressed]').nth(choice);
  await expect(option).toBeEnabled();
  await option.click();
  await locked(page);
}

async function answerNumber(page: Page, value: number) {
  await page.getByLabel('Your answer').fill(String(value));
  await lockIn(page);
}

async function answerMapFallback(page: Page, lat: number, lng: number) {
  await page.getByLabel(/^Latitude/).fill(String(lat));
  await page.getByLabel(/^Longitude/).fill(String(lng));
  await lockIn(page);
}

// The list is shown shuffled; read it, then move items with the buttons until it matches `target`.
async function answerOrder(page: Page, target: string[]) {
  const names = () => page.getByRole('button', { name: /^Move up: / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')!.slice('Move up: '.length)));
  await expect(page.getByRole('button', { name: /^Move up: / })).toHaveCount(target.length);
  for (const [position, item] of target.entries()) {
    for (let at = (await names()).indexOf(item); at > position; at--) {
      await page.getByRole('button', { name: `Move up: ${item}` }).click();
      await expect(async () => expect((await names()).indexOf(item)).toBe(at - 1)).toPass();
    }
  }
  expect(await names()).toEqual(target);
  await lockIn(page);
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
  await join(budi, code, 'Budi', '?map=fallback'); // headless WebGL is unreliable: Budi uses the coordinate inputs
  await expect(host.getByText('Ana', { exact: true })).toBeVisible();
  await expect(host.getByText('Budi', { exact: true })).toBeVisible();

  await host.getByLabel('Bots').selectOption('3');
  await host.getByRole('button', { name: 'Add bots' }).click();
  await expect(host.getByText('5 in the room')).toBeVisible();
  await host.getByRole('button', { name: 'Start game' }).click();

  let budiBefore = 0;
  let budiAfter = 0;
  for (let q = 0; q < QUESTIONS; q++) {
    const question = demoQuiz.questions[q]!;
    if (q === 1) {
      // Budi drops mid-question, then resumes the same seat from the same storage.
      await budi.close();
      budi = await budiCtx.newPage();
      await budi.goto(`/play/${code}?map=fallback`);
      await expect(budi.locator('button[aria-pressed]').first()).toBeVisible(); // resumed into the live question
      await expect(budi.getByLabel('Nickname')).toHaveCount(0);
    }
    // Budi is always right, so his score is > 0 and a fresh seat could not match it. Ana answers badly or by default.
    switch (question.type) {
      case 'multiple_choice':
        await Promise.all([chooseOption(ana, 0), chooseOption(budi, question.correctIndex)]);
        break;
      case 'number':
        await Promise.all([answerNumber(ana, question.min), answerNumber(budi, question.answer)]);
        break;
      case 'map':
        // Ana locks in the untouched map centre (real map or fallback); Budi types the Borobudur coordinates.
        await Promise.all([lockIn(ana), answerMapFallback(budi, question.lat, question.lng)]);
        break;
      case 'order':
        await Promise.all([lockIn(ana), answerOrder(budi, question.items)]);
        break;
    }
    await expect(host.getByRole('button', { name: 'Show leaderboard' })).toBeVisible({ timeout: REVEAL_TIMEOUT_MS });
    // Host reveal per type, and Budi's exact answers score "Spot on".
    if (question.type === 'number') {
      await expect(host.getByText(`Answer ${question.answer}`)).toBeVisible();
    } else if (question.type === 'map') {
      await expect(host.getByText(`no points beyond ${question.maxDistanceKm} km`)).toBeVisible();
    } else if (question.type === 'order') {
      await expect(host.getByText(/\d+ of \d+ placed this right/).first()).toBeVisible();
    }
    if (question.type !== 'multiple_choice') await expect(budi.getByText('Spot on', { exact: true })).toBeVisible();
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
