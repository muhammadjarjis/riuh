import { QuizEditor } from '@/components/editor/QuizEditor';
import { newQuiz } from '@/lib/editor';
import { requireUser } from '@/lib/session';

export default async function NewQuiz() {
  await requireUser();
  return <QuizEditor id={null} initial={newQuiz()} />;
}
