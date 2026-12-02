import Image from "next/image";
import Link from "next/link";
import { ChevronRight, Calendar, Layers } from "lucide-react";
import { getImageUrl } from "@/lib/tmdb-images";
import { formatYear } from "@/lib/utils";
import type { SeasonSummary } from "@/types";

interface SeasonsListProps {
  seasons: SeasonSummary[];
  showId: string;
}

export function SeasonsList({ seasons, showId }: SeasonsListProps) {
  if (!seasons || seasons.length === 0) {
    return <p className="text-muted-foreground text-sm">No season information available.</p>;
  }

  return (
    <div className="space-y-2">
      {seasons.map((season) => (
        <div
          key={season.seasonNumber}
          className="rounded-xl border border-border bg-card overflow-hidden"
        >
          <div className="flex items-center gap-4 p-4">
            {/* Season poster */}
            <div className="relative w-12 h-16 rounded-lg overflow-hidden bg-secondary shrink-0">
              {season.posterPath ? (
                <Image
                  src={getImageUrl(season.posterPath, "w185")}
                  alt={season.name || `Season ${season.seasonNumber}`}
                  fill
                  className="object-cover"
                  sizes="48px"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-xs text-muted-foreground font-bold">
                  S{season.seasonNumber}
                </div>
              )}
            </div>

            {/* Season info */}
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-sm">
                {season.name || `Season ${season.seasonNumber}`}
              </h3>
              <div className="flex items-center gap-3 mt-0.5">
                {season.airDate && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {formatYear(season.airDate)}
                  </span>
                )}
                {season.episodeCount > 0 && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    {season.episodeCount} episodes
                  </span>
                )}
              </div>
              {season.overview && (
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{season.overview}</p>
              )}
            </div>

            {/* View episodes link */}
            <Link
              href={`/shows/${showId}/season/${season.seasonNumber}`}
              className="shrink-0 flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Episodes
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
