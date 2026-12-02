"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { NfCard } from "./nf-card";
import type { CardSummary } from "@/lib/card-item";
import { cn } from "@/lib/utils";

// Enough to fill the first screen and a scroll's worth past it at every
// breakpoint. The rest render once the user heads toward the end of the row.
const INITIAL_CARDS = 8;

export function NfRow({
  title,
  items,
  viewAllHref,
  viewAllLabel = "Explore All",
  onNearEnd,
  trailing,
  animateFrom,
}: {
  title: string;
  items: CardSummary[];
  viewAllHref?: string;
  viewAllLabel?: string;
  /** Called when the user scrolls close to the end, to load more items. */
  onNearEnd?: () => void;
  /** Rendered after the last card — a spinner, retry button or link. */
  trailing?: React.ReactNode;
  /** Cards from this index on were loaded while swiping, and ease in as they arrive. */
  animateFrom?: number;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // A home page has half a dozen rows of 20; most people never scroll most of
  // them sideways, so only the first few cards are sent and hydrated up front.
  const [expanded, setExpanded] = useState(items.length <= INITIAL_CARDS);
  const visible = expanded ? items : items.slice(0, INITIAL_CARDS);
  const watchEnd = !expanded || Boolean(onNearEnd);

  // Re-observing whenever the item count changes makes the observer report the
  // sentinel's current visibility again, so a short append that leaves the end
  // still on screen triggers the next load instead of stalling.
  useEffect(() => {
    if (!watchEnd || !sentinelRef.current || !scrollerRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (!expanded) setExpanded(true);
        else onNearEnd?.();
      },
      {
        root: scrollerRef.current,
        // Loading more starts about a screen before the real end. Expanding is
        // cheap, so it waits until the user has actually scrolled; a full
        // screen of margin would reach the 8th card on wide screens at once.
        rootMargin: expanded ? "0px 100% 0px 0px" : "0px 25% 0px 0px",
      }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [watchEnd, expanded, onNearEnd, items.length]);

  function scrollBy(direction: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    if (direction === 1) setExpanded(true);
    el.scrollBy({ left: direction * el.clientWidth * 0.85, behavior: "smooth" });
  }

  return (
    <section className="group/row relative">
      <div className="mb-2 flex items-baseline gap-3 px-4 sm:px-8 lg:px-12">
        <h2 className="text-base font-semibold text-[#e5e5e5] sm:text-xl">{title}</h2>
        {viewAllHref && (
          <Link
            href={viewAllHref}
            // Touch devices have no hover, so the link is always visible there.
            // Padding cancelled by margin: a taller target on phones, same layout.
            className="-my-2 flex items-center gap-0.5 py-2 text-xs font-semibold text-[#54b9c5] opacity-0 transition-opacity group-hover/row:opacity-100 touch:opacity-100"
          >
            {viewAllLabel} <ChevronRight className="h-3 w-3" />
          </Link>
        )}
      </div>

      <div className="relative">
        {/* Left arrow */}
        <button
          onClick={() => scrollBy(-1)}
          aria-label="Scroll left"
          className="absolute left-0 top-0 z-30 hidden h-full w-10 items-center justify-center bg-black/50 opacity-0 transition-opacity hover:bg-black/70 group-hover/row:opacity-100 lg:flex"
        >
          <ChevronLeft className="h-7 w-7 text-white" />
        </button>

        <div
          ref={scrollerRef}
          className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain scrollbar-hide px-4 pb-6 pt-3 sm:px-8 lg:snap-none lg:px-12"
        >
          {visible.map((item, i) => (
            <NfCard
              key={`${item.mediaType}-${item.id}`}
              item={item}
              className={cn(
                "w-[70vw] max-w-[320px] snap-start sm:w-[44vw] md:w-[30vw] lg:w-[18vw]",
                animateFrom !== undefined &&
                  i >= animateFrom &&
                  "animate-in fade-in slide-in-from-right-4 fill-mode-both duration-500 motion-reduce:animate-none"
              )}
            />
          ))}
          {expanded && trailing}
          {watchEnd && <div ref={sentinelRef} aria-hidden className="w-px shrink-0" />}
        </div>

        {/* Right arrow */}
        <button
          onClick={() => scrollBy(1)}
          aria-label="Scroll right"
          className="absolute right-0 top-0 z-30 hidden h-full w-10 items-center justify-center bg-black/50 opacity-0 transition-opacity hover:bg-black/70 group-hover/row:opacity-100 lg:flex"
        >
          <ChevronRight className="h-7 w-7 text-white" />
        </button>
      </div>
    </section>
  );
}
