import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExperimentBody } from "@/components/experiment-body";
import { FieldIcon } from "@/components/field-icon";
import { MediaImage } from "@/components/media-image";
import { getExperimentBySlug, getField, getPublishedSlugs } from "@/lib/content";
import { FIELD_THEME } from "@/lib/field-theme";
import id from "@/messages/id.json";

type PageProps = { params: Promise<{ slug: string }> };

/** Five minutes. Publishing revalidates immediately; this covers direct edits. */
export const revalidate = 300;

/**
 * Pre-build the published slugs. Fails soft to an empty list, and the route
 * allows on-demand rendering, so a database that is unreachable at build time
 * means "nothing pre-built" rather than a failed deploy.
 */
export async function generateStaticParams() {
  const slugs = await getPublishedSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const experiment = await getExperimentBySlug(slug);
  if (!experiment) return {};

  return {
    title: experiment.title,
    description: experiment.hook,
  };
}

export default async function ExperimentPage({ params }: PageProps) {
  const { slug } = await params;
  const experiment = await getExperimentBySlug(slug);

  /* One answer for "no such slug" and "exists but is a draft", because RLS
   * makes them the same query result and distinguishing them would tell an
   * anonymous visitor which slugs exist. */
  if (!experiment) notFound();

  const field = getField(experiment.field_slug);
  const theme = FIELD_THEME[experiment.field_slug];

  return (
    <article className="mx-auto w-full max-w-5xl px-4 pb-20 pt-8 sm:px-6">
      <Link
        href={`/${experiment.field_slug}`}
        data-page-wipe="backward"
        data-page-wipe-tint={theme.tint}
        className="btn-playful inline-flex min-h-touch items-center gap-2 rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-4 py-2 text-sm font-bold text-deep-charcoal"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 fill-none stroke-deep-charcoal"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 5l-7 7 7 7" />
        </svg>
        {id.experiment.backToField} {field?.name ?? experiment.field_slug}
      </Link>

      <header className="mt-6">
        <ul className="flex flex-wrap items-center gap-2">
          <li className="inline-flex items-center gap-2 rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-3 py-1 text-sm font-bold text-deep-charcoal">
            <FieldIcon
              field={experiment.field_slug}
              className="h-4 w-4 shrink-0"
            />
            {field?.name ?? experiment.field_slug}
          </li>
          <li className="rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-3 py-1 text-sm font-bold text-deep-charcoal">
            {id.experiment.difficultyLevels[experiment.difficulty]}
          </li>
          <li className="rounded-full border-[3px] border-deep-charcoal bg-cloud-white px-3 py-1 text-sm font-bold text-deep-charcoal">
            {id.fieldPage.timePrefix} {experiment.est_minutes}{" "}
            {id.experiment.minutes}
          </li>
        </ul>

        {/* Charcoal on the field colour, never the field colour as text — all
         * three sit below 3.2:1 against white (AGENTS.md §4.8). */}
        <h1
          className={`${theme.fill} heading-box mt-5 max-w-full rounded-3xl border-[3px] border-deep-charcoal px-5 py-3 font-display text-3xl font-extrabold text-deep-charcoal sm:text-4xl`}
        >
          {experiment.title}
        </h1>

        <p className="copy-lift mt-4 max-w-2xl text-lg text-pretty text-deep-charcoal/85">
          {experiment.hook}
        </p>
      </header>

      {/* 16:9, the hero crop preset. `priority` because it is above the fold. */}
      {experiment.hero ? (
        <MediaImage
          publicId={experiment.hero.public_id}
          alt={experiment.hero.alt}
          width={experiment.hero.width}
          height={experiment.hero.height}
          slot="hero"
          sizes="(min-width: 1024px) 960px, 100vw"
          priority
          className="mt-8 w-full rounded-3xl border-[3px] border-deep-charcoal"
        />
      ) : null}

      <ExperimentBody
        field={experiment.field_slug}
        hazards={experiment.hazards}
        materials={experiment.materials}
        steps={experiment.steps}
        concepts={experiment.concepts}
      />
    </article>
  );
}
