"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as m from "motion/react-m";
import { Bookmark, Check, CirclePause, Heart, PlayCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { snappy } from "@/lib/motion";

export type WatchlistTab = "list" | "watching" | "on-hold" | "watched" | "favourites";

const TABS: Array<{ key: WatchlistTab; label: string; icon: typeof Bookmark }> = [
  { key: "list", label: "My List", icon: Bookmark },
  { key: "watching", label: "Watching", icon: PlayCircle },
  { key: "on-hold", label: "On hold", icon: CirclePause },
  { key: "watched", label: "Watched", icon: Check },
  { key: "favourites", label: "Favourites", icon: Heart },
];

/**
 * The My List tab bar. The highlight slides to a tab as soon as it's tapped,
 * rather than waiting for the server to render the new list.
 */
export function WatchlistTabs({ active, counts }: { active: WatchlistTab; counts: Record<WatchlistTab, number> }) {
  const [selected, setSelected] = useState(active);
  useEffect(() => setSelected(active), [active]);

  return (
    <nav aria-label="My List sections" className="mb-8 flex flex-wrap gap-2 border-b border-white/10 pb-3">
      {TABS.map(({ key, label, icon: Icon }) => {
        const on = key === selected;
        return (
          <Link
            key={key}
            aria-current={on ? "page" : undefined}
            href={key === "list" ? "/watchlist" : `/watchlist?tab=${key}`}
            onClick={() => setSelected(key)}
            className={cn(
              "relative inline-flex min-h-[40px] items-center gap-2 rounded px-4 text-sm font-medium transition-colors duration-200",
              on ? "text-primary-foreground" : "text-muted-foreground can-hover:hover:bg-white/10 can-hover:hover:text-white"
            )}
          >
            {on && <m.span layoutId="watchlist-tab" className="absolute inset-0 rounded bg-primary" transition={snappy} />}
            <Icon className="relative h-4 w-4" />
            <span className="relative">{label}</span>
            <span
              className={cn(
                "relative rounded-full px-1.5 text-xs tabular-nums transition-colors",
                on ? "bg-black/20" : "bg-white/10"
              )}
            >
              {counts[key]}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
