"use client";

import { useId, useState } from "react";
import type { MediaItem } from "@/components/admin/media-picker";
import { UploadForm } from "@/components/admin/upload-form";
import id from "@/messages/id.json";

type AssignmentSlot = {
  key: string;
  label: string;
  mediaId: string | null;
};

type AssignmentChanges = Readonly<Record<string, string | null>>;

const copy = id.admin.batchMedia;

export function BatchMediaAssignment({
  items,
  slots,
  onApply,
}: {
  items: readonly MediaItem[];
  slots: readonly AssignmentSlot[];
  onApply: (changes: AssignmentChanges, uploaded: readonly MediaItem[]) => void;
}) {
  const assignmentId = useId();
  const [uploaded, setUploaded] = useState<MediaItem[]>([]);
  const [choices, setChoices] = useState<AssignmentChanges>({});
  const library = new Map([...uploaded, ...items].map((item) => [item.id, item]));
  const changes = Object.fromEntries(
    slots.filter((slot) => Object.hasOwn(choices, slot.key) && choices[slot.key] !== slot.mediaId)
      .map((slot) => [slot.key, choices[slot.key]]),
  );

  function apply() {
    onApply(changes, uploaded);
    setChoices({});
    setUploaded([]);
  }

  return (
    <details className="min-w-0 rounded-2xl border border-web-gray bg-cloud-white p-4 text-deep-charcoal">
      <summary className="flex min-h-touch cursor-pointer items-center font-bold">{copy.assignment}</summary>
      <div className="mt-3 space-y-4">
        <UploadForm onUploaded={(newItems) => setUploaded((current) => [...current, ...newItems])} />
        <p className="text-sm">{copy.assignmentHint}</p>
        <div className="divide-y divide-web-gray/50">
          {slots.map((slot) => {
            const selectId = `${assignmentId}-${slot.key}`;
            const selected = Object.hasOwn(choices, slot.key) ? choices[slot.key] : slot.mediaId;
            return (
              <div key={slot.key} className="grid min-w-0 items-center gap-2 py-2 sm:grid-cols-2">
                <label htmlFor={selectId} className="break-words text-sm font-semibold">{slot.label}</label>
                <select
                  id={selectId}
                  className="min-h-touch w-full min-w-0 rounded-xl border border-deep-charcoal bg-cloud-white px-3 py-2"
                  value={selected ?? ""}
                  onChange={(event) => {
                    const value = event.currentTarget.value || null;
                    setChoices((current) => ({ ...current, [slot.key]: value }));
                  }}
                >
                  <option value="">{id.admin.pickerNone}</option>
                  {selected && !library.has(selected) ? (
                    <option value={selected}>{copy.currentImage}</option>
                  ) : null}
                  {[...library.values()].map((item) => <option key={item.id} value={item.id}>{item.alt}</option>)}
                </select>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          className="min-h-touch rounded-xl border border-deep-charcoal bg-science-green px-3 py-2 text-sm font-bold disabled:opacity-50"
          disabled={Object.keys(changes).length === 0 && uploaded.length === 0}
          onClick={apply}
        >
          {copy.apply}
        </button>
      </div>
    </details>
  );
}
