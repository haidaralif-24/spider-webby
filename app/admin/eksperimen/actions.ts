"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import id from "@/messages/id.json";
import { experimentSchema } from "@/lib/experiment-validation";

export type { ExperimentInput } from "@/lib/experiment-validation";

export type SaveResult = {
  ok: boolean;
  id: string | null;
  updated_at?: string;
  /** A summary for the top of the form. */
  error: string | null;
  /** Per-field messages, keyed by dotted path. */
  issues: readonly { path: string; message: string }[];
};

const FAILED: SaveResult = {
  ok: false,
  id: null,
  error: id.admin.saveFailed,
  issues: [],
};

/**
 * Log the real failure, return the friendly one.
 *
 * The author sees "gagal menyimpan"; the operator sees why. Without this the
 * first real problem — a missing table, a policy that denies the write — is
 * indistinguishable from a typo, and the only clue is a generic message.
 */
function report(context: string, detail: unknown) {
  console.error(`[admin/eksperimen] ${context}`, detail);
}

/** Postgres unique-violation. */
const UNIQUE_VIOLATION = "23505";

export async function saveExperiment(input: unknown): Promise<SaveResult> {
  await requireAdmin();

  const parsed = experimentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      id: null,
      error: id.admin.formInvalid,
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: saved, error } = await supabase
    .rpc("save_experiment", { payload: data })
    .single<{ id: string; old_slug: string | null; old_field: string | null; updated_at: string }>();

  if (error || !saved) {
    report("save experiment", error);
    return {
      ...FAILED,
      error: error?.code === "PT409" ? id.admin.saveConflict
        : error?.code === UNIQUE_VIOLATION ? id.admin.slugTaken : FAILED.error,
    };
  }

  const paths = new Set<string>();
  if (saved.old_slug && saved.old_field) {
    paths.add("/");
    paths.add(`/${saved.old_field}`);
    paths.add(`/eksperimen/${saved.old_slug}`);
  }
  if (data.status === "published") {
    paths.add("/");
    paths.add(`/${data.field_slug}`);
    paths.add(`/eksperimen/${data.slug}`);
  }
  for (const path of paths) revalidatePath(path);

  return { ok: true, id: saved.id, updated_at: saved.updated_at, error: null, issues: [] };
}

export async function deleteExperiment(experimentId: string) {
  await requireAdmin();

  const parsed = z.uuid().safeParse(experimentId);
  if (!parsed.success) return { ok: false };

  const supabase = await createClient();
  /* Ordered experiment content cascades. Linked trivia needs explicit reassignment or removal. */
  const { data: deleted, error } = await supabase
    .from("experiments")
    .delete()
    .eq("id", parsed.data)
    .select("status, slug, field_slug")
    .single();

  if (error?.code === "23503" && error.message.includes("trivia_questions_experiment_id_fkey")) {
    return { ok: false, error: id.admin.triviaValidation.deleteLinkedExperiment };
  }
  if (error || !deleted) return { ok: false };
  if (deleted.status === "published") {
    revalidatePath("/");
    revalidatePath(`/${deleted.field_slug}`);
    revalidatePath(`/eksperimen/${deleted.slug}`);
  }

  revalidatePath("/admin/eksperimen");
  return { ok: true };
}
