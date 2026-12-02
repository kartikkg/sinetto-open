"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { ChevronDown, Loader2, Lock, NotebookPen, Repeat, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { useSocialAction } from "@/lib/social/client";
import { Pop } from "@/components/motion/pop";
import { RollingNumber } from "@/components/motion/rolling-number";
import { useTracking } from "@/lib/tracking/store";

interface Extras {
  note: string | null;
  rewatches: number;
  watched: boolean;
}

interface SeriesOptions {
  seasons: Array<{ number: number; name: string }>;
  series: boolean;
}

/**
 * Extras on a film or series page: a private note, and a rewatch log (a
 * film, or a season or whole series).
 */
export function TitleExtras({ kind, id, title }: { kind: "movie" | "tv"; id: string; title: string }) {
  const { status } = useSession();
  const act = useSocialAction();
  // Watched comes from the same store as the Mark Watched button, so the
  // rewatch control appears as soon as the film is marked watched.
  const tracking = useTracking();
  const base = `/api/user/${kind === "movie" ? "movie" : "show"}/${id}`;
  const [extras, setExtras] = useState<Extras | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [pops, setPops] = useState(0);
  // What a series rewatch can be logged for; fetched when the menu opens, so it matches what's just been marked.
  const [options, setOptions] = useState<SeriesOptions | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    fetch(`${base}/note`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Extras | null) => {
        if (!cancelled && data) setExtras(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status, base]);

  useEffect(() => {
    if (editing) box.current?.focus();
  }, [editing]);

  if (status !== "authenticated" || !extras) return null;

  async function saveNote() {
    setSaving(true);
    const result = await act<{ note: string | null }>(`${base}/note`, "PUT", { body: draft });
    setSaving(false);
    if (!result.ok) return;
    setExtras((e) => (e ? { ...e, note: result.data?.note ?? null } : e));
    setEditing(false);
    toast({ title: result.data?.note ? "Note saved" : "Note removed", description: "Only you can see it." });
  }

  async function rewatch(undo = false, season?: number | null) {
    const body = kind === "tv" && !undo ? { season: season ?? null } : undefined;
    const result = await act<{ rewatches: number }>(`${base}/rewatch`, undo ? "DELETE" : "POST", body);
    if (!result.ok || !result.data) return;
    setExtras((e) => (e ? { ...e, rewatches: result.data!.rewatches } : e));
    if (!undo) {
      setPops((p) => p + 1);
      const what = kind === "tv" ? (season == null ? "The whole series" : (options?.seasons.find((s) => s.number === season)?.name ?? `Season ${season}`)) : null;
      toast({ title: "Rewatch logged", description: what ? `${title}: ${what}` : title });
    }
  }

  async function loadOptions() {
    const res = await fetch(`${base}/rewatch`).catch(() => null);
    const data = (await res?.json().catch(() => null)) as SeriesOptions | null;
    setOptions(data ?? { seasons: [], series: false });
  }

  const rewatchCount = extras.rewatches > 0 && (
    <>
      <span className="text-sm text-muted-foreground">
        Rewatched <RollingNumber value={extras.rewatches} className="font-semibold text-white" /> {extras.rewatches === 1 ? "time" : "times"}
      </span>
      <button type="button" onClick={() => rewatch(true)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
        <Undo2 className="h-3 w-3" /> Undo last
      </button>
    </>
  );

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      {kind === "movie" && tracking.ready && tracking.isMovieWatched(Number(id)) && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => rewatch()}>
            <Pop trigger={pops} burstClassName="border-primary">
              <Repeat className="h-4 w-4" />
            </Pop>
            Watched it again
          </Button>
          {rewatchCount}
        </div>
      )}

      {kind === "tv" && (
        <div className="flex flex-wrap items-center gap-3">
          <DropdownMenu
            onOpenChange={(open) => {
              if (open) {
                setOptions(null);
                void loadOptions();
              }
            }}
          >
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Pop trigger={pops} burstClassName="border-primary">
                  <Repeat className="h-4 w-4" />
                </Pop>
                Log a rewatch
                <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-72 w-60 overflow-y-auto">
              {options === null ? (
                <div className="flex justify-center p-3">
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                </div>
              ) : options.seasons.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">Finish a season (every aired episode) to log rewatching it.</p>
              ) : (
                <>
                  {options.series && <DropdownMenuItem onSelect={() => void rewatch(false, null)}>The whole series</DropdownMenuItem>}
                  {options.seasons.map((season) => (
                    <DropdownMenuItem key={season.number} onSelect={() => void rewatch(false, season.number)}>
                      {season.name}
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {rewatchCount}
        </div>
      )}

      {editing ? (
        <div className="space-y-2">
          <label htmlFor={`note-${kind}-${id}`} className="flex items-center gap-2 text-sm font-medium">
            <NotebookPen className="h-4 w-4 text-primary" /> Private note
          </label>
          <textarea
            id={`note-${kind}-${id}`}
            ref={box}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={4000}
            rows={4}
            placeholder="Where you watched it, who with, what stayed with you…"
            className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
          />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={saveNote} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save note
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Only you can see this
            </span>
          </div>
        </div>
      ) : extras.note ? (
        <button
          type="button"
          onClick={() => {
            setDraft(extras.note ?? "");
            setEditing(true);
          }}
          className="block w-full rounded-lg text-left"
          aria-label="Edit your private note"
        >
          <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <NotebookPen className="h-3.5 w-3.5 text-primary" /> Your private note
          </span>
          <span className="mt-1 block whitespace-pre-line break-words text-sm text-white/85">{extras.note}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft("");
            setEditing(true);
          }}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-white"
        >
          <NotebookPen className="h-4 w-4" /> Add a private note
        </button>
      )}
    </div>
  );
}
