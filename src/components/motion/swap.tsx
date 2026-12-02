"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { easeOut } from "@/lib/motion";

/**
 * Cross-fades content when `state` changes: a button's icon and label rolling
 * from "Add to watchlist" to "On your watchlist". The parent needs
 * `position: relative`, since the outgoing content is lifted out of flow.
 */
export function Swap({
  state,
  children,
  className,
}: {
  state: string | number | boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.span
        key={String(state)}
        className={cn("inline-flex items-center gap-2", className)}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2, ease: easeOut }}
      >
        {children}
      </m.span>
    </AnimatePresence>
  );
}
