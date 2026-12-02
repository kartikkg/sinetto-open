"use client";

import { useState } from "react";
import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTracking } from "@/lib/tracking/store";

/**
 * An episode's discussion, kept out of sight until the viewer has marked the
 * episode watched (or chooses to look anyway). Until tracking has loaded it's
 * only hidden from view, so it appears without a jump for someone who has seen it.
 */
export function SpoilerShield({ showId, season, episode, children }: { showId: string; season: number; episode: number; children: React.ReactNode }) {
  const tracking = useTracking();
  const [shown, setShown] = useState(false);
  const watched = tracking.ready && tracking.isEpisodeWatched(Number(showId), season, episode);

  if (!tracking.ready && !shown) {
    return (
      <div className="invisible" aria-hidden>
        {children}
      </div>
    );
  }
  if (watched || shown) return <>{children}</>;
  return (
    <section className="mt-12 max-w-3xl rounded-2xl border border-amber-400/25 bg-amber-400/[0.04] p-6 text-center" aria-label="Discussion hidden">
      <EyeOff className="mx-auto h-6 w-6 text-amber-300" aria-hidden />
      <h2 className="mt-2 font-semibold">The discussion may spoil this episode</h2>
      <p className="mt-1 text-sm text-muted-foreground">It opens once you mark the episode watched.</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={() => setShown(true)}>
        Show it anyway
      </Button>
    </section>
  );
}
