"use client";
import { APP_NAME } from "@/lib/brand";

import Image from "next/image";
import * as m from "motion/react-m";
import type { Variants } from "motion/react";
import { Check, Clapperboard, Flame, Loader2, Share2, RotateCcw, Sparkles, Tv } from "lucide-react";
import { getBackdropUrl, getImageUrl } from "@/lib/tmdb-images";
import { easeOut } from "@/lib/motion";
import type { WrappedData, WrappedTitle } from "@/lib/wrapped";
import { SHARE_THEMES, type ShareTheme } from "@/lib/share-themes";
import { CountUp } from "./count-up";

/* ── Shared building blocks ─────────────────────────────────────────────── */

const stack: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.14, delayChildren: 0.15 } },
};

const rise: Variants = {
  hidden: { opacity: 0, y: 28 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: easeOut } },
};

function Stack({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <m.div variants={stack} initial="hidden" animate="shown" className={className}>
      {children}
    </m.div>
  );
}

function Rise({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <m.div variants={rise} className={className} style={style}>
      {children}
    </m.div>
  );
}

const Kicker = ({ children }: { children: React.ReactNode }) => (
  <Rise className="text-sm font-bold uppercase tracking-[0.2em] text-white/70">{children}</Rise>
);

const Big = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <Rise className={`text-5xl font-black leading-[0.95] tracking-tight sm:text-6xl ${className}`}>{children}</Rise>
);

function Poster({ title, className = "" }: { title: WrappedTitle; className?: string }) {
  return (
    <div className={`poster-aspect relative overflow-hidden rounded-xl bg-white/10 shadow-2xl ring-1 ring-white/15 ${className}`}>
      {title.posterPath && <Image src={getImageUrl(title.posterPath, "w342")} alt={title.name} fill className="object-cover" sizes="(max-width: 640px) 50vw, 240px" />}
    </div>
  );
}

