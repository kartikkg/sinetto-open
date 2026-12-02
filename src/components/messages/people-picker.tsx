"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/social/user-avatar";
import { cn } from "@/lib/utils";

export interface PickedPerson {
  username: string;
  name: string | null;
  image: string | null;
}

/** Search Sinetto members by name or @username and pick one. */
export function PeoplePicker({ onPick, selected, autoFocus }: { onPick: (person: PickedPerson) => void; selected?: string | null; autoFocus?: boolean }) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<PickedPerson[]>([]);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.replace(/^@/, "").length < 2) {
      setPeople([]);
      return;
    }
    const id = ++request.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { users?: PickedPerson[] };
        if (id === request.current) setPeople(data.users ?? []);
      } catch {
        if (id === request.current) setPeople([]);
      } finally {
        if (id === request.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" className="pl-9" autoFocus={autoFocus} aria-label="Search people" autoComplete="off" />
        {loading && <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
      {people.length > 0 && (
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto" role="listbox" aria-label="People">
          {people.map((p) => (
            <li key={p.username}>
              <button
                type="button"
                role="option"
                aria-selected={selected === p.username}
                onClick={() => onPick(p)}
                className={cn("flex w-full items-center gap-3 rounded px-2 py-1.5 text-left hover:bg-white/10", selected === p.username && "bg-primary/15")}
              >
                <UserAvatar user={p} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.name || `@${p.username}`}</span>
                  <span className="block truncate text-xs text-muted-foreground">@{p.username}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && query.trim().replace(/^@/, "").length >= 2 && people.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No one found</p>}
    </div>
  );
}
