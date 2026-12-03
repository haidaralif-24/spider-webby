"use server";

import { z } from "zod";
import type { TriviaFeedback } from "@/lib/public-trivia";
import { createPublicClient } from "@/lib/supabase/public";
import { getPlayer } from "@/lib/supabase/player";

const choiceSchema = z.object({ questionId: z.uuid(), optionId: z.uuid() });

export async function checkTriviaAnswer(
  questionId: string,
  optionId: string,
): Promise<TriviaFeedback | null> {
  const choice = choiceSchema.safeParse({ questionId, optionId });
  if (!choice.success) return null;

  const player = await getPlayer();
  const { data, error } = await (player?.client ?? createPublicClient())
    .rpc(player ? "check_player_trivia" : "check_general_trivia", {
      question_id: choice.data.questionId,
      option_id: choice.data.optionId,
    })
    .maybeSingle<TriviaFeedback>();

  if (error) console.error("[trivia] check answer", error.code);
  return error || !data ? null : { ...data, savedToAccount: player !== null };
}
