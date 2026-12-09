"use client";

import { useState } from "react";
import { updateTranslation } from "@/app/admin/terjemahan/actions";
import type { TranslationKind, TranslationSnapshot } from "@/lib/english-translation";
import id from "@/messages/id.json";

const copy = id.translation;
const labels: Record<string, string> = copy.fields;
const sections = ["title", "hook", "materials", "steps", "concepts", "hazards", "prompt", "options", "explanation", "alt"];
const button = "min-h-touch rounded-xl border-2 border-deep-charcoal px-4 py-2 font-bold disabled:opacity-60";

function label(key: string) {
  const [section, position, field] = key.split(".");
  return field ? `${labels[section]} ${Number(position) + 1} · ${labels[field]}` : labels[section];
}

export function TranslationEditor({ initial, kind, sourceId }: {
  initial: TranslationSnapshot; kind: TranslationKind; sourceId: string;
}) {
  const [source, setSource] = useState(initial);
  const [english, setEnglish] = useState(initial.draft?.english ?? {});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const draft = source.draft;
  const stale = !!draft && draft.hash !== source.hash;
  const edited = !!draft && Object.keys(english).some((key) => english[key] !== draft.english[key]);
  const displayed = draft?.source ?? source.fields;
  const keys = Object.keys(displayed).sort((a, b) =>
    sections.indexOf(a.split(".")[0]) - sections.indexOf(b.split(".")[0]) || a.localeCompare(b, "en", { numeric: true }));

  async function submit(action: "save" | "generate" | "approve") {
    if (busy || (action === "generate" && draft && !window.confirm(copy.replace))) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await updateTranslation({
        kind, id: sourceId, hash: source.hash, revision: draft?.revision ?? 0, edit: action === "generate" ? { action } : { action, english },
      });
      if (result.snapshot?.draft) {
        setSource(result.snapshot);
        setEnglish(result.snapshot.draft.english);
        setMessage(copy.saved);
      } else setMessage(result.error ?? copy.saveError);
    } catch {
      setMessage(copy.saveError);
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-5 space-y-5">
    <p>{!keys.length ? copy.empty : stale ? copy.stale : edited ? copy.unsaved : draft?.approved ? copy.approved : draft ? copy.draft : copy.intro}</p>
    <button className={button} type="button" disabled={busy || !Object.keys(source.fields).length}
      onClick={() => void submit("generate")}>{draft ? copy.regenerate : copy.generate}</button>
    {keys.map((key) => <fieldset key={key} className="rounded-xl border border-web-gray p-4">
      <legend className="px-1 font-bold">{label(key)}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><span className="text-sm font-bold">{copy.indonesian}</span><p className="whitespace-pre-wrap">{displayed[key]}</p></div>
        {draft && <label className="grid gap-1 text-sm font-bold">{copy.english}
          <textarea lang="en" aria-label={`${label(key)} · ${copy.english}`} rows={3}
            className="min-h-touch w-full rounded-lg border border-web-gray bg-white p-2 text-base font-normal"
            disabled={busy || stale} value={english[key] ?? ""}
            onChange={(event) => { setEnglish({ ...english, [key]: event.target.value }); setMessage(""); }} />
        </label>}
      </div>
    </fieldset>)}
    {draft && !stale && <div className="flex flex-wrap gap-3">
      <button className={button} disabled={busy} onClick={() => void submit("save")}>{copy.save}</button>
      <button className={button} disabled={busy} onClick={() => void submit("approve")}>{copy.approve}</button>
    </div>}
    <p role="status">{busy ? copy.busy : message}</p>
  </div>;
}
