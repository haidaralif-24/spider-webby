"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { saveExperiment, type SaveResult } from "@/app/admin/eksperimen/actions";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { BatchMediaAssignment } from "@/components/admin/batch-media-assignment";
import { BatchEntry } from "@/components/admin/batch-entry";
import { batchLimits, type BatchRows, type BatchSection } from "@/lib/admin-batch";
import { MediaPicker, type MediaItem } from "@/components/admin/media-picker";
import { ExperimentBody } from "@/components/experiment-body";
import { createExperimentSaveQueue } from "@/lib/experiment-save-queue";
import id from "@/messages/id.json";

/** Structured authoring for the experiment page. The live preview uses the
 * same body component as public pages. Drafts autosave on blur, while changes
 * to a published page require an explicit save. */
type FieldSlug = "fisika" | "kimia" | "biologi";
type Difficulty = "mudah" | "sedang" | "sulit";

type StepValue = {
  key: string;
  title: string;
  flow_label: string;
  body: string;
  media_id: string | null;
};
type MaterialValue = { key: string; label: string };
type ConceptValue = { key: string; title: string; body: string; media_id: string | null };
type HazardValue = { key: string; hazard: string; prevention: string; response: string };

export type ExperimentFormValues = {
  status: "draft" | "published";
  updated_at: string | null;
  hazards: HazardValue[];
  slug: string;
  field_slug: FieldSlug;
  title: string;
  /**
   * The byline. The admin account is shared, so the signed-in email identifies
   * nobody in particular — this is who actually typed it. Admin-only; it is
   * never rendered on the site.
   */
  author_name: string;
  hook: string;
  difficulty: Difficulty;
  est_minutes: number;
  hero_media_id: string | null;
  materials: MaterialValue[];
  steps: StepValue[];
  concepts: ConceptValue[];
};

const FIELD_OPTIONS = [
  { value: "fisika", label: id.field.fisika },
  { value: "kimia", label: id.field.kimia },
  { value: "biologi", label: id.field.biologi },
] as const;

const DIFFICULTY_OPTIONS = [
  { value: "mudah", label: id.experiment.difficultyLevels.mudah },
  { value: "sedang", label: id.experiment.difficultyLevels.sedang },
  { value: "sulit", label: id.experiment.difficultyLevels.sulit },
] as const;

const MAX_TITLE = 120;
const MAX_HOOK = 200;
const MAX_AUTHOR = 80;
const AUTOSAVE_MS = 900;

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const emptyStep = (): StepValue => ({
  key: newKey(),
  title: "",
  flow_label: "",
  body: "",
  media_id: null,
});

const emptyHazard = (): HazardValue => ({ key: newKey(), hazard: "", prevention: "", response: "" });
const emptyMaterial = (): MaterialValue => ({ key: newKey(), label: "" });
const emptyConcept = (): ConceptValue => ({
  key: newKey(),
  title: "",
  body: "",
  media_id: null,
});

/** Move an item, returning a new array. Used by both drag and the buttons. */
function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const inputClass =
  "min-h-touch w-full rounded-xl border-[3px] border-deep-charcoal bg-cloud-white px-3 py-2 text-base text-deep-charcoal outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-deep-charcoal";

const smallButtonClass =
  "inline-flex min-h-touch min-w-touch items-center justify-center rounded-lg border border-deep-charcoal bg-cloud-white text-sm font-bold text-deep-charcoal disabled:opacity-40";

function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 fill-deep-charcoal/60">
      <circle cx="5" cy="4" r="1.4" />
      <circle cx="11" cy="4" r="1.4" />
      <circle cx="5" cy="8" r="1.4" />
      <circle cx="11" cy="8" r="1.4" />
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="11" cy="12" r="1.4" />
    </svg>
  );
}

function RowMedia({ label, children }: { label: string; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="min-h-touch cursor-pointer py-3 text-sm font-semibold">{label}</summary>
      {opened ? children : null}
    </details>
  );
}

type RowFrameProps = {
  index: number;
  count: number;
  heading: string;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onDragStart: () => void;
  onDrop: () => void;
  children: ReactNode;
  selected: boolean;
  onSelect: (checked: boolean) => void;
};

