import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from './auth';

export const getUser = async (): Promise<{ id: string; name: string } | null> => {
  const h = await headers(); // outside try: Next's dynamic-rendering signal must not be swallowed
  try {
    const session = await getAuth().api.getSession({ headers: h });
    return session ? { id: session.user.id, name: session.user.name } : null;
  } catch (e) {
    console.error('getUser failed:', e instanceof Error ? e.message : 'unknown error');
    return null; // DB or config down: the guest demo must still work
  }
};

export const requireUser = async (): Promise<{ id: string; name: string }> => {
  const user = await getUser();
  if (!user) redirect('/signin');
  return user;
};
