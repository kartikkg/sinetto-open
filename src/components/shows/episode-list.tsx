"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, type Variants } from "motion/react";
import * as m from "motion/react-m";
import { Calendar, Check, Clock, MessagesSquare, PartyPopper, Star, Undo2 } from "lucide-react";
import { QuickReactions } from "@/components/community/reaction-bar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toastWithUndo } from "@/components/ui/toaster";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { Swap } from "@/components/motion/swap";
import { CatchUpDialog, type CatchUpTarget } from "@/components/tracking/catch-up-dialog";
import { episodeKey, useTracking } from "@/lib/tracking/store";
import { getStillUrl } from "@/lib/tmdb-images";
import { haptic } from "@/lib/haptics";
import { gentle, snappy, STAGGER } from "@/lib/motion";
import { cn, formatDate, formatRuntime, formatRating } from "@/lib/utils";
import type { EpisodeDetail } from "@/types";

interface EpisodeListProps {
  episodes: EpisodeDetail[];
  showId: string;
  seasonNumber: number;
  /**
   * The viewer's date, "YYYY-MM-DD" (todayKey in their time zone). Air dates
   * are calendar dates, so an episode counts as aired from the start of its
   * air date wherever the viewer is. Computed on the server so the server
   * render and hydration agree.
   */
  today: string;
  /** Posts about each episode, by episode number. */
  talk?: Record<number, number>;
}

const NO_EPISODES = new Set<string>();

const FILL: Variants = {
  on: (delay: number) => ({ scale: 1, opacity: 1, transition: { ...snappy, delay } }),
  off: (delay: number) => ({ scale: 0, opacity: 0, transition: { ...snappy, delay } }),
};

