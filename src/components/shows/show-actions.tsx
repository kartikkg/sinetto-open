"use client";

import { useState } from "react";
import { Play, Bookmark, Heart, Tv, Pause, CircleStop, Ellipsis, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toastWithUndo } from "@/components/ui/toaster";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { Pop } from "@/components/motion/pop";
import { Swap } from "@/components/motion/swap";
import { useTracking } from "@/lib/tracking/store";
import { RatingStars } from "@/components/tracking/rating-stars";
import { AddToListButton } from "@/components/social/add-to-list";
import { SendToButton } from "@/components/messages/message-dialogs";
import { useTitleStatus, type TitleStatus } from "@/lib/tracking/use-title-status";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { Video } from "@/types";

interface ShowActionsProps {
  showId: string;
  showName: string;
  trailer?: Video;
}

const STATUS_TOAST: Record<Exclude<TitleStatus, null>, string> = {
  WATCHING: "Marked as watching",
  COMPLETED: "Marked as completed",
  WATCHLIST: "Added to watchlist",
  DROPPED: "Stopped watching",
  PAUSED: "Put on hold",
};

export function ShowActions({ showId, showName, trailer }: ShowActionsProps) {
  const id = Number(showId);
  const tracking = useTracking();
  const listed = tracking.ready && tracking.inWatchlist("tv", id);
  const { status, isFavorite, loaded, toggleFavorite, rating, setRating, setStatus } = useTitleStatus("show", showId);

  const [touched, setTouched] = useState(false);
  const [pops, setPops] = useState({ list: 0, favorite: 0 });

  function changeStatus(next: TitleStatus, title: string, description = showName) {
    const previous = status;
    // Completing a show marks its episodes on the server, and taking it off
    // unmarks them: reload the ticks once that's saved.
    const resync = next === "COMPLETED" || previous === "COMPLETED" ? tracking.resync : undefined;
    if (!setStatus(next, resync)) return;
    setTouched(true);
    haptic(next === "COMPLETED" ? [10, 40, 18] : 10);
    toastWithUndo({ title, description, onUndo: () => setStatus(previous, resync) });
  }

  function toggleStatus(target: Exclude<TitleStatus, null>) {
    const next = status === target ? null : target;
    changeStatus(next, next ? STATUS_TOAST[next] : "Status cleared");
  }

  const paused = status === "PAUSED";
  const stopped = status === "DROPPED";
  const setAside = paused || stopped;

  function resume() {
    changeStatus("WATCHING", "Back to watching");
  }

  function putOnHold() {
    changeStatus("PAUSED", STATUS_TOAST.PAUSED, `${showName} is out of Continue Watching until you resume it.`);
  }

  function stopWatching() {
    changeStatus("DROPPED", STATUS_TOAST.DROPPED, `${showName} moves to Watched. Episodes you've seen stay in your history.`);
  }

  function toggleListed() {
    const added = tracking.toggleWatchlist("tv", id);
    haptic();
    if (added) setPops((p) => ({ ...p, list: p.list + 1 }));
    toastWithUndo({
      title: added ? "Added to watchlist" : "Removed from watchlist",
      description: showName,
      onUndo: () => tracking.toggleWatchlist("tv", id),
    });
  }

  function favorite() {
    const added = toggleFavorite();
    if (added === null) return;
    haptic();
    if (added) setPops((p) => ({ ...p, favorite: p.favorite + 1 }));
  }

  const watching = status === "WATCHING";
  const completed = status === "COMPLETED";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {trailer && (
          <Button variant="outline" size="lg" asChild>
            <a href={`https://www.youtube.com/watch?v=${trailer.key}`} target="_blank" rel="noopener noreferrer">
              <Play className="h-4 w-4 fill-current" />
              Watch Trailer
            </a>
          </Button>
        )}

        {/* While set aside, this button shows which way and picks the show back up. */}
        <Button
          variant={watching || setAside ? "secondary" : "default"}
          size="lg"
          onClick={setAside ? resume : () => toggleStatus("WATCHING")}
          aria-pressed={watching}
          aria-label={paused ? "On hold. Resume watching" : stopped ? "Stopped. Resume watching" : undefined}
          className={cn(
            "min-w-[11rem] overflow-hidden",
            watching && "border-sky-400/30 bg-sky-400/10 text-sky-400",
            paused && "border-amber-400/30 bg-amber-400/10 text-amber-400",
            stopped && "border-white/20 bg-white/5 text-white/70"
          )}
        >
          <Swap key={String(loaded)} state={status ?? "none"}>
            {paused ? <Pause className="h-4 w-4" /> : stopped ? <CircleStop className="h-4 w-4" /> : <Tv className="h-4 w-4" />}
            {paused ? "On Hold" : stopped ? "Stopped" : watching ? "Watching" : "Start Watching"}
          </Swap>
        </Button>

        <Button
          variant={completed ? "secondary" : "outline"}
          size="lg"
          onClick={() => toggleStatus("COMPLETED")}
          aria-pressed={completed}
          className={cn("min-w-[11rem] overflow-hidden", completed && "border-emerald-400/30 bg-emerald-400/10 text-emerald-400")}
        >
          <Swap key={String(loaded)} state={completed}>
            <AnimatedCheck className="h-4 w-4" draw={touched && completed} />
            {completed ? "Completed" : "Mark Complete"}
          </Swap>
        </Button>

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

        <AddToListButton kind="tv" id={showId} title={showName} />
        <SendToButton attachment={`tv:${showId}`} label={showName} compact />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" className="h-11 w-11" aria-label="More options">
              <Ellipsis className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            {setAside && (
              <MenuChoice icon={Play} title="Resume watching" detail="Back into Watching and Continue Watching." onSelect={resume} />
            )}
            {!paused && (
              <MenuChoice
                icon={Pause}
                title="Put on hold"
                detail="Set it aside for a while. It waits under My List → On hold."
                onSelect={putOnHold}
              />
            )}
            {!stopped && (
              <MenuChoice
                icon={CircleStop}
                title="Stop watching"
                detail="Not finishing it. It moves to Watched, with the episodes you've seen."
                onSelect={stopWatching}
              />
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <RatingStars value={rating} onChange={setRating} title={showName} />
    </div>
  );
}

function MenuChoice({
  icon: Icon,
  title,
  detail,
  onSelect,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/70" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-xs leading-snug text-white/60">{detail}</span>
      </span>
    </DropdownMenuItem>
  );
}
