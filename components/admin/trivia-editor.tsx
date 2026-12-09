"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { deleteTrivia, saveTrivia, type TriviaRecord, type TriviaSaveResult } from "@/app/admin/trivia/actions";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { createExperimentSaveQueue } from "@/lib/experiment-save-queue";
import { maxTriviaReward, triviaLevels, triviaLimits, triviaSubjects, type TriviaInput } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

type Option = TriviaInput["options"][number] & { key: string };
type EditorValues = Pick<TriviaInput, "experiment_id" | "prompt" | "explanation" | "level"> & {
  field_slug: TriviaRecord["field_slug"];
  xp_reward: number;
  points_reward: number;
  options: Option[];
};
type Status = TriviaInput["status"];

const copy = id.admin.trivia;
const common = id.admin;
const field = "min-h-touch w-full min-w-0 rounded-lg border border-web-gray bg-white px-3 py-2";
const button = "inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-deep-charcoal px-3 font-bold disabled:opacity-50";
const iconButton = `${button} text-lg`;
const AUTOSAVE_DELAY = 900;

function bankPath(experimentId: string | null) {
  return experimentId ? `/admin/trivia?experiment=${experimentId}` : "/admin/trivia";
}

function questionPath(experimentId: string | null, questionId: string) {
  return `${bankPath(experimentId)}${experimentId ? "&" : "?"}question=${questionId}`;
}

function initialValues(initial: TriviaRecord | null, experimentId: string | null): EditorValues {
  return {
    experiment_id: initial ? initial.experiment_id : experimentId,
    field_slug: initial?.field_slug ?? null,
    prompt: initial?.prompt ?? "",
    explanation: initial?.explanation ?? "",
    level: initial?.level ?? 1,
    xp_reward: initial?.xp_reward ?? 0,
    points_reward: initial?.points_reward ?? 0,
    options: (initial?.options ?? [
      { label: "", is_correct: false },
      { label: "", is_correct: false },
    ]).map((option, index) => ({ ...option, key: `initial-${index}` })),
  };
}

function FieldIssue({ text, inputId }: { text: string | undefined; inputId: string }) {
  if (!text) return null;
  return <p id={`${inputId}-error`} className="mt-1 text-sm font-semibold text-deep-charcoal">{text}</p>;
}

function issueAttributes(inputId: string, error: string | undefined) {
  return {
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? `${inputId}-error` : undefined,
  };
}

