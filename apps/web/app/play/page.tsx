'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CODE_LENGTH, sanitizeCode } from '@/lib/play';

export default function PlayPage() {
  const router = useRouter();
  const [code, setCode] = useState('');

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="font-display text-6xl font-extrabold leading-none">
        Join<span className="text-accent">.</span>
      </h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === CODE_LENGTH) router.push(`/play/${code}`);
        }}
      >
        <label htmlFor="code" className="text-lg font-semibold">
          Room code
        </label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(sanitizeCode(e.target.value))}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          inputMode="text"
          maxLength={CODE_LENGTH}
          placeholder="ABC234"
          className="h-16 border-[3px] border-ink bg-paper px-4 text-center font-display text-4xl font-extrabold uppercase tracking-[0.3em]"
        />
        <button className="btn btn-accent min-h-14 text-xl" disabled={code.length !== CODE_LENGTH}>
          Join
        </button>
      </form>
      <Link href="/" className="font-semibold underline decoration-accent decoration-4 underline-offset-4">
        Back home
      </Link>
    </main>
  );
}
