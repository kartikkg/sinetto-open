import { APP_NAME } from "@/lib/brand";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { loadListWithAccess } from "@/lib/social/access";
import { plural, timeAgo } from "@/lib/social/format";
import { yearOf } from "@/lib/social/titles";
import { getViewer } from "@/lib/social/viewer";
import { PersonLink } from "@/components/social/cards";
import { CollaboratorsButton, MembershipActions, type Collaborator } from "@/components/social/collaborators";
import { CommentsSection } from "@/components/social/comments";
import { EditListButton } from "@/components/social/list-forms";
import { ListItemsEditor, type ListItemView } from "@/components/social/list-items-editor";
import { DeleteButton, MoreMenu, ShareButton, ToggleCountButton } from "@/components/social/social-buttons";
import { LikersButton } from "@/components/social/likers-button";
import { SendToButton } from "@/components/messages/message-dialogs";
import { UserAvatar } from "@/components/social/user-avatar";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await loadListWithAccess((await params).id, null);
  // Only public lists get a real title: private ones shouldn't leak theirs to link previews.
  if (!found?.access.view) return { title: "List", robots: { index: false } };
  const { list } = found;
  const title = `${list.title} · a list by @${list.owner.username}`;
  const description = list.description?.slice(0, 160) || `A list of films and series by @${list.owner.username} on ${APP_NAME}.`;
  // Set per page: without it, shared links would all carry the site's generic title.
  return { title, description, openGraph: { type: "article", title, description, siteName: APP_NAME }, twitter: { card: "summary_large_image", title, description } };
}

export default async function ListPage({ params }: Props) {
  const viewer = await getViewer();
  const found = await loadListWithAccess((await params).id, viewer);
  if (!found || !found.access.view) notFound();
  const { list, access } = found;

  const [items, likes, saves, liked, saved] = await Promise.all([
    prisma.listItem.findMany({
      where: { listId: list.id },
      orderBy: { position: "asc" },
      select: {
        id: true,
        note: true,
        movie: { select: { externalId: true, title: true, posterPath: true, releaseDate: true } },
        show: { select: { externalId: true, name: true, posterPath: true, firstAirDate: true } },
        addedBy: { select: { username: true } },
      },
    }),
    prisma.listLike.count({ where: { listId: list.id } }),
    prisma.listSave.count({ where: { listId: list.id } }),
    viewer ? prisma.listLike.findUnique({ where: { userId_listId: { userId: viewer.id, listId: list.id } } }) : null,
    viewer ? prisma.listSave.findUnique({ where: { userId_listId: { userId: viewer.id, listId: list.id } } }) : null,
  ]);

  const views = items.flatMap((i): ListItemView[] => {
    if (i.movie) return [{ id: i.id, kind: "movie", externalId: i.movie.externalId, title: i.movie.title, posterPath: i.movie.posterPath, year: yearOf(i.movie.releaseDate), note: i.note, addedBy: i.addedBy?.username ?? null }];
    if (i.show) return [{ id: i.id, kind: "tv", externalId: i.show.externalId, title: i.show.name, posterPath: i.show.posterPath, year: yearOf(i.show.firstAirDate), note: i.note, addedBy: i.addedBy?.username ?? null }];
    return [];
  });

  const collaborators: Collaborator[] = list.collaborators
    .filter((c) => c.user.username && (access.own || c.status === "ACCEPTED"))
    .map((c) => ({ username: c.user.username!, name: c.user.name, image: c.user.image, status: c.status as Collaborator["status"] }));
  const editors = list.collaborators.filter((c) => c.status === "ACCEPTED" && c.user.username);
  const membership = viewer ? list.collaborators.find((c) => c.userId === viewer.id) : undefined;
  const canEdit = access.edit && !viewer?.suspended;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <SetAmbient src={ambientArt(null, views.find((v) => v.posterPath)?.posterPath ?? null)} />
      {membership?.status === "INVITED" && viewer?.username && (
        <div className="mb-6">
          <MembershipActions listId={list.id} username={viewer.username} status="INVITED" />
        </div>
      )}

      <header>
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {list.visibility === "PRIVATE" ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Private list
            </>
          ) : (
            "List"
          )}
          {list.ranked && <span>· Ranked</span>}
        </p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{list.title}</h1>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <UserAvatar user={list.owner} size="xs" />
          <span>
            by <PersonLink user={list.owner} />
            {editors.length > 0 && (
              <>
                {" "}
                with{" "}
                {editors.map((c, i) => (
                  <span key={c.userId}>
                    {i > 0 && ", "}
                    <PersonLink user={c.user} />
                  </span>
                ))}
              </>
            )}
          </span>
          <span>· {plural(views.length, "title")}</span>
          <span>· updated {timeAgo(list.updatedAt)}</span>
        </div>

        {list.description && <p className="mt-4 max-w-3xl whitespace-pre-line break-words text-white/85">{list.description}</p>}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <ToggleCountButton endpoint={`/api/lists/${list.id}/like`} kind="like" active={!!liked} count={likes} disabled={access.own} />
          {!access.own && <ToggleCountButton endpoint={`/api/lists/${list.id}/save`} kind="save" active={!!saved} count={saves} />}
          <LikersButton endpoint={`/api/lists/${list.id}/like`} count={likes} />
          {access.own && <LikersButton endpoint={`/api/lists/${list.id}/save`} count={saves} kind="save" />}
          {list.visibility === "PUBLIC" && <ShareButton path={`/lists/${list.id}`} title={list.title} />}
          {viewer?.username && <SendToButton attachment={`list:${list.id}`} label={list.title} />}
          {access.own && (
            <EditListButton
              list={{ id: list.id, title: list.title, description: list.description ?? "", visibility: list.visibility as "PUBLIC" | "PRIVATE", ranked: list.ranked }}
              canBePublic={!!viewer?.username}
            />
          )}
          {(access.own || membership?.status === "ACCEPTED") && <CollaboratorsButton listId={list.id} collaborators={collaborators} isOwner={access.own} />}
          {membership?.status === "ACCEPTED" && viewer?.username && <MembershipActions listId={list.id} username={viewer.username} status="ACCEPTED" />}
          {access.own && (
            <DeleteButton endpoint={`/api/lists/${list.id}`} confirmText={`Delete “${list.title}”? Its likes and comments go too. This can't be undone.`} redirectTo="/lists?tab=mine" label="Delete list" />
          )}
          {viewer && !access.own && <MoreMenu target="LIST" targetId={list.id} />}
        </div>
      </header>

      <div className="mt-8">
        <ListItemsEditor listId={list.id} initialItems={views} ranked={list.ranked} canEdit={canEdit} />
      </div>

      <div className="mt-12 max-w-3xl">
        <CommentsSection viewer={viewer} parent={{ listId: list.id }} ownerId={list.ownerId} />
      </div>

      {!viewer && (
        <p className="mt-10 text-sm text-muted-foreground">
          <Link href="/auth/signup" className="text-white underline">
            Join {APP_NAME}
          </Link>{" "}
          to make lists of your own.
        </p>
      )}
    </div>
  );
}
