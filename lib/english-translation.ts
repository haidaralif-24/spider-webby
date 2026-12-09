import { z } from "zod";

export const translationKind = z.enum(["experiment", "trivia", "media"]);
export const textFields = z.record(z.string(), z.string());
export const translationSnapshot = z.object({
  hash: z.string(),
  fields: textFields,
  draft: z.object({
    english: textFields, source: textFields, hash: z.string(),
    approved: z.boolean(), model: z.string(), revision: z.int().positive(),
  }).nullable(),
});
export type TranslationSnapshot = z.infer<typeof translationSnapshot>;
export type TranslationKind = z.infer<typeof translationKind>;

export function validEnglish(source: Record<string, string>, output: Record<string, string>) {
  const keys = Object.keys(source);
  if (!keys.length || keys.length !== Object.keys(output).length) return false;
  const options = new Set<string>();
  return keys.every((key) => {
    const value = output[key]?.trim();
    if (!value) return false;
    if (key.startsWith("options.")) {
      const normalized = value.toLowerCase();
      if (options.has(normalized)) return false;
      options.add(normalized);
    }
    return true;
  });
}
