import { SERVER_URL } from '@/lib/server';

/** Create a room (guest demo, or a saved quiz when a room token is given). Returns the host code. */
export const openRoom = async (token?: string): Promise<string> => {
  const res = await fetch(`${SERVER_URL}/rooms`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error(String(res.status));
  const { code, hostToken } = (await res.json()) as { code: string; hostToken: string };
  sessionStorage.setItem(`riuh:host:${code}`, hostToken);
  return code;
};
