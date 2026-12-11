import Link from 'next/link';
import { WarmUp } from '@/components/WarmUp';
import { DemoButton } from '@/components/DemoButton';
import { UserMenu } from '@/components/UserMenu';
import { getUser } from '@/lib/session';

export default async function Home() {
  const user = await getUser();
  return (
    <WarmUp>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 p-8">
        <h1 className="font-display text-[clamp(5rem,16vw,11rem)] font-extrabold leading-[0.85] tracking-tight">
          Riuh<span className="text-accent">.</span>
        </h1>
        <p className="max-w-xl text-2xl text-ink-soft">A live quiz for the whole room. One big screen, everyone&apos;s phone as the buzzer.</p>
        <div className="flex flex-wrap items-center gap-6">
          <DemoButton />
          <Link href="/play" className="text-xl font-bold underline decoration-accent decoration-4 underline-offset-4">
            Join a game
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <Link href={user ? '/dashboard' : '/signin'} className="text-lg font-bold underline decoration-accent decoration-4 underline-offset-4">
            {user ? 'My quizzes' : 'Sign in to host your own quiz'}
          </Link>
          {user && <UserMenu name={user.name} />}
        </div>
      </main>
    </WarmUp>
  );
}
