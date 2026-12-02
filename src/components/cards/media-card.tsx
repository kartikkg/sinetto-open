"use client";

import { useState } from "react";
import { useAmbient } from "@/components/ambient/ambient-stage";
import Image from "next/image";
import Link from "next/link";
import { Star, Plus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { getImageUrl } from "@/lib/tmdb-images";
import { formatYear, formatRating } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface MediaCardProps {
  id: number;
  title: string;
  posterPath: string | null;
  releaseDate?: string;
  rating?: number;
  mediaType: "movie" | "tv";
  className?: string;
  inWatchlist?: boolean;
  isWatched?: boolean;
  onWatchlistToggle?: () => void;
}

export function MediaCard({
  id,
  title,
  posterPath,
  releaseDate,
  rating,
  mediaType,
  className,
  inWatchlist,
  isWatched,
  onWatchlistToggle,
}: MediaCardProps) {
  const href = mediaType === "movie" ? `/movies/${id}` : `/shows/${id}`;
  const year = formatYear(releaseDate);
  // The poster's glow loads on the first mouse hover, not with every card.
  const [glow, setGlow] = useState(false);
  // Hovering also relights the page in this poster's colours.
  const ambient = useAmbient();
  const hover = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    setGlow(true);
    if (posterPath) ambient?.(getImageUrl(posterPath, "w185"));
  };

  return (
    <div className={cn("group relative isolate", className)} onPointerEnter={hover}>
      <Link href={href} className="block transition-transform duration-300 ease-out can-hover:group-hover:-translate-y-1">
        {glow && posterPath && (
          <div aria-hidden className="card-glow">
            <Image src={getImageUrl(posterPath, "w185")} alt="" fill unoptimized sizes="185px" className="rounded-xl object-cover" />
          </div>
        )}
        {/* Poster */}
        <div className="poster-aspect relative overflow-hidden rounded-xl bg-secondary shadow-lg ring-1 ring-white/5">
          {posterPath ? (
            <Image
              src={getImageUrl(posterPath, "w342")}
              alt={title}
              fill
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              sizes="(max-width: 640px) 40vw, (max-width: 1024px) 25vw, 16vw"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-secondary">
              <span className="text-muted-foreground text-xs text-center px-2">{title}</span>
            </div>
          )}

          {/* Hover overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <div className="absolute bottom-0 left-0 right-0 p-3">
              <span className="text-xs font-semibold text-white">View details →</span>
            </div>
          </div>

          {/* Status badges */}
          {isWatched && (
            <div className="absolute top-2 left-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 shadow">
                <Check className="h-3.5 w-3.5 text-white" />
              </div>
            </div>
          )}

          {/* Rating */}
          {rating != null && rating > 0 && (
            <div className="absolute top-2 right-2">
              <Badge variant="secondary" className="gap-1 px-1.5 py-0.5 text-[10px] bg-black/70 border-0">
                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                {formatRating(rating)}
              </Badge>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="mt-2 space-y-0.5">
          <p className="text-sm font-medium leading-tight line-clamp-2 group-hover:text-primary transition-colors">
            {title}
          </p>
          <p className="text-xs text-muted-foreground">{year}</p>
        </div>
      </Link>

      {/* Watchlist button */}
      {onWatchlistToggle && (
        <button
          onClick={(e) => { e.preventDefault(); onWatchlistToggle(); }}
          className={cn(
            "absolute top-2 right-2 h-7 w-7 items-center justify-center rounded-full border shadow transition-all",
            "opacity-0 group-hover:opacity-100",
            inWatchlist
              ? "bg-primary border-primary text-primary-foreground"
              : "bg-black/50 border-white/20 text-white hover:bg-primary hover:border-primary"
          )}
          style={{ display: "flex" }}
          aria-label={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
        >
          {inWatchlist ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}

// Skeleton version
export function MediaCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="poster-aspect skeleton rounded-xl" />
      <div className="space-y-1">
        <div className="h-3.5 skeleton rounded w-4/5" />
        <div className="h-3 skeleton rounded w-2/5" />
      </div>
    </div>
  );
}
