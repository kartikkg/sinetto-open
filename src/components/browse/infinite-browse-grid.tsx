"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RotateCw } from "lucide-react";
import { MediaCard } from "@/components/cards/media-card";
import { BROWSE_GRID } from "@/components/browse/grid-classes";
import type { BrowseBatch, BrowseItem, BrowseKind } from "@/lib/browse";

/**
 * A Movies or TV Shows grid that keeps going: the first page comes from the
 * server, and the next one loads as the end of the grid comes near. TMDB's
 * popular lists shift while someone scrolls, so a title already shown is
 * skipped if it turns up again on a later page.
 */
export function InfiniteBrowseGrid({
  kind,
  genreId,
  initial,
}: {
  kind: BrowseKind;
  genreId?: number;
  initial: BrowseBatch;
}) {
  const [items, setItems] = useState<BrowseItem[]>(initial.items);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(initial.totalPages);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const seen = useRef(new Set(initial.items.map((i) => i.id)));
  const inFlight = useRef(false);
  const sentinel = useRef<HTMLDivElement | null>(null);

  const done = page >= totalPages;

  const loadMore = useCallback(async () => {
    if (inFlight.current || done) return;
    inFlight.current = true;
    setLoading(true);
    setError(false);
    try {
      const next = page + 1;
      const query = new URLSearchParams({ kind, page: String(next) });
      if (genreId) query.set("genre", String(genreId));
      const res = await fetch(`/api/browse?${query}`);
      if (!res.ok) throw new Error(String(res.status));
      const batch = (await res.json()) as BrowseBatch;
      const fresh = batch.items.filter((i) => !seen.current.has(i.id));
      for (const i of fresh) seen.current.add(i.id);
      setItems((prev) => [...prev, ...fresh]);
      setTotalPages(batch.totalPages);
      // An empty page means TMDB has nothing further, whatever its count said.
      setPage(batch.items.length === 0 ? Math.max(next, batch.totalPages) : next);
    } catch {
      // The page stays where it was, so a retry asks for the same one again.
      setError(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [done, page, kind, genreId]);

  // Watched again after every append, so a sentinel that's still on screen keeps loading.
  useEffect(() => {
    if (done || error || !sentinel.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: "0px 0px 1200px 0px" }
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [loadMore, done, error, items.length]);

  return (
    <>
      <div className={BROWSE_GRID}>
        {items.map((item) => (
          <MediaCard key={item.id} id={item.id} title={item.title} posterPath={item.posterPath} releaseDate={item.date} rating={item.rating} mediaType={kind} />
        ))}
      </div>

      <div ref={sentinel} aria-hidden className="h-px" />

      <div className="flex min-h-[96px] items-center justify-center py-8" aria-live="polite">
        {error ? (
          <button
            type="button"
            onClick={() => void loadMore()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/20 px-5 text-sm text-white transition-colors can-hover:hover:border-white/40"
          >
            <RotateCw className="h-4 w-4" />
            Couldn&apos;t load more. Retry
          </button>
        ) : loading ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading more" />
        ) : done ? (
          <p className="text-sm text-muted-foreground">That&apos;s the end of the list.</p>
        ) : null}
      </div>
    </>
  );
}
