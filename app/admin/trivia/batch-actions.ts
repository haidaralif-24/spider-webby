"use server";

import { createHash } from "node:crypto";
import { z } from "zod";
import { getTrivia, saveTrivia } from "@/app/admin/trivia/actions";
import { requireAdmin } from "@/lib/auth";
import { parseTriviaBatch, triviaBatchMaxItems, triviaBatchMaxLength } from "@/lib/trivia-batch";
import { triviaSchema, type TriviaInput } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

const copy = id.triviaBatch;
const importRequest = z.object({
  text: z.string().min(1).max(triviaBatchMaxLength),
  experimentId: z.uuid().nullable(),
});
const importSaveRequest = importRequest.extend({ batchId: z.uuid() });
const publishRequest = z.object({
  experimentId: z.uuid().nullable(),
  selected: z.array(z.object({
    id: z.uuid(),
    updated_at: z.iso.datetime({ offset: true }),
  })).min(1).max(triviaBatchMaxItems),
});

export type TriviaBatchReview = {
  key: string;
  title: string;
  revision?: string;
  issues: string[];
};

export type TriviaBatchOutcome = {
  key: string;
  title: string;
  message: string;
  ok: boolean;
};

function lineMessage(line: number, message: string) {
  return `${copy.line} ${line} · ${message}`;
}

function validationMessages(result: ReturnType<typeof triviaSchema.safeParse>) {
  return result.success ? [] : [...new Set(result.error.issues.map(({ message }) => message))];
}

function reviewImport({ text, experimentId }: z.infer<typeof importRequest>) {
  const parsed = parseTriviaBatch(text);
  return {
    issues: parsed.issues.map(({ line, reason }) => lineMessage(line, copy.errors[reason])),
    entries: parsed.items.map(({ line, source, value, issues, fieldLines }) => {
      const payload: TriviaInput = {
        ...value,
        id: null,
        expected_updated_at: null,
        experiment_id: experimentId,
        status: "draft",
      };
      const validated = triviaSchema.safeParse(payload);
      const validationIssues = validated.success ? [] : validated.error.issues.map(({ path, message }) => {
        const [field, index] = path;
        if (field === "options" && typeof index === "number") {
          return lineMessage(fieldLines.options[index] ?? line, message);
        }
        if (field === "prompt" || field === "explanation" || field === "level") {
          return lineMessage(fieldLines[field] ?? line, message);
        }
        return lineMessage(line, message);
      });

      return {
        source,
        payload,
        review: {
          key: String(line),
          title: value.prompt || `${copy.question} · ${copy.line} ${line}`,
          issues: [
            ...issues.map((issue) => lineMessage(issue.line, copy.errors[issue.reason])),
            ...new Set(validationIssues),
          ],
        },
      };
    }),
  };
}

export async function inspectTriviaImport(value: unknown): Promise<{ rows: TriviaBatchReview[]; issues: string[] }> {
  await requireAdmin();
  const request = importRequest.safeParse(value);
  if (!request.success) return { rows: [], issues: [copy.errors.empty] };
  const { entries, issues } = reviewImport(request.data);
  return { rows: entries.map(({ review }) => review), issues };
}

export async function importTriviaDrafts(value: unknown): Promise<{
  outcomes: TriviaBatchOutcome[];
  remainingText: string;
  issues: string[];
}> {
  await requireAdmin();
  const request = importSaveRequest.safeParse(value);
  if (!request.success) return { outcomes: [], remainingText: "", issues: [copy.invalidRequest] };

  const { entries, issues } = reviewImport(request.data);
  const remaining = [];
  const outcomes = [];
  for (const { source, payload, review } of entries) {
    if (review.issues.length) {
      remaining.push(source);
      continue;
    }

    // Retrying the same document after a lost response reuses the draft ID,
    // even if previously acknowledged rows have since been removed from the text.
    const importKey = createHash("sha256")
      .update(JSON.stringify([request.data.batchId, payload.experiment_id, source]))
      .digest("hex");
    const saved = await saveTrivia({ ...payload, import_key: importKey });
    outcomes.push({ ...review, ok: saved.ok, message: saved.ok ? copy.saved : saved.error ?? id.admin.saveFailed });
    if (!saved.ok) remaining.push(source);
  }

  return { outcomes, remainingText: remaining.join("\n\n"), issues };
}

async function reviewPublication({ experimentId, selected }: z.infer<typeof publishRequest>) {
  const targets = new Map(selected.map((item) => [item.id, item.updated_at]));
  return Promise.all(Array.from(targets, async ([key, revision]) => {
    const question = await getTrivia(key).catch((error: unknown) => {
      console.error("[admin/trivia] read selected draft", error);
      return null;
    });
    if (!question || question.experiment_id !== experimentId) {
      return { payload: null, review: { key, title: copy.emptyDraft, issues: [copy.unavailable] } };
    }

    const { id, experiment_id, prompt, explanation, level, options, status, updated_at } = question;
    const title = prompt || copy.emptyDraft;
    const payload: TriviaInput = {
      id,
      experiment_id,
      prompt,
      explanation,
      level,
      options,
      status: "published",
      expected_updated_at: revision,
    };
    let issues = validationMessages(triviaSchema.safeParse(payload));
    if (status !== "draft" || updated_at !== revision) issues = [copy.unavailable];

    return { payload, review: { key, title, revision, issues } };
  }));
}

export async function inspectTriviaPublication(value: unknown): Promise<{ rows: TriviaBatchReview[]; issues: string[] }> {
  await requireAdmin();
  const request = publishRequest.safeParse(value);
  if (!request.success) return { rows: [], issues: [copy.invalidRequest] };
  const entries = await reviewPublication(request.data);
  return { rows: entries.map(({ review }) => review), issues: [] };
}

export async function publishTriviaDrafts(value: unknown): Promise<{
  outcomes: TriviaBatchOutcome[];
  issues: string[];
}> {
  await requireAdmin();
  const request = publishRequest.safeParse(value);
  if (!request.success) return { outcomes: [], issues: [copy.invalidRequest] };
  const entries = await reviewPublication(request.data);

  const outcomes = [];
  for (const { payload, review } of entries) {
    if (!payload || review.issues.length) {
      outcomes.push({ ...review, ok: false, message: review.issues.join(" ") });
      continue;
    }

    const saved = await saveTrivia(payload);
    outcomes.push({ ...review, ok: saved.ok, message: saved.ok ? copy.published : saved.error ?? id.admin.saveFailed });
  }

  return { outcomes, issues: [] };
}
