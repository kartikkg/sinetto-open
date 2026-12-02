import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { HttpError } from "@/lib/api/http";
import { resolveTitle, titleRefSchema } from "@/lib/social/lists";
import { handle, notifySocial } from "@/lib/social/notify";
import type { Viewer } from "@/lib/social/viewer";
import { MOVIE, SHOW, titleView, type TitleView } from "./posts";

/**
 * Clubs: communities around a genre, a director or a theme. Anyone with a
 * username can start one or join one; posts in a club are public, like all
 * posts, and only members can write them. The owner runs it: picks the
 * week's film or series (so can moderators), makes moderators, hands it on,
 * edits or deletes it. Moderators can remove posts and ban members; a ban
 * keeps someone out until it's lifted.
 */

export type ClubRole = "OWNER" | "MOD" | "MEMBER" | "BANNED";
export const RUNS_CLUB: ClubRole[] = ["OWNER", "MOD"];

export const clubInputSchema = z.object({
  name: z.string().trim().min(3, "Give it a name of at least 3 characters").max(60, "Keep the name to 60 characters"),
  description: z.string().trim().max(500, "Keep the description to 500 characters").default(""),
  topic: z
    .string()
    .trim()
    .max(30, "Keep the topic to 30 characters")
    .optional()
    .transform((t) => t || null),
});
export type ClubInput = z.infer<typeof clubInputSchema>;

export const pickInputSchema = z.object({
  title: titleRefSchema,
  note: z
    .string()
    .trim()
    .max(280, "Keep the note to 280 characters")
    .optional()
    .transform((n) => n || null),
});

export const roleInputSchema = z.object({ role: z.enum(["OWNER", "MOD", "MEMBER", "BANNED"]) });

/** "Horror Heads!" → "horror-heads". */
function slugBase(name: string) {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return base.length >= 2 ? base : "club";
}

