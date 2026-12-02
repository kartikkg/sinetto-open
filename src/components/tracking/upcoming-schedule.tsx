import Image from "next/image";
import Link from "next/link";
import { CalendarClock, Sparkles, Tv } from "lucide-react";
import { getStillUrl } from "@/lib/tmdb-images";
import { cn } from "@/lib/utils";
import type { UpcomingEntry } from "@/lib/upcoming";

function countdown(days: number) {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7) return `In ${days} days`;
  if (days < 14) return "Next week";
  return `In ${Math.round(days / 7)} weeks`;
}

function formatAirDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function UpcomingSchedule({ entries }: { entries: UpcomingEntry[] }) {
  if (entries.length === 0) return null;

  return (
    <section>
      <div className="mb-4 flex items-center gap-2">
        <CalendarClock className="h-5 w-5 text-primary" />
        <h2 className="text-xl font-semibold">Coming up on your shows</h2>
      </div>

      <ul className="space-y-2">
        {entries.map((e) => (
          <li key={`${e.showExternalId}-${e.seasonNumber}-${e.episodeNumber}`}>
            <Link
              href={`/shows/${e.showExternalId}`}
              className="flex items-center gap-3 rounded border border-white/10 bg-white/[0.03] p-3 transition-colors active:bg-white/10 can-hover:hover:border-white/25 sm:gap-4"
            >
              {/* Still */}
              <div className="relative hidden h-16 w-28 shrink-0 overflow-hidden rounded bg-secondary sm:block">
                {e.stillPath ? (
                  <Image
                    src={getStillUrl(e.stillPath, "w300")}
                    alt={e.episodeName || e.showName}
                    fill
                    className="object-cover"
                    sizes="112px"
                  />
                ) : (
                  <Tv className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold">{e.showName}</p>
                  {e.isSeasonPremiere && (
                    <span className="inline-flex items-center gap-1 rounded-sm bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                      <Sparkles className="h-3 w-3" />
                      Season {e.seasonNumber} premiere
                    </span>
                  )}
                  {e.source === "watchlist" && !e.isSeasonPremiere && (
                    <span className="rounded-sm bg-white/10 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-white/70">
                      On your list
                    </span>
                  )}
                </div>

                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  S{e.seasonNumber}:E{e.episodeNumber}
                  {e.episodeName ? ` · ${e.episodeName}` : ""}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatAirDate(e.airDate)}</p>
              </div>

              <span
                className={cn(
                  "shrink-0 rounded px-2.5 py-1 text-xs font-semibold",
                  e.daysAway === 0
                    ? "bg-primary text-primary-foreground"
                    : e.daysAway <= 7
                      ? "bg-white/15 text-white"
                      : "bg-white/5 text-muted-foreground"
                )}
              >
                {countdown(e.daysAway)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
