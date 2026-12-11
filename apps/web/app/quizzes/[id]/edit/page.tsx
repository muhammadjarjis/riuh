import { notFound } from 'next/navigation';
import { getQuiz } from '@riuh/db';
import { QuizEditor } from '@/components/editor/QuizEditor';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { isUuid } from '@/lib/uuid';

export default async function EditQuiz({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const quiz = isUuid(id) ? await getQuiz(getDb(), user.id, id) : null;
  if (!quiz) notFound();
  return <QuizEditor id={id} initial={{ title: quiz.title, questions: quiz.questions }} />;
}