async function freeSlug(name: string) {
  const base = slugBase(name);
  const taken = new Set((await prisma.club.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((c) => c.slug));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return `${base}-${Date.now().toString(36)}`;
}

/** The Monday a week starts, as "YYYY-MM-DD" (UTC). */
export function weekOf(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export async function clubBySlug(slug: string) {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  return prisma.club.findUnique({ where: { slug } });
}

async function requireClub(slug: string) {
  const club = await clubBySlug(slug);
  if (!club) throw new HttpError(404, "That club doesn't exist");
  return club;
}

export async function roleIn(clubId: string, userId: string | null | undefined): Promise<ClubRole | null> {
  if (!userId) return null;
  const m = await prisma.clubMember.findUnique({ where: { clubId_userId: { clubId, userId } }, select: { role: true } });
  return (m?.role as ClubRole | undefined) ?? null;
}

async function requireRole(viewer: Viewer, clubId: string, allowed: ClubRole[]) {
  const role = await roleIn(clubId, viewer.id);
  if (!role || !allowed.includes(role)) throw new HttpError(403, "Only the people running this club can do that");
  return role;
}

export async function createClub(viewer: Viewer, input: ClubInput) {
  const slug = await freeSlug(input.name);
  return prisma.club.create({
    data: { slug, name: input.name, description: input.description, topic: input.topic, createdById: viewer.id, members: { create: { userId: viewer.id, role: "OWNER" } } },
  });
}

export async function updateClub(viewer: Viewer, slug: string, input: ClubInput) {
  const club = await requireClub(slug);
  if (!viewer.isAdmin) await requireRole(viewer, club.id, ["OWNER"]);
  // The address stays the same, so links to the club keep working.
  return prisma.club.update({ where: { id: club.id }, data: { name: input.name, description: input.description, topic: input.topic } });
}

/** The owner closes the club (a site moderator can too): its posts and picks go with it. */
export async function deleteClub(viewer: Viewer, slug: string) {
  const club = await requireClub(slug);
  if (!viewer.isAdmin) await requireRole(viewer, club.id, ["OWNER"]);
  await prisma.club.delete({ where: { id: club.id } });
}

export async function joinClub(viewer: Viewer, slug: string) {
  const club = await requireClub(slug);
  const role = await roleIn(club.id, viewer.id);
  if (role === "BANNED") throw new HttpError(403, "You can't join this club");
  if (role) return role;
  await prisma.clubMember.create({ data: { clubId: club.id, userId: viewer.id, role: "MEMBER" } }).catch(() => null);
  const owner = await prisma.clubMember.findFirst({ where: { clubId: club.id, role: "OWNER" }, select: { userId: true } });
  if (owner) {
    await notifySocial({ userId: owner.userId, actorId: viewer.id, type: "CLUB", title: `${handle(viewer)} joined ${club.name}`, body: "", linkUrl: `/clubs/${club.slug}?tab=members`, repeat: "once" });
  }
  return "MEMBER" as const;
}

export async function leaveClub(viewer: Viewer, slug: string) {
  const club = await requireClub(slug);
  const role = await roleIn(club.id, viewer.id);
  if (role === "OWNER") throw new HttpError(400, "Hand the club to someone else first, or delete it");
  // A ban stays when the banned person "leaves".
  if (role && role !== "BANNED") await prisma.clubMember.delete({ where: { clubId_userId: { clubId: club.id, userId: viewer.id } } });
}

/**
 * Changes someone's place in a club. The owner can make or unmake moderators,
 * hand the club on (becoming a moderator) and ban anyone; a moderator can ban
 * members (not other moderators or the owner).
 */
export async function setMemberRole(viewer: Viewer, slug: string, userId: string, role: ClubRole) {
  const club = await requireClub(slug);
  const mine = await requireRole(viewer, club.id, RUNS_CLUB);
  if (userId === viewer.id) throw new HttpError(400, "You can't change your own role");
  const theirs = await roleIn(club.id, userId);
  if (!theirs) throw new HttpError(404, "They're not in this club");
  if (mine === "MOD" && (role !== "BANNED" || theirs !== "MEMBER")) throw new HttpError(403, "Only the owner can do that");
  if (theirs === "BANNED" && role !== "BANNED") throw new HttpError(400, "Lift the ban first; then they can join again");

  const key = { clubId_userId: { clubId: club.id, userId } };
  if (role === "OWNER") {
    await prisma.$transaction([
      prisma.clubMember.update({ where: key, data: { role: "OWNER" } }),
      prisma.clubMember.update({ where: { clubId_userId: { clubId: club.id, userId: viewer.id } }, data: { role: "MOD" } }),
    ]);
  } else {
    await prisma.clubMember.update({ where: key, data: { role } });
  }
  if (role === "MOD" || role === "OWNER") {
    await notifySocial({
      userId,
      actorId: viewer.id,
      type: "CLUB",
      title: role === "OWNER" ? `${handle(viewer)} handed ${club.name} to you` : `${handle(viewer)} made you a moderator of ${club.name}`,
      body: "",
      linkUrl: `/clubs/${club.slug}`,
      repeat: "always",
    });
  }
}

/** Removes a member (the owner: anyone but themselves; a moderator: members), or lifts a ban. */
export async function removeMember(viewer: Viewer, slug: string, userId: string) {
  const club = await requireClub(slug);
  const mine = await requireRole(viewer, club.id, RUNS_CLUB);
  const theirs = await roleIn(club.id, userId);
  if (!theirs) return;
  if (theirs === "OWNER" || (mine === "MOD" && theirs === "MOD")) throw new HttpError(403, "Only the owner can do that");
  await prisma.clubMember.delete({ where: { clubId_userId: { clubId: club.id, userId } } });
}

/** This week's pick, set (or changed) by the owner or a moderator. Members hear about it once a week. */
export async function setPick(viewer: Viewer, slug: string, input: z.infer<typeof pickInputSchema>) {
  const club = await requireClub(slug);
  await requireRole(viewer, club.id, RUNS_CLUB);
  const title = await resolveTitle(input.title);
  const week = weekOf();
  const data = { movieId: "movieId" in title ? title.movieId : null, showId: "showId" in title ? title.showId : null, note: input.note, pickedById: viewer.id };
  const pick = await prisma.clubPick.upsert({
    where: { clubId_weekOf: { clubId: club.id, weekOf: week } },
    create: { clubId: club.id, weekOf: week, ...data },
    update: data,
    include: { movie: MOVIE, show: SHOW },
  });
  const name = pick.movie?.title ?? pick.show?.name ?? "a title";
  const members = await prisma.clubMember.findMany({
    where: { clubId: club.id, role: { not: "BANNED" }, userId: { not: viewer.id } },
    select: { userId: true },
    take: 1000,
  });
  for (const m of members) {
    await notifySocial({
      userId: m.userId,
      actorId: viewer.id,
      type: "CLUB",
      title: `${club.name} is watching ${name} this week`,
      body: input.note ?? "",
      linkUrl: `/clubs/${club.slug}#pick-${week}`,
      repeat: "once",
    });
  }
  return pick;
}

export async function clearPick(viewer: Viewer, slug: string) {
  const club = await requireClub(slug);
  await requireRole(viewer, club.id, RUNS_CLUB);
  await prisma.clubPick.deleteMany({ where: { clubId: club.id, weekOf: weekOf() } });
}

/**
 * Before an account is deleted: each club it owns passes to its longest-serving
 * moderator (or else member). A club with nobody else in it is closed.
 */
export async function handOnClubsOf(userId: string) {
  const owned = await prisma.clubMember.findMany({ where: { userId, role: "OWNER" }, select: { clubId: true } });
  for (const { clubId } of owned) {
    const heir =
      (await prisma.clubMember.findFirst({ where: { clubId, role: "MOD", userId: { not: userId }, user: { suspendedAt: null } }, orderBy: { joinedAt: "asc" } })) ??
      (await prisma.clubMember.findFirst({ where: { clubId, role: "MEMBER", userId: { not: userId }, user: { suspendedAt: null } }, orderBy: { joinedAt: "asc" } }));
    if (heir) await prisma.clubMember.update({ where: { clubId_userId: { clubId, userId: heir.userId } }, data: { role: "OWNER" } });
    else await prisma.club.delete({ where: { id: clubId } });
  }
}

// ─── Reading ─────────────────────────────────────────────────────────────────

const LIVE_MEMBERS = { members: { where: { role: { not: "BANNED" } } } } as const;

export interface ClubCard {
  slug: string;
  name: string;
  description: string;
  topic: string | null;
  members: number;
}

const cardOf = (c: { slug: string; name: string; description: string; topic: string | null; _count: { members: number } }): ClubCard => ({
  slug: c.slug,
  name: c.name,
  description: c.description,
  topic: c.topic,
  members: c._count.members,
});

const CARD_SELECT = { slug: true, name: true, description: true, topic: true, _count: { select: LIVE_MEMBERS } } as const;

/** Clubs to browse: the biggest first, or those matching a search. */
export async function listClubs(q?: string | null, take = 30): Promise<ClubCard[]> {
  const term = q?.trim().slice(0, 60);
  const where: Prisma.ClubWhereInput = term ? { OR: [{ name: { contains: term } }, { topic: { contains: term } }, { description: { contains: term } }] } : {};
  const clubs = await prisma.club.findMany({ where, select: CARD_SELECT, orderBy: [{ members: { _count: "desc" } }, { createdAt: "desc" }], take });
  return clubs.map(cardOf);
}

export async function newestClubs(take = 6): Promise<ClubCard[]> {
  return (await prisma.club.findMany({ select: CARD_SELECT, orderBy: { createdAt: "desc" }, take })).map(cardOf);
}

/** The clubs someone belongs to, most recently joined first. */
export async function clubsOf(userId: string, take = 50): Promise<ClubCard[]> {
  const rows = await prisma.clubMember.findMany({
    where: { userId, role: { not: "BANNED" } },
    orderBy: { joinedAt: "desc" },
    take,
    select: { club: { select: CARD_SELECT } },
  });
  return rows.map((r) => cardOf(r.club));
}

export interface PickView {
  weekOf: string;
  title: TitleView;
  note: string | null;
  pickedBy: { username: string | null; name: string | null } | null;
}

function pickView(p: {
  weekOf: string;
  note: string | null;
  movie: Parameters<typeof titleView>[0];
  show: Parameters<typeof titleView>[1];
  pickedBy: { username: string | null; name: string | null } | null;
}): PickView | null {
  const title = titleView(p.movie, p.show);
  return title ? { weekOf: p.weekOf, title, note: p.note, pickedBy: p.pickedBy } : null;
}

/** A club's page: the club, the viewer's place in it, this week's pick and the ones before. */
export async function loadClub(slug: string, viewerId: string | null) {
  const club = await clubBySlug(slug);
  if (!club) return null;
  const week = weekOf();
  const [members, posts, role, picks] = await Promise.all([
    prisma.clubMember.count({ where: { clubId: club.id, role: { not: "BANNED" } } }),
    prisma.post.count({ where: { clubId: club.id, isReply: false, deletedAt: null, removedAt: null } }),
    roleIn(club.id, viewerId),
    prisma.clubPick.findMany({
      where: { clubId: club.id, weekOf: { lte: week } },
      orderBy: { weekOf: "desc" },
      take: 9,
      include: { movie: MOVIE, show: SHOW, pickedBy: { select: { username: true, name: true } } },
    }),
  ]);
  const views = picks.map(pickView).filter((p): p is PickView => !!p);
  return {
    club,
    members,
    posts,
    role,
    current: views[0]?.weekOf === week ? views[0] : null,
    past: views.filter((p) => p.weekOf !== week),
  };
}

export interface MemberView {
  userId: string;
  username: string | null;
  name: string | null;
  image: string | null;
  role: ClubRole;
}

/** Owner, moderators, then members by when they joined. The banned are listed only for those running the club. */
export async function loadMembers(clubId: string, withBanned: boolean, take = 200): Promise<MemberView[]> {
  const rows = await prisma.clubMember.findMany({
    where: { clubId, user: { suspendedAt: null, username: { not: null } }, ...(withBanned ? {} : { role: { not: "BANNED" } }) },
    orderBy: { joinedAt: "asc" },
    take,
    select: { role: true, user: { select: { id: true, username: true, name: true, image: true } } },
  });
  const order: Record<string, number> = { OWNER: 0, MOD: 1, MEMBER: 2, BANNED: 3 };
  return rows
    .map((r) => ({ userId: r.user.id, username: r.user.username, name: r.user.name, image: r.user.image, role: r.role as ClubRole }))
    .sort((a, b) => order[a.role] - order[b.role]);
}
