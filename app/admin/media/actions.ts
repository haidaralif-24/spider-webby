"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { buildSignedUpload, UPLOAD_FOLDER } from "@/lib/cloudinary-sign";
import { createClient } from "@/lib/supabase/server";
import id from "@/messages/id.json";

/**
 * The two halves of an admin upload.
 *
 * The file itself never passes through this app. A phone photo is 3–8MB, which
 * is past Vercel's serverless request-body limit, so the browser POSTs straight
 * to Cloudinary with a signature this app produced (AGENTS.md §4.4). Two round
 * trips, no bytes:
 *
 *   1. `requestUploadSignature` — the server builds every parameter and signs
 *      the whole set. The browser cannot change a value without invalidating the
 *      signature, so "resize to whatever the client asks for" is not an attack
 *      that exists.
 *   2. `saveMedia` — the browser reports back what Cloudinary stored, and this
 *      records the `public_id`.
 *
 * Both call `requireAdmin()` themselves. The middleware redirect is UX; an
 * action is reachable by anyone who can POST to it, so it has to be its own
 * boundary (AGENTS.md §4.2).
 */

export async function requestUploadSignature() {
  await requireAdmin();
  return buildSignedUpload();
}

const mediaSchema = z.object({
  publicId: z.string().max(255).startsWith(`${UPLOAD_FOLDER}/`),
  alt: z.string().trim().min(1, id.admin.uploadAltMissing).max(160),
  width: z.number().int().positive().max(2147483647),
  height: z.number().int().positive().max(2147483647),
  format: z.string().min(1).max(20),
  bytes: z.number().int().positive().max(2147483647),
});

export type SaveMediaInput = z.input<typeof mediaSchema>;

export type SaveMediaResult = {
  error: string | null;
  /** The new `media.id`, so a caller can select it immediately. */
  id: string | null;
};

export async function saveMedia(
  input: SaveMediaInput,
): Promise<SaveMediaResult> {
  const admin = await requireAdmin();

  const parsed = mediaSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues.some((issue) => issue.path[0] === "alt")
        ? id.admin.uploadAltMissing
        : id.admin.uploadFailed,
      id: null,
    };
  }
  const { publicId, alt, width, height, format, bytes } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("media")
    .insert({
      public_id: publicId,
      alt,
      width,
      height,
      format,
      bytes,
      uploaded_by: admin.id,
      /* `draft` until something references it. The orphaned-upload sweep moves
       * unreferenced rows on from here (brief §3.2). */
      status: "draft",
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    // A retry can arrive after the first insert succeeded but its response was lost.
    const { data: existing } = await supabase
      .from("media")
      .select("id")
      .eq("public_id", publicId)
      .eq("alt", alt)
      .maybeSingle();
    if (existing) return { error: null, id: existing.id };
  }

  if (error || !data) {
    /* Same reasoning as the experiment save: the author gets a friendly
     * message, the operator gets the PostgREST error. */
    console.error("[admin/media] insert media", error);
    return { error: id.admin.uploadFailed, id: null };
  }

  /* No `revalidatePath`: /admin/media reads cookies, so it is dynamic and always
   * fresh. The client calls `router.refresh()` after this resolves. */
  return { error: null, id: data.id };
}
