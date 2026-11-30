import { MediaImage } from "@/components/media-image";
import type { ExperimentStep } from "@/lib/content";

function normalizeInstruction(text: string) {
  return text.trim().replace(/\s+/g, " ").toLocaleLowerCase("id");
}

/**
 * The numbered steps — the actual content of the page.
 *
 * AGENTS.md §4.5 is blunt about the hierarchy: the flowchart is supplementary,
 * "the numbered `<ol>` of steps is the real content and must always be present
 * and visible". So this renders every step in full, with its image, and the
 * diagram above it is a glanceable summary of the same thing. Two reading
 * speeds, one source.
 *
 * The `<ol>` is a real ordered list, not divs with numbers drawn on them, so a
 * screen reader announces "3 of 5" for free.
 *
 * `whitespace-pre-line` preserves the author's line breaks. The admin has no
 * markdown box (AGENTS.md §4.6), so a newline is the only formatting they have —
 * honouring it is the least this can do.
 */
export function ExperimentSteps({
  steps,
  fill,
}: {
  steps: readonly ExperimentStep[];
  /** Background of the numbered badge, using the field theme. */
  fill: string;
}) {
  return (
    <ol className="flex flex-col gap-5">
      {steps.map((step, index) => (
        <li
          key={step.id}
          className="flex gap-4 rounded-3xl border-[3px] border-deep-charcoal bg-cloud-white p-5"
        >
          <span
            aria-hidden="true"
            className={`${fill} flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[3px] border-deep-charcoal font-display text-lg font-extrabold text-deep-charcoal`}
          >
            {index + 1}
          </span>

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h3 className="font-display text-xl font-extrabold text-pretty text-deep-charcoal">
              {step.title}
            </h3>

            {/* 4:3, the step crop preset (AGENTS.md §4.6). `sizes` is honest about
             * how wide it actually renders so the browser picks a real width. */}
            {step.media ? (
              <MediaImage
                publicId={step.media.public_id}
                alt={step.media.alt}
                width={step.media.width}
                height={step.media.height}
                slot="step"
                sizes="(min-width: 768px) 640px, 90vw"
                className="h-auto w-full max-w-2xl rounded-2xl border-[3px] border-deep-charcoal"
              />
            ) : null}

            {step.body.trim() && normalizeInstruction(step.body) !== normalizeInstruction(step.title) ? (
              <p className="max-w-prose whitespace-pre-line text-base text-pretty text-deep-charcoal/85">
                {step.body}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
