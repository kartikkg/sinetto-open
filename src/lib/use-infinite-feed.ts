"use client";

import { useCallback, useRef, useState } from "react";
import type { FeedBatch, FeedItem } from "@/lib/recommendations";

const keyOf = (f: FeedItem) => `${f.item.mediaType}:${f.item.id}`;

/**
 * Accumulates feed batches from /api/recommendations.
 *
 * Batches can repeat titles across pages and tiers, so everything is deduped
 * client-side. A batch that turns out to be all repeats is followed straight
 * away by the next one, so the sentinel never stalls on an empty append.
 */
export function useInfiniteFeed(
  initialItems: FeedItem[],
  initialCursor: string | null,
  { size = 24, maxItems = Infinity }: { size?: number; maxItems?: number } = {}
) {
  const [items, setItems] = useState<FeedItem[]>(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const seen = useRef(new Set(initialItems.map(keyOf)));
  const inFlight = useRef(false);

  const capped = items.length >= maxItems;
  const done = cursor === null || capped;

  const loadMore = useCallback(async () => {
    if (inFlight.current || cursor === null || capped) return;
    inFlight.current = true;
    setLoading(true);
    setError(false);

    let next: string | null = cursor;
    try {
      // Skip past batches that add nothing new, but don't spin forever.
      for (let attempt = 0; attempt < 4 && next !== null; attempt++) {
        const res = await fetch(`/api/recommendations?cursor=${encodeURIComponent(next)}&size=${size}`);
        if (!res.ok) throw new Error(String(res.status));
        const batch = (await res.json()) as FeedBatch;

        const fresh = batch.items.filter((f) => {
          const k = keyOf(f);
          if (seen.current.has(k)) return false;
          seen.current.add(k);
          return true;
        });

        next = batch.nextCursor;
        if (fresh.length > 0) {
          setItems((prev) => [...prev, ...fresh].slice(0, maxItems));
          break;
        }
      }
      setCursor(next);
    } catch {
      // Keep the cursor where it was so a retry resumes from the same place.
      setError(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [cursor, capped, size, maxItems]);

  return { items, loading, error, done, loadMore };
}
