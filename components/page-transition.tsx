"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

/**
 * Page transitions between the field pages, trivia and home.
 *
 * Two shapes, because the two journeys are different:
 *
 * - **Iris** — arriving at a subject from somewhere that is not a subject (home,
 *   a 404). The screen washes over in that field's colour with a circular hole
 *   in the middle, the page swaps behind the solid colour, then the hole opens
 *   and the subject is there. It is the cartoon reveal, and it is the site's way
 *   of saying "you are entering Physics now".
 * - **Slide** — switching tabs, returning home, or moving between subjects.
 *   The curtain moves in the direction of travel.
 *
 * Not the View Transitions API, deliberately. That API needs the router to
 * commit the new document inside `startViewTransition`, and with the App Router
 * the RSC payload arrives asynchronously — the snapshot ends up capturing the
 * old page. An overlay the transition itself controls is simpler, works in every
 * browser rather than just the ones that ship the API, and gives the swap an
 * opaque moment to happen behind, which is what makes a cover-and-reveal
 * possible at all.
 *
 * The cost is honest: a navigation now takes ~720ms instead of feeling instant.
 * That is the whole point of the request, and `prefers-reduced-motion` skips it
 * entirely.
 *
 * Marked links can be rendered on the server. The provider handles navigation
 * after covering the page and the link remains usable before hydration.
 */

export type TransitionMode = "iris" | "slide";
export type TransitionDirection = "forward" | "backward";

/** Cover is short — it is a wipe, not a wait. Reveal is where the flourish is. */
const COVER_MS = 300;
const REVEAL_MS = 420;
/** If the route never arrives, do not leave the screen covered forever. */
const BAILOUT_MS = 4000;

type Request = {
  href: string;
  mode: TransitionMode;
  tint: string;
  direction: TransitionDirection;
};

type State = {
  phase: "idle" | "cover" | "reveal";
  mode: TransitionMode;
  tint: string;
  direction: TransitionDirection;
};

const IDLE: State = {
  phase: "idle",
  mode: "iris",
  tint: "var(--color-fun-purple)",
  direction: "forward",
};

/**
 * Start a transitioned navigation, or `null` outside the provider.
 *
 * Null rather than a no-op function on purpose: a caller that cannot start a
 * transition must let the link navigate normally, not swallow the click.
 */
const TransitionContext = createContext<((request: Request) => void) | null>(
  null,
);

export function usePageTransition() {
  return useContext(TransitionContext);
}

export function TransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<State>(IDLE);
  const phase = useRef<State["phase"]>("idle");
  const timers = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current = [];
  }, []);

  const settle = useCallback(() => {
    clearTimers();
    phase.current = "idle";
    setState((previous) => ({ ...previous, phase: "idle" }));
  }, [clearTimers]);

  const navigate = useCallback(
    ({ href, mode, tint, direction }: Request) => {
      if (
        typeof window === "undefined" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        router.push(href);
        return;
      }

      clearTimers();
      phase.current = "cover";
      setState({ phase: "cover", mode, tint, direction });

      // Move to the destination while the screen is covered.
      timers.current.push(
        window.setTimeout(() => router.push(href), COVER_MS),
        window.setTimeout(settle, BAILOUT_MS),
      );
    },
    [clearTimers, router, settle],
  );

  useEffect(() => {
    function followMarkedLink(event: MouseEvent) {
      if (
        event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey ||
        !(event.target instanceof Element)
      ) return;

      const link = event.target.closest<HTMLAnchorElement>("a[data-page-wipe], a[data-page-jump]");
      if (
        !link ||
        (link.target && link.target !== "_self") || link.hasAttribute("download") ||
        link.origin !== window.location.origin
      ) return;

      if (link.hasAttribute("data-page-jump") && link.pathname === pathname &&
        link.search === window.location.search && link.hash) {
        const target = document.getElementById(link.hash.slice(1));
        if (!target) return;
        event.preventDefault();
        if (window.location.hash !== link.hash) window.history.pushState(null, "", link.hash);
        target.scrollIntoView({ behavior: "instant" });
        return;
      }

      const direction = link.dataset.pageWipe;
      if (link.pathname === pathname || (direction !== "forward" && direction !== "backward")) return;

      event.preventDefault();
      navigate({
        href: link.pathname + link.search + link.hash,
        mode: link.dataset.pageWipeMode === "iris" ? "iris" : "slide",
        tint: link.dataset.pageWipeTint ?? "var(--color-discovery-yellow)",
        direction,
      });
    }

    // Handle marked links before Next Link starts its normal navigation.
    document.addEventListener("click", followMarkedLink, true);
    return () => document.removeEventListener("click", followMarkedLink, true);
  }, [navigate, pathname]);

  // Let the new route paint once behind the cover before opening it.
  useEffect(() => {
    if (phase.current !== "cover") return;

    const openTimer = window.setTimeout(() => {
      phase.current = "reveal";
      setState((previous) => ({ ...previous, phase: "reveal" }));
      timers.current.push(window.setTimeout(settle, REVEAL_MS));
    }, 60);

    return () => window.clearTimeout(openTimer);
  }, [pathname, settle]);

  useEffect(() => clearTimers, [clearTimers]);

  return (
    <TransitionContext.Provider value={navigate}>
      {children}
      {/* Decorative and inert: it never receives a pointer and is never
       * announced. `data-phase="idle"` keeps it out of the paint entirely. */}
      <div
        aria-hidden="true"
        className="page-wipe"
        data-phase={state.phase}
        data-mode={state.mode}
        data-direction={state.direction}
        style={{ "--wipe-tint": state.tint } as CSSProperties}
      />
    </TransitionContext.Provider>
  );
}
