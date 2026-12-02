import { APP_NAME } from "@/lib/brand";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ListVideo } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { followingIds } from "@/lib/social/feed";
import { coverPosters, LIST_COVER_ITEMS } from "@/lib/social/lists";
import { getBlockedIds, getViewer, type Viewer } from "@/lib/social/viewer";
import { EmptyState, ListCard, type ListCardData } from "@/components/social/cards";
import { NewListButton } from "@/components/social/list-forms";
import { Button } from "@/components/ui/button";
import { SlidingTabs } from "@/components/motion/sliding-tabs";

export const metadata = { title: "Lists", description: `Film and series lists made by the ${APP_NAME} community.` };

const TABS = [
  { key: "popular", label: "Popular this week" },
  { key: "following", label: "From people you follow" },
  { key: "saved", label: "Saved" },
  { key: "mine", label: "Your lists" },
] as const;
type Tab = (typeof TABS)[number]["key"];

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

const CARD_SELECT = {
  id: true,
  title: true,
  visibility: true,
  updatedAt: true,
  owner: { select: { name: true, username: true, image: true } },
  items: LIST_COVER_ITEMS,
  _count: { select: { items: true, likes: true } },
} satisfies Prisma.ListSelect;

type CardRow = Prisma.ListGetPayload<{ select: typeof CARD_SELECT }>;

const toCard = (l: CardRow): ListCardData => ({
  id: l.id,
  title: l.title,
  visibility: l.visibility,
  posters: coverPosters(l.items),
  itemCount: l._count.items,
  likeCount: l._count.likes,
  owner: l.owner,
  updatedAt: l.updatedAt,
});

async function publicWhere(viewer: Viewer | null): Promise<Prisma.ListWhereInput> {
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  return { visibility: "PUBLIC", items: { some: {} }, owner: { username: { not: null }, suspendedAt: null, id: { notIn: blocked } } };
}

/** Most liked in the last week, topped up with the most liked of all time. */
async function popular(viewer: Viewer | null) {
  const where = await publicWhere(viewer);
  const weekly = await prisma.listLike.groupBy({
    by: ["listId"],
    where: { createdAt: { gte: new Date(Date.now() - 7 * 86400e3) }, list: where },
    _count: { _all: true },
    orderBy: { _count: { listId: "desc" } },
    take: 24,
  });
  const weeklyLists = await prisma.list.findMany({ where: { id: { in: weekly.map((w) => w.listId) } }, select: CARD_SELECT });
  const byId = new Map(weeklyLists.map((l) => [l.id, l]));
  const ordered = weekly.map((w) => byId.get(w.listId)).filter((l): l is CardRow => !!l);
  if (ordered.length < 24) {
    const more = await prisma.list.findMany({
      where: { ...where, id: { notIn: ordered.map((l) => l.id) } },
      orderBy: [{ likes: { _count: "desc" } }, { updatedAt: "desc" }],
      take: 24 - ordered.length,
      select: CARD_SELECT,
    });
    ordered.push(...more);
  }
  return ordered.map(toCard);
}

export default async function ListsPage({ searchParams }: Props) {
  const viewer = await getViewer();
  const { tab: rawTab } = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : viewer ? "following" : "popular";

  let lists: ListCardData[] = [];
  let invitations: ListCardData[] = [];
  if (tab === "popular") {
    lists = await popular(viewer);
  } else if (viewer && tab === "following") {
    const ids = await followingIds(viewer.id);
    lists = ids.length
      ? (await prisma.list.findMany({ where: { ...(await publicWhere(viewer)), ownerId: { in: ids } }, orderBy: { updatedAt: "desc" }, take: 48, select: CARD_SELECT })).map(toCard)
      : [];
  } else if (viewer && tab === "saved") {
    lists = (
      await prisma.list.findMany({ where: { ...(await publicWhere(viewer)), saves: { some: { userId: viewer.id } } }, orderBy: { updatedAt: "desc" }, take: 100, select: CARD_SELECT })
    ).map(toCard);
  } else if (viewer && tab === "mine") {
    const [mine, invited] = await Promise.all([
      prisma.list.findMany({
        where: { OR: [{ ownerId: viewer.id }, { collaborators: { some: { userId: viewer.id, status: "ACCEPTED" } } }] },
        orderBy: { updatedAt: "desc" },
        take: 300,
        select: CARD_SELECT,
      }),
      prisma.list.findMany({ where: { collaborators: { some: { userId: viewer.id, status: "INVITED" } } }, orderBy: { updatedAt: "desc" }, select: CARD_SELECT }),
    ]);
    lists = mine.map(toCard);
    invitations = invited.map(toCard);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <ListVideo className="h-7 w-7 text-primary" />
        <h1 className="text-3xl font-bold">Lists</h1>
        <div className="ml-auto">{viewer && !viewer.suspended && <NewListButton canBePublic={!!viewer.username} />}</div>
      </div>

      <SlidingTabs
        id="lists"
        label="List sections"
        className="mb-8"
        active={tab}
        items={TABS.filter((t) => viewer || t.key === "popular").map((t) => ({ key: t.key, href: `/lists?tab=${t.key}`, label: t.label }))}
      />

      {invitations.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-4 text-lg font-semibold">Invitations to edit</h2>
          <div className="stagger grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {invitations.map((l) => (
              <ListCard key={l.id} list={l} />
            ))}
          </div>
        </section>
      )}

      {lists.length === 0 ? (
        <EmptyState
          icon={ListVideo}
          title={
            tab === "following" ? "No lists from people you follow yet" : tab === "saved" ? "You haven't saved any lists" : tab === "mine" ? "You haven't made a list yet" : "No lists yet"
          }
          body={
            tab === "following"
              ? "Follow people to see the lists they make."
              : tab === "saved"
                ? "Save a list to follow it, like a playlist."
                : tab === "mine"
                  ? "Make one here, or use “Add to list” on any film or series."
                  : "Be the first to make one."
          }
        >
          {tab !== "mine" && tab !== "popular" && (
            <Button variant="outline" asChild>
              <Link href="/lists?tab=popular">Browse popular lists</Link>
            </Button>
          )}
        </EmptyState>
      ) : (
        <div className="stagger grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {lists.map((l) => (
            <ListCard key={l.id} list={l} showOwner={tab !== "mine"} />
          ))}
        </div>
      )}
    </div>
  );
}
