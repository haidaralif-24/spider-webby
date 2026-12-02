import type { FieldSlug } from "@/lib/content";

export type PublicTriviaQuestion = {
  id: string;
  prompt: string;
  field_slug?: FieldSlug | null;
  options: { id: string; label: string }[];
};

export type TriviaFeedback = {
  correct: boolean;
  explanation: string;
};
