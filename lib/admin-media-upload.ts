import { requestUploadSignature, saveMedia, type SaveMediaInput } from "@/app/admin/media/actions";
import id from "@/messages/id.json";

export async function uploadMediaFile(file: File): Promise<Omit<SaveMediaInput, "alt">> {
  const signed = await requestUploadSignature();
  const body = new FormData();
  body.append("file", file);
  body.append("api_key", signed.apiKey);
  for (const [key, value] of Object.entries(signed.fields)) {
    body.append(key, value);
  }

  const response = await fetch(signed.endpoint, { method: "POST", body });
  if (!response.ok) throw new Error(id.admin.uploadFailed);

  const result = (await response.json()) as {
    public_id: string;
    width: number;
    height: number;
    format: string;
    bytes: number;
  };
  return { publicId: result.public_id, width: result.width, height: result.height, format: result.format, bytes: result.bytes };
}

export async function recordUploadedMedia(upload: Omit<SaveMediaInput, "alt">, alt: string) {
  const saved = await saveMedia({ ...upload, alt: alt.trim() });
  if (saved.error || !saved.id) throw new Error(saved.error ?? id.admin.uploadFailed);
  return {
    id: saved.id,
    public_id: upload.publicId,
    width: upload.width,
    height: upload.height,
    alt: alt.trim(),
  };
}
