import { prisma } from "@/lib/db/client";

import type { ReportTarget } from "./moderation-reasons";

export { REPORT_REASONS, REPORT_TARGETS, type ReportReason, type ReportTarget } from "./moderation-reasons";

/**
 * What a report points at, with its author, or null if it no longer exists.
 * Used to validate new reports and to show moderators what was reported.
 */
export async function reportedContent(type: ReportTarget, id: string) {
  const author = { select: { id: true, username: true, name: true, suspendedAt: true } } as const;
  switch (type) {
    case "USER": {
      const user = await prisma.user.findUnique({ where: { id }, select: { id: true, username: true, name: true, bio: true, suspendedAt: true } });
      return user ? { authorId: user.id, author: user, text: user.bio ?? "", title: user.username ? `@${user.username}` : "(no username)", href: user.username ? `/u/${user.username}` : null } : null;
    }
    case "LIST": {
      const list = await prisma.list.findUnique({ where: { id }, select: { id: true, title: true, description: true, owner: author } });
      return list ? { authorId: list.owner.id, author: list.owner, text: list.description ?? "", title: list.title, href: `/lists/${list.id}` } : null;
    }
    case "REVIEW": {
      const review = await prisma.review.findUnique({
        where: { id },
        select: { id: true, content: true, user: author, movie: { select: { title: true } }, show: { select: { name: true } } },
      });
      return review
        ? { authorId: review.user.id, author: review.user, text: review.content, title: `Review of ${review.movie?.title ?? review.show?.name}`, href: `/reviews/${review.id}` }
        : null;
    }
    case "POST": {
      const post = await prisma.post.findUnique({ where: { id }, select: { id: true, body: true, deletedAt: true, author } });
      return post && !post.deletedAt ? { authorId: post.author.id, author: post.author, text: post.body, title: "Post", href: `/posts/${post.id}` } : null;
    }
    case "CLUB": {
      const club = await prisma.club.findUnique({ where: { id }, select: { id: true, slug: true, name: true, description: true, createdBy: author } });
      return club
        ? { authorId: club.createdBy?.id ?? "", author: club.createdBy ?? { id: "", username: null, name: "(no owner)", suspendedAt: null }, text: club.description, title: `Club: ${club.name}`, href: `/clubs/${club.slug}` }
        : null;
    }
    case "COMMENT": {
      const comment = await prisma.comment.findUnique({
        where: { id },
        select: { id: true, body: true, author, listId: true, reviewId: true },
      });
      return comment
        ? {
            authorId: comment.author.id,
            author: comment.author,
            text: comment.body,
            title: "Comment",
            href: comment.listId ? `/lists/${comment.listId}#comment-${comment.id}` : `/reviews/${comment.reviewId}#comment-${comment.id}`,
          }
        : null;
    }
  }
}

/** Removes reported content (not a user: suspend those). A post is taken down, not deleted, so its thread still reads. */
export async function removeContent(type: Exclude<ReportTarget, "USER">, id: string) {
  if (type === "LIST") await prisma.list.deleteMany({ where: { id } });
  else if (type === "REVIEW") await prisma.review.deleteMany({ where: { id } });
  else if (type === "POST") await prisma.post.updateMany({ where: { id }, data: { removedAt: new Date() } });
  else if (type === "CLUB") await prisma.club.deleteMany({ where: { id } });
  else await prisma.comment.deleteMany({ where: { id } });
}
