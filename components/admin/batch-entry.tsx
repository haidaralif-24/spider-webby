"use client";

import { useId, useState } from "react";
import { batchLimits, batchTemplate, parseBatch, type BatchRows, type BatchSection } from "@/lib/admin-batch";
import id from "@/messages/id.json";

const copy = id.adminBatch;
const labels = {
  materials: id.admin.sectionMaterials,
  steps: id.admin.sectionSteps,
  concepts: id.admin.sectionConcepts,
  hazards: id.experiment.safetyHeading,
};
const button = "min-h-touch rounded border border-current px-3 text-sm font-semibold disabled:opacity-50";
const batchSections = ["materials", "steps", "concepts", "hazards"] as const;

export function BatchEntry({
  section,
  existing,
  onApply,
}: {
  section?: BatchSection;
  existing: Record<BatchSection, number>;
  onApply: (rows: BatchRows, replace: boolean) => void;
}) {
  const inputId = useId();
  const [source, setSource] = useState("");
  const [result, setResult] = useState<ReturnType<typeof parseBatch> | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [replace, setReplace] = useState(false);
  const template = batchTemplate(section);
  const affected = batchSections.filter((key) => result?.rows[key].length);
  const overLimit = affected.filter((key) =>
    (result?.rows[key].length ?? 0) + (replace ? 0 : existing[key]) > batchLimits[key]);

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(template);
      setCopyStatus(copy.copied);
    } catch {
      setCopyStatus(copy.copyFallback);
    }
  }

  return (
    <details className="min-w-0 rounded-lg border border-web-gray px-3">
      <summary className="min-h-touch cursor-pointer py-3 font-semibold">
        {section ? copy.paste : copy.heading}
      </summary>
      <div className="flex flex-col gap-3 pb-3">
        <p className="text-sm">{copy.hint}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void copyTemplate()} className={button}>{copy.copy}</button>
          <span role="status" className="text-sm">{copyStatus}</span>
        </div>
        <details open={copyStatus === copy.copyFallback || undefined}>
          <summary className="min-h-touch cursor-pointer py-3 text-sm">{copy.template}</summary>
          <textarea aria-label={copy.template} readOnly value={template} rows={5} onFocus={(event) => event.target.select()} className="w-full rounded border border-web-gray p-2 font-mono text-sm" />
        </details>
        <label htmlFor={inputId} className="text-sm font-semibold">{copy.input}</label>
        <textarea id={inputId} value={source} onChange={(event) => { setSource(event.target.value); setResult(null); }} rows={6} className="w-full rounded border border-web-gray p-2" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={!source.trim()} onClick={() => { setResult(parseBatch(source, section)); setReplace(false); }}>{copy.review}</button>
          <button type="button" className={button} disabled={!source} onClick={() => { setSource(""); setResult(null); }}>{copy.clear}</button>
        </div>
        {result ? (
          <div className="space-y-3">
            {result.issues.length > 0 ? (
              <ul role="alert" className="list-disc space-y-1 pl-5 text-sm">
                {result.issues.map((issue, index) => (
                  <li key={index}>
                    {copy.line} {issue.line} {issue.field ? `· ${issue.field} · ` : "· "}
                    {issue.code === "count" ? copy.tooManyRows : copy[issue.code]}
                    {issue.limit ? ` (${issue.limit})` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <label className="flex min-h-touch flex-wrap items-center gap-2 text-sm font-semibold">
                  {copy.mode}
                  <select className="min-h-touch rounded border border-web-gray px-2" value={replace ? "replace" : "append"} onChange={(event) => setReplace(event.target.value === "replace")}>
                    <option value="append">{copy.append}</option>
                    <option value="replace">{copy.replace}</option>
                  </select>
                </label>
                <ul className="space-y-1 text-sm" aria-live="polite">
                  {affected.map((key) => (
                    <li key={key}>
                      {labels[key]} · {copy.count} {result.rows[key].length}
                      {replace ? ` · ${copy.replacing} ${existing[key]}` : ""}
                      {overLimit.includes(key) ? ` · ${copy.limit}` : ""}
                    </li>
                  ))}
                </ul>
                <button type="button" className={button} disabled={!affected.length || !!overLimit.length} onClick={() => { onApply(result.rows, replace); setResult(null); setSource(""); }}>{copy.apply}</button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </details>
  );
}
