"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface Genre {
  id: number;
  name: string;
}

/**
 * Genre choice for a browse page. Chips on larger screens; on phones the
 * system picker, which beats scrolling through a wall of nineteen chips.
 * Both just change the URL, so a filtered page can be shared or bookmarked.
 */
export function GenreFilter({ basePath, genres, active }: { basePath: string; genres: Genre[]; active?: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Shows the new choice straight away rather than snapping back while the page loads.
  const [selected, setSelected] = useState(active);
  useEffect(() => setSelected(active), [active]);

  const href = (id?: number) => (id ? `${basePath}?genre=${id}` : basePath);

  return (
    <div className="mb-8">
      <label className="relative block sm:hidden">
        <span className="sr-only">Genre</span>
        <select
          value={selected ?? ""}
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : undefined;
            setSelected(id);
            startTransition(() => router.push(href(id)));
          }}
          aria-busy={pending}
          className={cn(
            "w-full appearance-none rounded-lg border border-white/15 bg-secondary px-4 py-3 pr-10 text-sm font-medium text-white transition-opacity",
            pending && "opacity-70"
          )}
        >
          <option value="">All genres</option>
          {genres.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
      </label>

      <nav aria-label="Genres" className="hidden flex-wrap gap-2 sm:flex">
        <Chip href={href()} active={!selected} onSelect={() => setSelected(undefined)}>
          All
        </Chip>
        {genres.map((g) => (
          <Chip key={g.id} href={href(g.id)} active={g.id === selected} onSelect={() => setSelected(g.id)}>
            {g.name}
          </Chip>
        ))}
      </nav>
    </div>
  );
}

function Chip({
  href,
  active,
  onSelect,
  children,
}: {
  href: string;
  active: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onSelect}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-white/15 text-white/75 can-hover:hover:border-white/40 can-hover:hover:text-white"
      )}
    >
      {children}
    </Link>
  );
}
