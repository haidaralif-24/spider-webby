"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type MouseEvent } from "react";
import { usePageTransition } from "@/components/page-transition";

export type NavItem = {
  href: string;
  label: string;
  /** Stagger for the load entrance, written out at the call site because
   *  Tailwind scans for complete class names. */
  delay: string;
  /** The field colour as a `var()` reference, for the transition wipe. Only the
   *  field routes carry one. */
  tint?: string;
};

type SiteNavProps = {
  /** Accessible name for the `<nav>` landmark. */
  label: string;
  /** Home and the field chooser links for other pages. */
  compactItems: readonly NavItem[];
  experimentItems: readonly NavItem[];
  /** The home and subject links shown on home and field pages. */
  fieldItems: readonly NavItem[];
};

export function SiteNav({ label, compactItems, experimentItems, fieldItems }: SiteNavProps) {
  const pathname = usePathname();
  const transition = usePageTransition();

  const currentFieldIndex = fieldItems.findIndex(
    (item) => item.tint && item.href === pathname,
  );
  const onFieldPage = currentFieldIndex >= 0;
  const showSubjects = pathname === "/" || onFieldPage;
  const items = showSubjects
    ? fieldItems
    : pathname.startsWith("/eksperimen/") ? experimentItems : compactItems;

  /**
   * A refresh should land at the top of the page.
   *
   * Without this, two separate mechanisms strand the reader mid-page after a
   * reload, and both were measured against a static build:
   *   - a `#hash` in the URL re-anchors on load
   *   - with no hash at all, the browser restores the previous scroll offset
   *     (reloaded after scrolling to y=1100, came back at y=1100)
   *
   * Only on `reload` — a fresh navigation to a `#hash` is a deep link and still
   * goes where it points. A client-side route change does not report here at
   * all, so the page transitions are unaffected.
   *
   * `behavior: "instant"` because `html` carries `scroll-behavior: smooth`,
   * which would otherwise animate every single reload from the old offset up to
   * the top.
   */
  useEffect(() => {
    const entry = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (entry?.type !== "reload") return;

    history.scrollRestoration = "manual";
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  /**
   * The click decides the transition.
   *
   * Field to field slides, in the direction the navbar reads. Into a field from
   * anywhere else irises. Everything else falls through to `next/link` and
   * changes page with no ceremony — the home page's own sections do not deserve
   * a 700ms wipe.
   */
  const go = (item: NavItem, event: MouseEvent<HTMLAnchorElement>) => {
    if (item.href === pathname) {
      event.preventDefault();
      return;
    }

    if (!item.tint || !transition) return;

    const targetIndex = fieldItems.findIndex(
      (field) => field.href === item.href,
    );
    if (targetIndex < 0) return;

    event.preventDefault();
    transition({
      href: item.href,
      mode: onFieldPage ? "slide" : "iris",
      tint: item.tint,
      direction:
        onFieldPage && targetIndex < currentFieldIndex ? "backward" : "forward",
    });
  };

  return (
    <nav aria-label={label} className="no-scrollbar overflow-x-auto">
      {/* Lab Mist, not Cloud White, and no hard offset shadow. The shadow was
       * the "black thing": a 4px charcoal offset on a `rounded-full` container
       * shows up as a dark crescent on the bottom right. The sticker shadow
       * needs a rectangle to work; on a pill it does not. */}
      <ul className="flex items-center gap-1 rounded-full border-[3px] border-deep-charcoal bg-lab-mist p-1">
        {items.map((item) => {
          const className = `pill-nav__item reveal ${item.delay} px-2.5 text-xs sm:px-4 sm:text-sm`;
          const isSection = item.href.startsWith("#");
          return (
            <li key={item.href}>
              <Link
                href={isSection ? `/${item.href}` : item.href}
                data-page-wipe={isSection || item.href === "/" ? "backward" : item.href === "/trivia" ? "forward" : undefined}
                aria-current={item.href === pathname ? "page" : undefined}
                className={className}
                onClick={(event) => go(item, event)}
              >
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
