"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  importTriviaDrafts,
  inspectTriviaImport,
  inspectTriviaPublication,
  publishTriviaDrafts,
  type TriviaBatchOutcome,
  type TriviaBatchReview,
} from "@/app/admin/trivia/batch-actions";
import { triviaBatchMaxItems, triviaBatchMaxLength, triviaBatchTemplate } from "@/lib/trivia-batch";
import id from "@/messages/id.json";

const copy = id.triviaBatch;
const button = "min-h-touch rounded-xl border border-deep-charcoal px-3 py-2 text-sm font-bold disabled:opacity-50";
const primary = `${button} bg-science-green`;
const inputClass = "w-full min-w-0 rounded-xl border border-web-gray bg-white p-3 font-mono text-base";
const template = triviaBatchTemplate();

type Draft = { id: string; prompt: string; updated_at: string };

function ReviewRows({ rows }: { rows: TriviaBatchReview[] }) {
  if (!rows.length) return null;
  return (
    <ul className="space-y-2 rounded-xl border border-web-gray p-3">
      {rows.map((row) => (
        <li key={row.key} className="wrap-anywhere text-sm">
          <strong>{row.title}</strong>
          {row.issues.length > 0 ? (
            <ul className="list-disc pl-5">
              {row.issues.map((message, index) => <li key={index}>{message}</li>)}
            </ul>
          ) : <span> · {copy.ready}</span>}
        </li>
      ))}
    </ul>
  );
}

function Outcomes({ rows }: { rows: TriviaBatchOutcome[] }) {
  return (
    <ul aria-live="polite" className="space-y-2 text-sm">
      {rows.map((row) => (
        <li key={row.key} className="wrap-anywhere">
          <strong>{row.title}</strong> · {row.message}
        </li>
      ))}
    </ul>
  );
}

