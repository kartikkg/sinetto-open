"use client";

import { useState } from "react";
import { Play, Bookmark, Heart, Eye, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toastWithUndo } from "@/components/ui/toaster";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { Pop } from "@/components/motion/pop";
import { Swap } from "@/components/motion/swap";
import { useTracking } from "@/lib/tracking/store";
import { RatingStars } from "@/components/tracking/rating-stars";
import { AddToListButton } from "@/components/social/add-to-list";
import { SendToButton } from "@/components/messages/message-dialogs";
import { useTitleStatus } from "@/lib/tracking/use-title-status";
import { ReactionBar } from "@/components/community/reaction-bar";
import type { ReactionSummary } from "@/lib/community/reaction-kinds";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { Video } from "@/types";

interface MovieActionsProps {
  movieId: string;
  movieTitle: string;
  trailer?: Video;
  reactions?: ReactionSummary;
}

export function MovieActions({ movieId, movieTitle, trailer, reactions }: MovieActionsProps) {
  const id = Number(movieId);
  // Watched and watchlist come from the same store as every card, so a change
  // here shows everywhere at once, and works without an account.
  const tracking = useTracking();
  const watched = tracking.ready && tracking.isMovieWatched(id);
  const listed = tracking.ready && tracking.inWatchlist("movie", id);
  const { status, isFavorite, toggleFavorite, rating, setRating, setStatus, statusChangedElsewhere } = useTitleStatus("movie", movieId);
  // A watched film can't be on hold; watching it is how a hold ends.
  const onHold = status === "PAUSED" && !watched;

  // Animations are for changes made here, not for saved state arriving.
  const [touched, setTouched] = useState(false);
  const [pops, setPops] = useState({ list: 0, favorite: 0 });
  // Just marked watched here: the reactions ask how it was.
  const [justWatched, setJustWatched] = useState(false);

  function toggleWatched() {
    setTouched(true);
    const added = tracking.toggleMovieWatched(id);
    // The watched write replaces the film's status on the server.
    statusChangedElsewhere(added ? "COMPLETED" : null);
    setJustWatched(added);
    haptic(added ? [10, 40, 18] : 10);
    toastWithUndo({
      title: added ? "Marked as watched" : "Marked as unwatched",
      description: movieTitle,
      onUndo: () => tracking.toggleMovieWatched(id),
    });
  }


  function toggleHold() {
    const next = onHold ? null : "PAUSED";
    if (!setStatus(next)) return;
    haptic();
    toastWithUndo({
      title: next ? "Put on hold" : "Taken off hold",
      description: next ? `${movieTitle} waits under My List → On hold.` : movieTitle,
      onUndo: () => setStatus(onHold ? "PAUSED" : null),
    });
  }

  function toggleListed() {
    const added = tracking.toggleWatchlist("movie", id);
    haptic();
    if (added) setPops((p) => ({ ...p, list: p.list + 1 }));
    toastWithUndo({
      title: added ? "Added to watchlist" : "Removed from watchlist",
      description: movieTitle,
      onUndo: () => tracking.toggleWatchlist("movie", id),
    });
  }

  function favorite() {
    const added = toggleFavorite();
    if (added === null) return;
    haptic();
    if (added) setPops((p) => ({ ...p, favorite: p.favorite + 1 }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {/* Trailer links out to YouTube — secondary to the tracking actions */}
        {trailer && (
          <Button variant="outline" size="lg" asChild className="gap-2">
            <a href={`https://www.youtube.com/watch?v=${trailer.key}`} target="_blank" rel="noopener noreferrer">
              <Play className="h-4 w-4 fill-current" />
              Watch Trailer
            </a>
          </Button>
        )}

        {/* Mark as watched — the primary action in a tracker */}
        <Button
          variant={watched ? "secondary" : "default"}
          size="lg"
          onClick={toggleWatched}
          aria-pressed={watched}
          className={cn("min-w-[11rem] overflow-hidden", watched && "border-emerald-400/30 bg-emerald-400/10 text-emerald-400")}
        >
          <Swap key={String(tracking.ready)} state={watched}>
            {watched ? <AnimatedCheck className="h-4 w-4" draw={touched} /> : <Eye className="h-4 w-4" />}
            {watched ? "Watched" : "Mark Watched"}
          </Swap>
        </Button>

        {!watched && (
          <Button
            variant={onHold ? "secondary" : "outline"}
            size="icon"
            onClick={toggleHold}
            aria-pressed={onHold}
            className={cn("h-11 w-11", onHold && "border-amber-400/30 bg-amber-400/10 text-amber-400")}
            aria-label={onHold ? "Take off hold" : "Put on hold"}
            title={onHold ? "On hold. Tap to take it off hold" : "Put on hold"}
          >
            <Pause className={cn("h-4 w-4", onHold && "fill-current")} />
          </Button>
        )}

        <Button
          variant={listed ? "secondary" : "outline"}
          size="icon"
          onClick={toggleListed}
          aria-pressed={listed}
          className={cn("h-11 w-11", listed && "border-primary/30 bg-primary/10 text-primary")}
          aria-label={listed ? "Remove from watchlist" : "Add to watchlist"}
        >
          <Pop trigger={pops.list} burstClassName="border-primary">
            <Bookmark className={cn("h-4 w-4", listed && "fill-current")} />
          </Pop>
        </Button>

        <Button
          variant={isFavorite ? "secondary" : "outline"}
          size="icon"
          onClick={favorite}
          aria-pressed={isFavorite}
          className={cn("h-11 w-11", isFavorite && "border-rose-400/30 bg-rose-400/10 text-rose-400")}
          aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
        >
          <Pop trigger={pops.favorite} burstClassName="border-rose-400">
            <Heart className={cn("h-4 w-4", isFavorite && "fill-current")} />
          </Pop>
        </Button>

        <AddToListButton kind="movie" id={movieId} title={movieTitle} />
        <SendToButton attachment={`movie:${movieId}`} label={movieTitle} compact />
      </div>

      <RatingStars value={rating} onChange={setRating} title={movieTitle} />
      {reactions && <ReactionBar target={{ kind: "movie", id: movieId }} initial={reactions} prompt={justWatched} />}
    </div>
  );
}
