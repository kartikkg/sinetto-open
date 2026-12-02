"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { CalendarRange, Loader2, Trophy, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import type { ChallengeView } from "@/lib/community/challenges";
import { gentle } from "@/lib/motion";
import { useSocialAction } from "@/lib/social/client";
import { cn } from "@/lib/utils";

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A challenge: what it asks, when, how many joined, and (once joined) how far along the viewer is. */
export function ChallengeCard({ challenge: c, signedIn, compact = false }: { challenge: ChallengeView; signedIn: boolean; compact?: boolean }) {
  const act = useSocialAction();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const done = !!c.completedAt;
  const percent = c.progress !== null ? Math.round((c.progress / c.target) * 100) : 0;

  async function toggle() {
    if (!signedIn) {
      router.push("/auth/signin?callbackUrl=/challenges");
      return;
    }
    setBusy(true);
    const result = await act(`/api/challenges/${c.slug}`, c.joined ? "DELETE" : "POST");
    setBusy(false);
    if (!result.ok) return;
    toast({ title: c.joined ? "Left the challenge" : "You're in", description: c.title });
    router.refresh();
  }

  return (
    <article className={cn("rounded-xl border bg-card", compact ? "p-3" : "p-4", done ? "border-amber-400/30" : "border-border")} aria-label={c.title}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={cn("font-semibold", compact && "text-sm")}>
            {done && <Trophy className="mr-1.5 inline h-4 w-4 -translate-y-px text-amber-400" aria-label="Finished" />}
            {c.title}
          </h3>
          {!compact && <p className="mt-0.5 text-sm text-muted-foreground">{c.description}</p>}
        </div>
        {!compact && !done && c.state !== "over" && (
          <Button size="sm" variant={c.joined ? "outline" : "default"} onClick={toggle} disabled={busy} className="shrink-0">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {c.joined ? "Leave" : "Join"}
          </Button>
        )}
      </div>

      {c.joined && c.progress !== null && (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-baseline justify-between text-xs">
            <span className={cn("font-medium tabular-nums", done ? "text-amber-400" : "text-white")}>
              {c.progress} of {c.target}
            </span>
            <span className="tabular-nums text-muted-foreground">{done ? "Done!" : c.state === "upcoming" ? "Starts soon" : `${percent}%`}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={c.target} aria-valuenow={c.progress} aria-label={`${c.title} progress`}>
            <m.div
              className={cn("h-full w-full origin-left rounded-full", done ? "bg-amber-400" : "bg-primary")}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: Math.min(1, c.progress / c.target) }}
              transition={gentle}
            />
          </div>
        </div>
      )}

      {!compact && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <CalendarRange className="h-3.5 w-3.5" aria-hidden /> {dayLabel(c.startsOn)} to {dayLabel(c.endsOn)}
            {c.state === "upcoming" ? " (coming up)" : c.state === "over" ? " (over)" : ""}
          </span>
          <span className="flex items-center gap-1">
            <UsersRound className="h-3.5 w-3.5" aria-hidden /> {c.people === 1 ? "1 person" : `${c.people.toLocaleString("en")} people`}
          </span>
        </p>
      )}
    </article>
  );
}
