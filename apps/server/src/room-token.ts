import { verify } from 'hono/jwt';

// HS256 only: `alg` is pinned, so `none` and other algorithms are rejected. hono also checks `exp`.
export const verifyRoomToken = async (token: string, secret: string): Promise<{ userId: string; quizId: string } | null> => {
  try {
    const p = await verify(token, secret, 'HS256');
    if (typeof p.sub !== 'string' || typeof p.quizId !== 'string' || typeof p.exp !== 'number') return null;
    return { userId: p.sub, quizId: p.quizId };
  } catch {
    return null;
  }
};
