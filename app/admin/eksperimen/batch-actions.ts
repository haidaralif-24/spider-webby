"use server";

import { z } from "zod";
import { saveExperiment, type SaveResult } from "@/app/admin/eksperimen/actions";
import { getExperimentFormValues } from "@/app/admin/eksperimen/queries";
import { requireAdmin } from "@/lib/auth";
import { parseBatch } from "@/lib/admin-batch";
import { experimentSchema, type ExperimentInput } from "@/lib/experiment-validation";
import { createClient } from "@/lib/supabase/server";
import id from "@/messages/id.json";

const copy = id.admin.experimentBatch;
const importTextSchema = z.string().trim().min(1).max(200_000);
const selectionSchema = z.array(z.object({
  id: z.uuid(),
  revision: z.iso.datetime({ offset: true }),
})).min(1).max(20);

export type BatchExperimentReview = {
  key: string;
  title: string;
  revision?: string;
  issues: string[];
  counts?: [number, number, number, number];
};

type BatchReview = {
  rows: BatchExperimentReview[];
  error?: string;
};

type BatchOutcome = {
  key: string;
  title: string;
  result: SaveResult;
};

type ImportEntry = {
  review: BatchExperimentReview;
  payload: ExperimentInput;
};

const metadata = [
  ["title", copy.title],
  ["slug", copy.slug],
  ["field_slug", copy.field],
  ["hook", copy.hook],
  ["difficulty", copy.difficulty],
  ["est_minutes", copy.minutes],
  ["author_name", copy.author],
] as const;

function issuesFor(input: ExperimentInput) {
  const result = experimentSchema.safeParse(input);
  if (result.success) return [];
  const knownMessages = Object.values(id.admin).filter((message): message is string => typeof message === "string");
  const sections = ["materials", "steps", "concepts", "hazards"];
  return [...new Set(result.error.issues.map((item) => {
    const [field, index] = item.path;
    let label = metadata.find(([key]) => key === field)?.[1] ?? copy.countLabels[sections.indexOf(String(field))];
    if (label && typeof index === "number") label += ` ${index + 1}`;
    const message = knownMessages.includes(item.message) ? item.message : copy.checkField;
    return label ? `${label} — ${message}` : message;
  }))];
}

function formatImportIssue(line: number, message: string) {
  return `${copy.line} ${line} — ${message}`;
}

async function reviewImport(value: unknown): Promise<{ entries: ImportEntry[]; error?: string }> {
  const text = importTextSchema.safeParse(value);
  if (!text.success) return { entries: [], error: copy.invalidText };

  const lines = text.data.replace(/^\uFEFF/, "").split(/\r\n?|\n/u);
  const markers = lines.flatMap((line, index) => line.trim() === copy.heading ? [index] : []);
  if (markers[0] !== 0 || markers.length > 20) return { entries: [], error: copy.invalidImport };

  const entries = markers.map((marker, index): ImportEntry => {
    const linesAfterTitle = lines.slice(marker + 1, markers[index + 1] ?? lines.length);
    const startOfSections = linesAfterTitle.findIndex((line) => line.trim().startsWith("["));
    const metadataLines = startOfSections === -1 ? linesAfterTitle : linesAfterTitle.slice(0, startOfSections);
    const values = new Map<string, string>();
    const issues: string[] = [];

    metadataLines.forEach((line, offset) => {
      if (!line.trim()) return;
      const colon = line.indexOf(":");
      const heading = line.slice(0, colon).trim();
      if (colon < 0 || !metadata.some(([, label]) => label === heading) || values.has(heading)) {
        issues.push(formatImportIssue(marker + 2 + offset, copy.invalidField));
        return;
      }
      values.set(heading, line.slice(colon + 1).trim());
    });

    const sectionText = startOfSections < 0 ? "" : linesAfterTitle.slice(startOfSections).join("\n");
    const parsed = parseBatch(sectionText);
    for (const issue of parsed.issues) {
      const label = issue.field ? ` (${issue.field})` : "";
      const limit = issue.limit ? ` (${issue.limit})` : "";
      issues.push(formatImportIssue(marker + Math.max(startOfSections, 0) + 1 + issue.line, `${copy.importErrors[issue.code]}${label}${limit}`));
    }

    const payload: ExperimentInput = {
      id: null,
      expected_updated_at: null,
      status: "draft",
      title: values.get(copy.title) ?? "",
      slug: values.get(copy.slug) ?? "",
      field_slug: (values.get(copy.field) ?? "") as ExperimentInput["field_slug"],
      hook: values.get(copy.hook) ?? "",
      difficulty: (values.get(copy.difficulty) ?? "mudah") as ExperimentInput["difficulty"],
      est_minutes: values.get(copy.minutes) ?? "",
      author_name: values.get(copy.author) ?? "",
      hero_media_id: null,
      materials: parsed.rows.materials,
      steps: parsed.rows.steps.map((step) => ({ ...step, media_id: null })),
      concepts: parsed.rows.concepts.map((concept) => ({ ...concept, media_id: null })),
      hazards: parsed.rows.hazards,
    };
    issues.push(...issuesFor(payload));

    return {
      payload,
      review: {
        key: String(index),
        title: payload.title || payload.slug || `${copy.experiment} ${index + 1}`,
        issues: [...new Set(issues)],
        counts: [payload.materials.length, payload.steps.length, payload.concepts.length, payload.hazards.length],
      },
    };
  });

  const slugCounts = new Map<string, number>();
  for (const { payload } of entries) {
    if (payload.slug) slugCounts.set(payload.slug, (slugCounts.get(payload.slug) ?? 0) + 1);
  }
  for (const { payload, review } of entries) {
    if ((slugCounts.get(payload.slug) ?? 0) > 1) review.issues.push(copy.duplicateSlug);
  }

  const slugs = entries.filter(({ review }) => review.issues.length === 0).map(({ payload }) => payload.slug);
  if (!slugs.length) return { entries };

  const client = await createClient();
  const { data, error } = await client.from("experiments").select("slug").in("slug", slugs);
  if (error) return { entries: [], error: id.admin.saveFailed };
  const existing = new Set(data.map(({ slug }) => slug));
  for (const { payload, review } of entries) {
    if (existing.has(payload.slug)) review.issues.push(id.admin.slugTaken);
  }

  return { entries };
}

