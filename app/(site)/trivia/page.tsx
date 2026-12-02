import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { TriviaPlayer } from "@/components/trivia-player";
import { getFieldSlugs } from "@/lib/content";
import { createPublicClient } from "@/lib/supabase/public";
import { triviaLevels } from "@/lib/trivia-validation";
import id from "@/messages/id.json";

export const metadata: Metadata = {
  title: id.triviaPlay.title,
  description: id.triviaPlay.intro,
  alternates: { canonical: "/trivia" },
};

export const dynamic = "force-dynamic";

const questionListSchema = z.array(z.object({
  id: z.uuid(),
  prompt: z.string(),
  field_slug: z.enum(getFieldSlugs()).nullish(),
  level: z.literal(triviaLevels).optional(),
  options: z.array(z.object({ id: z.uuid(), label: z.string() })),
}));

export default async function TriviaPage() {
  const { data, error } = await createPublicClient()
    .rpc("list_general_trivia");
  const questions = questionListSchema.safeParse(data);

  if (!questions.success) {
    console.error("[trivia] list general questions", error?.code ?? "invalid data");
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-16 text-deep-charcoal sm:px-6">
      <Link
        href="/"
        data-page-wipe="backward"
        className="btn-playful mb-5 inline-flex min-h-touch items-center gap-2 rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-4 py-2 text-sm font-bold"
      >
        <span aria-hidden="true">←</span>
        {id.fieldPage.back}
      </Link>
      <h1 className="font-display text-4xl font-extrabold">{id.triviaPlay.title}</h1>
      <p className="mt-3 text-lg">{id.triviaPlay.intro}</p>
      {questions.success && questions.data.length > 0 ? (
        <TriviaPlayer questions={questions.data} />
      ) : (
        <p className="mt-8 rounded-2xl border-2 border-web-gray bg-lab-mist p-5">
          {questions.success ? id.triviaPlay.empty : id.triviaPlay.loadError}
        </p>
      )}
    </section>
  );
}
