import { SERVER_URL } from './server';

// Same-origin proxy for the game server's /health: ad blockers block the cross-origin call,
// which left the warm-up screen polling forever. Any request also wakes a sleeping Render instance.
export const wake = async (fetchFn: typeof fetch = fetch): Promise<Response> => {
  try {
    const res = await fetchFn(`${SERVER_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    return Response.json({ ok: res.ok }, { status: res.ok ? 200 : 503 });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
};

