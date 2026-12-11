import type { AnswerValue, Question } from '@riuh/shared';
import { botAnswer } from './question-types';
import type { Clock } from './room';

export const BOT_NAMES = ['Bot Kancil', 'Bot Garuda', 'Bot Cendrawasih', 'Bot Komodo', 'Bot Badak', 'Bot Orangutan', 'Bot Tarsius', 'Bot Anoa'];

export function scheduleBotAnswers(
  bots: Array<{ id: string }>,
  question: Question,
  shuffle: number[] | null,
  deps: { clock: Clock; random: () => number },
  answer: (botId: string, value: AnswerValue) => void,
): void {
  for (const bot of bots) {
    const delay = 1000 + deps.random() * (0.8 * question.timeLimitMs - 1000);
    const value = botAnswer(question, shuffle, deps.random);
    deps.clock.setTimeout(() => answer(bot.id, value), delay);
  }
}
