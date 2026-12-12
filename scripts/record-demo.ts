// Records a guest demo game against PROD_URL: host 1280x720 + one phone 390x844, .webm into OUT.
// Run: PROD_URL=https://... npx tsx scripts/record-demo.ts   (not part of npm test / e2e)
import { chromium, expect, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoQuiz } from '@riuh/shared';

const base = process.env.PROD_URL;
if (!base) throw new Error('Set PROD_URL');
const OUT = process.env.DEMO_OUT ?? join(tmpdir(), 'riuh-demo');
const WAKE = 120_000;
const pause = (p: Page, ms: number) => p.waitForTimeout(ms);

async function main() {
const browser = await chromium.launch();

// Warm-up pass, not recorded: wakes Render so the recording skips the wait screen.
{
  const ctx = await browser.newContext({ baseURL: base });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByRole('button', { name: 'Try a demo' }).click();
  await p.waitForURL(/\/host\/[A-Z0-9]+$/, { timeout: WAKE });
  await expect(p.getByText('Waking the server…')).toHaveCount(0, { timeout: WAKE });
  await ctx.close();
}

const hostCtx = await browser.newContext({
  baseURL: base,
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: `${OUT}/host`, size: { width: 1280, height: 720 } },
});
const playerCtx = await browser.newContext({
  baseURL: base,
  viewport: { width: 390, height: 844 },
  recordVideo: { dir: `${OUT}/player`, size: { width: 390, height: 844 } },
});
const t0 = Date.now();
const marks: Record<string, number> = {}; // seconds since recording start, for trimming
const mark = (k: string) => (marks[k] = (Date.now() - t0) / 1000);
const host = await hostCtx.newPage();
const player = await playerCtx.newPage();

await host.goto('/');
await pause(host, 1500);
await host.getByRole('button', { name: 'Try a demo' }).click();
await host.waitForURL(/\/host\/[A-Z0-9]+$/, { timeout: WAKE });
await expect(host.getByText('Waking the server…')).toHaveCount(0, { timeout: WAKE });
const code = host.url().split('/').pop()!;

await player.goto(`/play/${code}`);
await player.getByLabel('Nickname').fill('Jarjis');
await player.getByRole('button', { name: 'Let me in' }).click();
await expect(player.getByText("You're in")).toBeVisible({ timeout: WAKE });
await host.getByRole('button', { name: 'Add bots' }).click();
mark('lobby');
await pause(host, 4000); // bots fill the lobby
await host.getByRole('button', { name: 'Start game' }).click();

const last = demoQuiz.questions.length - 1;
for (const [q, question] of demoQuiz.questions.entries()) {
  mark(`q${q}`);
  await pause(player, 2500); // viewer reads the question
  if (question.type === 'multiple_choice') {
    await player.locator('button[aria-pressed]').nth(question.correctIndex).click();
  } else if (question.type === 'number') {
    await player.getByLabel('Your answer').fill(String(question.answer));
    await player.getByRole('button', { name: 'Lock in' }).click();
  } else {
    await player.getByRole('button', { name: 'Lock in' }).click();
  }
  const lb = host.getByRole('button', { name: 'Show leaderboard' });
  await expect(lb).toBeVisible({ timeout: 40_000 });
  mark(`reveal${q}`);
  await pause(host, 3500); // reveal
  await lb.click();
  await pause(host, 3000); // leaderboard
  await host.getByRole('button', { name: q === last ? 'Final podium' : 'Next question' }).click();
}
await expect(host.getByRole('heading', { name: 'Podium' })).toBeVisible();
mark('podium');
await pause(host, 6000); // podium
mark('end');
writeFileSync(`${OUT}/marks.json`, JSON.stringify(marks, null, 1));

await hostCtx.close();
await playerCtx.close();
await browser.close();
console.log('videos in', OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
