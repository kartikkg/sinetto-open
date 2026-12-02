import { APP_NAME } from "@/lib/brand";
import { loadListWithAccess } from "@/lib/social/access";
import { coverPosters } from "@/lib/social/lists";
import { avatarSrc, Avatar, clip, genericCard, OG_SIZE, posterImages, PosterRow, renderCard } from "@/lib/social/og";
import { prisma } from "@/lib/db/client";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = `A list on ${APP_NAME}`;

/** The picture shown when a public list's link is shared: its posters, name and owner. */
export default async function ListImage({ params }: { params: Promise<{ id: string }> }) {
  const found = await loadListWithAccess((await params).id, null);
  if (!found?.access.view) return genericCard();
  const { list } = found;
  const [items, count] = await Promise.all([
    prisma.listItem.findMany({
      where: { listId: list.id },
      orderBy: { position: "asc" },
      take: 5,
      select: { movie: { select: { posterPath: true } }, show: { select: { posterPath: true } } },
    }),
    prisma.listItem.count({ where: { listId: list.id } }),
  ]);
  const owner = list.owner;

  return renderCard(
    <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 400, marginRight: 24 }}>
        <span style={{ fontSize: 26, color: "#a3a3a3", textTransform: "uppercase", letterSpacing: 4 }}>{list.ranked ? "Ranked list" : "List"}</span>
        <span style={{ fontSize: list.title.length > 24 ? 46 : 60, fontWeight: 700, lineHeight: 1.1, marginTop: 12 }}>{clip(list.title, 60)}</span>
        <div style={{ display: "flex", alignItems: "center", marginTop: 28 }}>
          <Avatar src={await avatarSrc(owner)} name={owner.name ?? owner.username ?? "?"} size={56} />
          <span style={{ fontSize: 30, marginLeft: 16 }}>@{owner.username}</span>
        </div>
      </div>
      <PosterRow posters={await posterImages(coverPosters(items).slice(0, 5))} />
    </div>,
    `${count} ${count === 1 ? "title" : "titles"}`
  );
}
