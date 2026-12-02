import type { Transition } from "motion/react";

/** Buttons, toggles and indicators: quick, with a hint of settle. */
export const snappy = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } satisfies Transition;

/** Panels, sheets and larger surfaces. */
export const gentle = { type: "spring", stiffness: 300, damping: 32 } satisfies Transition;

/** Fades and reveals. */
export const easeOut = [0.22, 1, 0.36, 1] as const;

/** Delay between items in a cascade, e.g. episodes checking off in turn. */
export const STAGGER = 0.045;
