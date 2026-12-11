import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getGame } from '@riuh/db';
import { QuestionResult } from '@/components/results/QuestionResult';
import { Ranking } from '@/components/results/Ranking';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { isUuid } from '@/lib/uuid';

export const metadata = { title: 'Results · Riuh' };

const formatDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export default async function GameResults({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const game = isUuid(id) ? await getGame(getDb(), user.id, id) : null;
  if (!game) notFound();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 p-6">
      <header className="flex flex-col gap-2">
        <Link href="/dashboard" className="font-semibold underline">
          ← Dashboard
        </Link>
        <h1 className="font-display text-4xl font-extrabold">{game.quiz.title}</h1>
        <p className="text-ink-soft">{formatDate.format(game.endedAt)}</p>
      </header>
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-extrabold">Final ranking</h2>
        <Ranking players={game.players} />
      </section>
      <section className="flex flex-col gap-8">
        <h2 className="font-display text-2xl font-extrabold">Questions</h2>
        {game.perQuestion.map((pq, i) => {
          const q = game.quiz.questions[i];
          if (q.type !== 'multiple_choice' || pq.kind !== 'choice') return <p key={i}>{q.prompt}: results for this question type are coming soon.</p>;
          return (
            <QuestionResult key={i} number={i + 1} prompt={q.prompt} options={q.options} counts={pq.counts} correctIndex={pq.correctIndex} />
          );
        })}
      </section>
    </main>
  );
}
