import Link from "next/link";
import id from "@/messages/id.json";
import { WebbyMascot } from "@/components/webby-mascot";

const CTA_BASE =
  "inline-flex min-h-touch items-center justify-center rounded-xl px-4 py-2.5 text-base font-bold text-deep-charcoal sm:px-6 sm:text-lg";

const TAGLINE_DOTS = ["bg-science-green", "bg-energy-orange", "bg-discovery-yellow"] as const;

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden bg-cloud-white"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="field-grid-paper absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_85%)]" />
        <div className="hero-glow absolute -right-24 -top-10 size-80 [--glow-color:var(--color-fun-purple)] [--glow-strength:18%] [--reveal-delay:80ms]" />
        <div className="hero-glow absolute -bottom-48 right-1/4 size-80 [--glow-color:var(--color-discovery-yellow)] [--glow-strength:25%] [--reveal-delay:160ms]" />
      </div>

      <div className="mx-auto grid w-full max-w-6xl items-center gap-4 px-4 pb-7 pt-6 sm:gap-7 sm:px-6 sm:py-10 md:grid-cols-12 lg:gap-14 lg:py-14">
        <div className="md:col-span-7">
          <h1
            id="hero-title"
            className="hero-title reveal font-[family-name:ui-rounded,system-ui,sans-serif] text-4xl font-extrabold leading-[1.14] tracking-tight text-balance text-deep-charcoal sm:text-5xl lg:text-6xl [--reveal-delay:40ms]"
          >
            {id.home.hero.title}{" "}
            <span className="hero-title-accent box-decoration-clone rounded-xl bg-discovery-yellow px-2 py-0.5">
              {id.home.hero.titleAccent}
            </span>
          </h1>

          <p className="copy-lift reveal mt-3 max-w-lg text-base text-pretty text-deep-charcoal/85 sm:text-xl [--reveal-delay:100ms]">
            {id.home.hero.subtitle}
          </p>

          <ul className="tagline-pill reveal mt-4 flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg text-sm font-bold text-deep-charcoal [--reveal-delay:150ms]">
            {id.brand.tagline.map((word, index) => (
              <li key={word} className="tagline-item flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`tagline-dot h-2.5 w-2.5 shrink-0 rounded-full ${TAGLINE_DOTS[index]}`}
                />
                {word}
              </li>
            ))}
          </ul>

          <div className="reveal mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 sm:gap-x-4 [--reveal-delay:200ms]">
            <a href="#bidang" className={`${CTA_BASE} btn-playful border-[3px] border-deep-charcoal bg-science-green`}>
              {id.home.hero.ctaPrimary}
            </a>
            <Link href="/trivia" data-page-wipe="forward" className={`${CTA_BASE} border-2 border-deep-charcoal bg-cloud-white hover:bg-lab-mist`}>
              {id.home.hero.ctaTrivia}
            </Link>
            <a href="#webby" className="inline-flex min-h-touch items-center rounded-sm px-1 text-sm font-bold underline underline-offset-4">
              {id.home.hero.ctaSecondary}
            </a>
          </div>
        </div>

        {/* Placeholder Webby artwork. The stage leaves room for the final silhouette. */}
        <div className="md:col-span-5">
          <div
            id="webby"
            className="relative mx-auto w-full max-w-sm scroll-mt-24 lg:rotate-[-1.5deg]"
          >
            <div className="webby-stage reveal-pop relative overflow-hidden rounded-3xl border-[3px] border-deep-charcoal bg-cloud-white p-3 shadow-playful-sm transition-[transform,box-shadow] duration-[420ms] [--reveal-delay:140ms] hover:-translate-x-1 hover:-translate-y-1 hover:shadow-playful sm:p-5">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
              >
                <div className="hero-grid absolute inset-0 opacity-35" />
                <div className="hero-glow absolute -right-18 -top-18 h-56 w-56 [--glow-color:var(--color-fun-purple)] [--glow-strength:30%]" />
                <div className="hero-glow absolute -bottom-20 -left-6 h-56 w-56 [--glow-color:var(--color-science-green)] [--glow-strength:25%]" />
              </div>

              <div className="relative flex flex-row items-center justify-center gap-3 md:flex-col-reverse md:items-center">
                <WebbyMascot
                  alt={id.home.hero.mascotAlt}
                  /* `will-change-transform` promotes the SVG to its own layer.
                   * `animate-float` is an infinite transform on a ~40-node
                   * inline SVG; without the hint the browser can re-rasterize
                   * the whole thing every frame instead of just moving a
                   * texture. One element, so the layer memory is worth it. */
                  className="will-change-transform h-auto w-24 shrink-0 animate-float sm:w-28 md:w-full md:max-w-56"
                />

                <p className="webby-bubble relative w-fit max-w-full min-w-0 rounded-xl border-2 border-deep-charcoal bg-discovery-yellow px-3 py-2 text-sm font-bold text-deep-charcoal sm:text-base">
                  {id.home.hero.mascotGreeting}
                  <span
                    aria-hidden="true"
                    className="absolute -left-1.5 top-1/2 size-2.5 -translate-y-1/2 rotate-45 border-b-2 border-l-2 border-deep-charcoal bg-discovery-yellow md:-bottom-1.5 md:left-6 md:top-auto md:translate-y-0 md:border-r-2 md:border-l-0"
                  />
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
