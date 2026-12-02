"use client";

import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { easeOut } from "@/lib/motion";

/** A number that rolls up from zero when it appears. */
export function CountUp({
  value,
  format = (n) => Math.round(n).toLocaleString(),
  duration = 1.6,
  delay = 0.2,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = format(value);
      return;
    }
    const controls = animate(0, value, {
      duration,
      delay,
      ease: easeOut,
      onUpdate: (n) => {
        el.textContent = format(n);
      },
    });
    return () => controls.stop();
    // `format` is expected to be stable in meaning; restarting on identity would replay the roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, delay, reduce]);

  return (
    <>
      {/* Screen readers get the final figure once, not every frame of the roll. */}
      <span className="sr-only">{format(value)}</span>
      <span ref={ref} aria-hidden className="tabular-nums">
        {format(reduce ? value : 0)}
      </span>
    </>
  );
}
