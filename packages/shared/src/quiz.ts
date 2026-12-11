type Base = { prompt: string; timeLimitMs: number };

export type MultipleChoiceQuestion = Base & {
  type: 'multiple_choice';
  options: string[]; // 2-4
  correctIndex: number;
};

export type NumberQuestion = Base & {
  type: 'number';
  answer: number;
  min: number;
  max: number;
  unit?: string;
};

export type MapQuestion = Base & {
  type: 'map';
  lat: number;
  lng: number;
  fullRadiusKm: number;
  maxDistanceKm: number;
};

/** `items` is the correct order. */
export type OrderQuestion = Base & { type: 'order'; items: string[] };

export type Question = MultipleChoiceQuestion | NumberQuestion | MapQuestion | OrderQuestion;

export type Quiz = { title: string; questions: Question[] };
