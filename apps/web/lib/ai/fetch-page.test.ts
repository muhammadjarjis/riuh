import http, { type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchPageText, PageFetchError, realRequester, type Requester } from './fetch-page';

const reasonOf = async (p: Promise<unknown>) => {
  try { await p; } catch (e) { return e instanceof PageFetchError ? e.reason : `other:${e}`; }
  return 'none';
};

const fake = (status: number, headers: Record<string, string>, body = ''): IncomingMessage =>
  Object.assign(Readable.from([Buffer.from(body)]), { statusCode: status, headers }) as unknown as IncomingMessage;
const page = 'Lorem ipsum dolor sit amet. '.repeat(20);
const html = (s = page) => fake(200, { 'content-type': 'text/html; charset=utf-8' }, `<main>${s}</main>`);
const seq = (...rs: (() => IncomingMessage)[]) => {
  const urls: string[] = [];
  const request: Requester = async (u) => { urls.push(u.href); return rs[urls.length - 1](); };
  return { urls, request };
};

describe('connect-time check', () => {
  let hits = 0;
  const server = http.createServer((_q, r) => { hits++; r.end('x'); });
  let port = 0;
  beforeAll(async () => { await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); port = (server.address() as AddressInfo).port; });
  afterAll(() => { server.close(); });

  const toLoopback = ((_h: string, o: { all?: boolean }, cb: (...a: unknown[]) => void) =>
    o.all ? cb(null, [{ address: '127.0.0.1', family: 4 }]) : cb(null, '127.0.0.1', 4)) as never;
  it('real requester: name resolving to 127.0.0.1 is blocked and the server sees nothing', async () => {
    // the public API only allows ports 80/443, so drive the real requester directly at the local port
    const req = realRequester(toLoopback);
    expect(await reasonOf(req(new URL(`http://fake-public.test:${port}/`), AbortSignal.timeout(5000)))).toBe('blocked_address');
    expect(hits).toBe(0);
  });
  it('fetchPageText: name resolving to 127.0.0.1 is blocked', async () => {
    expect(await reasonOf(fetchPageText('http://example.test/', { lookup: toLoopback }))).toBe('blocked_address');
  });
  it('blocks when one of several addresses is private', async () => {
    const lookup = ((_h: string, _o: unknown, cb: (...a: unknown[]) => void) =>
      cb(null, [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.5', family: 4 }])) as never;
    expect(await reasonOf(fetchPageText('http://mixed.test/', { lookup }))).toBe('blocked_address');
  });
  it('port check precedes connecting to the local server', async () => {
    expect(await reasonOf(fetchPageText(`http://127.0.0.1:${port}/`))).toBe('bad_url');
    expect(hits).toBe(0);
  });
});

describe('url validation', () => {
  it.each([
    ['file:///etc/passwd'], ['ftp://example.com/'], ['not a url'], ['http://u:p@example.com/'],
    ['http://example.com:8080/'], ['https://example.com:8443/'],
  ])('bad_url %s', async (u) => expect(await reasonOf(fetchPageText(u, { request: seq().request }))).toBe('bad_url'));
  it.each([
    ['http://127.0.0.1/'], ['http://[::1]/'], ['http://[::1]:80/'], ['http://[::ffff:127.0.0.1]/'],
    ['http://169.254.169.254/latest/meta-data'], ['http://10.1.2.3/'], ['http://2130706433/'], ['http://0x7f.1/'],
  ])('blocked_address %s without requesting', async (u) => {
    const s = seq();
    expect(await reasonOf(fetchPageText(u, { request: s.request }))).toBe('blocked_address');
    expect(s.urls).toHaveLength(0);
  });
  it('accepts explicit 80/443', async () => {
    const s = seq(html, html);
    await fetchPageText('http://example.com:80/', { request: s.request });
    await fetchPageText('https://example.com:443/', { request: s.request });
  });
});

describe('redirects and responses', () => {
  const redir = (loc: string) => () => fake(302, { location: loc });
  it('follows relative redirects', async () => {
    const s = seq(redir('/b'), html);
    const r = await fetchPageText('http://example.com/a', { request: s.request });
    expect(s.urls).toEqual(['http://example.com/a', 'http://example.com/b']);
    expect(r.host).toBe('example.com');
    expect(r.text).toContain('Lorem ipsum');
  });
  it.each(['http://127.0.0.1/', 'http://169.254.169.254/', 'http://[::1]/', 'http://example.com:8080/', 'ftp://example.com/'])(
    'redirect to %s refused', async (loc) => {
      const s = seq(redir(loc), html);
      const reason = await reasonOf(fetchPageText('http://example.com/', { request: s.request }));
      expect(['blocked_address', 'bad_url']).toContain(reason);
      expect(s.urls).toHaveLength(1);
    });
  it('3 redirects ok, 4 too many', async () => {
    expect((await fetchPageText('http://e.com/', { request: seq(redir('/1'), redir('/2'), redir('/3'), html).request })).host).toBe('e.com');
    expect(await reasonOf(fetchPageText('http://e.com/', { request: seq(redir('/1'), redir('/2'), redir('/3'), redir('/4'), html).request }))).toBe('too_many_redirects');
  });
  it('bad_type for pdf', async () => {
    expect(await reasonOf(fetchPageText('http://e.com/', { request: seq(() => fake(200, { 'content-type': 'application/pdf' })).request }))).toBe('bad_type');
  });
  it('http_error on 404', async () => {
    expect(await reasonOf(fetchPageText('http://e.com/', { request: seq(() => fake(404, {})).request }))).toBe('http_error');
  });
  it('too_large past 2 MB', async () => {
    const big = () => fake(200, { 'content-type': 'text/plain' }, 'a'.repeat(2 * 1024 * 1024 + 1));
    expect(await reasonOf(fetchPageText('http://e.com/', { request: seq(big).request }))).toBe('too_large');
  });
  it('too_little_text', async () => {
    expect(await reasonOf(fetchPageText('http://e.com/', { request: seq(() => html('short')).request }))).toBe('too_little_text');
  });
  it('timeout when requester never answers', async () => {
    const request: Requester = (_u, signal) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(new Error('aborted'))));
    expect(await reasonOf(fetchPageText('http://e.com/', { request, timeoutMs: 50 }))).toBe('timeout');
  });
  it('timeout while reading a stalled body', async () => {
    const stalled = () => Object.assign(new Readable({ read() {} }), { statusCode: 200, headers: { 'content-type': 'text/html' } }) as unknown as IncomingMessage;
    expect(await reasonOf(fetchPageText('http://e.com/', { request: async () => stalled(), timeoutMs: 50 }))).toBe('timeout');
  });
  it('decodes latin1 charset', async () => {
    const res = Object.assign(Readable.from([Buffer.from(`<p>${'caf\xe9 '.repeat(60)}</p>`, 'latin1')]), { statusCode: 200, headers: { 'content-type': 'text/html; charset=iso-8859-1' } }) as unknown as IncomingMessage;
    expect((await fetchPageText('http://e.com/', { request: async () => res })).text).toContain('café');
  });
});
