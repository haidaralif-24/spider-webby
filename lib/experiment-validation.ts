import { z } from "zod";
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

export const experimentSchema = z.object({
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
