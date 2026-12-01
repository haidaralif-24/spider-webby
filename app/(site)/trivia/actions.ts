"use server";

import { z } from "zod";
import type { TriviaFeedback } from "@/lib/public-trivia";
import { createPublicClient } from "@/lib/supabase/public";

const choiceSchema = z.object({ questionId: z.uuid(), optionId: z.uuid() });

export async function checkTriviaAnswer(
  questionId: string,
  optionId: string,
): Promise<TriviaFeedback | null> {
  const choice = choiceSchema.safeParse({ questionId, optionId });
  if (!choice.success) return null;

  const { data, error } = await createPublicClient()
    .rpc("check_general_trivia", {
      question_id: choice.data.questionId,
      option_id: choice.data.optionId,
    })
    .maybeSingle<TriviaFeedback>();

  if (error) console.error("[trivia] check answer", error.code);
  return error ? null : data;
}
