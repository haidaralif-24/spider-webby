import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminBar } from "@/components/admin/admin-bar";
import { TranslationEditor } from "@/components/admin/translation-editor";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { translationKind, translationSnapshot } from "@/lib/english-translation";
import id from "@/messages/id.json";

export default async function TranslationPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  await requireAdmin();
  const parsed = z.object({ kind: translationKind, id: z.uuid() }).safeParse(await params);
  if (!parsed.success) notFound();
  const { kind, id: sourceId } = parsed.data;
  const db = await createClient();
  const { data, error } = await db.rpc("read_translation", { p_kind: kind, p_id: sourceId });
  if (error?.code === "P0002") notFound();
  const source = translationSnapshot.safeParse(data);
  const back = kind === "experiment" ? `/admin/eksperimen/${sourceId}` :
    kind === "media" ? "/admin/media" : `/admin/trivia?question=${sourceId}`;
  return <>
    <AdminBar back={{ href: back, label: id.translation.back }} />
    <section className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-3xl font-bold">{id.translation.heading}</h1>
      {source.success ? <TranslationEditor key={sourceId} kind={kind} sourceId={sourceId} initial={source.data} /> :
        <p role="alert">{id.translation.loadError}</p>}
    </section>
  </>;
}
