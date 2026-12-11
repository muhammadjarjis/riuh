import type { Quiz } from './quiz';

const timeLimitMs = 20000;

export const demoQuiz: Quiz = {
  title: 'Nusantara Warm-up',
  questions: [
    {
      type: 'multiple_choice',
      prompt: 'Which island is Jakarta on?',
      options: ['Sumatra', 'Java', 'Borneo', 'Sulawesi'],
      correctIndex: 1,
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'Which ancient Buddhist temple in Central Java is the largest in the world?',
      options: ['Prambanan', 'Borobudur', 'Mendut', 'Sewu'],
      correctIndex: 1,
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'What is the chemical symbol for gold?',
      options: ['Ag', 'Go', 'Au', 'Gd'],
      correctIndex: 2,
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'Which lizard, found on Komodo and nearby islands, is the heaviest living lizard?',
      options: ['Komodo dragon', 'Water monitor', 'Green iguana', 'Gecko'],
      correctIndex: 0,
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'How many minutes are in one full day?',
      options: ['1,240', '1,440', '1,640', '2,400'],
      correctIndex: 1,
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'Which of these is a traditional Indonesian dish made of skewered, grilled meat?',
      options: ['Satay', 'Sushi', 'Paella', 'Falafel'],
      correctIndex: 0,
      timeLimitMs,
    },
  ],
};
