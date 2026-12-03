import type { FieldSlug } from "@/lib/content";
import type { TriviaLevel } from "@/lib/trivia-validation";

export type PublicTriviaQuestion = {
  id: string;
  prompt: string;
  field_slug?: FieldSlug | null;
  level?: TriviaLevel;
  options: { id: string; label: string }[];
};

export type TriviaFeedback = {
  correct: boolean;
  explanation: string;
  savedToAccount?: boolean;
};
