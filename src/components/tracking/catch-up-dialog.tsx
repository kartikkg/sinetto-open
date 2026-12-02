"use client";

import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, ListChecks, X } from "lucide-react";
import { gentle } from "@/lib/motion";

export interface CatchUpTarget {
  season: number;
  episode: number;
  /** Unwatched episodes at or before the target, in air order. */
  pending: Array<{ season: number; episode: number }>;
}

function useIsDesktop() {
  // Read synchronously so the first open already uses the right animation.
  // Nothing is rendered until the dialog opens, so the server's `false` can't
  // cause a hydration mismatch.
  const [desktop, setDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches
  );
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return desktop;
}

/**
 * Asks whether marking an episode means everything before it was watched too.
 * A bottom sheet on phones (drag it down to dismiss), a centred dialog on
 * larger screens. Radix supplies focus trapping, Escape and screen-reader
 * semantics; Motion supplies the entrance and exit.
 */
export function CatchUpDialog({
  target,
  onOnlyThis,
  onMarkThrough,
  onCancel,
}: {
  target: CatchUpTarget | null;
  onOnlyThis: () => void;
  onMarkThrough: () => void;
  onCancel: () => void;
}) {
  const desktop = useIsDesktop();
  const primary = useRef<HTMLButtonElement>(null);

  // Radix returns focus to a Dialog.Trigger on close; this dialog is opened
  // from an episode's button instead, so remember that and go back to it.
  const opener = useRef<HTMLElement | null>(null);
  const open = target !== null;
  useEffect(() => {
    if (open) opener.current = document.activeElement as HTMLElement | null;
  }, [open]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onCancel()}>
      <AnimatePresence>
        {target && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <m.div
                className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </DialogPrimitive.Overlay>

            <div className="pointer-events-none fixed inset-0 z-[61] flex items-end justify-center sm:items-center sm:p-4">
              <DialogPrimitive.Content
                asChild
                forceMount
                onOpenAutoFocus={(e) => {
                  // Land on the likely answer rather than the close button.
                  e.preventDefault();
                  primary.current?.focus();
                }}
                onCloseAutoFocus={(e) => {
                  e.preventDefault();
                  opener.current?.focus({ preventScroll: true });
                }}
              >
                <m.div
                  className="pointer-events-auto relative w-full max-w-md rounded-t-2xl border border-white/10 bg-popover p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl outline-none sm:rounded-xl sm:pb-6"
                  initial={desktop ? { opacity: 0, scale: 0.94, y: 8 } : { y: "100%" }}
                  animate={desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
                  exit={desktop ? { opacity: 0, scale: 0.96, y: 4 } : { y: "100%" }}
                  transition={gentle}
                  drag={desktop ? false : "y"}
                  dragConstraints={{ top: 0, bottom: 0 }}
                  dragElastic={{ top: 0, bottom: 0.6 }}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 90 || info.velocity.y > 600) onCancel();
                  }}
                >
                  {!desktop && <div aria-hidden className="mx-auto -mt-2 mb-4 h-1 w-10 rounded-full bg-white/25" />}

                  <DialogPrimitive.Close
                    aria-label="Close"
                    className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition-colors can-hover:hover:bg-white/10 can-hover:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </DialogPrimitive.Close>

                  <DialogPrimitive.Title className="pr-8 text-lg font-bold text-white">
                    Caught up through S{target.season}:E{target.episode}?
                  </DialogPrimitive.Title>

                  <DialogPrimitive.Description className="mt-2 text-sm leading-relaxed text-white/70">
                    You haven&apos;t marked{" "}
                    <span className="font-semibold text-white">
                      {target.pending.length - 1} earlier episode{target.pending.length === 2 ? "" : "s"}
                    </span>{" "}
                    as watched. Mark everything up to and including{" "}
                    <span className="font-semibold text-white">
                      S{target.season}:E{target.episode}
                    </span>
                    , or just this one?
                  </DialogPrimitive.Description>

                  <div className="mt-6 flex flex-col gap-2">
                    <button
                      ref={primary}
                      onClick={onMarkThrough}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded bg-white px-5 text-sm font-semibold text-black transition-[background-color,transform] active:scale-[0.98] can-hover:hover:bg-white/80"
                    >
                      <ListChecks className="h-4 w-4" />
                      Mark all {target.pending.length} as watched
                    </button>

                    <button
                      onClick={onOnlyThis}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded bg-[#6d6d6eb3] px-5 text-sm font-semibold text-white transition-[background-color,transform] active:scale-[0.98] can-hover:hover:bg-[#6d6d6e66]"
                    >
                      <Check className="h-4 w-4" />
                      Only this episode
                    </button>
                  </div>
                </m.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
