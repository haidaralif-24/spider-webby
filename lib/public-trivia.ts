export type PublicTriviaQuestion = {
  id: string;
  prompt: string;
  options: { id: string; label: string }[];
};

export type TriviaFeedback = {
  correct: boolean;
  explanation: string;
};
