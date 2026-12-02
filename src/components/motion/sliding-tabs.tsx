"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { snappy } from "@/lib/motion";

export interface TabItem {
  key: string;
  href: string;
  label: React.ReactNode;
  /** Rendered on the server and passed down, e.g. <Rss className="h-4 w-4" />. */
  icon?: React.ReactNode;
  badge?: React.ReactNode;
}

/**
 * A row of tabs whose highlight glides to the tab you pick. It moves as soon
 * as you tap, rather than waiting for the server to render the new section,
 * then follows `active` once it arrives.
 *
 * "pill" fills the tab; "underline" draws a bar under it.
 */
export function SlidingTabs({
  id,
  label,
  items,
  active,
  variant = "pill",
  className,
}: {
  /** Unique per tab row on a page: it names the shared highlight. */
  id: string;
  label: string;
  items: TabItem[];
  active: string;
  variant?: "pill" | "underline";
  className?: string;
}) {
  const [selected, setSelected] = useState(active);
  useEffect(() => setSelected(active), [active]);
  const pill = variant === "pill";

  // On a phone the row scrolls sideways, and the current tab may start out of
  // sight (a profile opened on "Following"). Scroll the row, not the page, to it.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const current = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !current) return;
    const left = current.offsetLeft - nav.offsetLeft;
    if (left < nav.scrollLeft || left + current.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({ left: left - 16, behavior: "smooth" });
    }
  }, [active]);

  return (
    <nav
      ref={row}
      aria-label={label}
      className={cn(
        "flex overflow-x-auto border-b border-white/10 scrollbar-hide",
        pill ? "gap-2 pb-3" : "gap-1",
        className
      )}
    >
      {items.map((item) => {
        const on = item.key === selected;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={item.key === active ? "page" : undefined}
            onClick={() => setSelected(item.key)}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 text-sm transition-colors duration-200",
              pill ? "min-h-[40px] rounded px-4 font-medium" : "px-3 py-2.5",
              on
                ? pill
                  ? "text-primary-foreground"
                  : "font-semibold text-white"
                : pill
                  ? "text-muted-foreground can-hover:hover:bg-white/10 can-hover:hover:text-white"
                  : "text-muted-foreground can-hover:hover:text-white"
            )}
          >
            {on &&
              (pill ? (
                <m.span layoutId={`${id}-tab`} className="absolute inset-0 rounded bg-primary" transition={snappy} />
              ) : (
                <m.span layoutId={`${id}-tab`} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" transition={snappy} />
              ))}
            {item.icon && <span className="relative flex">{item.icon}</span>}
            <span className="relative">{item.label}</span>
            {item.badge !== undefined && item.badge !== null && item.badge !== false && <span className="relative">{item.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
