"use client";

import * as m from "motion/react-m";
import { easeOut } from "@/lib/motion";

/**
 * A check mark that draws itself in, for the moment something becomes watched.
 * Pass `draw={false}` for state that was already true when the page loaded, so
 * a season of watched episodes doesn't replay the animation on every visit.
 */
export function AnimatedCheck({
  className,
  draw = true,
  delay = 0,
}: {
  className?: string;
  draw?: boolean;
  delay?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <m.path
        d="M4.5 12.75l4.5 4.5 10.5-10.5"
        initial={draw ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{
          pathLength: { duration: 0.32, ease: easeOut, delay },
          opacity: { duration: 0.01, delay },
        }}
      />
    </svg>
  );
}
