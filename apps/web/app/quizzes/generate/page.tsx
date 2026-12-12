import Link from 'next/link';
import { connection } from 'next/server';
import { GenerateForm } from '@/components/generate/GenerateForm';
import { aiConfig } from '@/lib/ai/config';
import { requireUser } from '@/lib/session';

export default async function GeneratePage() {
  await requireUser();
  await connection(); // the kill switch is read per request, never at build time
  if (!aiConfig(process.env).enabled)
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6 sm:p-8">
        <h1 className="font-display text-5xl font-extrabold">Generate with AI</h1>
        <p role="alert" className="border-l-4 border-accent pl-2 text-xl font-semibold">
          AI generation is unavailable right now
        </p>
        <Link href="/dashboard" className="self-start font-bold underline decoration-accent decoration-4 underline-offset-4">
          Back to my quizzes
        </Link>
      </main>
    );
  return <GenerateForm />;
}
