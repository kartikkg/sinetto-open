"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Plus, Check, Film, Tv } from "lucide-react";
import { cn } from "@/lib/utils";
import { getBackdropUrl, getImageUrl } from "@/lib/tmdb-images";
import { useTracking } from "@/lib/tracking/store";
import { toastWithUndo } from "@/components/ui/toaster";
import { haptic } from "@/lib/haptics";
import { type CardSummary, lengthLabel } from "@/lib/card-item";
import { ambientArt } from "@/components/ambient/ambient-light";
import { useAmbient } from "@/components/ambient/ambient-stage";

type Panel = "off" | "mounting" | "on";

// Image `sizes` for the card widths NfRow and the grids give it. Posters are
// 2:3 fitted to the 16:9 frame's height, which is 3/8 of the card's width; the
// blurred copy behind a poster uses the same sizes so both load one file.
const SIZES = {
  row: {
    backdrop: "(max-width: 640px) 70vw, (max-width: 768px) 44vw, (max-width: 1024px) 30vw, 18vw",
    poster: "(max-width: 640px) 27vw, (max-width: 768px) 17vw, (max-width: 1024px) 12vw, 7vw",
  },
  grid: {
    backdrop: "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, 20vw",
    poster: "(max-width: 640px) 19vw, (max-width: 1024px) 13vw, (max-width: 1280px) 10vw, 8vw",
  },
};

