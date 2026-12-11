import dns from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { extractText } from './extract-text';
import { isPublicAddress } from './ip';

export type PageFetchReason =
  | 'bad_url' | 'blocked_address' | 'too_many_redirects' | 'timeout'
  | 'too_large' | 'bad_type' | 'http_error' | 'too_little_text';

export class PageFetchError extends Error {
  constructor(public reason: PageFetchReason, detail?: string) {
    super(detail ? `${reason}: ${detail}` : reason);
  }
}

const MAX_REDIRECTS = 3;
const MAX_BYTES = 2 * 1024 * 1024;
const TOTAL_TIMEOUT_MS = 10_000;
const MIN_CHARS = 200;
const HEADERS = {
  'User-Agent': 'RiuhQuizBot/1.0 (+https://github.com/muhammadjarjis/riuh)',
  Accept: 'text/html, text/plain',
};

/** Sends one request, no redirect following. Injectable for tests. */
export type Requester = (url: URL, signal: AbortSignal) => Promise<IncomingMessage>;
export type FetchDeps = { lookup?: typeof dns.lookup; request?: Requester; timeoutMs?: number };

const checkUrl = (u: URL): void => {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new PageFetchError('bad_url', 'scheme');
  if (u.username || u.password) throw new PageFetchError('bad_url', 'credentials');
  if (u.port && u.port !== '80' && u.port !== '443') throw new PageFetchError('bad_url', 'port');
  // Node skips `lookup` for IP literals, so check them here before connecting.
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new PageFetchError('blocked_address', host);
};

export const realRequester = (lookupFn: typeof dns.lookup): Requester => (url, signal) =>
  new Promise((resolve, reject) => {
    let blocked = false;
    const lookup = (hostname: string, options: { all?: boolean }, cb: (...a: unknown[]) => void) =>
      (lookupFn as unknown as (h: string, o: object, c: (e: Error | null, a: dns.LookupAddress[]) => void) => void)(
        hostname, { all: true }, (err, addrs) => {
          if (err) return cb(err);
          if (!addrs.length || !addrs.every((a) => isPublicAddress(a.address))) {
            blocked = true;
            return cb(new PageFetchError('blocked_address', hostname));
          }
          return options.all ? cb(null, addrs) : cb(null, addrs[0].address, addrs[0].family);
        });
    const mod = url.protocol === 'https:' ? https : http;
    const req = mod.request(url, { method: 'GET', headers: HEADERS, lookup, signal, agent: false } as https.RequestOptions, resolve);
    req.on('error', (e) => reject(blocked ? new PageFetchError('blocked_address', url.hostname) : e));
    req.end();
  });

const readBody = (res: IncomingMessage, signal: AbortSignal): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    res.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BYTES) { res.destroy(); reject(new PageFetchError('too_large')); return; }
      chunks.push(c);
    });
    res.on('end', () => resolve(Buffer.concat(chunks)));
    signal.addEventListener('abort', () => res.destroy(), { once: true });
    const fail = (e: Error) => reject(signal.aborted ? new PageFetchError('timeout') : e);
    res.on('error', fail);
    res.on('close', () => fail(new PageFetchError('http_error', 'closed early')));
  });

const decodeBody = (buf: Buffer, contentType: string): string => {
  const cs = /charset=["']?([\w-]+)/i.exec(contentType)?.[1]?.toLowerCase();
  return buf.toString(cs === 'latin1' || cs === 'iso-8859-1' ? 'latin1' : 'utf8');
};

const run = async (startUrl: string, deps: FetchDeps, signal: AbortSignal) => {
  const request = deps.request ?? realRequester(deps.lookup ?? dns.lookup);
  let url: URL;
  try { url = new URL(startUrl); } catch { throw new PageFetchError('bad_url', 'unparsable'); }
  for (let hop = 0; ; hop++) {
    checkUrl(url);
    const res = await request(url, signal);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400) {
      res.destroy();
      const loc = res.headers.location;
      if (!loc) throw new PageFetchError('http_error', `${status} without location`);
      if (hop >= MAX_REDIRECTS) throw new PageFetchError('too_many_redirects');
      try { url = new URL(loc, url); } catch { throw new PageFetchError('bad_url', 'bad redirect'); }
      continue;
    }
    if (status < 200 || status >= 300) { res.destroy(); throw new PageFetchError('http_error', String(status)); }
    const type = String(res.headers['content-type'] ?? '');
    if (!/^\s*text\/(html|plain)\s*(;|$)/i.test(type)) { res.destroy(); throw new PageFetchError('bad_type', type); }
    if (Number(res.headers['content-length']) > MAX_BYTES) { res.destroy(); throw new PageFetchError('too_large'); }
    const html = decodeBody(await readBody(res, signal), type);
    const text = /^\s*text\/plain/i.test(type) ? html.replace(/\s+/g, ' ').trim().slice(0, 12_000) : extractText(html);
    if (text.length < MIN_CHARS) throw new PageFetchError('too_little_text');
    return { text, host: url.hostname };
  }
};

export const fetchPageText = async (url: string, deps: FetchDeps = {}): Promise<{ text: string; host: string }> => {
  const timer = AbortSignal.timeout(deps.timeoutMs ?? TOTAL_TIMEOUT_MS);
  try {
    return await run(url, deps, timer);
  } catch (e) {
    if (e instanceof PageFetchError) throw e;
    if (timer.aborted) throw new PageFetchError('timeout');
    throw new PageFetchError('http_error', e instanceof Error ? e.message : 'network');
  }
};
