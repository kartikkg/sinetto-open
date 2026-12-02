"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ClipboardList, FileSpreadsheet, Film, GripVertical, ListFilter, Loader2, Plus, Search, Tv, X } from "lucide-react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { getImageUrl } from "@/lib/tmdb-images";
import { useSocialAction } from "@/lib/social/client";
import { csvToTitleLines } from "@/lib/import/list-csv";
import { cn } from "@/lib/utils";

export interface ListItemView {
  id: string;
  kind: "movie" | "tv";
  externalId: string;
  title: string;
  posterPath: string | null;
  year?: string;
  note: string | null;
  addedBy: string | null;
}

interface SearchHit {
  id: number;
  mediaType: "movie" | "tv" | "person";
  title: string;
  subtitle?: string;
  posterPath: string | null;
}

/**
 * A list's titles. Anyone who can see the list gets the grid; editors also
 * get search-to-add, drag to reorder (mouse, touch by pressing and holding the
 * handle, or keyboard: focus the handle, Space, arrow keys, Space) and remove.
 * Changes apply straight away and are undone on screen if the server refuses.
 */
type Sort = "list" | "title" | "newest" | "oldest";
type Show = "all" | "movie" | "tv";

export function ListItemsEditor({
  listId,
  initialItems,
  ranked,
  canEdit,
}: {
  listId: string;
  initialItems: ListItemView[];
  ranked: boolean;
  canEdit: boolean;
}) {
  const act = useSocialAction();
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [activeId, setActiveId] = useState<string | null>(null);
  useEffect(() => setItems(initialItems), [initialItems]);
  const [sort, setSort] = useState<Sort>("list");
  const [show, setShow] = useState<Show>("all");
  const [query, setQuery] = useState("");

  // Sorted or filtered views are read-only: dragging only makes sense in the list's own order.
  const q = query.trim().toLowerCase();
  const reshaped = sort !== "list" || show !== "all" || q !== "";
  const rankOf = new Map(items.map((i, index) => [i.id, index]));
  const year = (i: ListItemView) => Number(i.year) || 0;
  const view = !reshaped
    ? items
    : items
        .filter((i) => (show === "all" || i.kind === show) && (!q || i.title.toLowerCase().includes(q)))
        .sort((a, b) =>
          sort === "title" ? a.title.localeCompare(b.title) : sort === "newest" ? year(b) - year(a) : sort === "oldest" ? year(a) - year(b) : 0
        );

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const from = items.findIndex((i) => i.id === active.id);
    const to = items.findIndex((i) => i.id === over.id);
    if (from < 0 || to < 0) return;
    const previous = items;
    const next = arrayMove(items, from, to);
    setItems(next);
    const afterItemId = to === 0 ? null : next[to - 1].id;
    const result = await act(`/api/lists/${listId}/items/${active.id}`, "PATCH", { afterItemId });
    if (!result.ok) setItems(previous);
  }

  async function remove(item: ListItemView) {
    const previous = items;
    setItems(items.filter((i) => i.id !== item.id));
    const result = await act(`/api/lists/${listId}/items/${item.id}`, "DELETE");
    if (!result.ok) setItems(previous);
    else router.refresh();
  }

  const titleOf = (id: string | number) => items.find((i) => i.id === id)?.title ?? "title";
  const positionOf = (id: string | number) => items.findIndex((i) => i.id === id) + 1;

  return (
    <div className="space-y-6">
      {canEdit && (
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <AddTitle listId={listId} existing={new Set(items.map((i) => `${i.kind}:${i.externalId}`))} onAdded={() => router.refresh()} />
          </div>
          <PasteTitles listId={listId} onAdded={() => router.refresh()} />
        </div>
      )}

      {items.length > 1 && (
        <ListToolbar sort={sort} setSort={setSort} show={show} setShow={setShow} query={query} setQuery={setQuery} shown={view.length} total={items.length} canEdit={canEdit} />
      )}

      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          {canEdit ? "Search above, or use “Add to list” on any film or series page." : "This list is empty."}
        </p>
      ) : view.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">Nothing on this list matches.</p>
      ) : !canEdit || reshaped ? (
        <ol className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {view.map((item) => (
            <StaticTitle key={item.id} item={item} index={rankOf.get(item.id) ?? 0} ranked={ranked} />
          ))}
        </ol>
      ) : (
        <DndContext
          id={`list-${listId}`}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={({ active }) => setActiveId(String(active.id))}
          onDragCancel={() => setActiveId(null)}
          onDragEnd={onDragEnd}
          accessibility={{
            screenReaderInstructions: { draggable: "To move a title, press Space, use the arrow keys to move it, then press Space again to drop it, or Escape to cancel." },
            announcements: {
              onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
              onDragOver: ({ active, over }) => (over ? `${titleOf(active.id)} moved to position ${positionOf(over.id)}.` : undefined),
              onDragEnd: ({ active, over }) => (over ? `${titleOf(active.id)} dropped at position ${positionOf(over.id)}.` : `${titleOf(active.id)} dropped.`),
              onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} cancelled.`,
            },
          }}
        >
          <SortableContext items={items.map((i) => i.id)} strategy={rectSortingStrategy}>
            <ol className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
              {items.map((item, index) => (
                <SortableTitle key={item.id} item={item} index={index} ranked={ranked} dragging={activeId === item.id} onRemove={() => remove(item)} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function TitleCard({ item, index, ranked }: { item: ListItemView; index: number; ranked: boolean }) {
  return (
    <>
      <Link href={item.kind === "movie" ? `/movies/${item.externalId}` : `/shows/${item.externalId}`} className="block" draggable={false}>
        <div className="relative aspect-[2/3] overflow-hidden rounded bg-secondary shadow-lg">
          {item.posterPath ? (
            <Image src={getImageUrl(item.posterPath, "w342")} alt={item.title} fill sizes="(max-width: 640px) 33vw, 16vw" className="object-cover" draggable={false} />
          ) : item.kind === "movie" ? (
            <Film className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
          ) : (
            <Tv className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" />
          )}
          {ranked && <span className="absolute left-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded bg-black/75 px-1 text-xs font-bold text-white">{index + 1}</span>}
        </div>
        <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-tight text-white">{item.title}</p>
        {item.year && <p className="text-[11px] text-muted-foreground">{item.year}</p>}
      </Link>
      {item.note && <p className="mt-1 line-clamp-3 text-[11px] italic text-white/70">“{item.note}”</p>}
    </>
  );
}

function StaticTitle({ item, index, ranked }: { item: ListItemView; index: number; ranked: boolean }) {
  return (
    <li className="group relative">
      <TitleCard item={item} index={index} ranked={ranked} />
    </li>
  );
}

function SortableTitle({ item, index, ranked, dragging, onRemove }: { item: ListItemView; index: number; ranked: boolean; dragging: boolean; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } = useSortable({ id: item.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("group relative", dragging && "z-20 scale-105 opacity-90 drop-shadow-2xl")}
    >
      <TitleCard item={item} index={index} ranked={ranked} />
      <div className="mt-1.5 flex items-center gap-1">
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Move ${item.title}`}
          className="flex h-8 w-8 touch-none cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-white/10 hover:text-white active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label={`Remove ${item.title}`} className="ml-auto hover:text-red-400">
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    </li>
  );
}

