"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Trash2 } from "lucide-react";
import { useTracking, mediaKey } from "@/lib/tracking/store";
import { NfGrid } from "@/components/netflix/nf-grid";
import type { CardItem } from "@/lib/card-item";

export function LocalWatchlist() {
  const { ready, watchlistKeys, watchedMovieIds, trackedShowIds, clearAll } = useTracking();
  const [items, setItems] = useState<CardItem[] | null>(null);

  // Keys are stored on-device as bare ids, so titles come from the provider.
  const keys = [
    ...watchlistKeys,
    ...watchedMovieIds.map((id) => mediaKey("movie", id)),
    ...trackedShowIds.map((id) => mediaKey("tv", id)),
  ];
  const unique = [...new Set(keys)];
  const cacheKey = unique.join(",");

  useEffect(() => {
    if (!ready) return;
    if (unique.length === 0) {
      setItems([]);
      return;
    }

    let cancelled = false;
    // /api/resolve takes at most 24 keys per request.
    const chunks: string[][] = [];
    for (let i = 0; i < unique.length; i += 24) chunks.push(unique.slice(i, i + 24));

    (async () => {
      const resolved: CardItem[] = [];
      for (const chunk of chunks) {
        try {
          const res = await fetch(`/api/resolve?keys=${encodeURIComponent(chunk.join(","))}`);
          const data = (await res.json()) as { items?: CardItem[] };
          resolved.push(...(data.items ?? []));
        } catch {
          // Show whatever resolved; a failed chunk shouldn't blank the whole list.
        }
        if (cancelled) return;
      }
      if (!cancelled) setItems(resolved);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cacheKey]);

  if (!ready || items === null) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="backdrop-aspect skeleton rounded" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="py-20 text-center">
        <Bookmark className="mx-auto h-12 w-12 text-muted-foreground" />
        <h2 className="mt-4 text-xl font-semibold">Your list is empty</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Add titles with the <Bookmark className="inline h-3.5 w-3.5" /> button on any card.
        </p>
        <Link href="/discover" className="mt-4 inline-block font-medium text-white hover:underline">
          Find something to watch →
        </Link>
      </div>
    );
  }

  const listedKeys = new Set(watchlistKeys);
  const listed = items.filter((i) => listedKeys.has(mediaKey(i.mediaType, i.id)));
  const started = items.filter((i) => !listedKeys.has(mediaKey(i.mediaType, i.id)));

  return (
    <div className="space-y-12">
      {listed.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">My List ({listed.length})</h2>
          <NfGrid items={listed} />
        </section>
      )}

      {started.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-semibold">Watching &amp; Watched ({started.length})</h2>
          <NfGrid items={started} />
        </section>
      )}

      <button
        onClick={() => {
          if (confirm("Clear all locally tracked titles and episode progress?")) clearAll();
        }}
        className="inline-flex min-h-[40px] items-center gap-2 rounded border border-white/20 px-4 text-sm text-white/70 transition-colors can-hover:hover:border-white/40 can-hover:hover:text-white"
      >
        <Trash2 className="h-4 w-4" />
        Clear tracking data
      </button>
    </div>
  );
}
