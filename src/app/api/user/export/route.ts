import { APP_NAME, APP_SLUG } from "@/lib/brand";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { rateLimit } from "@/lib/api/rate-limit";
import { requireUser } from "@/lib/social/viewer";

const film = { select: { externalId: true, title: true, releaseDate: true } } as const;
const series = { select: { externalId: true, name: true, firstAirDate: true } } as const;
const year = (d: Date | null | undefined) => (d ? d.getUTCFullYear() : null);
const title = (m: { externalId: string; title: string; releaseDate: Date | null } | null, s: { externalId: string; name: string; firstAirDate: Date | null } | null) =>
  m ? { type: "film", tmdbId: m.externalId, title: m.title, year: year(m.releaseDate) } : s ? { type: "series", tmdbId: s.externalId, title: s.name, year: year(s.firstAirDate) } : null;

/**
 * Everything someone has put into Sinetto, as one JSON file they can keep or
 * take elsewhere. Free for everyone. TMDB ids identify every title.
 */
export async function GET() {
  const { viewer, error } = await requireUser();
  if (error) return error;
  if (!rateLimit(`export:${viewer.id}`, 5, 60 * 60_000).ok) {
    return NextResponse.json({ error: "You've downloaded your data a few times already. Try again in an hour." }, { status: 429 });
  }

  try {
    const userId = viewer.id;
    const [user, watchlist, films, episodes, rewatches, ratings, reviews, lists, favourites, notes, following, posts, reactions, clubs, challenges, badges] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, username: true, bio: true, activityPublic: true, watchlistPublic: true, createdAt: true } }),
      prisma.watchlistItem.findMany({ where: { userId }, orderBy: { addedAt: "asc" }, select: { addedAt: true, movie: film, show: series } }),
      prisma.userMovie.findMany({ where: { userId }, select: { status: true, watchedAt: true, rewatchCount: true, movie: film } }),
      prisma.watchHistory.findMany({
        where: { userId, episodeId: { not: null } },
        orderBy: { watchedAt: "asc" },
        select: { watchedAt: true, show: series, episode: { select: { seasonNumber: true, episodeNumber: true, name: true } } },
      }),
      prisma.rewatch.findMany({ where: { userId }, orderBy: { watchedAt: "asc" }, select: { watchedAt: true, seasonNumber: true, movie: film, show: series } }),
      prisma.rating.findMany({ where: { userId }, select: { value: true, updatedAt: true, movie: film, show: series } }),
      prisma.review.findMany({ where: { userId }, select: { content: true, containsSpoilers: true, createdAt: true, updatedAt: true, movie: film, show: series } }),
      prisma.list.findMany({
        where: { ownerId: userId },
        select: { title: true, description: true, visibility: true, ranked: true, createdAt: true, items: { orderBy: { position: "asc" }, select: { note: true, movie: film, show: series } } },
      }),
      prisma.favorite.findMany({ where: { userId }, select: { createdAt: true, movie: film, show: series } }),
      prisma.privateNote.findMany({ where: { userId }, select: { body: true, updatedAt: true, movie: film, show: series } }),
      prisma.follow.findMany({ where: { followerId: userId }, select: { createdAt: true, following: { select: { username: true } } } }),
      prisma.post.findMany({
        where: { authorId: userId, deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, body: true, spoiler: true, createdAt: true, parentId: true, quoteOfId: true, seasonNumber: true, episodeNumber: true, movie: film, show: series, club: { select: { slug: true } } },
      }),
      prisma.reaction.findMany({ where: { userId }, select: { kind: true, seasonNumber: true, episodeNumber: true, updatedAt: true, movie: film, show: series } }),
      prisma.clubMember.findMany({ where: { userId }, select: { role: true, joinedAt: true, club: { select: { slug: true, name: true } } } }),
      prisma.challengeEntry.findMany({ where: { userId }, select: { joinedAt: true, completedAt: true, challenge: { select: { slug: true, title: true } } } }),
      prisma.badge.findMany({ where: { userId }, select: { key: true, awardedAt: true } }),
    ]);

    const data = {
      exportedAt: new Date().toISOString(),
      about: `Your data from ${APP_NAME}. Titles are identified by their TMDB id (themoviedb.org). Ratings are out of 10.`,
      account: user,
      watchlist: watchlist.map((w) => ({ ...title(w.movie, w.show), addedAt: w.addedAt })),
      films: films.flatMap((f) => (f.movie ? [{ ...title(f.movie, null), status: f.status, watchedAt: f.watchedAt, rewatches: f.rewatchCount }] : [])),
      episodes: episodes.map((e) => ({ ...title(null, e.show), season: e.episode?.seasonNumber, episode: e.episode?.episodeNumber, episodeTitle: e.episode?.name, watchedAt: e.watchedAt })),
      rewatches: rewatches.map((r) => ({ ...title(r.movie, r.show), ...(r.show ? { season: r.seasonNumber ?? "whole series" } : {}), watchedAt: r.watchedAt })),
      ratings: ratings.map((r) => ({ ...title(r.movie, r.show), rating: r.value, ratedAt: r.updatedAt })),
      reviews: reviews.map((r) => ({ ...title(r.movie, r.show), review: r.content, containsSpoilers: r.containsSpoilers, createdAt: r.createdAt, updatedAt: r.updatedAt })),
      lists: lists.map((l) => ({ ...l, items: l.items.map((i) => ({ ...title(i.movie, i.show), note: i.note })) })),
      favourites: favourites.map((f) => ({ ...title(f.movie, f.show), addedAt: f.createdAt })),
      privateNotes: notes.map((n) => ({ ...title(n.movie, n.show), note: n.body, updatedAt: n.updatedAt })),
      following: following.flatMap((f) => (f.following.username ? [{ username: f.following.username, since: f.createdAt }] : [])),
      posts: posts.map((p) => ({
        id: p.id,
        text: p.body,
        containsSpoilers: p.spoiler,
        createdAt: p.createdAt,
        ...(p.movie || p.show ? { about: { ...title(p.movie, p.show), ...(p.seasonNumber !== null ? { season: p.seasonNumber } : {}), ...(p.episodeNumber !== null ? { episode: p.episodeNumber } : {}) } } : {}),
        ...(p.parentId ? { replyTo: p.parentId } : {}),
        ...(p.quoteOfId ? { quoting: p.quoteOfId } : {}),
        ...(p.club ? { club: p.club.slug } : {}),
      })),
      reactions: reactions.map((r) => ({ ...title(r.movie, r.show), ...(r.show ? { season: r.seasonNumber, episode: r.episodeNumber } : {}), reaction: r.kind, at: r.updatedAt })),
      clubs: clubs.map((c) => ({ club: c.club.slug, name: c.club.name, role: c.role, joinedAt: c.joinedAt })),
      challenges: challenges.map((c) => ({ challenge: c.challenge.slug, title: c.challenge.title, joinedAt: c.joinedAt, completedAt: c.completedAt })),
      badges: badges.map((b) => ({ badge: b.key, awardedAt: b.awardedAt })),
    };

    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${APP_SLUG}-export-${day}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return errorResponse(err, "Data export");
  }
}
