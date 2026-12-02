"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

type Phase = "idle" | "loading" | "done";

/**
 * A thin bar across the top of the screen while the next page loads, so a tap
 * on a title gets an answer immediately even when TMDB takes a second.
 *
 * (A loading.tsx skeleton would do this too, but it starts the response
 * streaming before the page can call notFound(), so missing titles would be
 * served with status 200 instead of 404.)
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>("idle");
  const [run, setRun] = useState(0);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const finish = useCallback(() => {
    setPhase((p) => (p === "loading" ? "done" : p));
  }, []);

  // A new URL means the navigation landed.
  useEffect(() => {
    finish();
  }, [pathname, searchParams, finish]);

  useEffect(() => {
    if (phase === "done") {
      timers.current.push(window.setTimeout(() => setPhase("idle"), 450));
    }
  }, [phase]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as Element | null;
      const link = target?.closest?.("a");
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      // Buttons inside a link (a card's Watchlist button) don't navigate.
      if (target?.closest("button, [role='button']") && link.contains(target.closest("button, [role='button']"))) return;

      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      clearTimers();
      setRun((r) => r + 1);
      setPhase("loading");
      // Never leave the bar hanging if a navigation is abandoned.
      timers.current.push(window.setTimeout(finish, 12_000));
    }

    // Capture phase: Next's <Link> handler runs before a bubbling listener
    // would, and calls preventDefault on every click it routes.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      clearTimers();
    };
  }, [finish]);

  return (
    <AnimatePresence>
      {phase !== "idle" && (
        <m.div
          key={run}
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 origin-left bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)]"
          initial={{ scaleX: 0.06, opacity: 0 }}
          animate={
            phase === "loading"
              ? {
                  // Races ahead, then slows: progress without claiming to know how long.
                  scaleX: 0.85,
                  opacity: 1,
                  transition: { scaleX: { duration: 8, ease: [0.05, 0.8, 0.1, 1] }, opacity: { duration: 0.15, delay: 0.12 } },
                }
              : { scaleX: 1, opacity: 0, transition: { scaleX: { duration: 0.2 }, opacity: { duration: 0.25, delay: 0.15 } } }
          }
          exit={{ opacity: 0 }}
        />
      )}
    </AnimatePresence>
  );
}
