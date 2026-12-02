"use client";

import { Fragment, useEffect, useRef } from "react";
import { Loader2, RotateCw } from "lucide-react";
import { NfCard } from "@/components/netflix/nf-card";
import { useInfiniteFeed } from "@/lib/use-infinite-feed";
import type { FeedItem } from "@/lib/recommendations";

export function InfiniteFeedGrid({
  initialItems,
  initialCursor,
}: {
  initialItems: FeedItem[];
  initialCursor: string | null;
}) {
  const { items, loading, error, done, loadMore } = useInfiniteFeed(initialItems, initialCursor, {
    size: 24,
  });
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Re-observe after every append so a sentinel that's still on screen fires again.
  useEffect(() => {
    if (done || error || !sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: "0px 0px 1200px 0px" }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loadMore, done, error, items.length]);

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((f, i) => (
          <Fragment key={`${f.item.mediaType}-${f.item.id}`}>
            {/* Mark the switch from personal recommendations to broader matches. */}
            {f.tier === "similar" && items[i - 1]?.tier !== "similar" && (
              <div className="col-span-full mb-1 mt-8 border-t border-white/10 pt-6">
                <h2 className="text-lg font-semibold">More in the same vein</h2>
                <p className="text-sm text-muted-foreground">
                  You&apos;ve reached the end of your closest matches — these share genres with
                  what you watch.
                </p>
              </div>
            )}
            <NfCard item={f.item} className="w-full" layout="grid" />
          </Fragment>
        ))}
      </div>

      <div ref={sentinelRef} aria-hidden className="h-px" />

      <div className="flex min-h-[96px] items-center justify-center py-8" aria-live="polite">
        {error ? (
          <button
            onClick={() => void loadMore()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded border border-white/20 px-5 text-sm text-white transition-colors can-hover:hover:border-white/40"
          >
            <RotateCw className="h-4 w-4" />
            Couldn&apos;t load more — retry
          </button>
        ) : loading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : done ? (
          <p className="text-sm text-muted-foreground">
            That&apos;s everything for now. Watch or save a few more titles to widen your feed.
          </p>
        ) : null}
      </div>
    </>
  );
}
