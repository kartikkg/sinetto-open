"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { Swap } from "@/components/motion/swap";
import { ReactionBar } from "@/components/community/reaction-bar";
import type { ReactionSummary } from "@/lib/community/reaction-kinds";
import { useTracking } from "@/lib/tracking/store";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** An episode page's watched button and reactions (which ask how it was, once it's marked). */
export function EpisodeActions({
  showId,
  season,
  episode,
  label,
  aired,
  reactions,
}: {
  showId: string;
  season: number;
  episode: number;
  /** "Game of Thrones S1:E3", for the button's label. */
  label: string;
  aired: boolean;
  reactions: ReactionSummary;
}) {
  const tracking = useTracking();
  const show = Number(showId);
  const watched = tracking.ready && tracking.isEpisodeWatched(show, season, episode);
  const [touched, setTouched] = useState(false);

  // No toast: the button shows the change (and takes it back), and a toast
  // would sit over the reactions that now ask how it was.
  function toggle() {
    const next = !watched;
    setTouched(next);
    tracking.setEpisodeWatched(show, season, episode, next);
    haptic(next ? [10, 40, 18] : 10);
  }

  return (
    <div className="space-y-5">
      <Button
        size="lg"
        variant={watched ? "secondary" : "default"}
        onClick={toggle}
        disabled={!aired}
        aria-pressed={watched}
        aria-label={`${watched ? "Watched" : "Mark watched"}: ${label}`}
        className={cn("min-w-[11rem] overflow-hidden", watched && "border-emerald-400/30 bg-emerald-400/10 text-emerald-400")}
      >
        <Swap key={String(tracking.ready)} state={watched}>
          {watched ? <AnimatedCheck className="h-4 w-4" draw={touched} /> : <Eye className="h-4 w-4" />}
          {!aired ? "Not out yet" : watched ? "Watched" : "Mark Watched"}
        </Swap>
      </Button>
      {aired && <ReactionBar target={{ kind: "episode", id: showId, season, episode }} initial={reactions} prompt={touched} />}
    </div>
  );
}
