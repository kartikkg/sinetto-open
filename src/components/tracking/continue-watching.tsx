"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { Tv } from "lucide-react";
import { getBackdropUrl, getImageUrl } from "@/lib/tmdb-images";
import type { Resume } from "@/lib/tracking/resumable";

/**
 * Continue Watching: the next episode of each show in progress, at the top
 * of Discover. Loaded in the browser, so the page around it stays cached for
 * everyone; signed out, or with nothing in progress, it shows nothing.
 */
export function ContinueWatchingRow() {
  const { status } = useSession();
  const [items, setItems] = useState<Resume[]>([]);

  useEffect(() => {
    if (status !== "authenticated") {
      setItems([]);
      return;
    }
    let cancelled = false;
    fetch("/api/user/continue-watching")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items: Resume[] }) => {
        if (!cancelled) setItems(data.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  if (items.length === 0) return null;

  return (
    <section className="group/row relative mb-2">
      <h2 className="mb-2 px-4 text-base font-semibold text-[#e5e5e5] sm:px-8 sm:text-xl lg:px-12">Continue Watching</h2>

      <div className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain scrollbar-hide px-4 pb-4 pt-3 sm:px-8 lg:snap-none lg:px-12">
        {items.map((r) => (
          <Link
            key={r.externalId}
            href={`/shows/${r.externalId}`}
            className="group/card relative w-[70vw] max-w-[320px] shrink-0 snap-start transition-transform duration-300 active:scale-[0.97] can-hover:hover:scale-[1.04] sm:w-[44vw] md:w-[30vw] lg:w-[18vw]"
          >
            <div className="backdrop-aspect relative overflow-hidden rounded bg-secondary shadow-lg">
              {r.backdropPath ? (
                <Image src={getBackdropUrl(r.backdropPath, "w780")} alt={r.name} fill className="object-cover" sizes="(max-width: 640px) 70vw, 18vw" />
              ) : r.posterPath ? (
                <Image src={getImageUrl(r.posterPath, "w342")} alt={r.name} fill className="object-cover" sizes="(max-width: 640px) 70vw, 18vw" />
              ) : (
                <Tv className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />

              <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary">
                Up next
              </span>

              <div className="absolute inset-x-0 bottom-0 p-2.5">
                <p className="billboard-text-shadow truncate text-xs font-bold uppercase tracking-wide text-white sm:text-sm">{r.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-white/80">
                  S{r.season}:E{r.episode}
                  {r.episodeName ? ` · ${r.episodeName}` : ""}
                </p>
                {r.percent > 0 && (
                  <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/30">
                    <div className="h-full bg-primary" style={{ width: `${r.percent}%` }} />
                  </div>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
