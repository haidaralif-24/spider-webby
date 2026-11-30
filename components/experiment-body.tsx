import { ExperimentFlow } from "@/components/experiment-flow";
import { ExperimentSteps } from "@/components/experiment-steps";
import { FieldIcon } from "@/components/field-icon";
import { MediaImage } from "@/components/media-image";
import type { ExperimentDetail, FieldSlug } from "@/lib/content";
import { FIELD_THEME } from "@/lib/field-theme";
import id from "@/messages/id.json";

type Props = Pick<ExperimentDetail, "materials" | "hazards" | "steps" | "concepts"> & {
  field: FieldSlug;
  previewFlowOpen?: boolean;
};

const heading = "heading-box rounded-2xl border-[3px] border-deep-charcoal bg-discovery-yellow px-4 py-2 font-display text-2xl font-bold text-deep-charcoal";

export function ExperimentBody({ field, hazards, materials, steps, concepts, previewFlowOpen }: Props) {
  const theme = FIELD_THEME[field];

  return (
    <div className="mt-10 flex flex-col gap-10 wrap-anywhere text-deep-charcoal">
      {hazards.length > 0 ? (
        <section aria-labelledby="safety-heading" className="rounded-3xl border-[3px] border-deep-charcoal bg-cloud-white p-5">
          <h2 id="safety-heading" className="flex items-center gap-3 font-display text-2xl font-bold">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-8 shrink-0 fill-discovery-yellow stroke-deep-charcoal" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
              <path d="m12 3 10 18H2Z" />
              <path d="M12 9v5m0 3v.1" />
            </svg>
            {id.experiment.safetyHeading}
          </h2>
          <ul className="mt-4 divide-y-2 divide-web-gray/40">
            {hazards.map((item) => (
              <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                <dl className="max-w-prose space-y-2">
                  {(["hazard", "prevention", "response"] as const).map((key) => (
                    <div key={key}>
                      <dt className="font-bold">{id.experiment[key]}</dt>
                      <dd className="whitespace-pre-line">{item[key]}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {materials.length > 0 ? (
        <section aria-labelledby="materials-heading">
          <h2 id="materials-heading" className={heading}>{id.experiment.materials}</h2>
          <ul className="mt-5 flex flex-wrap gap-3">
            {materials.map((material) => (
              <li key={material.id} className="rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white px-4 py-2 font-semibold">
                {material.label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="steps-heading">
        <h2 id="steps-heading" className={heading}>{id.experiment.steps}</h2>
        {steps.length > 0 ? (
          <>
            <details open={previewFlowOpen} className="my-5 rounded-2xl border-2 border-dashed border-web-gray">
              <summary className="min-h-touch cursor-pointer px-4 py-3 font-bold">{id.experiment.flowHeading}</summary>
              <ExperimentFlow steps={steps} tone={theme.tone} className="px-3 pb-3" />
            </details>
            <ExperimentSteps steps={steps} fill={theme.fill} />
          </>
        ) : <p className="mt-5">{id.experiment.noSteps}</p>}
      </section>

      {concepts.length > 0 ? (
        <section aria-labelledby="concepts-heading">
          <h2 id="concepts-heading" className={`${heading} inline-flex items-center gap-3`}>
            {id.experiment.concepts}
            <FieldIcon field={field} className="size-7 rotate-6" />
          </h2>
          <ul className="mt-5 space-y-5">
            {concepts.map((concept) => (
              <li key={concept.id} className="rounded-2xl border-[3px] border-deep-charcoal bg-cloud-white p-5">
                <h3 className="font-display text-xl font-extrabold">{concept.title}</h3>
                <p className="mt-2 max-w-prose whitespace-pre-line text-pretty">{concept.body}</p>
                {concept.media ? (
                  <MediaImage
                    publicId={concept.media.public_id} alt={concept.media.alt}
                    width={concept.media.width} height={concept.media.height}
                    slot="concept" sizes="(min-width: 1024px) 900px, 95vw"
                    className="mt-4 h-auto max-w-full rounded-xl"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
