import type { Metadata } from "next";
import { z } from "zod";
import { FieldTabs } from "@/components/field-tabs";
import { TriviaPlayer } from "@/components/trivia-player";
import { getFieldSlugs, isFieldSlug } from "@/lib/content";
import { createPublicClient } from "@/lib/supabase/public";
import id from "@/messages/id.json";

export const metadata: Metadata = {
  title: id.tabs.trivia,
  description: id.triviaPlay.intro,
  alternates: { canonical: "/trivia" },
};

export const dynamic = "force-dynamic";

const questionListSchema = z.array(z.object({
  id: z.uuid(),
  prompt: z.string(),
  field_slug: z.enum(getFieldSlugs()).nullish(),
  options: z.array(z.object({ id: z.uuid(), label: z.string() })),
}));

export default async function TriviaPage({
  searchParams,
}: {
  searchParams: Promise<{ bidang?: string | string[] }>;
}) {
  const { bidang } = await searchParams;
  const field = typeof bidang === "string" && isFieldSlug(bidang) ? bidang : null;
  const { data, error } = await createPublicClient()
    .rpc("list_general_trivia");
  const questions = questionListSchema.safeParse(data);

  if (!questions.success) {
    console.error("[trivia] list general questions", error?.code ?? "invalid data");
  }

  return (
    <div className="pb-16 pt-8">
      {field && <FieldTabs field={field} active="trivia" />}
      <section className="mx-auto mt-8 w-full max-w-2xl px-4 text-deep-charcoal sm:px-6">
        <h1 className="font-display text-4xl font-extrabold">{id.tabs.trivia}</h1>
        <p className="mt-3 text-lg">{id.triviaPlay.intro}</p>
        {questions.success && questions.data.length > 0 ? (
          <TriviaPlayer questions={questions.data} />
        ) : (
          <p className="mt-8 rounded-2xl border-2 border-web-gray bg-lab-mist p-5">
            {questions.success ? id.triviaPlay.empty : id.triviaPlay.loadError}
          </p>
        )}
      </section>
    </div>
  );
}
