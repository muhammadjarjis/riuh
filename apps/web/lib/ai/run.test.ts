import { describe, expect, it, vi } from 'vitest';
import type { GenerateRequest } from '@riuh/shared';
import { PageFetchError, type PageFetchReason } from './fetch-page';
import { GenerateError } from './generate';
import { runGeneration, type RunDeps } from './run';

const on = { AI_GENERATION_ENABLED: '1', AI_GATEWAY_API_KEY: 'k' };
const req: GenerateRequest = { source: { kind: 'topic', text: 'Dutch rivers' }, count: 5, types: ['number'] };
const quiz = { title: 'T', questions: [] } as never;
const deps = (o: Partial<RunDeps> = {}): RunDeps => ({
  env: on,
  reserve: vi.fn(async () => ({ ok: true as const })),
  generate: vi.fn(async () => ({ quiz, dropped: 2 })),
  log: vi.fn(),
  ...o,
});

describe('runGeneration', () => {
  it('kill switch off: unavailable, no reserve', async () => {
    const d = deps({ env: {} });
    const r = await runGeneration(req, d);
    expect(r).toEqual({ ok: false, error: expect.stringContaining('unavailable') });
    expect(d.reserve).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...req, count: 4 }, 'count'],
    [{ ...req, types: [] }, 'types'],
    [{ ...req, source: { kind: 'topic', text: 'ab' } }, 'source'],
  ])('invalid input gives field error, no reserve (%#)', async (bad, field) => {
    const d = deps();
    const r = await runGeneration(bad as GenerateRequest, d);
    expect(r).toMatchObject({ ok: false, field });
    expect(d.reserve).not.toHaveBeenCalled();
  });

  it.each(['user_limit', 'global_limit'] as const)('%s: limit message, no generate', async (reason) => {
    const d = deps({ reserve: async () => ({ ok: false, reason }) });
    const r = await runGeneration(req, d);
    expect(r).toEqual({ ok: false, error: 'Daily AI limit reached (resets at 00:00 UTC)' });
    expect(d.generate).not.toHaveBeenCalled();
  });

  const reasons: PageFetchReason[] = ['bad_url', 'blocked_address', 'too_many_redirects', 'timeout', 'too_large', 'bad_type', 'http_error', 'too_little_text'];
  it.each(reasons)('page reason %s maps to host message without internals', async (reason) => {
    const generate = async () => { throw new GenerateError('page', reason); };
    const r = await runGeneration(req, deps({ generate }));
    const expected = reason === 'too_little_text' ? 'That page has too little text to build a quiz from' : 'Could not read that page';
    expect(r).toEqual({ ok: false, error: expected, field: 'source' });
    const leaky = new PageFetchError(reason, 'secret 10.0.0.1');
    expect(JSON.stringify(r)).not.toContain(leaky.message);
  });

  it('unusable message', async () => {
    const r = await runGeneration(req, deps({ generate: async () => { throw new GenerateError('unusable'); } }));
    expect(r).toEqual({ ok: false, error: 'The AI could not produce usable questions. Try a different topic.' });
  });

  it('success returns quiz and dropped', async () => {
    expect(await runGeneration(req, deps())).toEqual({ ok: true, quiz, dropped: 2 });
  });

  it('unknown error: unavailable, logs name/message only', async () => {
    const d = deps({ generate: async () => { throw new TypeError('boom'); } });
    const r = await runGeneration(req, d);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('unavailable') });
    expect(d.log).toHaveBeenCalledWith('generation failed', { name: 'TypeError', message: 'boom', status: undefined });
  });
});
