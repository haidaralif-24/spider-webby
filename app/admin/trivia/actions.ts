"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { triviaLevels, triviaRevisionSchema, triviaSchema, type TriviaInput, type TriviaLevel } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

type TriviaStatus = TriviaInput["status"];

export type TriviaSummary = {
  id: string;
  experiment_id: string | null;
  field_slug: NonNullable<TriviaInput["field_slug"]> | null;
  prompt: string;
  level: TriviaLevel;
  status: TriviaStatus;
  updated_at: string;
  published_at: string | null;
};

export type TriviaRecord = TriviaSummary & Pick<TriviaInput, "explanation" | "options"> & {
  xp_reward: number;
  points_reward: number;
};

export type TriviaSaveResult = {
  ok: boolean;
  id: string | null;
  updated_at?: string;
  error: string | null;
  issues: readonly { path: string; message: string }[];
};

const copy = id.admin.triviaValidation;
const summaryFields = "id, experiment_id, field_slug, prompt, level, status, updated_at, published_at";
const idSchema = z.uuid();
const filterSchema = z.object({
  experimentId: idSchema.nullable().optional(),
  status: z.enum(["draft", "published"]).optional(),
  level: z.literal(triviaLevels).optional(),
});

export async function listTrivia(filters: z.input<typeof filterSchema> = {}): Promise<TriviaSummary[]> {
  await requireAdmin();
  const options = filterSchema.safeParse(filters);
  if (!options.success) return [];

  const { experimentId, status, level } = options.data;
  const supabase = await createClient();
  let query = supabase.from("trivia_questions").select(summaryFields);
  if (experimentId === null) query = query.is("experiment_id", null);
  else if (experimentId !== undefined) query = query.eq("experiment_id", experimentId);
  if (status !== undefined) query = query.eq("status", status);
  if (level !== undefined) query = query.eq("level", level);

  const { data, error } = await query
    .order("updated_at", { ascending: false })
    .order("id")
    .returns<TriviaSummary[]>();
  if (error) throw error;
  return data;
}

export async function getTrivia(questionId: string): Promise<TriviaRecord | null> {
  await requireAdmin();
  const parsed = idSchema.safeParse(questionId);
  if (!parsed.success) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trivia_questions")
    .select(`${summaryFields}, explanation, xp_reward, points_reward, options:trivia_options(label, is_correct)`)
    .eq("id", parsed.data)
    .order("order_index", { referencedTable: "options" })
    .maybeSingle<TriviaRecord>();
  if (error) throw error;
  return data;
}

export async function listTriviaExperiments(): Promise<{ id: string; title: string }[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("experiments")
    .select("id, title")
    .order("title")
    .order("id");
  if (error) throw error;
  return data;
}

function failed(error: string): TriviaSaveResult {
  return { ok: false, id: null, error, issues: [] };
}

export async function saveTrivia(input: unknown): Promise<TriviaSaveResult> {
  await requireAdmin();
  const parsed = triviaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ...failed(id.admin.formInvalid),
      issues: parsed.error.issues.map(({ path, message }) => ({ path: path.join("."), message })),
    };
  }

  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .rpc("save_trivia", { payload: parsed.data })
    .single<{ id: string; updated_at: string }>();
  if (error || !saved) {
    if (error?.code === "PT409") return failed(copy.saveConflict);
    if (error?.code === "23503" && error.message.includes("trivia_questions_experiment_id_fkey")) {
      return failed(copy.experimentMissing);
    }
    console.error("[admin/trivia] save", error);
    return failed(id.admin.saveFailed);
  }

  return { ok: true, id: saved.id, updated_at: saved.updated_at, error: null, issues: [] };
}

export async function deleteTrivia(questionId: string, expectedUpdatedAt: string): Promise<TriviaSaveResult> {
  await requireAdmin();
  const parsed = z.tuple([idSchema, triviaRevisionSchema]).safeParse([questionId, expectedUpdatedAt]);
  if (!parsed.success) return failed(id.admin.formInvalid);

  const supabase = await createClient();
  const { data: removed, error } = await supabase.rpc("delete_trivia", {
    question_id: parsed.data[0],
    expected_updated_at: parsed.data[1],
  });
  if (error || removed !== true) {
    if (error?.code === "PT409") return failed(copy.saveConflict);
    console.error("[admin/trivia] delete", error);
    return failed(id.admin.saveFailed);
  }

  return { ok: true, id: parsed.data[0], error: null, issues: [] };
}
