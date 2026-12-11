import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from './auth';

export const getUser = async (): Promise<{ id: string; name: string } | null> => {
  try {
    const session = await getAuth().api.getSession({ headers: await headers() });
    return session ? { id: session.user.id, name: session.user.name } : null;
  } catch {
    return null; // DB or config down: the guest demo must still work
  }
};

export const requireUser = async (): Promise<{ id: string; name: string }> => {
  const user = await getUser();
  if (!user) redirect('/signin');
  return user;
};
