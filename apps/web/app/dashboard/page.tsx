import Link from 'next/link';
import { listGames, listQuizzes } from '@riuh/db';
import { DeleteQuizButton } from '@/components/DeleteQuizButton';
import { HostQuizButton } from '@/components/HostQuizButton';
import { UserMenu } from '@/components/UserMenu';
import { WarmUp } from '@/components/WarmUp';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/session';

const link = 'font-bold underline decoration-accent decoration-4 underline-offset-4';
const fmt = (d: Date | null) => (d ? d.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default async function Dashboard() {
  const user = await requireUser();
  const db = getDb();
  const [quizzes, games] = await Promise.all([listQuizzes(db, user.id), listGames(db, user.id)]);
  return (
    <WarmUp>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 p-6 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-5xl font-extrabold">My quizzes</h1>
          <UserMenu name={user.name} />
        </header>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <Link href="/quizzes/new" className="btn btn-accent text-xl">
              New quiz
            </Link>
            <Link href="/quizzes/generate" className="btn text-xl">
              Generate with AI
            </Link>
          </div>
          {quizzes.length === 0 && <p className="text-xl text-ink-soft">No quizzes yet. Make your first one.</p>}
          <ul className="flex flex-col gap-4">
            {quizzes.map((q) => (
              <li key={q.id} className="flex flex-col gap-3 border-[3px] border-ink bg-paper-deep p-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold">{q.title}</h2>
                  <p className="text-ink-soft">
                    {q.questionCount} {q.questionCount === 1 ? 'question' : 'questions'} · updated {fmt(q.updatedAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <HostQuizButton quizId={q.id} />
                  <Link href={`/quizzes/${q.id}/edit`} className="btn">
                    Edit
                  </Link>
                  <DeleteQuizButton id={q.id} title={q.title} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="font-display text-3xl font-extrabold">Past games</h2>
          {games.length === 0 && <p className="text-ink-soft">Games you host from a saved quiz show up here.</p>}
          <ul className="flex flex-col gap-2">
            {games.map((g) => (
              <li key={g.id}>
                <Link href={`/games/${g.id}`} className={link}>
                  {g.title}
                </Link>{' '}
                <span className="text-ink-soft">
                  · {g.playerCount} {g.playerCount === 1 ? 'player' : 'players'} · {fmt(g.endedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <Link href="/" className={`${link} self-start`}>
          Home
        </Link>
      </main>
    </WarmUp>
  );
}
