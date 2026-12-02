import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import { Play } from "lucide-react";

/** The way into Wrapped from the statistics page: this year up front, earlier years beside it. */
export function WrappedBanner({
  years,
  currentYear: current,
  minutesThisYear,
}: {
  years: number[];
  /** The viewer's current year, in their time zone. */
  currentYear: number;
  minutesThisYear: number;
}) {
  if (years.length === 0) return null;
  const [latest, ...earlier] = years;

  return (
    <section className="relative mb-10 overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500 via-orange-600 to-rose-700 p-6 text-white sm:p-8">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-black/20 blur-3xl" />

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/80">{APP_NAME} Wrapped</p>
          <h2 className="mt-2 text-4xl font-black tracking-tight sm:text-5xl">Your {latest}</h2>
          <p className="mt-2 max-w-md text-white/90">
            {latest === current && minutesThisYear > 0
              ? `${Math.max(1, Math.round(minutesThisYear / 60)).toLocaleString()} hours so far — see your top series, genres and viewing personality.`
              : "Your top series, genres, biggest binge and viewing personality."}
          </p>
        </div>

        <Link
          href={latest === current ? "/statistics/wrapped" : `/statistics/wrapped?year=${latest}`}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 self-start rounded-full bg-white px-6 font-bold text-black transition-transform active:scale-[0.97] sm:self-auto"
        >
          <Play className="h-5 w-5 fill-current" /> Play your {latest}
        </Link>
      </div>

      {earlier.length > 0 && (
        <nav aria-label="Earlier years" className="relative mt-6 flex flex-wrap gap-2">
          {earlier.map((year) => (
            <Link
              key={year}
              href={`/statistics/wrapped?year=${year}`}
              className="rounded-full border border-white/40 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors can-hover:hover:bg-white/15"
            >
              {year}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