function AddTitle({ listId, existing, onAdded }: { listId: string; existing: Set<string>; onAdded: () => void }) {
  const act = useSocialAction();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const request = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const id = ++request.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=10`);
        const data = (await res.json()) as { results?: SearchHit[] };
        if (id === request.current) setHits((data.results ?? []).filter((r) => r.mediaType !== "person"));
      } catch {
        if (id === request.current) setHits([]);
      } finally {
        if (id === request.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  async function add(hit: SearchHit) {
    const key = `${hit.mediaType}:${hit.id}`;
    setAdding(key);
    const result = await act(`/api/lists/${listId}/items`, "POST", { kind: hit.mediaType, id: String(hit.id) });
    setAdding(null);
    if (result.ok) {
      setAdded((s) => new Set(s).add(key));
      onAdded();
    }
  }

  return (
    <div className="relative max-w-xl">
      <label htmlFor="add-title" className="sr-only">
        Add a film or series
      </label>
      <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input id="add-title" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Add a film or series…" className="pl-9" autoComplete="off" />
      {query.trim().length >= 2 && (
        <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-white/10 bg-popover p-1 shadow-2xl">
          {loading && hits.length === 0 && (
            <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </li>
          )}
          {!loading && hits.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No films or series found</li>}
          {hits.map((hit) => {
            const key = `${hit.mediaType}:${hit.id}`;
            const onList = existing.has(key) || added.has(key);
            return (
              <li key={key}>
                <button
                  type="button"
                  disabled={onList || adding === key}
                  onClick={() => add(hit)}
                  className={cn("flex w-full items-center gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-white/10", onList && "opacity-60")}
                >
                  <span className="relative aspect-[2/3] w-8 shrink-0 overflow-hidden rounded-sm bg-secondary">
                    {hit.posterPath && <Image src={getImageUrl(hit.posterPath, "w92")} alt="" fill sizes="32px" className="object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{hit.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{hit.subtitle}</span>
                  </span>
                  {adding === key ? <Loader2 className="h-4 w-4 animate-spin" /> : onList ? <span className="text-xs text-muted-foreground">On list</span> : <Plus className="h-4 w-4" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Sort and filter. */
function ListToolbar(props: {
  sort: Sort;
  setSort: (s: Sort) => void;
  show: Show;
  setShow: (s: Show) => void;
  query: string;
  setQuery: (q: string) => void;
  shown: number;
  total: number;
  canEdit: boolean;
}) {
  const select = "h-9 rounded-lg border border-border bg-secondary px-2 text-sm";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ListFilter className="h-4 w-4 text-muted-foreground" aria-hidden />
      <label className="sr-only" htmlFor="list-sort">
        Sort
      </label>
      <select id="list-sort" value={props.sort} onChange={(e) => props.setSort(e.target.value as Sort)} className={select}>
        <option value="list">List order</option>
        <option value="title">Title A–Z</option>
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
      </select>
      <label className="sr-only" htmlFor="list-show">
        Show
      </label>
      <select id="list-show" value={props.show} onChange={(e) => props.setShow(e.target.value as Show)} className={select}>
        <option value="all">Films and series</option>
        <option value="movie">Films</option>
        <option value="tv">Series</option>
      </select>
      <Input value={props.query} onChange={(e) => props.setQuery(e.target.value)} placeholder="Filter by title" aria-label="Filter by title" className="h-9 w-40" />
      {props.shown !== props.total && (
        <span className="text-xs text-muted-foreground">
          {props.shown} of {props.total}
        </span>
      )}
      {props.canEdit && (props.sort !== "list" || props.show !== "all" || props.query.trim()) && (
        <span className="text-xs text-muted-foreground">Back to list order to drag titles around.</span>
      )}
    </div>
  );
}

/** Many titles at once, one per line. */
/** Lines the server takes per request; longer pastes and spreadsheets go in batches. */
const BATCH_LINES = 50;
/** A list holds at most this many titles, so there's no point sending more. */
const MAX_LINES = 500;

function PasteTitles({ listId, onAdded }: { listId: string; onAdded: () => void }) {
  const act = useSocialAction();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [skipped, setSkipped] = useState<Array<{ line: string; reason: string }>>([]);
  const file = useRef<HTMLInputElement>(null);

  async function submit() {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MAX_LINES);
    if (lines.length === 0) return;
    setBusy(true);
    const added: string[] = [];
    const missed: Array<{ line: string; reason: string }> = [];
    let stoppedAt = lines.length;
    for (let i = 0; i < lines.length; i += BATCH_LINES) {
      setProgress({ done: i, total: lines.length });
      const batch = lines.slice(i, i + BATCH_LINES);
      const result = await act<{ added: string[]; skipped: Array<{ line: string; reason: string }> }>(`/api/lists/${listId}/items/bulk`, "POST", { text: batch.join("\n") });
      if (!result.ok || !result.data) {
        stoppedAt = i;
        break;
      }
      added.push(...result.data.added);
      missed.push(...result.data.skipped);
    }
    setBusy(false);
    setProgress(null);
    // Titles already on the list are done, not problems. Lines that need fixing, and
    // anything not sent (an error part-way), stay in the box.
    const toFix = missed.filter((m) => m.reason !== "Already on the list");
    const already = missed.length - toFix.length;
    const unsent = lines.slice(stoppedAt);
    if (added.length || missed.length) {
      const notes = [already && `${already} already on the list`, toFix.length && `${toFix.length} couldn't be added; they're left in the box`].filter(Boolean);
      toast({
        title: added.length ? `Added ${added.length} ${added.length === 1 ? "title" : "titles"}` : "Nothing added",
        description: notes.length ? `${notes.join(". ")}.`.replace(/^./, (c) => c.toUpperCase()) : undefined,
      });
    }
    if (added.length) onAdded();
    setSkipped(toFix);
    setText([...toFix.map((m) => m.line), ...unsent].join("\n"));
    if (toFix.length === 0 && unsent.length === 0) setOpen(false);
  }

  async function upload(chosen: File | undefined) {
    if (file.current) file.current.value = "";
    if (!chosen) return;
    if (chosen.size > 2_000_000) return toast({ title: "That file is too big", description: "Save just the list as a CSV file, under 2 MB.", variant: "destructive" });
    if (/\.(xlsx?|ods|numbers)$/i.test(chosen.name)) {
      return toast({ title: "Save it as CSV first", description: "In your spreadsheet app choose File → Save as (or Download) → CSV, then upload that.", variant: "destructive" });
    }
    const lines = csvToTitleLines(await chosen.text());
    if (lines.length === 0) return toast({ title: "No titles found in that file", description: "Put one title per row, with a Title or Name column.", variant: "destructive" });
    const kept = lines.slice(0, MAX_LINES);
    setSkipped([]);
    setText(kept.join("\n"));
    toast({
      title: `Found ${kept.length} ${kept.length === 1 ? "title" : "titles"}`,
      description: lines.length > MAX_LINES ? `Only the first ${MAX_LINES} fit on a list. Check them, then add.` : "Check them, then add them to the list.",
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <ClipboardList className="h-4 w-4" /> Paste titles
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Paste titles</DialogTitle>
            <DialogDescription>
              One per line. Add the year in brackets to be sure, and start a line with “tv:” for a series. Or upload a spreadsheet saved as CSV, with a
              Title or Name column.
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            aria-label="Titles, one per line"
            placeholder={"Heat (1995)\nParasite (2019)\ntv: The Wire"}
            className="w-full rounded-lg border border-border bg-secondary px-3 py-2 text-sm placeholder:text-muted-foreground"
          />
          {skipped.length > 0 && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-sm">
              <p className="font-medium text-amber-300">These couldn&apos;t be added, and are left above to fix:</p>
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {skipped.map((m, i) => (
                  // The same line can be pasted twice.
                  <li key={i}>
                    {m.line} · {m.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <input ref={file} type="file" accept=".csv,text/csv,.txt,text/plain" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
            <Button variant="outline" className="mr-auto" onClick={() => file.current?.click()} disabled={busy}>
              <FileSpreadsheet className="h-4 w-4" /> Upload CSV
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button onClick={submit} disabled={busy || !text.trim()}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {progress && progress.total > BATCH_LINES ? `Adding ${progress.done + 1}–${Math.min(progress.done + BATCH_LINES, progress.total)} of ${progress.total}` : "Add to list"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
