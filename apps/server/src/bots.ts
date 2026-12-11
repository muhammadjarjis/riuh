import type { MultipleChoiceQuestion } from '@riuh/shared';
import type { Clock } from './room';

export const BOT_NAMES = ['Bot Kancil', 'Bot Garuda', 'Bot Cendrawasih', 'Bot Komodo', 'Bot Badak', 'Bot Orangutan', 'Bot Tarsius', 'Bot Anoa'];

export function scheduleBotAnswers(
  bots: Array<{ id: string }>,
  question: MultipleChoiceQuestion,
  deps: { clock: Clock; random: () => number },
  answer: (botId: string, choice: number) => void,
): void {
  for (const bot of bots) {
    const delay = 1000 + deps.random() * (0.8 * question.timeLimitMs - 1000);
    let choice = question.correctIndex;
    if (deps.random() >= 0.6) {
      const wrong = question.options.map((_, i) => i).filter((i) => i !== question.correctIndex);
      choice = wrong[Math.floor(deps.random() * wrong.length)];
    }
    deps.clock.setTimeout(() => answer(bot.id, choice), delay);
  }
}
