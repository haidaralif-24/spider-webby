"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { textFields, translationKind, translationSnapshot, validEnglish } from "@/lib/english-translation";
import { translateEnglish } from "@/lib/translation-provider";
import id from "@/messages/id.json";

const copy = id.translation;
const request = z.object({
  kind: translationKind, id: z.uuid(), hash: z.string().length(32), revision: z.int().nonnegative(),
  edit: z.discriminatedUnion("action", [
    z.object({ action: z.literal("generate") }),
    z.object({ action: z.enum(["save", "approve"]), english: textFields }),
  ]),
});

export async function updateTranslation(input: unknown) {
  await requireAdmin();
  const parsed = request.safeParse(input);
  if (!parsed.success) return { error: copy.invalid };
  const { kind, id: sourceId, hash, revision, edit } = parsed.data;
  const db = await createClient();
  const args = { p_kind: kind, p_id: sourceId };
  const read = await db.rpc("read_translation", args);
  const result = translationSnapshot.safeParse(read.data);
  if (read.error || !result.success) return { error: copy.loadError };
  const source = result.data;
  if (source.hash !== hash || (source.draft?.revision ?? 0) !== revision) return { error: copy.conflict };
  if (!Object.keys(source.fields).length) return { error: copy.empty };
  let english: Record<string, string>;
  let model: string | null = null;
  if (edit.action === "generate") {
    try {
      const generated = await translateEnglish(source.fields);
      english = generated.english;
      model = generated.model;
    } catch {
      return { error: copy.providerError };
    }
  } else {
    if (source.draft?.hash !== hash) return { error: copy.conflict };
    english = edit.english;
    if (!validEnglish(source.fields, english)) return { error: copy.invalid };
  }
  const written = await db.rpc("write_translation", {
    ...args, p_hash: hash, p_revision: revision, p_english: english, p_model: model,
    p_approve: edit.action === "approve",
  });
  const saved = translationSnapshot.safeParse(written.data);
  if (written.error || !saved.success) return { error: written.error?.code === "PT409" ? copy.conflict : copy.saveError };
  revalidatePath(`/admin/terjemahan/${kind}/${sourceId}`);
  return { snapshot: saved.data };
}