export function EpisodeList({ episodes, showId, seasonNumber, today, talk = {} }: EpisodeListProps) {
  const show = Number(showId);
  // The shared tracking store: instant, synced to the account when signed in,
  // kept on this device otherwise — and the same state the cards read.
  const tracking = useTracking();
  const watchedKeys = tracking.ready ? tracking.watchedEpisodes(show) : NO_EPISODES;
  const isWatched = (n: number) => watchedKeys.has(episodeKey(seasonNumber, n));

  const [catchUp, setCatchUp] = useState<CatchUpTarget | null>(null);
  // Seconds each episode waits before animating in the latest change, so a
  // bulk action ripples down the list. Null until the user changes something,
  // which keeps already-watched episodes from animating on page load.
  const [wave, setWave] = useState<Record<number, number> | null>(null);
  // The one episode just marked watched on its own: it asks how it was.
  const [asking, setAsking] = useState<number | null>(null);
  const doneAsking = useCallback(() => setAsking(null), []);

  const aired = (e: EpisodeDetail) => Boolean(e.airDate) && e.airDate.slice(0, 10) <= today;
  const airedEpisodes = episodes.filter(aired);

  const watchedCount = episodes.filter((e) => isWatched(e.episodeNumber)).length;
  const percent = episodes.length > 0 ? Math.round((watchedCount / episodes.length) * 100) : 0;
  const complete = episodes.length > 0 && watchedCount === episodes.length;
  const allAiredWatched = airedEpisodes.length > 0 && airedEpisodes.every((e) => isWatched(e.episodeNumber));

  const ripple = (numbers: number[]) =>
    setWave(Object.fromEntries(numbers.map((n, i) => [n, Math.min(i * STAGGER, 0.8)])));

  const refs = (numbers: number[]) => numbers.map((episode) => ({ season: seasonNumber, episode }));

  function toggleEpisode(episode: EpisodeDetail) {
    const n = episode.episodeNumber;

    if (isWatched(n)) {
      ripple([n]);
      if (asking === n) setAsking(null);
      tracking.setEpisodeWatched(show, seasonNumber, n, false);
      haptic();
      return;
    }

    // Offer to sweep up everything earlier in the season that isn't marked yet.
    const pending = airedEpisodes
      .map((e) => e.episodeNumber)
      .filter((p) => p <= n && !isWatched(p));

    if (pending.length > 1) {
      setCatchUp({ season: seasonNumber, episode: n, pending: refs(pending) });
      return;
    }

    ripple([n]);
    tracking.setEpisodeWatched(show, seasonNumber, n, true);
    setAsking(n);
    haptic();
  }

  function markThrough(target: CatchUpTarget) {
    const numbers = target.pending.map((p) => p.episode);
    ripple(numbers);
    tracking.markThrough(show, target.pending);
    setCatchUp(null);
    haptic([10, 40, 18]);
    toastWithUndo({
      title: `Marked ${numbers.length} episodes as watched`,
      description: `Through S${seasonNumber}:E${target.episode}`,
      onUndo: () => {
        ripple([...numbers].reverse());
        tracking.setSeasonWatched(show, target.pending, false);
      },
    });
  }

  function toggleSeason() {
    const watching = !allAiredWatched;
    const changed = airedEpisodes
      .map((e) => e.episodeNumber)
      .filter((n) => isWatched(n) !== watching);
    if (changed.length === 0) return;

    ripple(watching ? changed : [...changed].reverse());
    tracking.setSeasonWatched(show, refs(changed), watching);
    haptic(watching ? [10, 40, 18] : 10);
    toastWithUndo({
      title: watching ? `Marked ${changed.length} episodes as watched` : `Cleared ${changed.length} episodes`,
      description: `Season ${seasonNumber}`,
      onUndo: () => {
        ripple(watching ? [...changed].reverse() : changed);
        tracking.setSeasonWatched(show, refs(changed), !watching);
      },
    });
  }

  return (
    <div className="space-y-4">
      {/* Season progress */}
      <div
        className={cn(
          "relative space-y-3 overflow-hidden rounded-xl border bg-card p-4 transition-colors duration-500",
          complete ? "border-emerald-500/30" : "border-border"
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {/* On a narrow screen the badge moves under the title rather than squeezing it. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="whitespace-nowrap text-sm font-medium">Season Progress</p>
              <AnimatePresence>
                {complete && (
                  <m.span
                    key="complete"
                    initial={wave ? { opacity: 0, scale: 0.6 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ ...snappy, delay: wave ? 0.25 : 0 }}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400"
                  >
                    <PartyPopper className="h-3 w-3" />
                    Season complete
                  </m.span>
                )}
              </AnimatePresence>
            </div>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Swap key={String(tracking.ready)} state={watchedCount} className="tabular-nums">
                {watchedCount}
              </Swap>
              of {episodes.length} episodes watched
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className={cn("text-sm font-semibold tabular-nums transition-colors", complete ? "text-emerald-400" : "text-primary")}>
              {percent}%
            </span>
            {airedEpisodes.length > 0 && (
              <Button variant="outline" size="sm" onClick={toggleSeason} className="overflow-hidden">
                <Swap key={String(tracking.ready)} state={allAiredWatched} className="gap-1.5">
                  {allAiredWatched ? <Undo2 className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                  {allAiredWatched ? "Clear" : "Mark all"}
                </Swap>
              </Button>
            )}
          </div>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-secondary">
          <m.div
            className={cn("h-full w-full origin-left rounded-full transition-colors duration-500", complete ? "bg-emerald-500" : "bg-primary")}
            initial={false}
            animate={{ scaleX: percent / 100 }}
            transition={gentle}
          />
        </div>

        {/* A sweep of light across the card the moment the season is finished. */}
        <AnimatePresence>
          {complete && wave && (
            <m.div
              key="sheen"
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-400/15 to-transparent"
              initial={{ left: "-35%" }}
              animate={{ left: "110%" }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.2, ease: "easeInOut" }}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Episode list */}
      <div className="space-y-2">
        {episodes.map((episode) => {
          const n = episode.episodeNumber;
          const watched = isWatched(n);
          const isAired = aired(episode);
          const delay = wave?.[n] ?? 0;

          return (
            <div
              key={n}
              style={wave && n in wave ? { transitionDelay: `${delay}s` } : undefined}
              className={cn(
                "rounded-xl border p-4 transition-colors duration-300",
                watched ? "border-emerald-500/20 bg-emerald-500/5" : "border-border bg-card can-hover:hover:bg-card/80"
              )}
            >
              <div className="flex gap-4">
                {/* Episode still */}
                {episode.stillPath && (
                  <div className="still-aspect relative w-28 shrink-0 overflow-hidden rounded-lg bg-secondary sm:w-36">
                    <Image
                      src={getStillUrl(episode.stillPath)}
                      alt={episode.name || `Episode ${n}`}
                      fill
                      className={cn("object-cover transition-opacity duration-300", watched && "opacity-70")}
                      style={wave && n in wave ? { transitionDelay: `${delay}s` } : undefined}
                      sizes="144px"
                    />
                  </div>
                )}

                {/* Episode info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">Episode {n}</p>
                      <h3 className="mt-0.5 line-clamp-2 text-sm font-medium">
                        <Link href={`/shows/${showId}/season/${seasonNumber}/episode/${n}`} className="hover:text-primary hover:underline">
                          {episode.name || `Episode ${n}`}
                        </Link>
                      </h3>
                    </div>

                    {/* Watch toggle */}
                    <m.button
                      onClick={() => toggleEpisode(episode)}
                      disabled={!isAired}
                      whileTap={isAired ? { scale: 0.82 } : undefined}
                      aria-pressed={watched}
                      aria-label={watched ? `Mark episode ${n} unwatched` : `Mark episode ${n} watched`}
                      className={cn(
                        "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                        watched
                          ? "border-emerald-500 text-white"
                          : isAired
                            ? "border-border text-muted-foreground can-hover:hover:border-emerald-500 can-hover:hover:bg-emerald-500/10"
                            : "cursor-not-allowed border-border/30"
                      )}
                    >
                      {/* `custom` hands the current delay to the exit too, so un-marking ripples as well. */}
                      <AnimatePresence initial={false} custom={delay}>
                        {watched && (
                          <m.span
                            key="fill"
                            aria-hidden
                            className="absolute inset-0 rounded-full bg-emerald-500"
                            custom={delay}
                            variants={FILL}
                            initial={wave ? "off" : false}
                            animate="on"
                            exit="off"
                          />
                        )}
                      </AnimatePresence>
                      {watched && <AnimatedCheck className="relative h-4 w-4" draw={wave !== null} delay={delay + 0.08} />}
                    </m.button>
                  </div>

                  {/* Meta */}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {episode.airDate && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        {formatDate(episode.airDate)}
                      </span>
                    )}
                    {episode.runtime && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {formatRuntime(episode.runtime)}
                      </span>
                    )}
                    {episode.voteAverage > 0 && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {formatRating(episode.voteAverage)}
                      </span>
                    )}
                    {(talk[n] ?? 0) > 0 && (
                      <Link
                        href={`/shows/${showId}/season/${seasonNumber}/episode/${n}#discussion`}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-white"
                        aria-label={`${talk[n]} ${talk[n] === 1 ? "post" : "posts"} about episode ${n}`}
                      >
                        <MessagesSquare className="h-3 w-3" />
                        {talk[n]}
                      </Link>
                    )}
                    {!isAired && (
                      <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                        Upcoming
                      </Badge>
                    )}
                  </div>

                  {episode.overview && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{episode.overview}</p>
                  )}
                </div>
              </div>
              {/* Across the whole card, so the six faces fit on one line on a phone. */}
              <AnimatePresence>
                {asking === n && watched && (
                  <QuickReactions key="ask" target={{ kind: "episode", id: showId, season: seasonNumber, episode: n }} onDone={doneAsking} />
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <CatchUpDialog
        target={catchUp}
        onCancel={() => setCatchUp(null)}
        onOnlyThis={() => {
          if (!catchUp) return;
          ripple([catchUp.episode]);
          tracking.setEpisodeWatched(show, seasonNumber, catchUp.episode, true);
          setAsking(catchUp.episode);
          setCatchUp(null);
          haptic();
        }}
        onMarkThrough={() => catchUp && markThrough(catchUp)}
      />
    </div>
  );
}
