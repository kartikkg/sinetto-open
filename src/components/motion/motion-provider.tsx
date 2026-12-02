"use client";

import { LazyMotion, MotionConfig } from "motion/react";

// The animation engine (springs, gestures, drag, layout) is fetched as its own
// chunk after hydration, so pages only ship the small `m` components up front.
const loadFeatures = () => import("./features").then((mod) => mod.default);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    // `strict` makes a stray full `motion.*` import an error instead of quietly
    // bundling the whole library back in; use `m` from "motion/react-m".
    <LazyMotion features={loadFeatures} strict>
      {/* People who ask their OS for less motion get instant state changes. */}
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
