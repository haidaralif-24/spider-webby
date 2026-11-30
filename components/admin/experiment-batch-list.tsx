"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  importExperimentDrafts,
  inspectExperimentImport,
  inspectExperimentPublication,
  publishExperimentDrafts,
  type BatchExperimentReview,
} from "@/app/admin/eksperimen/batch-actions";
import type { ExperimentSummary } from "@/app/admin/eksperimen/queries";
import { batchTemplate } from "@/lib/admin-batch";
import id from "@/messages/id.json";

const copy = id.admin.experimentBatch;
const template = [
  copy.heading,
  ...[copy.title, copy.slug, copy.field, copy.hook, copy.difficulty, copy.minutes, copy.author].map((label) => `${label}: `),
  "",
  batchTemplate(),
].join("\n");
const button = "inline-flex min-h-touch items-center rounded-xl border-2 border-deep-charcoal px-4 py-2 text-sm font-bold disabled:opacity-50";
const primary = `${button} bg-science-green`;
type Outcome = Awaited<ReturnType<typeof importExperimentDrafts>>[number];

function ReviewRows({ rows }: { rows: BatchExperimentReview[] }) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="font-bold">{copy.reviewed}</h3>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.key} className="rounded-xl border border-web-gray px-3 py-2 text-sm">
            <p className="break-words font-semibold">{row.title}</p>
            {row.counts ? (
              <p>{row.counts.map((count, index) => `${copy.countLabels[index]} ${count}`).join(" · ")}</p>
            ) : null}
            {row.issues.length ? <ul className="list-disc pl-5">{row.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul> : <p>{copy.ready}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function BatchResults({ outcomes, success }: { outcomes: Outcome[]; success: string }) {
  if (!outcomes.length) return null;
  return (
    <div className="space-y-2" aria-live="polite">
      <h3 className="font-bold">{copy.outcomes}</h3>
      <ul className="space-y-2">
        {outcomes.map(({ key, title, result }) => (
          <li key={key} className="rounded-xl border border-web-gray px-3 py-2 text-sm">
            {result.ok && result.id ? (
              <Link className="font-semibold underline" href={`/admin/eksperimen/${result.id}`}>{title}</Link>
            ) : <span className="font-semibold">{title}</span>}
            <p>{result.ok ? success : result.error}</p>
            {result.issues.length ? (
              <ul className="list-disc pl-5">
                {[...new Set(result.issues.map(({ message }) => message))].map((message) => <li key={message}>{message}</li>)}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ExperimentBatchList({ experiments }: { experiments: ExperimentSummary[] }) {
  const router = useRouter();
  const [importText, setImportText] = useState("");
  const [templateMessage, setTemplateMessage] = useState("");
  const [importRows, setImportRows] = useState<BatchExperimentReview[]>([]);
  const [publishRows, setPublishRows] = useState<BatchExperimentReview[]>([]);
  const [importError, setImportError] = useState("");
  const [publishError, setPublishError] = useState("");
  const [importOutcomes, setImportOutcomes] = useState<Outcome[]>([]);
  const [publishOutcomes, setPublishOutcomes] = useState<Outcome[]>([]);
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();

  const drafts = experiments.filter((experiment) => experiment.status === "draft");
  const selection = drafts.filter((experiment) => checked.has(experiment.id))
    .map(({ id, updated_at }) => ({ id, revision: updated_at }));
  const eligibleImport = importRows.filter((row) => !row.issues.length);
  const eligiblePublish = publishRows.flatMap(({ key, revision, issues }) =>
    revision && !issues.length ? [{ id: key, revision }] : []);

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(template);
      setTemplateMessage(copy.copied);
    } catch {
      setTemplateMessage(copy.copyFailed);
    }
  }

  function inspectImport() {
    setImportOutcomes([]);
    setImportError("");
    startTransition(async () => {
      try {
        const response = await inspectExperimentImport(importText);
        setImportRows(response.rows);
        setImportError(response.error ?? "");
      } catch {
        setImportError(id.admin.saveFailed);
      }
    });
  }

  function saveImport() {
    setImportError("");
    startTransition(async () => {
      try {
        const outcomes = await importExperimentDrafts(importText, eligibleImport.map((row) => row.key));
        setImportOutcomes(outcomes);
        const succeeded = new Set(outcomes.filter(({ result }) => result.ok).map(({ key }) => key));
        setImportRows(importRows.filter(({ key }) => !succeeded.has(key)));
        if (succeeded.size) router.refresh();
      } catch {
        setImportError(id.admin.saveFailed);
      }
    });
  }

  function inspectPublish() {
    setPublishOutcomes([]);
    setPublishError("");
    startTransition(async () => {
      try {
        const response = await inspectExperimentPublication(selection);
        setPublishRows(response.rows);
        setPublishError(response.error ?? "");
      } catch {
        setPublishError(id.admin.saveFailed);
      }
    });
  }

  function publishSelection() {
    setPublishError("");
    startTransition(async () => {
      try {
        const outcomes = await publishExperimentDrafts(eligiblePublish);
        setPublishOutcomes(outcomes);
        const succeeded = new Set(outcomes.filter(({ result }) => result.ok).map(({ key }) => key));
        setPublishRows(publishRows.filter(({ key }) => !succeeded.has(key)));
        setChecked(new Set([...checked].filter((key) => !succeeded.has(key))));
        if (succeeded.size) router.refresh();
      } catch {
        setPublishError(id.admin.saveFailed);
      }
    });
  }

  return (
    <div className="mt-6 space-y-6">
      <details className="rounded-xl border border-web-gray px-4">
        <summary className="min-h-touch cursor-pointer py-3 font-bold">{copy.importTitle}</summary>
        <div className="space-y-4 pb-4">
          <p className="max-w-prose">{copy.instructions} {copy.validValues}</p>
          <button className={button} type="button" onClick={() => void copyTemplate()}>{copy.copyTemplate}</button>
          <p className="text-sm" aria-live="polite">{templateMessage}</p>
          <details open={templateMessage === copy.copyFailed || undefined}>
            <summary className="min-h-touch cursor-pointer py-3 font-semibold">{copy.showTemplate}</summary>
            <pre className="whitespace-pre-wrap break-words rounded-xl bg-lab-mist p-4 text-sm">{template}</pre>
          </details>
          <label className="grid gap-2 font-semibold">
            {copy.paste}
            <textarea
              className="w-full rounded-xl border border-web-gray bg-white p-3 font-mono text-base font-normal"
              rows={12} maxLength={200_000} value={importText} disabled={pending}
              onChange={(event) => {
                setImportText(event.target.value);
                setImportRows([]);
                setImportOutcomes([]);
                setImportError("");
              }}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className={button} type="button" onClick={inspectImport} disabled={pending || !importText.trim()}>{copy.reviewImport}</button>
            {eligibleImport.length ? (
              <button className={primary} type="button" onClick={saveImport} disabled={pending}>{copy.saveDrafts} ({eligibleImport.length})</button>
            ) : null}
          </div>
          {importError ? <p role="alert" className="text-sm">{importError}</p> : null}
          <ReviewRows rows={importRows} />
          <BatchResults outcomes={importOutcomes} success={copy.saved} />
        </div>
      </details>

      {pending ? <p role="status">{copy.running}</p> : null}
      {experiments.length ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{copy.selected} {selection.length}</span>
            <button className={button} type="button" onClick={inspectPublish} disabled={pending || !selection.length || selection.length > 20}>{copy.reviewPublish}</button>
            {drafts.length > 1 && !selection.length ? (
              <button className={button} type="button" disabled={pending} onClick={() => {
                setChecked(new Set(drafts.slice(0, 20).map((experiment) => experiment.id)));
                setPublishRows([]);
                setPublishError("");
              }}>{copy.selectFirstDrafts}</button>
            ) : null}
            {selection.length ? <button className={button} type="button" disabled={pending} onClick={() => {
              setChecked(new Set());
              setPublishRows([]);
              setPublishError("");
            }}>{copy.clearSelection}</button> : null}
            {eligiblePublish.length ? (
              <button className={primary} type="button" onClick={publishSelection} disabled={pending}>{copy.publishTitle} ({eligiblePublish.length})</button>
            ) : null}
          </div>
          {selection.length > 20 ? <p role="status" className="text-sm">{copy.maxSelection}</p> : null}
          {publishError ? <p role="alert" className="text-sm">{publishError}</p> : null}
          <ReviewRows rows={publishRows} />
          <BatchResults outcomes={publishOutcomes} success={copy.published} />
          <ul className="divide-y divide-web-gray rounded-xl border border-web-gray">
            {experiments.map((experiment) => (
              <li key={experiment.id} className="flex items-center gap-2 p-2">
                {experiment.status === "draft" ? (
                  <label className="grid min-h-touch min-w-touch cursor-pointer place-items-center">
                    <span className="sr-only">{copy.selectDraft} {experiment.title}</span>
                    <input type="checkbox" className="size-5 accent-deep-charcoal" checked={checked.has(experiment.id)} disabled={pending}
                      onChange={(event) => {
                        const next = new Set(checked);
                        if (event.target.checked) next.add(experiment.id);
                        else next.delete(experiment.id);
                        setChecked(next);
                        setPublishRows([]);
                        setPublishError("");
                      }}
                    />
                  </label>
                ) : null}
                <Link className="flex min-h-touch min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2 hover:bg-lab-mist"
                  href={`/admin/eksperimen/${experiment.id}`}>
                  <span className="max-w-full break-words font-bold">{experiment.title}</span>
                  <span className="text-sm">{id.field[experiment.field_slug as keyof typeof id.field] ?? experiment.field_slug}</span>
                  <span className="text-sm">{experiment.status === "published" ? id.admin.statusPublished : id.admin.statusDraft}</span>
                  <span className="ml-auto max-w-full break-all text-sm">{experiment.slug}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : <p>{id.admin.expListEmpty}</p>}
    </div>
  );
}
