import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import { parseTmdbId } from "@/lib/api/http";

export const MAX_LIST_ITEMS = 500;
export const MAX_LISTS_PER_USER = 300;
export const MAX_COLLABORATORS = 20;

export const listTitleSchema = z.string().trim().min(1, "Give the list a name").max(100, "Keep the name to 100 characters");
export const listDescriptionSchema = z.string().trim().max(1000, "Keep the description to 1000 characters");
export const visibilitySchema = z.enum(["PUBLIC", "PRIVATE"]);

export const titleRefSchema = z.object({
  kind: z.enum(["movie", "tv"]),
  id: z.string().regex(/^[1-9]\d{0,9}$/),
});
export type TitleRef = z.infer<typeof titleRefSchema>;

/** The stored row for a TMDB title, creating it from TMDB the first time. */
export async function resolveTitle(ref: TitleRef): Promise<{ movieId: string } | { showId: string }> {
  const id = parseTmdbId(ref.id);
  if (ref.kind === "movie") return { movieId: (await ensureMovie(id)).id };
  return { showId: (await ensureShow(id)).id };
}

/** Where a new item goes: after everything already there. */
export async function endPosition(listId: string): Promise<number> {
  const last = await prisma.listItem.findFirst({ where: { listId }, orderBy: { position: "desc" }, select: { position: true } });
  return (last?.position ?? 0) + 1024;
}

/**
 * A position between two neighbours. Halving gives ~50 moves into the same
 * gap before floats run out of precision; when that happens the list is
 * renumbered (rare, and only touches that list).
 */
export async function positionAfter(listId: string, afterItemId: string | null, movingItemId: string): Promise<number> {
  const items = await prisma.listItem.findMany({
    where: { listId, id: { not: movingItemId } },
    orderBy: { position: "asc" },
    select: { id: true, position: true },
  });
  const index = afterItemId === null ? -1 : items.findIndex((i) => i.id === afterItemId);
  if (afterItemId !== null && index === -1) throw new Error("Unknown neighbour");

  const before = index >= 0 ? items[index].position : null;
  const after = items[index + 1]?.position ?? null;
  const candidate = before === null ? (after === null ? 1024 : after - 1024) : after === null ? before + 1024 : (before + after) / 2;

  if ((before !== null && candidate <= before) || (after !== null && candidate >= after) || (before !== null && after !== null && after - before < 1e-6)) {
    // Out of room: spread everything out again, then retry once.
    await prisma.$transaction(items.map((item, i) => prisma.listItem.update({ where: { id: item.id }, data: { position: (i + 1) * 1024 } })));
    return positionAfter(listId, afterItemId, movingItemId);
  }
  return candidate;
}

/** Posters for a list's cover: its first few items. */
export const LIST_COVER_ITEMS = {
  orderBy: { position: "asc" as const },
  take: 4,
  select: {
    movie: { select: { externalId: true, title: true, posterPath: true } },
    show: { select: { externalId: true, name: true, posterPath: true } },
  },
};

export function coverPosters(items: Array<{ movie: { posterPath: string | null } | null; show: { posterPath: string | null } | null }>) {
  return items.map((i) => i.movie?.posterPath ?? i.show?.posterPath ?? null).filter((p): p is string => !!p);
}