export function TriviaBatchControls({ experimentId, drafts }: { experimentId: string | null; drafts: readonly Draft[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [source, setSource] = useState("");
  const batchId = useRef<string | null>(null);
  const [templateMessage, setTemplateMessage] = useState("");
  const [importRows, setImportRows] = useState<TriviaBatchReview[]>([]);
  const [importIssues, setImportIssues] = useState<string[]>([]);
  const [importOutcomes, setImportOutcomes] = useState<TriviaBatchOutcome[]>([]);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  const [publishRows, setPublishRows] = useState<TriviaBatchReview[]>([]);
  const [publishIssues, setPublishIssues] = useState<string[]>([]);
  const [publishOutcomes, setPublishOutcomes] = useState<TriviaBatchOutcome[]>([]);
  const [showTemplate, setShowTemplate] = useState(false);

  const selection = drafts.filter((draft) => checked.has(draft.id));
  const readyToImport = importRows.filter((row) => !row.issues.length);
  const publishable = selection.filter((draft) =>
    publishRows.some((row) => row.key === draft.id && row.revision === draft.updated_at && !row.issues.length)
  );

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(template);
      setTemplateMessage(copy.copied);
    } catch {
      setShowTemplate(true);
      setTemplateMessage(copy.copyFailed);
    }
  }

  function updateSelection(next: ReadonlySet<string>) {
    setChecked(next);
    setPublishRows([]);
    setPublishIssues([]);
  }

  function reviewImport() {
    startTransition(async () => {
      try {
        const response = await inspectTriviaImport({ text: source, experimentId });
        setImportRows(response.rows);
        setImportIssues(response.issues);
      } catch {
        setImportIssues([id.admin.saveFailed]);
      }
    });
  }

  function saveDrafts() {
    startTransition(async () => {
      try {
        batchId.current ??= crypto.randomUUID();
        const response = await importTriviaDrafts({ text: source, experimentId, batchId: batchId.current });
        setImportOutcomes(response.outcomes);
        setImportIssues(response.issues);
        setImportRows([]);
        if (!response.issues.length) {
          setSource(response.remainingText);
          if (!response.remainingText) batchId.current = null;
        }
        if (response.outcomes.some(({ ok }) => ok)) router.refresh();
      } catch {
        setImportIssues([id.admin.saveFailed]);
      }
    });
  }

  function reviewPublication() {
    startTransition(async () => {
      try {
        const response = await inspectTriviaPublication({ selected: selection, experimentId });
        setPublishRows(response.rows);
        setPublishIssues(response.issues);
      } catch {
        setPublishIssues([id.admin.saveFailed]);
      }
    });
  }

  function publishSelection() {
    startTransition(async () => {
      try {
        const response = await publishTriviaDrafts({ selected: publishable, experimentId });
        const completed = new Set(response.outcomes.filter(({ ok }) => ok).map(({ key }) => key));
        setPublishOutcomes(response.outcomes);
        updateSelection(new Set([...checked].filter((key) => !completed.has(key))));
        setPublishIssues(response.issues);
        if (completed.size) router.refresh();
      } catch {
        setPublishIssues([id.admin.saveFailed]);
      }
    });
  }

  return (
    <div className="space-y-4">
      <details className="min-w-0 rounded-xl border border-web-gray px-3">
        <summary className="min-h-touch cursor-pointer py-3 font-bold">{copy.importTitle}</summary>
        <div className="space-y-3 pb-3">
          <p className="max-w-prose text-sm">{copy.instructions}</p>
          <button type="button" className={button} onClick={() => void copyTemplate()}>{copy.copy}</button>
          <p role="status" className="text-sm">{templateMessage}</p>
          <details open={showTemplate} onToggle={(event) => setShowTemplate(event.currentTarget.open)}>
            <summary className="min-h-touch cursor-pointer py-3 text-sm font-semibold">{copy.template}</summary>
            <textarea aria-label={copy.template} className={inputClass} readOnly value={template} rows={8} onFocus={(event) => event.target.select()} />
          </details>
          <label className="grid gap-2 text-sm font-semibold">
            {copy.input}
            <textarea
              className={inputClass}
              rows={7}
              value={source}
              disabled={pending}
              maxLength={triviaBatchMaxLength}
              onChange={(event) => {
                setSource(event.target.value);
                setImportRows([]);
                setImportIssues([]);
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={pending || !source.trim()} onClick={reviewImport}>{copy.reviewImport}</button>
            {readyToImport.length ? (
              <button type="button" className={primary} disabled={pending} onClick={saveDrafts}>
                {copy.saveDrafts} ({readyToImport.length})
              </button>
            ) : null}
          </div>
          {importIssues.length ? <p role="alert" className="text-sm">{importIssues.join(" ")}</p> : null}
          <ReviewRows rows={importRows} />
          <Outcomes rows={importOutcomes} />
          {!importRows.length && importOutcomes.length && source.trim() ? <p className="text-sm">{copy.retry}</p> : null}
        </div>
      </details>

      {drafts.length || publishOutcomes.length ? (
        <details className="min-w-0 rounded-xl border border-web-gray px-3">
          <summary className="min-h-touch cursor-pointer py-3 font-bold">{copy.publishSection}</summary>
          <div className="space-y-3 pb-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={pending || !drafts.length} onClick={() =>
                updateSelection(new Set(drafts.slice(0, triviaBatchMaxItems).map(({ id }) => id)))
              }>{copy.select}</button>
              <button type="button" className={button} disabled={pending || !selection.length} onClick={() =>
                updateSelection(new Set())
              }>{copy.clearSelection}</button>
            </div>
            {drafts.length ? (
              <ul className="max-h-56 divide-y divide-web-gray/50 overflow-y-auto">
                {drafts.map((draft) => {
                  const selected = checked.has(draft.id);
                  return (
                    <li key={draft.id}>
                      <label className="flex min-h-touch cursor-pointer items-center gap-3 py-1 text-sm">
                        <input
                          type="checkbox"
                          className="size-5 shrink-0"
                          checked={selected}
                          disabled={pending || (!selected && selection.length >= triviaBatchMaxItems)}
                          onChange={(event) => {
                            const next = new Set(checked);
                            if (event.target.checked) next.add(draft.id);
                            else next.delete(draft.id);
                            updateSelection(next);
                          }}
                        />
                        <span className="wrap-anywhere">{draft.prompt || copy.emptyDraft}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={pending || !selection.length} onClick={reviewPublication}>
                {copy.reviewPublish} ({selection.length})
              </button>
              {publishable.length ? (
                <button type="button" className={primary} disabled={pending} onClick={publishSelection}>
                  {copy.publish} ({publishable.length})
                </button>
              ) : null}
            </div>
            {publishIssues.length ? <p role="alert" className="text-sm">{publishIssues.join(" ")}</p> : null}
            <ReviewRows rows={publishRows} />
            <Outcomes rows={publishOutcomes} />
          </div>
        </details>
      ) : null}
      {pending ? <p role="status" className="text-sm">{copy.running}</p> : null}
    </div>
  );
}
