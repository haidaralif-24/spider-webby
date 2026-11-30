import { createClient } from "@/lib/supabase/server";
import type { ExperimentFormValues } from "@/components/admin/experiment-form";
import type { MediaItem } from "@/components/admin/media-picker";

/**
 * Reads for the experiment editor.
 *
 * Everything here goes through the anon-key client, so every query is subject to
 * RLS — the same admin-only policies the pages just checked. Two independent
 * gates rather than one, which is the point of the three-place rule in
 * AGENTS.md §4.2.
 */

const MEDIA_FIELDS = "id, public_id, alt, width, height";

export async function listMediaItems(
  selected: readonly (string | null)[] = [],
): Promise<MediaItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("media").select(MEDIA_FIELDS)
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error("Unable to load media", { cause: error });

  const recent = new Set(data.map((item) => item.id));
  const missing = [...new Set(selected.filter((id): id is string => id !== null && !recent.has(id)))];
  if (missing.length === 0) return data;

  const linked = await supabase.from("media").select(MEDIA_FIELDS).in("id", missing);
  if (linked.error) throw new Error("Unable to load selected media", { cause: linked.error });
  return [...data, ...linked.data];
}

export type ExperimentSummary = {
  id: string;
  slug: string;
  title: string;
  field_slug: string;
  status: string;
  updated_at: string;
};

export async function listExperiments(): Promise<ExperimentSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("experiments")
    .select("id, slug, title, field_slug, status, updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);

  return data ?? [];
}

export async function getExperimentFormValues(
  id: string,
): Promise<ExperimentFormValues | null> {
  const supabase = await createClient();

  // Read the revision and children in a single snapshot. Using the revision
  // of a different snapshot would invalidate the editor's concurrency check.
  const { data: experiment, error } = await supabase.from("experiments")
    .select(`
      slug, status, updated_at, field_slug, title, author_name, hook,
      difficulty, est_minutes, hero_media_id,
      materials:experiment_materials(id, label, order_index),
      steps:experiment_steps(id, title, flow_label, body, media_id, order_index),
      concepts:experiment_concepts(id, title, body, media_id, order_index),
      hazards:experiment_hazards(id, hazard, prevention, response, order_index)
    `)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Unable to load experiment content", { cause: error });
  if (!experiment) return null;

  function ordered<T extends { order_index: number }>(rows: T[]) {
    return rows.sort((first, second) => first.order_index - second.order_index);
  }

  return {
    updated_at: experiment.updated_at,
    status: experiment.status,
    slug: experiment.slug,
    field_slug: experiment.field_slug,
    title: experiment.title,
    author_name: experiment.author_name ?? "",
    hook: experiment.hook,
    difficulty: experiment.difficulty,
    est_minutes: experiment.est_minutes,
    hero_media_id: experiment.hero_media_id,
    hazards: ordered(experiment.hazards).map((item) => ({
      key: item.id, hazard: item.hazard, prevention: item.prevention, response: item.response,
    })),
    materials: ordered(experiment.materials).map((item) => ({ key: item.id, label: item.label })),
    steps: ordered(experiment.steps).map((item) => ({
      key: item.id, title: item.title, body: item.body, flow_label: item.flow_label ?? "", media_id: item.media_id,
    })),
    concepts: ordered(experiment.concepts).map((item) => ({
      key: item.id, title: item.title, body: item.body, media_id: item.media_id,
    })),
  };
}

/**
 * The byline used most recently, to prefill a new experiment.
 *
 * The admin account is shared, so the signed-in email says nothing about who is
 * at the keyboard. Seeding the field from the last experiment means the team
 * types their name once rather than on every post — and it is only a default,
 * so anyone else just overwrites it.
 */
export async function getLastAuthorName(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("experiments")
    .select("author_name")
    .not("author_name", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.author_name ?? "";
}