export const hours = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60).toLocaleString()} hrs`);
const monthName = (year: number, index: number, style: "long" | "short" = "long") =>
  new Date(Date.UTC(year, index, 1)).toLocaleString("en", { month: style, timeZone: "UTC" });
/** "March 8" for a "YYYY-MM-DD" date that's already the viewer's (see getWrapped). */
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en", { month: "long", day: "numeric", timeZone: "UTC" });

/* ── Slides ─────────────────────────────────────────────────────────────── */

export interface Slide {
  id: string;
  /** Tailwind gradient for the slide's backdrop. */
  tone: string;
  render: () => React.ReactNode;
}

export interface SummaryActions {
  onShare: () => void;
  onReplay: () => void;
  /** The share card's look, previewed on the summary slide. */
  theme: ShareTheme;
  onTheme: (theme: ShareTheme) => void;
  sharing: boolean;
}

export function buildSlides(d: WrappedData, actions: SummaryActions): Slide[] {
  const slides: Slide[] = [];

  slides.push({
    id: "intro",
    tone: "from-amber-500 via-orange-600 to-rose-700",
    render: () => (
      <Stack className="space-y-5">
        <Kicker>{APP_NAME} Wrapped</Kicker>
        <Rise>
          <span className="block text-[7rem] font-black leading-none tracking-tighter sm:text-[9rem]">{d.year}</span>
        </Rise>
        <Rise className="max-w-xs text-xl font-semibold text-white/90">
          {d.partial ? "Your year so far, in stories." : "Your year, in stories."} Let&apos;s rewind.
        </Rise>
      </Stack>
    ),
  });

  slides.push({
    id: "time",
    tone: "from-indigo-600 via-violet-700 to-fuchsia-800",
    render: () => (
      <Stack className="space-y-6">
        <Kicker>You spent</Kicker>
        <Big className="text-7xl sm:text-8xl">
          <CountUp value={d.minutes < 60 ? d.minutes : Math.round(d.minutes / 60)} />
          <span className="block text-3xl font-extrabold text-white/80 sm:text-4xl">{d.minutes < 60 ? "minutes" : "hours"} watching</span>
        </Big>
        {d.minutes >= 1440 && (
          <Rise className="text-lg text-white/85">
            That&apos;s <strong>{(d.minutes / 1440).toFixed(1)} days</strong> of stories, back to back.
          </Rise>
        )}
        <Rise className="flex gap-3">
          {d.episodes > 0 && <Pill icon={<Tv className="h-4 w-4" />}>{d.episodes.toLocaleString()} episodes</Pill>}
          {d.movies > 0 && <Pill icon={<Clapperboard className="h-4 w-4" />}>{d.movies.toLocaleString()} films</Pill>}
        </Rise>
      </Stack>
    ),
  });

  if (d.firstWatch) {
    const first = d.firstWatch;
    slides.push({
      id: "first",
      tone: "from-teal-600 via-cyan-700 to-sky-800",
      render: () => (
        <Stack className="space-y-6">
          <Kicker>It all started on {dayLabel(first.date)}</Kicker>
          <Rise className="w-40 sm:w-48">
            <Poster title={first} />
          </Rise>
          <Big className="text-4xl sm:text-5xl">with {first.name}</Big>
          <Rise className="text-white/80">The first title you logged in {d.year}.</Rise>
        </Stack>
      ),
    });
  }

  if (d.topGenres.length > 0) {
    slides.push({
      id: "genres",
      tone: "from-rose-600 via-pink-700 to-purple-800",
      render: () => (
        <Stack className="space-y-6">
          <Kicker>Your top genre was</Kicker>
          <Big>{d.topGenres[0].name}</Big>
          <div className="space-y-3">
            {d.topGenres.map((g, i) => (
              <Rise key={g.name}>
                <div className="mb-1 flex items-baseline justify-between text-sm font-semibold">
                  <span>
                    <span className="mr-2 text-white/60">{i + 1}</span>
                    {g.name}
                  </span>
                  <span className="text-white/70">{Math.round(g.share * 100)}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/15">
                  <m.div
                    className="h-full origin-left rounded-full bg-white"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.max(0.04, g.share) }}
                    transition={{ duration: 1, delay: 0.5 + i * 0.12, ease: easeOut }}
                  />
                </div>
              </Rise>
            ))}
          </div>
          <Rise className="text-xs text-white/60">Share of your watch time. A title can belong to more than one genre.</Rise>
        </Stack>
      ),
    });
  }

  if (d.topShows.length > 0) {
    const [top, ...rest] = d.topShows;
    slides.push({
      id: "shows",
      tone: "from-emerald-600 via-teal-700 to-slate-900",
      render: () => (
        <div className="relative space-y-6">
          {top.backdropPath && (
            <m.div
              aria-hidden
              className="pointer-events-none absolute -inset-x-8 -top-28 h-72 opacity-40 [mask-image:linear-gradient(to_bottom,transparent,black_35%,black_55%,transparent)]"
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ opacity: 0.4, scale: 1 }}
              transition={{ duration: 1.6, ease: easeOut }}
            >
              <Image src={getBackdropUrl(top.backdropPath, "w780")} alt="" fill className="object-cover" sizes="448px" />
            </m.div>
          )}
          <Stack className="relative space-y-6">
            <Kicker>Your #1 series</Kicker>
            <Rise className="flex items-end gap-4">
              <Poster title={top} className="w-32 shrink-0 sm:w-36" />
              <div>
                <p className="text-3xl font-black leading-tight sm:text-4xl">{top.name}</p>
                <p className="mt-2 font-semibold text-white/85">
                  {top.episodes.toLocaleString()} episode{top.episodes === 1 ? "" : "s"} · {hours(top.minutes)}
                </p>
              </div>
            </Rise>
            {rest.length > 0 && (
              <ol className="space-y-2.5" start={2}>
                {rest.map((s, i) => (
                  <m.li key={s.id} variants={rise} className="flex items-center gap-3 text-base">
                    <span aria-hidden className="w-5 text-right font-bold text-white/60">{i + 2}</span>
                    <span className="flex-1 truncate font-semibold">{s.name}</span>
                    <span className="text-sm text-white/70">{s.episodes} ep</span>
                  </m.li>
                ))}
              </ol>
            )}
          </Stack>
        </div>
      ),
    });
  }

  if (d.films.length > 0) {
    slides.push({
      id: "films",
      tone: "from-sky-600 via-blue-700 to-indigo-900",
      render: () => (
        <Stack className="space-y-6">
          <Kicker>At the movies</Kicker>
          <Big>
            <CountUp value={d.movies} /> {d.movies === 1 ? "film" : "films"}
          </Big>
          <div className="grid grid-cols-4 gap-2">
            {d.films.slice(0, 8).map((f, i) => (
              <m.div
                key={`${f.id}-${i}`}
                initial={{ opacity: 0, y: 30, rotate: i % 2 ? 4 : -4 }}
                animate={{ opacity: 1, y: 0, rotate: 0 }}
                transition={{ duration: 0.6, delay: 0.4 + i * 0.08, ease: easeOut }}
              >
                <Poster title={f} className="rounded-lg" />
              </m.div>
            ))}
          </div>
          <Rise className="text-white/80">{hours(d.films.reduce((s, f) => s + f.minutes, 0))} of cinema, most recent first.</Rise>
        </Stack>
      ),
    });
  }

  if (d.busiestMonth) {
    const peak = d.busiestMonth;
    const max = Math.max(...d.months, 1);
    slides.push({
      id: "months",
      tone: "from-yellow-500 via-amber-600 to-orange-800",
      render: () => (
        <Stack className="space-y-6">
          <Kicker>Your biggest month</Kicker>
          <Big>{monthName(d.year, peak.index)}</Big>
          <Rise className="text-white/85">
            {peak.count.toLocaleString()} title{peak.count === 1 ? "" : "s"} logged.
          </Rise>
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label={`Titles logged per month, highest in ${monthName(d.year, peak.index)}`}>
            {d.months.map((count, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <m.div
                  className={`w-full origin-bottom rounded-t-md ${i === peak.index ? "bg-white" : "bg-white/35"}`}
                  style={{ height: `${Math.max(3, (count / max) * 100)}%` }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.8, delay: 0.4 + i * 0.05, ease: easeOut }}
                />
                <span className="text-[10px] font-semibold text-white/70">{monthName(d.year, i, "short").charAt(0)}</span>
              </div>
            ))}
          </div>
        </Stack>
      ),
    });
  }

  if (d.biggestBinge || d.longestStreak >= 2) {
    slides.push({
      id: "habits",
      tone: "from-red-600 via-rose-700 to-zinc-900",
      render: () => (
        <Stack className="space-y-8">
          <Kicker>Can&apos;t stop, won&apos;t stop</Kicker>
          {d.biggestBinge && (
            <Rise className="space-y-2">
              <Flame className="h-10 w-10 text-amber-300" />
              <p className="text-4xl font-black leading-tight">
                <CountUp value={d.biggestBinge.episodes} /> episodes of {d.biggestBinge.show.name}
              </p>
              <p className="text-white/80">logged in a single day — {dayLabel(d.biggestBinge.date)}.</p>
            </Rise>
          )}
          {d.longestStreak >= 2 && (
            <Rise className="space-y-1">
              <p className="text-6xl font-black">
                <CountUp value={d.longestStreak} />
              </p>
              <p className="text-lg font-semibold text-white/85">days in a row with something logged.</p>
            </Rise>
          )}
        </Stack>
      ),
    });
  }

  slides.push({
    id: "persona",
    tone: "from-fuchsia-600 via-purple-700 to-indigo-900",
    render: () => (
      <Stack className="space-y-6">
        <Kicker>Your viewing personality</Kicker>
        <Rise>
          <Sparkles className="h-12 w-12 text-amber-300" />
        </Rise>
        <Big className="text-5xl">{d.personality.title}</Big>
        <Rise className="max-w-sm text-lg text-white/85">{d.personality.blurb}</Rise>
      </Stack>
    ),
  });

  slides.push({
    id: "summary",
    tone: "from-zinc-900 via-neutral-900 to-black",
    render: () => <Summary d={d} {...actions} />,
  });

  return slides;
}

function Pill({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold backdrop-blur">
      {icon}
      {children}
    </span>
  );
}

function Summary({ d, onShare, onReplay, theme, onTheme, sharing }: { d: WrappedData } & SummaryActions) {
  const stats = [
    { label: "Watch time", value: hours(d.minutes) },
    { label: "Top genre", value: d.topGenres[0]?.name ?? "—" },
    { label: "Episodes", value: d.episodes.toLocaleString() },
    { label: "Films", value: d.movies.toLocaleString() },
  ];
  return (
    <Stack className="space-y-5">
      <Rise className="overflow-hidden rounded-3xl p-6 shadow-2xl transition-colors" style={{ backgroundImage: theme.background, color: theme.text }}>
        <p className="text-xs font-black uppercase tracking-[0.2em]" style={{ color: theme.muted }}>
          {APP_NAME} Wrapped {d.year}
        </p>
        <p className="mt-2 text-3xl font-black leading-tight">{d.personality.title}</p>
        {d.topShows[0] && (
          <div className="mt-5 flex items-center gap-3">
            <Poster title={d.topShows[0]} className="w-14 shrink-0 rounded-md" />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase" style={{ color: theme.muted }}>
                Top series
              </p>
              <p className="truncate text-lg font-extrabold">{d.topShows[0].name}</p>
            </div>
          </div>
        )}
        <dl className="mt-5 grid grid-cols-2 gap-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-xs font-bold uppercase" style={{ color: theme.muted }}>
                {s.label}
              </dt>
              <dd className="truncate text-xl font-black" style={s.label === "Watch time" ? { color: theme.accent } : undefined}>
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </Rise>

      <Rise>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-white/60">Card theme</p>
        <div role="radiogroup" aria-label="Share card theme" className="flex flex-wrap gap-2">
          {SHARE_THEMES.map((t) => {
            const on = t.key === theme.key;
            return (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={t.name}
                title={t.name}
                onClick={() => onTheme(t)}
                className={`relative h-9 w-9 rounded-full ring-2 ring-offset-2 ring-offset-black transition-transform active:scale-90 ${on ? "ring-white" : "ring-transparent"}`}
                style={{ backgroundImage: t.background }}
              >
                {on && <Check className="absolute inset-0 m-auto h-4 w-4" style={{ color: t.text }} />}
              </button>
            );
          })}
        </div>
      </Rise>

      <Rise className="flex gap-3">
        <button
          onClick={onShare}
          disabled={sharing}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 font-bold text-black transition-transform active:scale-[0.97] disabled:opacity-70"
        >
          {sharing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Share2 className="h-5 w-5" />} Share card
        </button>
        <button
          onClick={onReplay}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/30 px-5 font-bold text-white transition-transform active:scale-[0.97]"
        >
          <RotateCcw className="h-5 w-5" /> Replay
        </button>
      </Rise>
    </Stack>
  );
}
