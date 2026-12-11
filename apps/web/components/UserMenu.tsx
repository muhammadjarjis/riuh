'use client';

import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

export function UserMenu({ name }: { name: string }) {
  const router = useRouter();
  const signOut = async () => {
    await authClient.signOut();
    router.refresh();
  };
  return (
    <span className="flex items-center gap-3 text-lg text-ink-soft">
      {name}
      <button onClick={signOut} className="font-bold underline decoration-accent decoration-4 underline-offset-4">
        Sign out
      </button>
    </span>
  );
}
