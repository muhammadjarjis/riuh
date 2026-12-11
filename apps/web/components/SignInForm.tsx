'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '@/lib/auth-client';

export function SignInForm({ github, devLogin }: { github: boolean; devLogin: boolean }) {
  const router = useRouter();
  const [error, setError] = useState('');

  const dev = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name'));
    const email = String(f.get('email'));
    const password = String(f.get('password'));
    // Sign up on first use; an existing account falls through to sign-in.
    try {
      await authClient.signUp.email({ name, email, password });
      const res = await authClient.signIn.email({ email, password });
      if (res.error) return setError('Sign-in failed');
    } catch {
      return setError('Sign-in failed');
    }
    router.push('/dashboard');
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <button
          className="btn btn-accent text-xl"
          disabled={!github}
          onClick={() => authClient.signIn.social({ provider: 'github', callbackURL: '/dashboard' })}
        >
          Sign in with GitHub
        </button>
        {!github && <p className="text-ink-soft">GitHub sign-in is not configured</p>}
      </div>
      {devLogin && (
        <form onSubmit={dev} className="flex flex-col gap-3 border-t-4 border-ink pt-6">
          <h2 className="font-display text-2xl font-extrabold">Dev sign-in</h2>
          <input name="name" placeholder="Name" required className="border-2 border-ink bg-transparent p-2" />
          <input name="email" type="email" placeholder="Email" required className="border-2 border-ink bg-transparent p-2" />
          <input name="password" type="password" placeholder="Password (8+ chars)" required minLength={8} className="border-2 border-ink bg-transparent p-2" />
          <button className="btn text-xl">Sign in</button>
          {error && <p role="alert" className="text-accent">{error}</p>}
        </form>
      )}
    </div>
  );
}
