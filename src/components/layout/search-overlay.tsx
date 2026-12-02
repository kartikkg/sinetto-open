"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Search, X, Film, Tv, User, Users, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { getImageUrl } from "@/lib/tmdb-images";
import { easeOut } from "@/lib/motion";

interface SearchResult {
  id: number | string;
  /** "member" is a Sinetto user; the rest come from TMDB. */
  mediaType: "movie" | "tv" | "person" | "member";
  title: string;
  subtitle: string;
  posterPath: string | null;
  year?: string;
  image?: string | null;
}

interface MemberHit {
  username: string;
  name: string | null;
  image: string | null;
  followers: number;
}

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function SearchOverlay({ open, onClose }: SearchOverlayProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    // Focus goes back where it was (the search button, usually) when it closes.
    const before = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => {
      clearTimeout(timer);
      if (before?.isConnected) before.focus();
    };
  }, [open]);

  // Escape closes. Opening is the navbar's job, since it owns `open`.
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const doSearch = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    // "@name" searches only people on Sinetto; anything else searches both.
    const membersOnly = q.trim().startsWith("@");
    try {
      const [titles, members] = await Promise.all([
        membersOnly
          ? Promise.resolve({ results: [] as SearchResult[] })
          : fetch(`/api/search?q=${encodeURIComponent(q)}&limit=8`).then((r) => r.json() as Promise<{ results: SearchResult[] }>),
        fetch(`/api/users/search?q=${encodeURIComponent(q)}`)
          .then((r) => r.json() as Promise<{ users?: MemberHit[] }>)
          .catch(() => ({ users: [] as MemberHit[] })),
      ]);
      const people: SearchResult[] = (members.users ?? []).slice(0, membersOnly ? 8 : 3).map((hit) => ({
        id: hit.username,
        mediaType: "member",
        title: hit.name || `@${hit.username}`,
        subtitle: `@${hit.username} · ${hit.followers} ${hit.followers === 1 ? "follower" : "followers"}`,
        posterPath: null,
        image: hit.image,
      }));
      setResults([...people, ...(titles.results ?? [])]);
      setSelectedIndex(0);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(val), 300);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      // Enter before the results have arrived goes to the full search page instead of doing nothing.
      if (results[selectedIndex]) navigateTo(results[selectedIndex]);
      else handleSearchSubmit();
    }
  }

  function navigateTo(result: SearchResult) {
    onClose();
    if (result.mediaType === "member") router.push(`/u/${result.id}`);
    else if (result.mediaType === "movie") router.push(`/movies/${result.id}`);
    else if (result.mediaType === "tv") router.push(`/shows/${result.id}`);
    else router.push(`/people/${result.id}`);
  }

  function handleSearchSubmit() {
    if (query.trim()) {
      onClose();
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <m.div key="search-overlay" className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
          {/* Backdrop */}
          <m.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          />

          {/* Search box */}
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="relative w-full max-w-2xl"
            initial={{ opacity: 0, y: -14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: easeOut }}
          >
            <div className="relative rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
              {/* Input row */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
                <Search className="h-5 w-5 text-muted-foreground shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={handleInput}
                  onKeyDown={handleKeyDown}
                  aria-label="Search films, series, people or members"
                  placeholder="Search films, series, people or @members…"
                  className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground outline-none text-base"
                />
                {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />}
                <button onClick={onClose} aria-label="Close search" className="-m-2 p-2 text-muted-foreground hover:text-foreground transition-colors">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Results */}
              {results.length > 0 && (
                <div className="stagger max-h-96 overflow-y-auto">
                  {results.map((result, i) => (
                    <button
                      key={`${result.mediaType}-${result.id}`}
                      onClick={() => navigateTo(result)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-3 text-left transition-colors",
                        i === selectedIndex ? "bg-accent" : "hover:bg-accent/50"
                      )}
                    >
                      {/* Thumbnail */}
                      <div className={cn("overflow-hidden bg-secondary shrink-0 flex items-center justify-center", result.mediaType === "member" ? "h-8 w-8 rounded-full" : "h-12 w-8 rounded")}>
                        {result.mediaType === "member" ? (
                          result.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={result.image} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <span className="text-xs font-bold text-primary">{result.title.replace(/^@/, "").charAt(0).toUpperCase()}</span>
                          )
                        ) : result.posterPath ? (
                          <Image
                            src={getImageUrl(result.posterPath, "w92")}
                            alt={result.title}
                            width={32}
                            height={48}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Film className="h-4 w-4 text-muted-foreground" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm truncate">{result.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{result.subtitle}</p>
                      </div>

                      {/* Type badge */}
                      <div className="shrink-0">
                        {result.mediaType === "member" ? (
                          <Users className="h-3.5 w-3.5 text-primary" />
                        ) : result.mediaType === "movie" ? (
                          <Film className="h-3.5 w-3.5 text-blue-400" />
                        ) : result.mediaType === "tv" ? (
                          <Tv className="h-3.5 w-3.5 text-purple-400" />
                        ) : (
                          <User className="h-3.5 w-3.5 text-amber-400" />
                        )}
                      </div>
                    </button>
                  ))}

                  {/* See all results */}
                  <button
                    onClick={handleSearchSubmit}
                    className="w-full px-4 py-3 text-sm text-primary hover:bg-accent/50 transition-colors border-t border-border text-left"
                  >
                    See all results for &ldquo;{query}&rdquo; →
                  </button>
                </div>
              )}

              {/* Empty state after typing */}
              {!loading && query.length >= 2 && results.length === 0 && (
                <div className="px-4 py-8 text-center">
                  <p className="text-muted-foreground text-sm">No results for &ldquo;{query}&rdquo;</p>
                </div>
              )}

              {/* Hint */}
              {query.length === 0 && (
                <div className="px-4 py-4 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Start typing, or @ a member&rsquo;s handle…</span>
                  <span className="text-xs text-muted-foreground">Press <kbd className="px-1.5 py-0.5 rounded border border-border font-mono text-[10px]">ESC</kbd> to close</span>
                </div>
              )}
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
