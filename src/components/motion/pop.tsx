"use client";

import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { easeOut } from "@/lib/motion";

/** Where the sparks fly: six directions, a little uneven so it doesn't look stamped. */
const SPARKS = [0, 58, 124, 180, 236, 302].map((deg, i) => ({
  x: Math.cos((deg * Math.PI) / 180) * (i % 2 ? 15 : 18),
  y: Math.sin((deg * Math.PI) / 180) * (i % 2 ? 15 : 18),
}));

/**
 * Springs its icon in each time `trigger` goes up, with an optional ring that
 * bursts outward — a heart being favourited, a bookmark being saved — and
 * optional sparks flying off it. At 0 nothing animates, so state that loads
 * with the page just appears.
 */
export function Pop({
  trigger,
  burstClassName,
  sparkClassName,
  children,
}: {
  trigger: number;
  /** Colour classes for the burst ring, e.g. "border-rose-400". Omit for no ring. */
  burstClassName?: string;
  /** Colour classes for sparks, e.g. "bg-rose-400". Omit for none. */
  sparkClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <span className="relative inline-flex">
      <m.span
        key={trigger}
        className="inline-flex"
        initial={trigger ? { scale: 0.4 } : false}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 650, damping: 13 }}
      >
        {children}
      </m.span>
      {trigger > 0 && burstClassName && (
        <m.span
          key={`burst-${trigger}`}
          aria-hidden
          className={cn("pointer-events-none absolute inset-0 rounded-full border-2", burstClassName)}
          initial={{ scale: 0.6, opacity: 0.8 }}
          animate={{ scale: 2.4, opacity: 0 }}
          transition={{ duration: 0.55, ease: easeOut }}
        />
      )}
      {trigger > 0 &&
        sparkClassName &&
        SPARKS.map((to, i) => (
          <m.span
            key={`spark-${trigger}-${i}`}
            aria-hidden
            className={cn("pointer-events-none absolute left-1/2 top-1/2 -ml-[2px] -mt-[2px] h-1 w-1 rounded-full", sparkClassName)}
            initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
            animate={{ x: to.x, y: to.y, scale: 0.2, opacity: 0 }}
            transition={{ duration: 0.5, ease: easeOut, delay: 0.04 }}
          />
        ))}
    </span>
  );
}
