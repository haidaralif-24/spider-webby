import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { FieldIcon } from "@/components/field-icon";
import { TriviaPlayer } from "@/components/trivia-player";
import { FIELD_THEME } from "@/lib/field-theme";
import { getPlayer } from "@/lib/supabase/player";
import { createPublicClient } from "@/lib/supabase/public";
import { triviaLevels, triviaSubjects } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

const copy = id.triviaPlay;
const modeLink = "btn-playful flex min-h-touch items-center gap-3 rounded-2xl border-[3px] border-deep-charcoal px-4 py-3 text-lg font-bold";

export const metadata: Metadata = {
  title: id.triviaPlay.title,
  description: id.triviaPlay.intro,
  alternates: { canonical: "/trivia" },
};

export const dynamic = "force-dynamic";

const questionListSchema = z.array(z.object({
  id: z.uuid(),
  prompt: z.string(),
  field_slug: triviaSubjects.nullish(),
  level: z.literal(triviaLevels).optional(),
  options: z.array(z.object({ id: z.uuid(), label: z.string() })),
}));

export default async function TriviaPage({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const [{ mode }, player] = await Promise.all([searchParams, getPlayer()]);
  const subject = triviaSubjects.safeParse(mode);
  const playing = mode === "campuran" || subject.success;
  let questions: ReturnType<typeof questionListSchema.safeParse> | undefined;
  let savedQuestions: string[] | undefined;
  let progressError = false;

  if (playing) {
    const request = createPublicClient().rpc("list_general_trivia");
    const { data, error } = await (subject.success ? request.eq("field_slug", subject.data) : request);
    questions = questionListSchema.safeParse(data);
    if (!questions.success) {
      console.error("[trivia] list general questions", error?.code ?? "invalid data");
    } else if (player && questions.data.length) {
      const result = await player.client.from("trivia_completions").select("question_id")
        .in("question_id", questions.data.map(({ id }) => id));
      savedQuestions = result.data?.map(({ question_id }) => question_id) ?? [];
      progressError = result.error !== null;
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-16 text-deep-charcoal sm:px-6">
      <Link
        href={playing ? "/trivia" : "/"}
        data-page-wipe={playing ? undefined : "backward"}
        className="btn-playful mb-5 inline-flex min-h-touch items-center gap-2 rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-4 py-2 text-sm font-bold"
      >
        <span aria-hidden="true">←</span>
        {playing ? copy.backToModes : id.fieldPage.back}
      </Link>
      <h1 className="font-display text-4xl font-extrabold">
        {subject.success ? id.field[subject.data] : playing ? copy.mixed : copy.title}
      </h1>
      {!subject.success && <p className="mt-3 text-lg">{playing ? copy.intro : copy.pickMode}</p>}
      {!playing && (
        <Link href="/profil" className="mt-2 inline-flex min-h-touch items-center font-bold underline">
          {player ? id.playerAccount.title : id.playerAccount.save}
        </Link>
      )}
      {progressError && <p role="alert" className="mt-3">{id.playerAccount.loadFailed}</p>}
      {!questions ? (
        <ul className="mt-7 grid gap-3 sm:grid-cols-2">
          <li><Link href="/trivia?mode=campuran" className={`${modeLink} bg-discovery-yellow`}>{copy.mixed}</Link></li>
          {triviaSubjects.options.map((field) => (
            <li key={field}>
              <Link href={`/trivia?mode=${field}`} className={`${modeLink} ${FIELD_THEME[field].fill}`}>
                <FieldIcon field={field} className="size-6 shrink-0" />
                {id.field[field]}
              </Link>
            </li>
          ))}
        </ul>
      ) : questions.success && questions.data.length > 0 ? (
        <TriviaPlayer
          key={`${subject.success ? subject.data : "campuran"}-${player ? "account" : "guest"}`}
          questions={questions.data}
          savedQuestions={savedQuestions}
        />
      ) : (
        <p className="mt-8 rounded-2xl border-2 border-web-gray bg-lab-mist p-5">
          {questions.success ? id.triviaPlay.empty : id.triviaPlay.loadError}
        </p>
      )}
    </section>
  );
}
