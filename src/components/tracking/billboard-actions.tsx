"use client";

import { useState } from "react";
import * as m from "motion/react-m";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTracking } from "@/lib/tracking/store";
import { toastWithUndo } from "@/components/ui/toaster";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { Swap } from "@/components/motion/swap";
import { haptic } from "@/lib/haptics";
import type { CardItem } from "@/lib/card-item";

/** Primary hero action: add the title to your watchlist. */
export function BillboardActions({ item }: { item: CardItem }) {
  const { ready, inWatchlist, toggleWatchlist } = useTracking();
  const listed = ready && inWatchlist(item.mediaType, item.id);
  // Only animate changes the user makes, not saved state arriving after load.
  const [touched, setTouched] = useState(false);

  function toggle() {
    setTouched(true);
    const added = toggleWatchlist(item.mediaType, item.id);
    haptic();
    toastWithUndo({
      title: added ? "Added to watchlist" : "Removed from watchlist",
      description: item.title,
      onUndo: () => toggleWatchlist(item.mediaType, item.id),
    });
  }

  return (
    <m.button
      onClick={toggle}
      whileTap={{ scale: 0.96 }}
      aria-pressed={listed}
      className={cn(
        "relative inline-flex min-h-[44px] flex-auto items-center justify-center overflow-hidden whitespace-nowrap rounded px-4 py-2.5 text-base font-semibold transition-colors duration-300 sm:flex-none sm:px-8 sm:py-3 sm:text-lg",
        listed
          ? "bg-emerald-500 text-white can-hover:hover:bg-emerald-600"
          : "bg-primary text-primary-foreground can-hover:hover:bg-primary/90"
      )}
    >
      {/* Remounting when saved state arrives shows it without a transition. */}
      <Swap key={String(ready)} state={listed}>
        {listed ? (
          <AnimatedCheck className="h-5 w-5 sm:h-6 sm:w-6" draw={touched} />
        ) : (
          <Plus className="h-5 w-5 sm:h-6 sm:w-6" />
        )}
        {listed ? "On your watchlist" : "Add to watchlist"}
      </Swap>
    </m.button>
  );
}
