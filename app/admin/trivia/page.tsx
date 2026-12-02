import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTrivia, listTrivia, listTriviaExperiments } from "@/app/admin/trivia/actions";
import { AdminBar } from "@/components/admin/admin-bar";
import { TriviaBatchControls } from "@/components/admin/trivia-batch-controls";
import { TriviaEditor } from "@/components/admin/trivia-editor";
import { requireAdmin } from "@/lib/auth";
import { triviaLevels } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

const copy = id.admin.trivia;
const formControl = "min-h-touch w-full rounded-lg border border-web-gray bg-white px-3 py-2";
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminTriviaPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const { experiment, question, mode, status, level } = await searchParams;
  if (experiment !== undefined && experiment !== "" && (typeof experiment !== "string" || !uuid.test(experiment))) notFound();
  if (question !== undefined && (typeof question !== "string" || !uuid.test(question))) notFound();

  const experimentId = experiment || null;
  const chosenStatus = status === "draft" || status === "published" ? status : undefined;
  const chosenLevel = triviaLevels.find((number) => String(number) === level);
  const editing = mode === "new" || question !== undefined;

  const [experiments, rows, selected] = await Promise.all([
    listTriviaExperiments(),
    editing ? Promise.resolve([]) : listTrivia({
      experimentId,
      status: chosenStatus,
      level: chosenLevel,
    }),
    question ? getTrivia(question) : Promise.resolve(null),
  ]);

  const experimentTitle = experimentId ? experiments.find((item) => item.id === experimentId)?.title : null;
  if (selected && selected.experiment_id !== experimentId) {
    const target = new URLSearchParams({ question: selected.id });
    if (selected.experiment_id) target.set("experiment", selected.experiment_id);
    redirect(`/admin/trivia?${target}`);
  }
  if ((experimentId && experimentTitle === undefined) || (question && !selected)) notFound();

  const bankHref = experimentId ? `/admin/trivia?experiment=${experimentId}` : "/admin/trivia";
  const entrySeparator = experimentId ? "&" : "?";

  return (
    <>
      <AdminBar back={editing ? undefined : experimentId
        ? { href: `/admin/eksperimen/${experimentId}`, label: id.admin.backToExperiment }
        : { href: "/admin", label: id.admin.backToDashboard }
      } />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        {editing ? (
          <TriviaEditor
            key={selected?.id ?? experimentId ?? "new"}
            initial={selected}
            experimentId={experimentId}
            experiments={experiments}
          />
        ) : (
          <>
            <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="break-words font-display text-3xl font-extrabold text-deep-charcoal">{copy.title}</h1>
                <p className="mt-1 break-words text-sm text-deep-charcoal">{experimentTitle ?? copy.generalBank}</p>
              </div>
              <Link
                href={`${bankHref}${entrySeparator}mode=new`}
                className="inline-flex min-h-touch min-w-touch items-center rounded-lg border border-deep-charcoal px-4 font-bold"
              >
                {copy.add}
              </Link>
            </header>

            <form action="/admin/trivia" className="mb-6 grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                {copy.scope}
                <select name="experiment" defaultValue={experimentId ?? ""} className={formControl}>
                  <option value="">{copy.generalBank}</option>
                  {experiments.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                {copy.status}
                <select name="status" defaultValue={chosenStatus ?? ""} className={formControl}>
                  <option value="">{copy.allStatuses}</option>
                  <option value="draft">{id.admin.statusDraft}</option>
                  <option value="published">{id.admin.statusPublished}</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">
                {copy.level}
                <select name="level" defaultValue={chosenLevel ?? ""} className={formControl}>
                  <option value="">{copy.allLevels}</option>
                  {triviaLevels.map((number) => <option key={number} value={number}>{id.triviaPlay.difficulties[number]}</option>)}
                </select>
              </label>
              <button className={`${formControl} border-deep-charcoal font-bold`}>
                {copy.filter}
              </button>
            </form>

            <TriviaBatchControls
              key={experimentId ?? "general"}
              experimentId={experimentId}
              drafts={rows.filter((row) => row.status === "draft")}
            />

            {rows.length === 0 ? (
              <p className="mt-6 text-sm text-deep-charcoal">{copy.empty}</p>
            ) : (
              <ul className="mt-6 divide-y divide-web-gray rounded-xl border border-web-gray">
                {rows.map((row) => (
                  <li key={row.id}>
                    <Link
                      className="block min-h-touch px-4 py-3 focus-visible:outline-2 hover:bg-lab-mist"
                      href={`${bankHref}${entrySeparator}question=${row.id}`}
                    >
                      <span className="block break-words font-bold">{row.prompt || copy.untitled}</span>
                      <span className="block text-sm">
                        {row.field_slug && <>{id.field[row.field_slug]} · </>}
                        {id.triviaPlay.difficulties[row.level]} · {row.status === "draft" ? id.admin.statusDraft : id.admin.statusPublished}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </>
  );
}
