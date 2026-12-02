import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { timeAgo } from "@/lib/social/format";
import { getBlockedIds, type Viewer } from "@/lib/social/viewer";
import { PersonLink } from "./cards";
import { CommentForm, ReplyToggle } from "./comment-form";
import { DeleteButton, MoreMenu } from "./social-buttons";
import { UserAvatar } from "./user-avatar";
import { HashHighlight } from "@/components/motion/hash-highlight";

type Author = { id: string; name: string | null; username: string | null; image: string | null };
type CommentRow = { id: string; body: string; createdAt: Date; authorId: string; author: Author };

/**
 * Comments on a list or review, oldest first, each with its replies, without
 * anyone the viewer has blocked (or who blocked them) or who is suspended. The
 * parent's owner can delete any comment on it.
 */
export async function CommentsSection({
  viewer,
  parent,
  ownerId,
}: {
  viewer: Viewer | null;
  parent: { listId: string } | { reviewId: string };
  ownerId: string;
}) {
  const blocked = viewer ? [...(await getBlockedIds(viewer.id))] : [];
  const visibleAuthor = { suspendedAt: null, username: { not: null }, id: { notIn: blocked } };
  const author = { select: { id: true, name: true, username: true, image: true } } as const;
  const comments = await prisma.comment.findMany({
    where: { ...parent, parentId: null, author: visibleAuthor },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: {
      author,
      replies: { where: { author: visibleAuthor }, orderBy: { createdAt: "asc" }, take: 100, include: { author } },
    },
  });
  const total = comments.reduce((n, c) => n + 1 + c.replies.length, 0);
  const canPost = !!viewer?.username && !viewer.suspended;

  function Item({ c, reply }: { c: CommentRow; reply?: boolean }) {
    const mine = viewer?.id === c.authorId;
    return (
      <div id={`comment-${c.id}`} className="flex scroll-mt-24 gap-3 rounded-lg">
        <UserAvatar user={c.author} size={reply ? "xs" : "sm"} />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <PersonLink user={c.author} /> <span className="text-xs text-muted-foreground">{timeAgo(c.createdAt)}</span>
          </p>
          <p className="mt-0.5 whitespace-pre-line break-words text-sm text-white/85">{c.body}</p>
        </div>
        <div className="flex shrink-0 items-start">
          {(mine || viewer?.id === ownerId || viewer?.isAdmin) && <DeleteButton endpoint={`/api/comments/${c.id}`} confirmText={reply ? "Delete this reply?" : "Delete this comment and its replies?"} label="" />}
          {viewer && !mine && <MoreMenu target="COMMENT" targetId={c.id} />}
        </div>
      </div>
    );
  }

  return (
    <section id="comments" className="scroll-mt-24">
      <HashHighlight />
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <MessageCircle className="h-5 w-5" /> Comments <span className="text-muted-foreground">{total}</span>
      </h2>

      {comments.length > 0 && (
        <ul className="stagger mb-6 space-y-5">
          {comments.map((c) => (
            <li key={c.id}>
              <Item c={c} />
              <div className="ml-11 mt-2 space-y-3 border-l border-white/10 pl-4">
                {c.replies.map((r) => (
                  <Item key={r.id} c={r} reply />
                ))}
                {canPost && <ReplyToggle parent={parent} parentId={c.id} replyTo={c.author.username} />}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!viewer ? (
        <p className="text-sm text-muted-foreground">
          <Link href="/auth/signin" className="text-white underline">
            Sign in
          </Link>{" "}
          to comment.
        </p>
      ) : viewer.suspended ? null : !viewer.username ? (
        <p className="text-sm text-muted-foreground">
          <Link href="/join" className="text-white underline">
            Choose a username
          </Link>{" "}
          to comment.
        </p>
      ) : (
        <CommentForm parent={parent} />
      )}
    </section>
  );
}
