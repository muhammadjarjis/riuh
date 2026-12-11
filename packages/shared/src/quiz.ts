export type MultipleChoiceQuestion = {
  type: 'multiple_choice';
  prompt: string;
  options: string[]; // 2-4
  correctIndex: number;
  timeLimitMs: number;
};

export type Question = MultipleChoiceQuestion;

export type Quiz = { title: string; questions: Question[] };