function RowFrame({
  index,
  count,
  heading,
  onMove,
  onRemove,
  onDragStart,
  onDrop,
  children,
  selected,
  onSelect,
}: RowFrameProps) {
  return (
    <li
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
      className="min-w-0 rounded-lg border border-web-gray bg-cloud-white p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-touch min-w-touch items-center justify-center">
          <input type="checkbox" className="size-5" checked={selected} aria-label={`${id.adminBatch.selectRow} ${heading} ${index + 1}`} onChange={(event) => onSelect(event.target.checked)} />
        </label>
        <span
          draggable
          onDragStart={onDragStart}
          title={id.admin.dragHandle}
          className="cursor-grab select-none"
        >
          <GripIcon />
        </span>
        <span className="text-sm font-bold text-deep-charcoal">
          {heading} {index + 1}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onMove(index, index - 1)}
            disabled={index === 0}
            aria-label={id.admin.moveUp}
            className={smallButtonClass}
          >
            ↑
          </button>
          <button
            type="button"
            onClick={() => onMove(index, index + 1)}
            disabled={index === count - 1}
            aria-label={id.admin.moveDown}
            className={smallButtonClass}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={id.admin.remove}
            className={smallButtonClass}
          >
            ✕
          </button>
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </li>
  );
}

export function ExperimentForm({
  experimentId,
  initial,
  mediaItems: libraryItems,
  accountEmail,
}: {
  /** Null when creating. The first save fills it in and rewrites the address bar. */
  experimentId: string | null;
  initial: ExperimentFormValues;
  mediaItems: readonly MediaItem[];
  accountEmail: string | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState<ExperimentFormValues>(initial);
  const [status, setStatus] = useState(initial.status);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [preview, setPreview] = useState<"phone" | "desktop">("phone");
  const [dragFrom, setDragFrom] = useState<{ list: string; index: number } | null>(null);

  const [uploadedMedia, setUploadedMedia] = useState<readonly MediaItem[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [rowCounts, setRowCounts] = useState<Record<BatchSection, number>>({
    hazards: 3, materials: 3, steps: 3, concepts: 3,
  });
  const [removedRows, setRemovedRows] = useState<Partial<Record<BatchSection, {
    before: ExperimentFormValues;
    after: ExperimentFormValues[BatchSection];
  }>>>({});

  const valuesRef = useRef(initial);
  const savedValues = useRef(initial);
  const idRef = useRef(experimentId);
  const statusRef = useRef(initial.status);
  const revisionRef = useRef(initial.updated_at);
  const mounted = useRef(true);
  const leaving = useRef(false);
  const queue = useRef<ReturnType<typeof createExperimentSaveQueue> | null>(null);

  useEffect(() => {
    mounted.current = true;
    const saves = createExperimentSaveQueue(async (nextStatus, automatic) => {
      if (!mounted.current) return;
      const current = valuesRef.current;
      if (automatic && (statusRef.current === "published" || current === savedValues.current)) return;

      setBusy(true);
      setSaved(false);
      try {
        const response = await saveExperiment({
          ...current,
          id: idRef.current,
          expected_updated_at: revisionRef.current,
          status: nextStatus,
        });
        if (!mounted.current) return;
        setResult(response);
        if (response.ok && response.id) {
          if (!idRef.current) {
            idRef.current = response.id;
            window.history.replaceState(null, "", `/admin/eksperimen/${response.id}`);
          }
          revisionRef.current = response.updated_at ?? null;
          statusRef.current = nextStatus;
          setStatus(nextStatus);
          savedValues.current = current;
          setSaved(valuesRef.current === current);
        }
      } catch {
        if (mounted.current) setResult({ ok: false, id: idRef.current, error: id.admin.saveFailed, issues: [] });
      } finally {
        if (mounted.current) setBusy(false);
      }
    }, AUTOSAVE_MS);
    queue.current = saves;
    return () => {
      mounted.current = false;
      saves.cancel();
    };
  }, []);

  const scheduleAutosave = useCallback(() => {
    if (statusRef.current === "draft" && valuesRef.current !== savedValues.current) queue.current?.schedule();
  }, []);

  const listHref = "/admin/eksperimen";

  async function saveAndReturn() {
    const saves = queue.current;
    if (!saves || leaving.current) return;
    leaving.current = true;
    try {
      await saves.flushDraft();
      if (mounted.current && (valuesRef.current === savedValues.current ||
        window.confirm(id.admin.discardUnsaved))) {
        router.push(listHref);
      }
    } finally {
      leaving.current = false;
    }
  }

  const updateValues = useCallback((
    patch: Partial<ExperimentFormValues>,
    saveAfterChange = false,
  ) => {
    const next = { ...valuesRef.current, ...patch };
    valuesRef.current = next;
    setValues(next);
    setSaved(false);
    if (saveAfterChange) scheduleAutosave();
  }, [scheduleAutosave]);

  function set<K extends keyof ExperimentFormValues>(key: K, value: ExperimentFormValues[K], saveAfterChange = false) {
    updateValues({ [key]: value }, saveAfterChange);
  }

  // Uploads can finish after the author edits another field or reorders a row.
  function setRowMedia(list: "steps" | "concepts", key: string, media_id: string | null) {
    const current = valuesRef.current;
    if (list === "steps") {
      set("steps", current.steps.map((item) => item.key === key ? { ...item, media_id } : item), true);
    } else {
      set("concepts", current.concepts.map((item) => item.key === key ? { ...item, media_id } : item), true);
    }
  }

  const existingCounts = {
    materials: values.materials.length,
    steps: values.steps.filter((step) => step.title || step.body || step.flow_label || step.media_id).length,
    concepts: values.concepts.length,
    hazards: values.hazards.length,
  };
  // The new editor starts with one empty step. A paste fills that slot.
  if (values.steps.length !== 1) existingCounts.steps = values.steps.length;

  function applyBatch(rows: BatchRows, replace: boolean) {
    const current = valuesRef.current;
    const priorSteps = current.steps.length === 1 && !existingCounts.steps ? [] : current.steps;
    updateValues({
      materials: rows.materials.length ? [...(replace ? [] : current.materials), ...rows.materials.map((row) => ({ ...row, key: newKey() }))] : current.materials,
      steps: rows.steps.length ? [...(replace ? [] : priorSteps), ...rows.steps.map((row) => ({ ...row, key: newKey(), media_id: null }))] : current.steps,
      concepts: rows.concepts.length ? [...(replace ? [] : current.concepts), ...rows.concepts.map((row) => ({ ...row, key: newKey(), media_id: null }))] : current.concepts,
      hazards: rows.hazards.length ? [...(replace ? [] : current.hazards), ...rows.hazards.map((row) => ({ ...row, key: newKey() }))] : current.hazards,
    }, true);
  }

  function rowSelection(key: string) {
    return {
      selected: selected.has(key),
      onSelect(checked: boolean) {
        setSelected((previous) => {
          const next = new Set(previous);
          if (checked) next.add(key);
          else next.delete(key);
          return next;
        });
      },
    };
  }

  function sectionTools(section: BatchSection) {
    const rows = values[section];
    const selectedCount = rows.filter((row) => selected.has(row.key)).length;
    const remaining = Math.max(0, batchLimits[section] - rows.length);
    const addCount = Math.min(rowCounts[section], remaining);
    const createRows = <T,>(factory: () => T) => Array.from({ length: addCount }, factory);
    const removed = removedRows[section];

    return (
      <>
        <BatchEntry section={section} existing={existingCounts} onApply={applyBatch} />
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {id.adminBatch.emptyRows}
            <input type="number" min={1} max={Math.max(1, remaining)} value={addCount || 1}
              onChange={(event) => setRowCounts({ ...rowCounts, [section]: Math.max(1, Math.floor(Number(event.target.value))) })}
              className="min-h-touch w-24 rounded border border-web-gray px-2" />
          </label>
          <button type="button" className={smallButtonClass + " px-3"} disabled={!remaining} onClick={() => {
            const current = valuesRef.current;
            switch (section) {
              case "materials": set(section, [...current.materials, ...createRows(emptyMaterial)]); break;
              case "steps": set(section, [...current.steps, ...createRows(emptyStep)]); break;
              case "concepts": set(section, [...current.concepts, ...createRows(emptyConcept)]); break;
              case "hazards": set(section, [...current.hazards, ...createRows(emptyHazard)]); break;
            }
          }}>{id.adminBatch.addRows}</button>
          {selectedCount ? (
            <button type="button" className={smallButtonClass + " px-3"} onClick={() => {
              const before = valuesRef.current;
              const remainingRows = before[section].filter((row) => !selected.has(row.key));
              setRemovedRows({ ...removedRows, [section]: { before, after: remainingRows } });
              updateValues({ [section]: remainingRows }, true);
              setSelected((previous) => new Set([...previous].filter((key) => !rows.some((row) => row.key === key))));
            }}>{id.adminBatch.removeSelected} ({selectedCount})</button>
          ) : null}
          {removed?.after === rows ? (
            <button type="button" className={smallButtonClass + " px-3"} onClick={() => updateValues({ [section]: removed.before[section] }, true)}>{id.adminBatch.undo}</button>
          ) : null}
        </div>
      </>
    );
  }

  const mediaById = new Map([...libraryItems, ...uploadedMedia].map((item) => [item.id, item]));
  const mediaItems = [...mediaById.values()];
  const mediaSlots = [
    { key: "hero", label: id.admin.fieldHero, mediaId: values.hero_media_id },
    ...values.steps.map((step, index) => ({
      key: `step:${step.key}`,
      label: `${id.admin.stepTitle} ${index + 1}${step.title ? ` · ${step.title}` : ""}`,
      mediaId: step.media_id,
    })),
    ...values.concepts.map((concept, index) => ({
      key: `concept:${concept.key}`,
      label: `${id.admin.conceptTitle} ${index + 1}${concept.title ? ` · ${concept.title}` : ""}`,
      mediaId: concept.media_id,
    })),
  ];

  function applyMedia(changes: Readonly<Record<string, string | null>>, uploaded: readonly MediaItem[]) {
    const current = valuesRef.current;
    setUploadedMedia((previous) => [...previous, ...uploaded]);
    updateValues({
      hero_media_id: "hero" in changes ? changes.hero : current.hero_media_id,
      steps: current.steps.map((step) => {
        const key = `step:${step.key}`;
        return key in changes ? { ...step, media_id: changes[key] } : step;
      }),
      concepts: current.concepts.map((concept) => {
        const key = `concept:${concept.key}`;
        return key in changes ? { ...concept, media_id: changes[key] } : concept;
      }),
    }, true);
  }

  const issues = result && !result.ok ? result.issues : [];
  const errorMessages = [...new Set(issues.map((issue) => issue.message))];

  return (
    <div className="flex flex-col gap-8">
      {/* ---- Action bar ------------------------------------------------- */}
      <div className="sticky top-0 z-20 -mx-4 border-b-[3px] border-deep-charcoal bg-cloud-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <AdminBackLink
            href={listHref}
            onNavigate={(event) => {
              if (valuesRef.current === savedValues.current) return;
              event.preventDefault();
              void saveAndReturn();
            }}
          >
            {id.admin.backToExperiments}
          </AdminBackLink>
          <span className="inline-flex items-center rounded-full border-[3px] border-deep-charcoal bg-lab-mist px-3 py-1 text-sm font-bold text-deep-charcoal">
            {status === "published" ? id.admin.statusPublished : id.admin.statusDraft}
          </span>

          {/* The account, not the byline. The admin login is shared, so this
           * says which account is signed in; the "Nama Penulis" field below is
           * what says who is actually writing. */}
          <p className="text-sm text-deep-charcoal/75">
            {id.admin.account}:{" "}
            <span className="font-bold text-deep-charcoal">
              {accountEmail ?? "—"}
            </span>
          </p>

          {/* `role="status"` so the autosave confirmation is announced rather
           * than being a purely visual cue. */}
          <span
            role="status"
            className="text-sm font-bold text-deep-charcoal"
            aria-live="polite"
          >
            {busy ? id.admin.saving : saved ? id.admin.saved : ""}
          </span>

          <button type="button" disabled={busy} className="min-h-touch rounded-xl border-2 border-deep-charcoal px-3 font-bold"
            onClick={async () => {
              await queue.current?.flushDraft();
              if (!idRef.current || valuesRef.current !== savedValues.current) {
                window.alert(id.translation.saveFirst);
                return;
              }
              router.push(`/admin/terjemahan/experiment/${idRef.current}`);
            }}>{id.translation.open}</button>
          <span className="ml-auto flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void queue.current?.manual("draft")}
              className="btn-playful inline-flex min-h-touch items-center rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white px-5 py-2 text-base font-bold text-deep-charcoal disabled:opacity-70"
            >
              {id.admin.saveDraft}
            </button>
            <button
              type="button"
              onClick={() => void queue.current?.manual("published")}
              className="btn-playful inline-flex min-h-touch items-center rounded-2xl border-[3px] border-deep-charcoal bg-science-green px-5 py-2 text-base font-bold text-deep-charcoal disabled:opacity-70"
            >
              {id.admin.publish}
            </button>
          </span>
        </div>
      </div>

      {status === "published" ? <p className="text-sm text-deep-charcoal">{id.admin.publishedHint}</p> : null}

      {/* A summary of what the server rejected. The inline hints above each
       * field do the teaching; this is the backstop when something slips
       * through. */}
      {result && !result.ok ? (
        <div
          role="alert"
          className="rounded-2xl border-[3px] border-deep-charcoal bg-energy-orange p-4"
        >
          <p className="font-bold text-deep-charcoal">{result.error}</p>
          {issues.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 text-sm text-deep-charcoal">
              {errorMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <BatchEntry existing={existingCounts} onApply={applyBatch} />
      <BatchMediaAssignment items={mediaItems} slots={mediaSlots} onApply={applyMedia} />

      {/* ---- The experiment itself -------------------------------------- */}
      <section className="flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="flex items-center justify-between text-sm font-bold text-deep-charcoal">
            {id.admin.fieldTitle}
            <span className="font-normal text-deep-charcoal/60">
              {values.title.length}/{MAX_TITLE}
            </span>
          </span>
          <input
            type="text"
            value={values.title}
            maxLength={MAX_TITLE}
            onChange={(event) => set("title", event.target.value)}
            onBlur={scheduleAutosave}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="flex items-center justify-between text-sm font-bold text-deep-charcoal">
            {id.admin.fieldAuthor}
            <span className="font-normal text-deep-charcoal/60">
              {values.author_name.length}/{MAX_AUTHOR}
            </span>
          </span>
          <p className="text-sm text-deep-charcoal/70">
            {id.admin.fieldAuthorHint}
          </p>
          <input
            type="text"
            value={values.author_name}
            maxLength={MAX_AUTHOR}
            onChange={(event) => set("author_name", event.target.value)}
            onBlur={scheduleAutosave}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-bold text-deep-charcoal">
            {id.admin.fieldSlug}
          </span>
          <p className="text-sm text-deep-charcoal/70">
            {id.admin.fieldSlugHint}
          </p>
          <input
            type="text"
            value={values.slug}
            maxLength={80}
            onChange={(event) =>
              set(
                "slug",
                event.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9-]+/g, "-")
                  .replace(/-{2,}/g, "-"),
              )
            }
            onBlur={scheduleAutosave}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="flex items-center justify-between text-sm font-bold text-deep-charcoal">
            {id.admin.fieldHook}
            <span className="font-normal text-deep-charcoal/60">
              {values.hook.length}/{MAX_HOOK}
            </span>
          </span>
          <p className="text-sm text-deep-charcoal/70">
            {id.admin.fieldHookHint}
          </p>
          <textarea
            value={values.hook}
            maxLength={MAX_HOOK}
            rows={2}
            onChange={(event) => set("hook", event.target.value)}
            onBlur={scheduleAutosave}
            className={inputClass}
          />
        </label>

        <div className="grid gap-5 sm:grid-cols-3">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-bold text-deep-charcoal">
              {id.admin.fieldField}
            </span>
            <select
              value={values.field_slug}
              onChange={(event) =>
                set("field_slug", event.target.value as FieldSlug)
              }
              onBlur={scheduleAutosave}
              className={inputClass}
            >
              {FIELD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-2">
            <span className="text-sm font-bold text-deep-charcoal">
              {id.admin.fieldDifficulty}
            </span>
            <select
              value={values.difficulty}
              onChange={(event) =>
                set("difficulty", event.target.value as Difficulty)
              }
              onBlur={scheduleAutosave}
              className={inputClass}
            >
              {DIFFICULTY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-2">
            <span className="text-sm font-bold text-deep-charcoal">
              {id.admin.fieldMinutes}
            </span>
            <input
              type="number"
              min={1}
              max={240}
              value={values.est_minutes}
              onChange={(event) =>
                set("est_minutes", Number(event.target.value))
              }
              onBlur={scheduleAutosave}
              className={inputClass}
            />
          </label>
        </div>

        <MediaPicker
          label={id.admin.fieldHero}
          slot="hero"
          value={values.hero_media_id}
          items={mediaItems}
          onChange={(next) => set("hero_media_id", next, true)}
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-extrabold">{id.experiment.safetyHeading}</h2>
        <p className="text-sm">{id.admin.hazardHint}</p>
        {sectionTools("hazards")}
        <ul className="grid gap-2 lg:grid-cols-2">
          {values.hazards.map((entry, index) => (
            <RowFrame
              key={entry.key}
              {...rowSelection(entry.key)}
              index={index}
              count={values.hazards.length}
              heading={id.admin.hazardEntry}
              onMove={(from, to) => set("hazards", reorder(values.hazards, from, to), true)}
              onRemove={() => set("hazards", values.hazards.filter((item) => item.key !== entry.key), true)}
              onDragStart={() => setDragFrom({ list: "hazards", index })}
              onDrop={() => {
                if (dragFrom?.list === "hazards") {
                  set("hazards", reorder(values.hazards, dragFrom.index, index), true);
                  setDragFrom(null);
                }
              }}
            >
              {(["hazard", "prevention", "response"] as const).map((field) => {
                const invalid = !entry[field].trim() && issues.some(
                  (issue) => issue.path === `hazards.${index}.${field}`,
                );
                const errorId = `hazard-${entry.key}-${field}-error`;
                return (
                  <label key={field} className="flex flex-col gap-1">
                    <span className="flex justify-between text-sm font-bold">
                      {id.experiment[field]}
                      <span className="font-normal">{entry[field].length}/500</span>
                    </span>
                    <textarea
                      aria-invalid={invalid || undefined}
                      aria-describedby={invalid ? errorId : undefined}
                      value={entry[field]}
                      rows={2}
                      maxLength={500}
                      className={inputClass}
                      onBlur={scheduleAutosave}
                      onChange={(event) => set("hazards", values.hazards.map((item) =>
                        item.key === entry.key ? { ...item, [field]: event.target.value } : item
                      ))}
                    />
                    {invalid ? <span id={errorId} className="text-sm font-bold">{id.admin.hazardFieldRequired}</span> : null}
                  </label>
                );
              })}
            </RowFrame>
          ))}
        </ul>
        <button
          type="button"
          disabled={values.hazards.length >= 20}
          onClick={() => set("hazards", [...values.hazards, emptyHazard()])}
          className="btn-playful min-h-touch w-fit rounded-2xl border-[3px] border-deep-charcoal px-5 py-2 font-bold disabled:opacity-50"
        >
          + {id.admin.addHazard}
        </button>
      </section>

      {/* ---- Materials --------------------------------------------------- */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-extrabold text-deep-charcoal">
          {id.admin.sectionMaterials}
        </h2>
        {sectionTools("materials")}
        <ul className="grid gap-2 sm:grid-cols-2">
          {values.materials.map((material, index) => (
            <RowFrame
              key={material.key}
              {...rowSelection(material.key)}
              index={index}
              count={values.materials.length}
              heading={id.admin.materialLabel}
              onMove={(from, to) =>
                set("materials", reorder(values.materials, from, to), true)
              }
              onRemove={() =>
                set(
                  "materials",
                  values.materials.filter((item) => item.key !== material.key),
                  true,
                )
              }
              onDragStart={() => setDragFrom({ list: "materials", index })}
              onDrop={() => {
                if (dragFrom?.list === "materials") {
                  set("materials", reorder(values.materials, dragFrom.index, index), true);
                  setDragFrom(null);
                }
              }}
            >
              <input
                type="text"
                value={material.label}
                maxLength={120}
                placeholder={id.admin.materialLabel}
                aria-label={`${id.admin.materialLabel} ${index + 1}`}
                onChange={(event) =>
                  set(
                    "materials",
                    values.materials.map((item) =>
                      item.key === material.key
                        ? { ...item, label: event.target.value }
                        : item,
                    ),
                  )
                }
                onBlur={scheduleAutosave}
                className={inputClass}
              />
            </RowFrame>
          ))}
        </ul>
        <button
          type="button"
          disabled={values.materials.length >= batchLimits.materials}
          onClick={() => set("materials", [...values.materials, emptyMaterial()])}
          className="btn-playful inline-flex min-h-touch w-fit items-center rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white px-5 py-2 text-base font-bold text-deep-charcoal"
        >
          + {id.admin.addMaterial}
        </button>
      </section>

      {/* ---- Steps ------------------------------------------------------- */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-extrabold text-deep-charcoal">
          {id.admin.sectionSteps}
        </h2>
        {sectionTools("steps")}
        <ul className="grid gap-2 lg:grid-cols-2">
          {values.steps.map((step, index) => (
            <RowFrame
              key={step.key}
              {...rowSelection(step.key)}
              index={index}
              count={values.steps.length}
              heading={id.admin.stepTitle}
              onMove={(from, to) => set("steps", reorder(values.steps, from, to), true)}
              onRemove={() =>
                set(
                  "steps",
                  values.steps.filter((item) => item.key !== step.key),
                  true,
                )
              }
              onDragStart={() => setDragFrom({ list: "steps", index })}
              onDrop={() => {
                if (dragFrom?.list === "steps") {
                  set("steps", reorder(values.steps, dragFrom.index, index), true);
                  setDragFrom(null);
                }
              }}
            >
              <input
                type="text"
                value={step.title}
                maxLength={MAX_TITLE}
                placeholder={id.admin.stepTitle}
                aria-label={`${id.admin.stepTitle} ${index + 1}`}
                onChange={(event) =>
                  set(
                    "steps",
                    values.steps.map((item) =>
                      item.key === step.key
                        ? { ...item, title: event.target.value }
                        : item,
                    ),
                  )
                }
                onBlur={scheduleAutosave}
                className={inputClass}
              />

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-deep-charcoal">
                  {id.admin.stepFlowLabel}
                </span>
                <span className="text-sm text-deep-charcoal/70">
                  {id.admin.stepFlowLabelHint}
                </span>
                <input
                  type="text"
                  value={step.flow_label}
                  maxLength={40}
                  onChange={(event) =>
                    set(
                      "steps",
                      values.steps.map((item) =>
                        item.key === step.key
                          ? { ...item, flow_label: event.target.value }
                          : item,
                      ),
                    )
                  }
                  onBlur={scheduleAutosave}
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-sm font-bold text-deep-charcoal">
                  {id.admin.stepBody}
                </span>
                <span className="text-sm text-deep-charcoal/70">{id.admin.stepBodyHint}</span>
                <textarea
                  value={step.body}
                  rows={3}
                  maxLength={2000}
                  onChange={(event) =>
                    set(
                      "steps",
                      values.steps.map((item) =>
                        item.key === step.key
                          ? { ...item, body: event.target.value }
                          : item,
                      ),
                    )
                  }
                  onBlur={scheduleAutosave}
                  className={inputClass}
                />
              </label>

              <RowMedia label={id.admin.stepImage}>
                <MediaPicker
                  label={id.admin.stepImage}
                  slot="step"
                  value={step.media_id}
                  items={mediaItems}
                  onChange={(next) => setRowMedia("steps", step.key, next)}
                />
              </RowMedia>
            </RowFrame>
          ))}
        </ul>
        <button
          type="button"
          disabled={values.steps.length >= batchLimits.steps}
          onClick={() => set("steps", [...values.steps, emptyStep()])}
          className="btn-playful inline-flex min-h-touch w-fit items-center rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white px-5 py-2 text-base font-bold text-deep-charcoal"
        >
          + {id.admin.addStep}
        </button>
      </section>

      {/* ---- Concepts ---------------------------------------------------- */}
      <section className="flex flex-col gap-4">
        <h2 className="font-display text-xl font-extrabold text-deep-charcoal">
          {id.admin.sectionConcepts}
        </h2>
        {sectionTools("concepts")}
        <ul className="grid gap-2 lg:grid-cols-2">
          {values.concepts.map((concept, index) => (
            <RowFrame
              key={concept.key}
              {...rowSelection(concept.key)}
              index={index}
              count={values.concepts.length}
              heading={id.admin.conceptTitle}
              onMove={(from, to) =>
                set("concepts", reorder(values.concepts, from, to), true)
              }
              onRemove={() =>
                set(
                  "concepts",
                  values.concepts.filter((item) => item.key !== concept.key),
                  true,
                )
              }
              onDragStart={() => setDragFrom({ list: "concepts", index })}
              onDrop={() => {
                if (dragFrom?.list === "concepts") {
                  set("concepts", reorder(values.concepts, dragFrom.index, index), true);
                  setDragFrom(null);
                }
              }}
            >
              <input
                type="text"
                value={concept.title}
                maxLength={MAX_TITLE}
                placeholder={id.admin.conceptTitle}
                aria-label={`${id.admin.conceptTitle} ${index + 1}`}
                onChange={(event) =>
                  set(
                    "concepts",
                    values.concepts.map((item) =>
                      item.key === concept.key
                        ? { ...item, title: event.target.value }
                        : item,
                    ),
                  )
                }
                onBlur={scheduleAutosave}
                className={inputClass}
              />
              <textarea
                value={concept.body}
                rows={3}
                maxLength={2000}
                placeholder={id.admin.conceptBody}
                aria-label={`${id.admin.conceptBody} ${index + 1}`}
                onChange={(event) =>
                  set(
                    "concepts",
                    values.concepts.map((item) =>
                      item.key === concept.key
                        ? { ...item, body: event.target.value }
                        : item,
                    ),
                  )
                }
                onBlur={scheduleAutosave}
                className={inputClass}
              />
              <RowMedia label={id.admin.conceptImage}>
                <MediaPicker
                  label={id.admin.conceptImage}
                  slot="concept"
                  value={concept.media_id}
                  items={mediaItems}
                  onChange={(next) => setRowMedia("concepts", concept.key, next)}
                />
              </RowMedia>
            </RowFrame>
          ))}
        </ul>
        <button
          type="button"
          disabled={values.concepts.length >= batchLimits.concepts}
          onClick={() => set("concepts", [...values.concepts, emptyConcept()])}
          className="btn-playful inline-flex min-h-touch w-fit items-center rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white px-5 py-2 text-base font-bold text-deep-charcoal"
        >
          + {id.admin.addConcept}
        </button>
      </section>

      {/* ---- Live preview ------------------------------------------------ */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-xl font-extrabold text-deep-charcoal">
            {id.admin.sectionPreview}
          </h2>
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              aria-pressed={preview === "phone"}
              onClick={() => setPreview("phone")}
              className={`inline-flex min-h-touch items-center rounded-xl border-[3px] border-deep-charcoal px-4 py-2 text-sm font-bold text-deep-charcoal ${
                preview === "phone" ? "bg-discovery-yellow" : "bg-cloud-white"
              }`}
            >
              {id.admin.previewPhone}
            </button>
            <button
              type="button"
              aria-pressed={preview === "desktop"}
              onClick={() => setPreview("desktop")}
              className={`inline-flex min-h-touch items-center rounded-xl border-[3px] border-deep-charcoal px-4 py-2 text-sm font-bold text-deep-charcoal ${
                preview === "desktop" ? "bg-discovery-yellow" : "bg-cloud-white"
              }`}
            >
              {id.admin.previewDesktop}
            </button>
          </span>
        </div>

        <p className="text-sm text-deep-charcoal/70">
          {id.admin.previewHint}
        </p>

        <div className="min-w-0 overflow-x-auto rounded-2xl border-[3px] border-dashed border-deep-charcoal/30 p-4">
          <div className={preview === "phone" ? "mx-auto w-[390px] max-w-full" : "mx-auto w-[704px]"}>
            <ExperimentBody
              field={values.field_slug}
              hazards={values.hazards.map((entry) => ({ ...entry, id: entry.key }))}
              materials={values.materials.map((item) => ({ ...item, id: item.key }))}
              steps={values.steps.map((step) => ({
                ...step, id: step.key, media: mediaById.get(step.media_id ?? "") ?? null,
              }))}
              concepts={values.concepts.map((concept) => ({
                ...concept, id: concept.key, media: mediaById.get(concept.media_id ?? "") ?? null,
              }))}
              previewFlowOpen
            />
          </div>
        </div>
      </section>
    </div>
  );
}
