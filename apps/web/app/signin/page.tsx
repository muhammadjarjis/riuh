import Link from 'next/link';
import { connection } from 'next/server';
import { SignInForm } from '@/components/SignInForm';

export default async function SignIn() {
  await connection(); // env read per request, not at build
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-8">
      <h1 className="font-display text-5xl font-extrabold">Sign in to host</h1>
      <SignInForm github={!!process.env.GITHUB_CLIENT_ID} devLogin={process.env.AUTH_DEV_LOGIN === '1'} />
      <Link href="/" className="underline decoration-accent decoration-4 underline-offset-4">Back</Link>
    </main>
  );
}
