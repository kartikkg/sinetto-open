import Image from "next/image";
import Link from "next/link";
import { Flame, Repeat, Trophy } from "lucide-react";
import type { Insights } from "@/lib/insights";
import { getImageUrl } from "@/lib/tmdb-images";
import { formatWatchTime } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Card({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 rounded-2xl border border-border bg-card p-5 ${className}`}>
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

function Bar({ label, value, share, index }: { label: string; value: string; share: number; index: number }) {
  return (
    <li className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm">
      <span className="truncate">{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-white/10">
        <span className="grow-x block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.round(share * 100))}%`, ["--i" as string]: index }} />
      </span>
      <span className="text-right tabular-nums text-muted-foreground">{value}</span>
    </li>
  );
}

/** Heat levels for a day's count, relative to the busiest day. */
function level(count: number, max: number) {
  if (count === 0 || max === 0) return "bg-white/[0.06]";
  const r = count / max;
  return r > 0.75 ? "bg-primary" : r > 0.5 ? "bg-primary/75" : r > 0.25 ? "bg-primary/50" : "bg-primary/25";
}

export function Heatmap({ days, max }: { days: Insights["heatmap"]; max: number }) {
  return (
    // Right-to-left scrolling makes a narrow screen open on the latest weeks; the grid itself stays left to right.
    <div className="overflow-x-auto scrollbar-hide [direction:rtl]">
      <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px] [direction:ltr]" role="img" aria-label="Titles logged each day over the last year">
        {days.map((d) => (
          <span key={d.date} title={`${d.date}: ${d.count} logged`} className={`h-[11px] w-[11px] rounded-[2px] ${level(d.count, max)}`} />
        ))}
      </div>
    </div>
  );
}

export function InsightsView({ data }: { data: Insights }) {
  const yearMax = Math.max(1, ...data.years.map((y) => y.minutes));
  const weekdayMax = Math.max(1, ...data.weekdays);
  const ratingMax = Math.max(1, ...data.ratings);
  const favouriteDay = data.weekdays.indexOf(Math.max(...data.weekdays));

  return (
    // minmax(0, 1fr): a plain grid column would widen to fit the year-long heatmap instead of letting it scroll.
    <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <Card title="The last year" className="lg:col-span-2">
        <Heatmap days={data.heatmap} max={data.heatmapMax} />
        <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <span className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-primary" /> Current streak <strong className="tabular-nums">{data.streak.current}</strong> {data.streak.current === 1 ? "day" : "days"}
          </span>
          <span className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-primary" /> Longest streak <strong className="tabular-nums">{data.streak.longest}</strong> {data.streak.longest === 1 ? "day" : "days"}
          </span>
          {data.rewatches > 0 && (
            <span className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-primary" /> <strong className="tabular-nums">{data.rewatches}</strong> rewatches logged
            </span>
          )}
        </div>
      </Card>

      <Card title="Every year">
        {data.years.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing logged yet.</p>
        ) : (
          <ul className="space-y-2.5">
            {data.years.map((y, i) => (
              <Bar key={y.year} index={i} label={String(y.year)} value={formatWatchTime(y.minutes)} share={y.minutes / yearMax} />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Top genres">
        {data.genres.length === 0 ? (
          <p className="text-sm text-muted-foreground">Genres show up as you watch.</p>
        ) : (
          <ul className="space-y-2.5">
            {data.genres.map((g, i) => (
              <Bar key={g.name} index={i} label={g.name} value={`${Math.round(g.share * 100)}%`} share={g.share / (data.genres[0]?.share || 1)} />
            ))}
          </ul>
        )}
      </Card>

      <Card title="When you watch">
        <div className="flex h-32 items-end gap-2">
          {data.weekdays.map((count, i) => (
            <div key={WEEKDAYS[i]} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
              <span
                className={`w-full origin-bottom rounded-t ${i === favouriteDay && count > 0 ? "bg-primary" : "bg-primary/35"}`}
                style={{ height: `${Math.max(4, Math.round((count / weekdayMax) * 100))}%` }}
                title={`${count} logged on ${WEEKDAYS[i]}`}
              />
              <span className="text-xs text-muted-foreground">{WEEKDAYS[i]}</span>
            </div>
          ))}
        </div>
        {data.weekdays[favouriteDay] > 0 && <p className="mt-3 text-sm text-muted-foreground">You log the most on {["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][favouriteDay]}.</p>}
      </Card>

      <Card title="How you rate">
        {data.ratingCount === 0 ? (
          <p className="text-sm text-muted-foreground">Rate a few titles to see your spread.</p>
        ) : (
          <>
            <div className="flex h-32 items-end gap-1.5">
              {data.ratings.map((count, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="w-full rounded-t bg-amber-400/70" style={{ height: `${Math.max(4, Math.round((count / ratingMax) * 100))}%` }} title={`${count} rated ${(i + 1) / 2} stars`} />
                  <span className="text-[10px] text-muted-foreground">{(i + 1) % 2 === 0 ? `${(i + 1) / 2}★` : ""}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{data.ratingCount} ratings</p>
          </>
        )}
      </Card>

      {data.topSeries.length > 0 && (
        <Card title="Series that took the most time" className="lg:col-span-2">
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {data.topSeries.map((s) => (
              <li key={s.id}>
                <Link href={`/shows/${s.id}`} className="group block">
                  <span className="relative block aspect-[2/3] overflow-hidden rounded bg-secondary">
                    {s.posterPath && <Image src={getImageUrl(s.posterPath, "w185")} alt={s.name} fill sizes="120px" className="object-cover transition-transform group-hover:scale-105" />}
                  </span>
                  <span className="mt-1.5 block truncate text-xs font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">{formatWatchTime(s.minutes)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