export async function inspectExperimentImport(value: unknown): Promise<BatchReview> {
  await requireAdmin();
  const { entries, error } = await reviewImport(value);
  return { rows: entries.map(({ review }) => review), error };
}

const keysSchema = z.array(z.string().regex(/^(?:[0-9]|1[0-9])$/u)).min(1).max(20);

function failed(key: string, title: string, error: string, issues: string[] = []): BatchOutcome {
  return { key, title, result: { ok: false, id: null, error, issues: issues.map((message) => ({ path: "", message })) } };
}

export async function importExperimentDrafts(value: unknown, keys: unknown): Promise<BatchOutcome[]> {
  await requireAdmin();
  const selected = keysSchema.safeParse(keys);
  if (!selected.success) return [failed("", copy.importTitle, copy.invalidSelection)];
  const { entries, error } = await reviewImport(value);
  if (error) return [failed("", copy.importTitle, error)];

  const outcomes: BatchOutcome[] = [];
  for (const key of new Set(selected.data)) {
    const entry = entries[Number(key)];
    if (!entry) {
      outcomes.push(failed(key, copy.importTitle, copy.invalidSelection));
      continue;
    }
    const { review, payload } = entry;
    if (review.issues.length) {
      outcomes.push(failed(key, review.title, id.admin.formInvalid, review.issues));
      continue;
    }
    outcomes.push({ key, title: review.title, result: await saveExperiment(payload) });
  }
  return outcomes;
}

async function reviewPublication(value: unknown) {
  const selection = selectionSchema.safeParse(value);
  if (!selection.success) return null;
  const targets = new Map(selection.data.map((item) => [item.id, item.revision]));

  return Promise.all(Array.from(targets, async ([key, revision]) => {
    const form = await getExperimentFormValues(key).catch((error: unknown) => {
      console.error("[admin/eksperimen] load selected draft", error);
      return null;
    });
    if (!form) return { review: { key, title: copy.experiment, issues: [copy.missingDraft] }, payload: null };
    const payload = { ...form, id: key, expected_updated_at: revision, status: "published" as const };
    const issues = form.status !== "draft" ? [copy.missingDraft]
      : form.updated_at !== revision ? [id.admin.saveConflict]
        : issuesFor(payload);
    return { review: { key, title: form.title, revision, issues }, payload };
  }));
}

export async function inspectExperimentPublication(value: unknown): Promise<BatchReview> {
  await requireAdmin();
  const entries = await reviewPublication(value);
  return { rows: entries?.map(({ review }) => review) ?? [], error: entries ? undefined : copy.invalidSelection };
}

export async function publishExperimentDrafts(value: unknown): Promise<BatchOutcome[]> {
  await requireAdmin();
  const entries = await reviewPublication(value);
  if (!entries) return [failed("", copy.publishTitle, copy.invalidSelection)];
  const outcomes: BatchOutcome[] = [];
  for (const { review, payload } of entries) {
    outcomes.push(payload && review.issues.length === 0
      ? { key: review.key, title: review.title, result: await saveExperiment(payload) }
      : failed(review.key, review.title, id.admin.formInvalid, review.issues));
  }
  return outcomes;
}
