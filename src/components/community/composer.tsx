"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { EyeOff, Film, Loader2, Search, Tv, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { UserAvatar } from "@/components/social/user-avatar";
import { useSocialAction } from "@/lib/social/client";
import { getImageUrl } from "@/lib/tmdb-images";
import { cn } from "@/lib/utils";

const MAX = 1000;

export interface TitleChoice {
  kind: "movie" | "tv";
  /** TMDB id. */
  id: string;
  name: string;
  posterPath: string | null;
  year?: string;
  season?: number;
  episode?: number;
}

interface Suggestion {
  username: string | null;
  name: string | null;
  image: string | null;
}

interface SearchResult {
  id: number;
  mediaType: "movie" | "tv" | "person";
  title: string;
  subtitle: string;
  posterPath: string | null;
}

/**
 * Writing a post: a thought, a reply, a quote, or a post in a discussion or a
 * club. Typing "@" suggests people (those you follow first); a film or series
 * can be attached, or is fixed when writing in a title's discussion; a post
 * can be marked as a spoiler. Ctrl/⌘+Enter posts.
 */
export function Composer({
  placeholder = "What are you watching?",
  parentId,
  quoteOfId,
  clubId,
  fixedTitle,
  allowTitle = true,
  autoFocus = false,
  compact = false,
  submitLabel = "Post",
  onPosted,
}: {
  placeholder?: string;
  parentId?: string;
  quoteOfId?: string;
  clubId?: string;
  /** The title (or episode) this post is about, not changeable here. */
  fixedTitle?: TitleChoice;
  allowTitle?: boolean;
  autoFocus?: boolean;
  compact?: boolean;
  submitLabel?: string;
  onPosted?: (postId: string) => void;
}) {
  const { data: session } = useSession();
  const act = useSocialAction();
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [title, setTitle] = useState<TitleChoice | null>(fixedTitle ?? null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  // @mention suggestions for the word being typed.
  const [mention, setMention] = useState<{ query: string; start: number; end: number } | null>(null);
  const [people, setPeople] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(0);

  const fit = useCallback(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, []);

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!mention) return setPeople([]);
    // A slow answer for "@no" mustn't replace the one for "@noah".
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/users/suggest?q=${encodeURIComponent(mention.query)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { users: [] }))
        .then((d: { users: Suggestion[] }) => {
          setPeople(d.users ?? []);
          setActive(0);
        })
        .catch(() => !controller.signal.aborted && setPeople([]));
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mention]);

  function track(value: string, caret: number) {
    const before = value.slice(0, caret);
    const m = before.match(/(^|[\s(])@([a-z0-9_.]{1,30})$/i);
    setMention(m ? { query: m[2], start: caret - m[2].length - 1, end: caret } : null);
  }

  function choose(person: Suggestion) {
    if (!mention || !person.username) return;
    const next = `${body.slice(0, mention.start)}@${person.username} ${body.slice(mention.end)}`;
    const caret = mention.start + person.username.length + 2;
    setBody(next);
    setMention(null);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(caret, caret);
      fit();
    });
  }

  const empty = !body.trim() && !quoteOfId && !title;
  const over = body.length > MAX;

  async function submit() {
    if (busy || empty || over) return;
    setBusy(true);
    const result = await act<{ post: { id: string } }>("/api/posts", "POST", {
      body,
      spoiler,
      title: title ? { kind: title.kind, id: title.id } : undefined,
      season: title?.kind === "tv" ? title.season : undefined,
      episode: title?.kind === "tv" && title.season !== undefined ? title.episode : undefined,
      parentId,
      quoteOfId,
      clubId,
    });
    setBusy(false);
    if (!result.ok || !result.data) return;
    setBody("");
    setSpoiler(false);
    setTitle(fixedTitle ?? null);
    requestAnimationFrame(fit);
    toast({ title: parentId ? "Reply posted" : "Posted" });
    if (onPosted) onPosted(result.data.post.id);
    else router.refresh();
  }

  const me = session?.user as { name?: string | null; image?: string | null; username?: string | null } | undefined;

  return (
    <div className={cn("flex gap-3", compact ? "" : "rounded-2xl border border-border bg-card p-4")}>
      {!compact && <UserAvatar user={{ name: me?.name ?? null, username: me?.username ?? null, image: me?.image ?? null }} size="md" className="mt-0.5 hidden sm:flex" />}
      <div className="min-w-0 flex-1 space-y-3">
        <div className="relative">
          <label htmlFor={`${id}-body`} className="sr-only">
            {placeholder}
          </label>
          <textarea
            id={`${id}-body`}
            ref={box}
            value={body}
            rows={compact ? 2 : 3}
            placeholder={placeholder}
            onChange={(e) => {
              setBody(e.target.value);
              track(e.target.value, e.target.selectionStart);
              fit();
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (mention && people.length) {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => (a + (e.key === "ArrowDown" ? 1 : people.length - 1)) % people.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  choose(people[active]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMention(null);
                  return;
                }
              }
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                void submit();
              }
            }}
            onBlur={() => setTimeout(() => setMention(null), 150)}
            className="block w-full resize-none bg-transparent text-[15px] leading-relaxed placeholder:text-muted-foreground focus:outline-none"
            aria-describedby={`${id}-count`}
          />
          {mention && people.length > 0 && (
            <ul role="listbox" aria-label="People to mention" className="absolute left-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
              {people.map((p, i) => (
                <li key={p.username} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(p)}
                    className={cn("flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm", i === active ? "bg-white/10" : "hover:bg-white/5")}
                  >
                    <UserAvatar user={p} size="xs" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.name || p.username}</span>
                      <span className="block truncate text-xs text-muted-foreground">@{p.username}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {title && (
          <TitleChip
            title={title}
            fixed={!!fixedTitle}
            episodeFixed={fixedTitle?.episode !== undefined}
            onClear={() => setTitle(null)}
            onEpisode={(season, episode) => setTitle({ ...title, season, episode })}
          />
        )}
        {picking && !title && (
          <TitlePicker
            onPick={(t) => {
              setTitle(t);
              setPicking(false);
            }}
            onClose={() => setPicking(false)}
          />
        )}

        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          {allowTitle && !fixedTitle && !title && !picking && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPicking(true)} className="text-muted-foreground">
              <Film className="h-4 w-4" /> Film or series
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSpoiler((s) => !s)}
            aria-pressed={spoiler}
            className={cn(spoiler ? "text-amber-300" : "text-muted-foreground")}
          >
            <EyeOff className="h-4 w-4" /> Spoiler
          </Button>
          <span className="ml-auto flex items-center gap-3">
            <span id={`${id}-count`} className={cn("text-xs tabular-nums", over ? "text-destructive" : "text-muted-foreground", body.length < MAX - 200 && "sr-only")}>
              {MAX - body.length} left
            </span>
            <Button type="button" size="sm" onClick={submit} disabled={busy || empty || over} className="min-w-[4.5rem]">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : submitLabel}
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}