export function TriviaEditor({
  initial,
  experimentId,
  experiments,
}: {
  initial: TriviaRecord | null;
  experimentId: string | null;
  experiments: { id: string; title: string }[];
}) {
  const router = useRouter();
  const inputPrefix = useId();
  const [values, setValues] = useState(() => initialValues(initial, experimentId));
  const [record, setRecord] = useState({
    id: initial?.id ?? null,
    revision: initial?.updated_at ?? null,
    status: initial?.status ?? ("draft" as const),
    experimentId: initial ? initial.experiment_id : experimentId,
  });
  const [result, setResult] = useState<TriviaSaveResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<"delete" | "unpublish" | null>(null);
  const latest = useRef(values);
  const persisted = useRef(values);
  const currentRecord = useRef(record);
  const operation = useRef(false);
  const leaving = useRef(false);
  const queue = useRef<ReturnType<typeof createExperimentSaveQueue> | null>(null);

  useEffect(() => {
    let mounted = true;
    const saves = createExperimentSaveQueue(async (status, automatic) => {
      if (!mounted || operation.current) return;
      const snapshot = latest.current;
      const existing = currentRecord.current;
      if (automatic && (snapshot === persisted.current || existing.status === "published")) return;

      operation.current = true;
      setBusy(true);
      setSaved(false);
      try {
        const response = await saveTrivia({
          ...snapshot,
          field_slug: snapshot.experiment_id ? null : snapshot.field_slug,
          id: existing.id,
          expected_updated_at: existing.revision,
          status,
          options: snapshot.options.map(({ label, is_correct }) => ({ label, is_correct })),
        });
        if (!mounted) return;
        if (!response.issues.length || latest.current === snapshot) setResult(response);
        if (response.ok && response.id && response.updated_at) {
          const next = { id: response.id, revision: response.updated_at, status, experimentId: snapshot.experiment_id };
          persisted.current = snapshot;
          currentRecord.current = next;
          setRecord(next);
          setSaved(latest.current === snapshot);

          // Update the bookmark on the first autosave without replacing unsaved inputs.
          const nextPath = questionPath(snapshot.experiment_id, response.id);
          if (`${window.location.pathname}${window.location.search}` !== nextPath) {
            window.history.replaceState(null, "", nextPath);
          }
        }
      } catch {
        if (mounted) setResult({ ok: false, id: existing.id, error: common.saveFailed, issues: [] });
      } finally {
        operation.current = false;
        if (mounted) setBusy(false);
      }
    }, AUTOSAVE_DELAY);
    queue.current = saves;

    return () => {
      mounted = false;
      saves.cancel();
      queue.current = null;
    };
  }, []);

  function scheduleDraft() {
    if (currentRecord.current.status === "draft" && latest.current !== persisted.current) queue.current?.schedule();
  }

  function update<K extends keyof EditorValues>(key: K, value: EditorValues[K]) {
    const next = { ...latest.current, [key]: value };
    latest.current = next;
    setValues(next);
    setSaved(false);
    setResult((previous) => previous?.issues.length ? null : previous);
  }

  function changeOptions(options: Option[], autosave = false) {
    update("options", options);
    if (autosave) scheduleDraft();
  }

  function moveOption(from: number, to: number) {
    const options = [...latest.current.options];
    if (from < 0 || to < 0 || from === to || to >= options.length) return;
    const [option] = options.splice(from, 1);
    options.splice(to, 0, option);
    changeOptions(options, true);
  }

  function manualSave(status: Status) {
    setConfirmation(null);
    void queue.current?.manual(status);
  }

  async function saveAndReturn() {
    const saves = queue.current;
    if (!saves || leaving.current) return;
    leaving.current = true;
    try {
      await saves.flushDraft();
      if (latest.current === persisted.current) router.push(bankPath(currentRecord.current.experimentId));
    } finally {
      leaving.current = false;
    }
  }

  async function removeQuestion() {
    const existing = currentRecord.current;
    if (!existing.id || !existing.revision || operation.current) return;
    queue.current?.cancel();
    operation.current = true;
    setBusy(true);
    setSaved(false);
    setConfirmation(null);
    try {
      const response = await deleteTrivia(existing.id, existing.revision);
      if (response.ok) {
        router.replace(bankPath(persisted.current.experiment_id));
        return;
      }
      setResult(response);
    } catch {
      setResult({ ok: false, id: existing.id, error: common.saveFailed, issues: [] });
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  const fieldError = (path: string) => result?.issues.find((issue) => issue.path === path)?.message;
  const promptId = `${inputPrefix}-prompt`;
  const explanationId = `${inputPrefix}-explanation`;
  const scopeId = `${inputPrefix}-scope`;
  const subjectId = `${inputPrefix}-subject`;
  const optionsId = `${inputPrefix}-options`;
  const optionGroupError = fieldError("options");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
      <header className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
        <h1 className="font-display text-3xl font-extrabold text-deep-charcoal">{record.id ? copy.edit : copy.add}</h1>
        <AdminBackLink
          href={bankPath(record.experimentId)}
          onNavigate={(event) => {
            if (currentRecord.current.status !== "draft" || latest.current === persisted.current) return;
            event.preventDefault();
            void saveAndReturn();
          }}
        >
          {copy.backToBank}
        </AdminBackLink>
      </header>
      <div className="min-w-0 space-y-5">
        <div className="space-y-4 rounded-xl border border-web-gray p-4" onBlur={scheduleDraft}>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
            <label className="grid min-w-0 gap-1 font-semibold">
              {copy.scope}
              <select
                {...issueAttributes(scopeId, fieldError("experiment_id"))}
                id={scopeId}
                className={field}
                value={values.experiment_id ?? ""}
                onChange={(event) => update("experiment_id", event.target.value || null)}
              >
                <option value="">{copy.generalBank}</option>
                {experiments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </select>
              <FieldIssue text={fieldError("experiment_id")} inputId={scopeId} />
            </label>
            <label className="grid gap-1 font-semibold">
              {copy.level}
              <select
                className={field}
                value={values.level}
                onChange={(event) => {
                  const level = triviaLevels.find((number) => String(number) === event.target.value);
                  if (level) update("level", level);
                }}
              >
                {triviaLevels.map((level) => <option key={level} value={level}>{id.triviaPlay.difficulties[level]}</option>)}
              </select>
            </label>
          </div>

          {values.experiment_id === null && (
            <label className="grid gap-1 font-semibold">
              {copy.subject}
              <select
                {...issueAttributes(subjectId, fieldError("field_slug"))}
                id={subjectId}
                className={field}
                value={values.field_slug ?? ""}
                onChange={(event) => {
                  const subject = triviaSubjects.safeParse(event.target.value);
                  update("field_slug", subject.success ? subject.data : null);
                }}
              >
                <option value="">{copy.mixedOnly}</option>
                {triviaSubjects.options.map((subject) => (
                  <option key={subject} value={subject}>{id.field[subject]}</option>
                ))}
              </select>
              <FieldIssue text={fieldError("field_slug")} inputId={subjectId} />
            </label>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {(["xp_reward", "points_reward"] as const).map((reward) => {
              const inputId = `${inputPrefix}-${reward}`;
              return (
                <label key={reward} className="grid gap-1 font-semibold">
                  {reward === "xp_reward" ? copy.xpReward : copy.pointsReward}
                  <input
                    {...issueAttributes(inputId, fieldError(reward))}
                    id={inputId} className={field} type="number" min={0} max={maxTriviaReward}
                    step={1} value={values[reward]}
                    onChange={(event) => update(reward, Number(event.target.value))}
                  />
                  <FieldIssue text={fieldError(reward)} inputId={inputId} />
                </label>
              );
            })}
          </div>

          <div className="grid gap-1">
            <label className="font-semibold" htmlFor={promptId}>{copy.prompt}</label>
            <textarea
              {...issueAttributes(promptId, fieldError("prompt"))}
              id={promptId}
              className={field}
              maxLength={triviaLimits.prompt}
              rows={2}
              value={values.prompt}
              onChange={(event) => update("prompt", event.target.value)}
            />
            <FieldIssue text={fieldError("prompt")} inputId={promptId} />
          </div>

          <fieldset className="min-w-0 space-y-3" aria-describedby={optionGroupError ? `${optionsId}-error` : undefined}>
            <legend className="font-semibold">{copy.options}</legend>
            <p className="text-sm">{copy.optionsHint}</p>
            <FieldIssue text={optionGroupError} inputId={optionsId} />

            <ol className="space-y-3">
              {values.options.map((option, index) => {
                const optionId = `${inputPrefix}-${option.key}`;
                const label = `${copy.option} ${index + 1}`;
                const error = fieldError(`options.${index}.label`) ?? fieldError(`options.${index}.is_correct`);
                return (
                  <li
                    key={option.key}
                    className="min-w-0 space-y-2 rounded-lg border border-web-gray p-3"
                    onDragOver={(event) => {
                      if (dragged) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      if (!dragged) return;
                      event.preventDefault();
                      moveOption(latest.current.options.findIndex((item) => item.key === dragged), index);
                      setDragged(null);
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor={optionId} className="font-semibold">{label}</label>
                      <div className="flex flex-wrap gap-2">
                        <span
                          draggable
                          onDragStart={(event) => {
                            setDragged(option.key);
                            event.dataTransfer.setData("text/plain", option.key);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDragged(null)}
                          title={common.dragHandle}
                          className="inline-flex min-h-touch min-w-touch cursor-grab items-center justify-center border border-web-gray"
                          aria-hidden="true"
                        >⋮⋮</span>
                        <button type="button" className={iconButton} title={copy.moveUp}
                          aria-label={`${copy.moveUp} ${label.toLowerCase()}`} disabled={index === 0}
                          onClick={() => moveOption(index, index - 1)}>↑</button>
                        <button type="button" className={iconButton} title={copy.moveDown}
                          aria-label={`${copy.moveDown} ${label.toLowerCase()}`} disabled={index + 1 === values.options.length}
                          onClick={() => moveOption(index, index + 1)}>↓</button>
                        <button type="button" className={iconButton} title={copy.removeOption}
                          aria-label={`${copy.removeOption} ${index + 1}`}
                          onClick={() => changeOptions(latest.current.options.filter((item) => item.key !== option.key), true)}>×</button>
                      </div>
                    </div>
                    <input
                      {...issueAttributes(optionId, error)}
                      id={optionId}
                      className={field}
                      maxLength={triviaLimits.label}
                      value={option.label}
                      onChange={(event) => {
                        const label = event.target.value;
                        changeOptions(latest.current.options.map((item) => item.key === option.key ? { ...item, label } : item));
                      }}
                    />
                    <label className="flex min-h-touch w-fit cursor-pointer items-center gap-2">
                      <input
                        type="radio"
                        name={`${inputPrefix}-correct`}
                        aria-label={`${copy.correctOption} ${index + 1}`}
                        checked={option.is_correct}
                        onChange={() => changeOptions(latest.current.options.map((item) => ({
                          ...item, is_correct: item.key === option.key,
                        })), true)}
                      />
                      {copy.correctOption}
                    </label>
                    <FieldIssue text={error} inputId={optionId} />
                  </li>
                );
              })}
            </ol>

            <button
              type="button"
              className={button}
              disabled={values.options.length >= triviaLimits.options}
              onClick={() => changeOptions([...latest.current.options, {
                key: crypto.randomUUID(), label: "", is_correct: false,
              }], true)}
            >
              {copy.addOption}
            </button>
            {values.options.length >= triviaLimits.options ? <p className="text-sm">{copy.optionLimit}</p> : null}
          </fieldset>

          <div className="grid gap-1">
            <label className="font-semibold" htmlFor={explanationId}>{copy.explanation}</label>
            <textarea
              {...issueAttributes(explanationId, fieldError("explanation"))}
              id={explanationId}
              className={field}
              maxLength={triviaLimits.explanation}
              rows={3}
              value={values.explanation}
              onChange={(event) => update("explanation", event.target.value)}
            />
            <FieldIssue text={fieldError("explanation")} inputId={explanationId} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} className="min-h-touch rounded-xl border-2 border-deep-charcoal px-3 font-bold"
            onClick={async () => {
              await queue.current?.flushDraft();
              if (!currentRecord.current.id || latest.current !== persisted.current) {
                window.alert(id.translation.saveFirst);
                return;
              }
              router.push(`/admin/terjemahan/trivia/${currentRecord.current.id}`);
            }}>{id.translation.open}</button>
          {record.status === "draft" ? (
            <button type="button" className={button} disabled={busy} onClick={() => manualSave("draft")}>
              {common.saveDraft}
            </button>
          ) : null}
          <button type="button" className={`${button} bg-lab-mist`} disabled={busy}
            onClick={() => manualSave("published")}>
            {record.status === "draft" ? common.publish : copy.saveChanges}
          </button>
          {record.status === "published" ? (
            <button type="button" className={button} disabled={busy}
              onClick={() => setConfirmation("unpublish")}>{copy.unpublish}</button>
          ) : null}
          {record.id ? (
            <button type="button" className={button} disabled={busy}
              onClick={() => setConfirmation("delete")}>{copy.delete}</button>
          ) : null}
          <p className="text-sm" role="status">
            {record.status === "draft" ? common.statusDraft : common.statusPublished}
            {busy ? ` · ${common.saving}` : saved ? ` · ${common.saved}` : ""}
          </p>
        </div>

        {confirmation ? (
          <div className="space-y-2 rounded-lg border border-web-gray p-3">
            <p>{confirmation === "delete" ? copy.confirmDelete : copy.confirmUnpublish}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={busy}
                onClick={() => confirmation === "delete" ? void removeQuestion() : manualSave("draft")}>
                {confirmation === "delete" ? copy.delete : copy.unpublish}
              </button>
              <button type="button" className={button} onClick={() => setConfirmation(null)}>{copy.cancel}</button>
            </div>
          </div>
        ) : null}
        {result?.error ? <p role="alert" className="rounded-lg border border-deep-charcoal px-3 py-2">{result.error}</p> : null}
      </div>

      <section className="min-w-0 self-start rounded-xl border border-web-gray bg-lab-mist p-4">
        <h2 className="mb-3 font-bold">{copy.preview}</h2>
        <p className="break-words font-semibold">{values.prompt.trim() || copy.untitled}</p>
        <ul className="mt-3 space-y-2">
          {values.options.filter((option) => option.label.trim()).map((option) => (
            <li key={option.key} className="break-words rounded-lg border border-web-gray bg-white px-3 py-2">
              {option.label}
              {option.is_correct ? <span className="mt-1 block text-sm font-bold">{copy.correctOption}</span> : null}
            </li>
          ))}
        </ul>
        {values.explanation.trim() ? (
          <div className="mt-4 space-y-1">
            <p className="font-semibold">{copy.explanation}</p>
            <p className="whitespace-pre-wrap break-words">{values.explanation}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
