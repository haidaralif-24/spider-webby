"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import id from "@/messages/id.json";

const MAX = {
  title: 120,
  hook: 200,
  body: 2000,
  label: 120,
  flowLabel: 40,
  slug: 80,
  authorName: 80,
} as const;

const materialSchema = z.object({
  label: z.string().trim().min(1, id.admin.errMaterial).max(MAX.label),
});

const stepSchema = z.object({
  title: z.string().trim().min(1, id.admin.errStepTitle).max(MAX.title),
  /* Optional, 2-4 words (AGENTS.md §4.5). Empty string from an untouched input
   * becomes null rather than a zero-length label. */
  flow_label: z
    .string()
    .trim()
    .max(MAX.flowLabel)
    .transform((value) => (value.length > 0 ? value : null)),
  body: z.string().trim().max(MAX.body),
  media_id: z.uuid().nullable(),
});

const conceptSchema = z.object({
  media_id: z.uuid().nullable(),
  title: z.string().trim().min(1, id.admin.errConceptTitle).max(MAX.title),
  body: z.string().trim().min(1, id.admin.errConceptBody).max(MAX.body),
});

const experimentSchema = z.object({
  id: z.uuid().nullable(),
  expected_updated_at: z.iso.datetime({ offset: true }).nullable(),
  slug: z
    .string()
    .trim()
    .min(1, id.admin.errSlug)
    .max(MAX.slug)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, id.admin.errSlugFormat),
  field_slug: z.enum(["fisika", "kimia", "biologi"]),
  title: z.string().trim().min(1, id.admin.errTitle).max(MAX.title),
  /* Optional. The admin account is shared, so this is the only field that says
   * which person wrote it; `updated_by` still records the account. Empty input
   * becomes null rather than a zero-length byline. */
  author_name: z
    .string()
    .trim()
    .max(MAX.authorName)
    .transform((value) => (value.length > 0 ? value : null)),
  hook: z.string().trim().min(1, id.admin.errHook).max(MAX.hook),
  difficulty: z.enum(["mudah", "sedang", "sulit"]),
  est_minutes: z.coerce
    .number()
    .int()
    .min(1, id.admin.errMinutes)
    .max(240, id.admin.errMinutes),
  hero_media_id: z.uuid().nullable(),
  status: z.enum(["draft", "published"]),
  materials: z.array(materialSchema).max(20),
  /* At least one step: an experiment with no steps has no flowchart and nothing
   * to follow, which is the whole content of the page. */
  steps: z.array(stepSchema).min(1, id.admin.errStepsMin).max(20),
  concepts: z.array(conceptSchema).max(10),
  hazards: z.array(z.object({
    hazard: z.string().trim().max(500),
    prevention: z.string().trim().max(500),
    response: z.string().trim().max(500),
  })).max(20),
}).superRefine((value, context) => {
  if (value.status !== "published") return;
  value.hazards.forEach((entry, index) => {
    for (const field of ["hazard", "prevention", "response"] as const) {
      if (!entry[field]) {
        context.addIssue({
          code: "custom",
          path: ["hazards", index, field],
          message: id.admin.errHazardIncomplete,
        });
      }
    }
  });
});

export type ExperimentInput = z.input<typeof experimentSchema>;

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
  /* Children go with it: every child table declares `on delete cascade`. */
  const { data: deleted, error } = await supabase
    .from("experiments")
    .delete()
    .eq("id", parsed.data)
    .select("status, slug, field_slug")
    .single();

  if (error || !deleted) return { ok: false };
  if (deleted.status === "published") {
    revalidatePath("/");
    revalidatePath(`/${deleted.field_slug}`);
    revalidatePath(`/eksperimen/${deleted.slug}`);
  }

  revalidatePath("/admin/eksperimen");
  return { ok: true };
}
