"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MediaItem } from "@/components/admin/media-picker";
import { MediaImage } from "@/components/media-image";
import { recordUploadedMedia, uploadMediaFile } from "@/lib/admin-media-upload";
import id from "@/messages/id.json";

type QueueItem = {
  key: string;
  file: File;
  alt: string;
  status: "waiting" | "uploading" | "failed" | "done";
  error?: string;
  asset?: Awaited<ReturnType<typeof uploadMediaFile>>;
  media?: MediaItem;
};

const copy = id.admin.batchMedia;
const buttonClass = "min-h-touch rounded-xl border border-deep-charcoal px-3 py-2 text-sm font-bold disabled:opacity-50";
const inputClass = "min-h-touch w-full min-w-0 rounded-xl border border-deep-charcoal bg-cloud-white px-3 py-2";

export function UploadForm({ onUploaded }: { onUploaded?: (items: readonly MediaItem[]) => void } = {}) {
  const router = useRouter();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  function update(key: string, patch: Partial<QueueItem>) {
    setItems((current) => current.map((item) => item.key === key ? { ...item, ...patch } : item));
  }

  async function uploadBatch(selected: readonly QueueItem[]) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const completed: MediaItem[] = [];
    try {
      // Upload one file at a time so a large batch cannot swamp a phone connection.
      for (const item of selected) {
        if (!item.alt.trim()) {
          update(item.key, { error: id.admin.uploadAltMissing });
          continue;
        }
        update(item.key, { status: "uploading", error: undefined });
        try {
          const asset = item.asset ?? await uploadMediaFile(item.file);
          update(item.key, { asset });
          const media = await recordUploadedMedia(asset, item.alt);
          update(item.key, { media, status: "done" });
          completed.push(media);
        } catch {
          update(item.key, { status: "failed", error: id.admin.uploadFailed });
        }
      }
      if (completed.length > 0) {
        if (onUploaded) onUploaded(completed);
        else router.refresh();
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const waiting = items.filter((item) => item.status === "waiting");
  return (
    <section className="min-w-0 space-y-4 rounded-2xl border border-web-gray bg-cloud-white p-4 text-deep-charcoal sm:p-5">
      <h2 className="text-lg font-bold">{id.admin.uploadHeading}</h2>
      <label className="block space-y-2 font-semibold">
        <span>{copy.pick}</span>
        <input
          type="file"
          accept="image/*"
          multiple
          disabled={busy}
          className={inputClass}
          onChange={(event) => {
            const additions = Array.from(event.currentTarget.files ?? [], (file): QueueItem => ({
              key: crypto.randomUUID(), file, alt: "", status: "waiting",
            }));
            setItems((current) => [...current, ...additions]);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {items.length > 0 ? (
        <>
          <p className="text-sm">{id.admin.uploadAltHint}</p>
          <ul className="divide-y divide-web-gray/50">
            {items.map((item) => {
              const media = item.media;
              return (
                <li key={item.key} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-start">
                  <span className="break-all text-sm font-semibold">{item.file.name}</span>
                  {media ? (
                    <details className="min-w-0">
                      <summary className="flex min-h-touch cursor-pointer items-center text-sm font-semibold">
                        {id.admin.slotHeading}
                      </summary>
                      <div className="grid grid-cols-2 gap-2">
                        {(["hero", "step", "thumb", "concept"] as const).map((slot) => (
                          <figure key={slot} className="min-w-0">
                            <MediaImage
                              publicId={media.public_id}
                              alt={media.alt}
                              width={media.width}
                              height={media.height}
                              slot={slot}
                              sizes="120px"
                              className={`w-full rounded-lg ${slot === "concept" ? "h-auto" : "aspect-square object-contain"}`}
                            />
                            <figcaption className="text-xs">{copy.slots[slot]}</figcaption>
                          </figure>
                        ))}
                      </div>
                    </details>
                  ) : (
                    <div className="min-w-0 space-y-1">
                      <label className="block text-sm font-semibold">
                        <span>{id.admin.uploadAlt}</span>
                        <input
                          className={inputClass}
                          value={item.alt}
                          maxLength={160}
                          disabled={busy}
                          aria-invalid={!!item.error && !item.alt.trim()}
                          onChange={(event) => update(item.key, { alt: event.target.value, error: undefined })}
                        />
                      </label>
                      {item.error ? <p role="alert" className="text-sm font-semibold">{item.error}</p> : null}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <span role="status" className="text-sm">{copy.status[item.status]}</span>
                    {item.status === "failed" ? (
                      <button type="button" className={buttonClass} disabled={busy} onClick={() => void uploadBatch([item])}>{copy.retry}</button>
                    ) : null}
                    {item.status !== "done" ? (
                      <button
                        type="button" className={buttonClass} disabled={busy}
                        onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))}
                      >
                        {id.admin.remove}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {waiting.length > 0 ? (
            <button type="button" disabled={busy} className={`${buttonClass} bg-science-green`} onClick={() => void uploadBatch(waiting)}>
              {busy ? id.admin.uploadBusy : copy.upload}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