export function NfCard({
  item,
  className,
  layout = "row",
}: {
  item: CardSummary;
  className?: string;
  layout?: keyof typeof SIZES;
}) {
  const href = item.mediaType === "movie" ? `/movies/${item.id}` : `/shows/${item.id}`;
  const Icon = item.mediaType === "movie" ? Film : Tv;

  const {
    ready,
    inWatchlist,
    toggleWatchlist,
    isMovieWatched,
    toggleMovieWatched,
    showProgress,
  } = useTracking();

  const listed = ready && inWatchlist(item.mediaType, item.id);
  const movieSeen = ready && item.mediaType === "movie" && isMovieWatched(item.id);

  const percent = ready && item.mediaType === "tv" ? showProgress(item.id).percent : 0;
  const complete = percent === 100;

  // The hover panel is most of a card's markup (icons, long class lists), and
  // touch devices never show it. It is mounted the first time a mouse enters
  // or the keyboard focuses the card, instead of being sent with every card.
  const [panel, setPanel] = useState<Panel>("off");
  // Hovering also lights the page in this title's colours, where the page has ambient light.
  const ambient = useAmbient();
  const art = ambientArt(item.backdropPath, item.posterPath);
  const arm = () => {
    setPanel((p) => (p === "off" ? "mounting" : p));
    ambient?.(art);
  };

  useEffect(() => {
    if (panel !== "mounting") return;
    // Mount off-screen first, then enable the hover transform a frame later,
    // so even the very first hover slides in rather than popping.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setPanel("on"));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [panel]);

  function stop(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <Link
      href={href}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") arm();
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) arm();
      }}
      className={cn(
        "group/card relative isolate block shrink-0 transition-transform duration-300 ease-out",
        "can-hover:hover:z-20 can-hover:hover:scale-[1.06]",
        "active:scale-[0.97]",
        className
      )}
    >
      {/* Its own glow on hover, mounted with the hover panel so it costs nothing until then. */}
      {panel !== "off" && art && (
        <div aria-hidden className="card-glow">
          <Image src={art} alt="" fill unoptimized sizes="300px" className="rounded-lg object-cover" />
        </div>
      )}
      <div className="backdrop-aspect relative overflow-hidden rounded-lg bg-secondary shadow-lg ring-white/25 transition-all duration-300 can-hover:group-hover/card:ring-1">
        {item.backdropPath ? (
          <Image
            src={getBackdropUrl(item.backdropPath, "w780")}
            alt={item.title}
            fill
            className="object-cover"
            sizes={SIZES[layout].backdrop}
          />
        ) : item.posterPath ? (
          // TMDB's backdrop coverage is patchier than its posters, so fill the
          // 16:9 frame with a blurred poster and sit the poster on top of it.
          <>
            <Image
              src={getImageUrl(item.posterPath, "w342")}
              alt=""
              aria-hidden
              fill
              className="scale-110 object-cover opacity-50 blur-xl"
              sizes={SIZES[layout].poster}
            />
            <Image
              src={getImageUrl(item.posterPath, "w342")}
              alt={item.title}
              fill
              className="object-contain"
              sizes={SIZES[layout].poster}
            />
          </>
        ) : (
          <Icon className="absolute inset-0 m-auto h-10 w-10 text-muted-foreground" strokeWidth={1.5} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />

        {/* Tracking state */}
        {(movieSeen || complete || listed) && (
          <div className="absolute left-2 top-2 flex gap-1">
            {(movieSeen || complete) && (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 shadow"
                title="Watched"
              >
                <Check className="h-3 w-3 text-white" />
              </span>
            )}
            {listed && !movieSeen && !complete && (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full bg-primary shadow"
                title="On your watchlist"
              >
                <Check className="h-3 w-3 text-primary-foreground" />
              </span>
            )}
          </div>
        )}

        {item.badge && (
          <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/85">
            {item.badge}
          </span>
        )}

        {/* Resting state */}
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 p-2.5 transition-opacity duration-200 can-hover:group-hover/card:opacity-0",
            panel === "on" && "group-focus-within/card:opacity-0"
          )}
        >
          <p className="billboard-text-shadow text-xs font-bold uppercase leading-tight tracking-wide text-white line-clamp-2 sm:text-sm">
            {item.title}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[10px] text-white/85 can-hover:hidden">
            {/* A glyph, not an SVG: this line repeats on every card on the page. */}
            {/* Unreleased titles have no votes yet: no rating rather than "0.0". */}
            {item.rating > 0 && (
              <>
                <span aria-hidden className="text-primary">★</span>
                <span className="font-semibold">{item.rating.toFixed(1)}</span>
              </>
            )}
            <span className="truncate text-white/65">{lengthLabel(item)}</span>
          </p>
          {percent > 0 && !complete && (
            <div className="mt-1.5 h-[3px] overflow-hidden rounded-full bg-white/30">
              <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
          )}
        </div>

        {panel !== "off" && (
          <div
            className={cn(
              "absolute inset-x-0 bottom-0 translate-y-full bg-gradient-to-t from-black via-black/95 to-black/70 px-2.5 pb-2 pt-2 transition-transform duration-300 ease-out",
              panel === "on" && "group-hover/card:translate-y-0 group-focus-within/card:translate-y-0"
            )}
          >
            <p className="truncate text-xs font-bold uppercase tracking-wide text-white">{item.title}</p>

            <div className="mt-1.5 flex items-center gap-2">
              <button
                onClick={(e) => {
                  stop(e);
                  const added = toggleWatchlist(item.mediaType, item.id);
                  haptic();
                  toastWithUndo({
                    title: added ? "Added to watchlist" : "Removed from watchlist",
                    description: item.title,
                    onUndo: () => toggleWatchlist(item.mediaType, item.id),
                  });
                }}
                aria-pressed={listed}
                className={cn(
                  "inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border text-[10px] font-semibold transition-colors",
                  listed
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-white/40 text-white can-hover:hover:border-white"
                )}
              >
                {listed ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                {listed ? "On list" : "Watchlist"}
              </button>

              {item.mediaType === "movie" && (
                <button
                  onClick={(e) => {
                    stop(e);
                    const added = toggleMovieWatched(item.id);
                    haptic();
                    toastWithUndo({
                      title: added ? "Marked as watched" : "Marked as unwatched",
                      description: item.title,
                      onUndo: () => toggleMovieWatched(item.id),
                    });
                  }}
                  aria-pressed={movieSeen}
                  className={cn(
                    "inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border text-[10px] font-semibold transition-colors",
                    movieSeen
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-white/40 text-white can-hover:hover:border-white"
                  )}
                >
                  <Check className="h-3 w-3" />
                  {movieSeen ? "Watched" : "Mark seen"}
                </button>
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-2 text-[10px] text-white/70">
              {item.rating > 0 && (
                <span className="flex items-center gap-1">
                  <span aria-hidden className="text-primary">★</span>
                  {item.rating.toFixed(1)}
                </span>
              )}
              <span>{lengthLabel(item)}</span>
              {percent > 0 && <span className="ml-auto text-white/60">{percent}% watched</span>}
            </div>

            {percent > 0 && (
              <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-white/25">
                <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
              </div>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
