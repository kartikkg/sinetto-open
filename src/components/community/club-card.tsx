import Link from "next/link";
import { UsersRound } from "lucide-react";
import type { ClubCard as ClubCardData } from "@/lib/community/clubs";
import { cn } from "@/lib/utils";

/** A club in a list: its name, topic, what it's about and how many are in it. */
export function ClubCard({ club, compact = false }: { club: ClubCardData; compact?: boolean }) {
  return (
    <Link
      href={`/clubs/${club.slug}`}
      className={cn("group block rounded-xl border border-border bg-card transition-colors hover:bg-white/[0.04]", compact ? "p-3" : "p-4")}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate font-semibold group-hover:text-primary">{club.name}</p>
        {club.topic && <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">{club.topic}</span>}
      </div>
      {!compact && club.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{club.description}</p>}
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <UsersRound className="h-3.5 w-3.5" aria-hidden />
        {club.members === 1 ? "1 member" : `${club.members.toLocaleString("en")} members`}
      </p>
    </Link>
  );
}
