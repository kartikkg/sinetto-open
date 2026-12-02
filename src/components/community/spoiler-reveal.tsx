"use client";

import { useState } from "react";
import * as m from "motion/react-m";
import { EyeOff } from "lucide-react";
import { easeOut } from "@/lib/motion";

/** Hides a post marked as a spoiler until the reader asks to see it. */
export function SpoilerReveal({ children, spoiler }: { children: React.ReactNode; spoiler: boolean }) {
  const [shown, setShown] = useState(!spoiler);
  if (shown) {
    return (
      <m.div initial={spoiler ? { opacity: 0, filter: "blur(10px)" } : false} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ duration: 0.5, ease: easeOut }}>
        {children}
      </m.div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      className="flex w-full items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-left text-sm text-amber-300 hover:bg-amber-400/10"
    >
      <EyeOff className="h-4 w-4 shrink-0" aria-hidden /> Spoilers. <span className="underline">Show the post</span>
    </button>
  );
}
