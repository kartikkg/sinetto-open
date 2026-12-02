import { prisma } from "@/lib/db/client";
import { ensureMovie, ensureShow } from "@/lib/db/ensure-content";
import type { Viewer } from "@/lib/social/viewer";
import type { ReactionKind, ReactionRef, ReactionSummary } from "./reaction-kinds";

/**
 * Reactions are stored under one key per thing ("movie:<id>" or
 * "episode:<showId>:<season>:<episode>", with our own ids), so a person has at
 * most one for each and the counts are a single grouped read.
 */
async function targetOf(ref: ReactionRef, create: boolean) {
  if (ref.kind === "movie") {
    const movie = create ? await ensureMovie(ref.id) : await prisma.movie.findFirst({ where: { externalId: ref.id, externalSource: "tmdb" }, select: { id: true } });
    return movie ? { target: `movie:${movie.id}`, data: { movieId: movie.id } } : null;
  }
  const show = create ? await ensureShow(ref.id) : await prisma.tVShow.findFirst({ where: { externalId: ref.id, externalSource: "tmdb" }, select: { id: true } });
  return show
    ? { target: `episode:${show.id}:${ref.season}:${ref.episode}`, data: { showId: show.id, seasonNumber: ref.season, episodeNumber: ref.episode } }
    : null;
}

async function summaryFor(target: string, viewerId: string | null): Promise<ReactionSummary> {
  const [groups, mine] = await Promise.all([
    // Suspended accounts don't count.
    prisma.reaction.groupBy({ by: ["kind"], where: { target, user: { suspendedAt: null } }, _count: { _all: true } }),
    viewerId ? prisma.reaction.findUnique({ where: { userId_target: { userId: viewerId, target } }, select: { kind: true } }) : null,
  ]);
  const counts: ReactionSummary["counts"] = {};
  let total = 0;
  for (const g of groups) {
    counts[g.kind as ReactionKind] = g._count._all;
    total += g._count._all;
  }
  return { counts, total, mine: (mine?.kind as ReactionKind | undefined) ?? null };
}

export async function reactionSummary(ref: ReactionRef, viewerId: string | null): Promise<ReactionSummary> {
  const t = await targetOf(ref, false);
  return t ? summaryFor(t.target, viewerId) : { counts: {}, total: 0, mine: null };
}

/** Sets the viewer's reaction (or clears it, with null) and returns the new counts. */
export async function setReaction(viewer: Viewer, ref: ReactionRef, kind: ReactionKind | null): Promise<ReactionSummary> {
  const t = await targetOf(ref, kind !== null);
  if (!t) return { counts: {}, total: 0, mine: null };
  const where = { userId_target: { userId: viewer.id, target: t.target } };
  if (kind) await prisma.reaction.upsert({ where, create: { userId: viewer.id, target: t.target, kind, ...t.data }, update: { kind } });
  else await prisma.reaction.deleteMany({ where: { userId: viewer.id, target: t.target } });
  return summaryFor(t.target, viewer.id);
}