function TitleChip({
  title,
  fixed,
  episodeFixed,
  onClear,
  onEpisode,
}: {
  title: TitleChoice;
  fixed: boolean;
  episodeFixed: boolean;
  onClear: () => void;
  onEpisode: (season?: number, episode?: number) => void;
}) {
  const [asking, setAsking] = useState(false);
  const label = title.season !== undefined ? ` · S${title.season}${title.episode !== undefined ? ` E${title.episode}` : ""}` : "";
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2">
      <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-secondary">
        {title.posterPath && <Image src={getImageUrl(title.posterPath, "w92")} alt="" fill sizes="32px" className="object-cover" />}
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block truncate font-medium">
          {title.name}
          {title.year ? <span className="font-normal text-muted-foreground"> ({title.year})</span> : null}
        </span>
        <span className="text-xs text-muted-foreground">
          {title.kind === "movie" ? "Film" : "Series"}
          {label}
        </span>
      </span>
      {/* A series page's post can still be about one episode; an episode page's is already. */}
      {title.kind === "tv" && !asking && !episodeFixed && (
        <button type="button" onClick={() => setAsking(true)} className="text-xs text-muted-foreground hover:text-white">
          {title.season !== undefined ? "Change episode" : "An episode?"}
        </button>
      )}
      {asking && (
        <EpisodePicker
          onDone={(season, episode) => {
            onEpisode(season, episode);
            setAsking(false);
          }}
        />
      )}
      {!fixed && (
        <button type="button" onClick={onClear} aria-label="Remove the title" className="rounded p-1 text-muted-foreground hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

function EpisodePicker({ onDone }: { onDone: (season?: number, episode?: number) => void }) {
  const id = useId();
  const [season, setSeason] = useState("");
  const [episode, setEpisode] = useState("");
  const num = (v: string) => (/^\d{1,4}$/.test(v) ? Number(v) : undefined);
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <label className="sr-only" htmlFor={`${id}-season`}>
        Season
      </label>
      <input id={`${id}-season`} inputMode="numeric" placeholder="S" value={season} onChange={(e) => setSeason(e.target.value)} className="h-8 w-12 rounded border border-border bg-secondary px-2" />
      <label className="sr-only" htmlFor={`${id}-episode`}>
        Episode
      </label>
      <input id={`${id}-episode`} inputMode="numeric" placeholder="E" value={episode} onChange={(e) => setEpisode(e.target.value)} className="h-8 w-12 rounded border border-border bg-secondary px-2" />
      <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => onDone(num(season), num(season) !== undefined ? num(episode) : undefined)}>
        Set
      </Button>
    </span>
  );
}

/** Search for a film or series to post about. */
/** Search for a film or series and pick one. */
export function TitlePicker({ onPick, onClose }: { onPick: (t: TitleChoice) => void; onClose: () => void }) {
  const id = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    setLoading(true);
    // An answer for an earlier search mustn't replace the one for what's typed now.
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}&limit=10`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results: SearchResult[] }) => setResults((d.results ?? []).filter((r) => r.mediaType !== "person").slice(0, 8)))
        .catch(() => !controller.signal.aborted && setResults([]))
        .finally(() => !controller.signal.aborted && setLoading(false));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
      <div className="flex items-center gap-2 px-1">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
        <label htmlFor={`${id}-search`} className="sr-only">
          Search films and series
        </label>
        <input
          id={`${id}-search`}
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onClose()}
          placeholder="Search films and series"
          className="h-9 flex-1 bg-transparent text-sm focus:outline-none"
        />
        {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        <button type="button" onClick={onClose} aria-label="Close search" className="rounded p-1 text-muted-foreground hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      {results.length > 0 && (
        <ul className="mt-1 max-h-64 overflow-y-auto">
          {results.map((r) => (
            <li key={`${r.mediaType}-${r.id}`}>
              <button
                type="button"
                onClick={() =>
                  onPick({ kind: r.mediaType as "movie" | "tv", id: String(r.id), name: r.title, posterPath: r.posterPath, year: r.subtitle.match(/\d{4}/)?.[0] })
                }
                className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/5"
              >
                <span className="relative h-10 w-7 shrink-0 overflow-hidden rounded bg-secondary">
                  {r.posterPath && <Image src={getImageUrl(r.posterPath, "w92")} alt="" fill sizes="28px" className="object-cover" />}
                </span>
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-medium">{r.title}</span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {r.mediaType === "movie" ? <Film className="h-3 w-3" /> : <Tv className="h-3 w-3" />} {r.subtitle}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
