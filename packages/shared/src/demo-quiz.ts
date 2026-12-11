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
      type: 'number',
      prompt: 'How many provinces does Indonesia have?',
      answer: 38,
      min: 20,
      max: 50,
      timeLimitMs,
    },
    {
      type: 'map',
      prompt: 'Drop the pin on Borobudur Temple.',
      lat: -7.6079,
      lng: 110.2038,
      fullRadiusKm: 25,
      maxDistanceKm: 1000,
      timeLimitMs,
    },
    {
      type: 'order',
      prompt: 'Put these islands in order from west to east.',
      items: ['Sumatra', 'Java', 'Bali', 'Lombok'],
      timeLimitMs,
    },
    {
      type: 'multiple_choice',
      prompt: 'Which lizard, found on Komodo and nearby islands, is the heaviest living lizard?',
      options: ['Komodo dragon', 'Water monitor', 'Green iguana', 'Gecko'],
      correctIndex: 0,
      timeLimitMs,
    },
  ],
};
