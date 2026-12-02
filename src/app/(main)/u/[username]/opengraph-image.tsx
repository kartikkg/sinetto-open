import { APP_NAME } from "@/lib/brand";
import { prisma } from "@/lib/db/client";
import { avatarSrc, Avatar, clip, genericCard, OG_SIZE, posterImages, PosterRow, renderCard } from "@/lib/social/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = `A profile on ${APP_NAME}`;

/** The picture shown when a profile link is shared: photo, name, bio and recent favourites. */
export default async function ProfileImage({ params }: { params: Promise<{ username: string }> }) {
  const username = decodeURIComponent((await params).username).toLowerCase();
  const user = await prisma.user.findUnique({
    where: { username },
    select: { id: true, name: true, username: true, image: true, bio: true, suspendedAt: true, activityPublic: true },
  });
  if (!user?.username || user.suspendedAt) return genericCard();

  const [followers, lists, reviews, favourites] = await Promise.all([
    prisma.follow.count({ where: { followingId: user.id } }),
    prisma.list.count({ where: { ownerId: user.id, visibility: "PUBLIC" } }),
    prisma.review.count({ where: { userId: user.id } }),
    user.activityPublic
      ? prisma.favorite.findMany({
          where: { userId: user.id, OR: [{ movie: { posterPath: { not: null } } }, { show: { posterPath: { not: null } } }] },
          orderBy: { createdAt: "desc" },
          take: 4,
          select: { movie: { select: { posterPath: true } }, show: { select: { posterPath: true } } },
        })
      : [],
  ]);
  const posters = await posterImages(favourites.map((f) => f.movie?.posterPath ?? f.show?.posterPath).slice(0, 5));

  return renderCard(
    <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", flexDirection: "column", width: posters.length ? 470 : 1000, marginRight: 24 }}>
        <Avatar src={await avatarSrc(user)} name={user.name ?? user.username} size={140} />
        <span style={{ fontSize: 60, fontWeight: 700, marginTop: 24 }}>{clip(user.name || `@${user.username}`, 30)}</span>
        <span style={{ fontSize: 32, color: "#a3a3a3", marginTop: 4 }}>@{user.username}</span>
        {user.bio && <span style={{ fontSize: 28, marginTop: 20, color: "#e5e5e5" }}>{clip(user.bio, 110)}</span>}
      </div>
      {posters.length > 0 && <PosterRow posters={posters} />}
    </div>,
    `${followers} followers · ${lists} lists · ${reviews} reviews`
  );
}
