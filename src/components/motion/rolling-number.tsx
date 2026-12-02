"use client";

import { useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { easeOut } from "@/lib/motion";

const roll = {
  enter: (dir: number) => ({ y: dir > 0 ? "70%" : "-70%", opacity: 0 }),
  center: { y: "0%", opacity: 1 },
  exit: (dir: number) => ({ y: dir > 0 ? "-70%" : "70%", opacity: 0 }),
};

/**
 * A count that rolls to its new value: up when it grows, down when it
 * shrinks, like an odometer. The first value just appears.
 */
export function RollingNumber({ value, className }: { value: number; className?: string }) {
  // Which way it moved, worked out when the value changes.
  const [state, setState] = useState({ value, dir: 0 });
  if (state.value !== value) setState({ value, dir: value > state.value ? 1 : -1 });

  return (
    <span className={cn("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence initial={false} mode="popLayout" custom={state.dir}>
        <m.span
          key={value}
          custom={state.dir}
          variants={roll}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.28, ease: easeOut }}
          className="inline-block"
        >
          {value.toLocaleString("en-GB")}
        </m.span>
      </AnimatePresence>
    </span>
  );
}
