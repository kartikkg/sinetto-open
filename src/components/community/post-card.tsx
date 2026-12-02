import Image from "next/image";
import Link from "next/link";
import { ListVideo, Repeat2, UsersRound } from "lucide-react";
import type { PostView, TitleView } from "@/lib/community/posts";
import { timeAgo } from "@/lib/social/format";
import { profilePath } from "@/lib/social/usernames";
import { getImageUrl } from "@/lib/tmdb-images";
import { cn } from "@/lib/utils";
import { UserAvatar } from "@/components/social/user-avatar";
import { PostActions } from "./post-actions";
import { ExpandableText } from "./expandable-text";
import { RichText } from "./rich-text";
import { SpoilerReveal } from "./spoiler-reveal";

/** "Watched 12 Sept 2026": a calendar date, shown as written (never shifted by time zones). */
function titleLabel(t: TitleView) {
  if (t.season !== undefined && t.episode !== undefined) return `S${t.season} · E${t.episode}`;
  if (t.season !== undefined) return `Season ${t.season}`;
  return t.year ?? (t.kind === "movie" ? "Film" : "Series");
}

/** The film, series or episode a post is about. */
export function TitleAttachment({ title, small = false }: { title: TitleView; small?: boolean }) {
  return (
    <Link href={title.href} className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2 transition-colors hover:bg-white/[0.06]">
      <span className={cn("relative shrink-0 overflow-hidden rounded bg-secondary", small ? "h-12 w-8" : "h-16 w-11")}>
        {title.posterPath && <Image src={getImageUrl(title.posterPath, "w92")} alt="" fill sizes="44px" className="object-cover" />}
      </span>
      <span className="min-w-0 text-sm">
        <span className="block truncate font-medium group-hover:text-primary">{title.name}</span>
        <span className="text-xs text-muted-foreground">{titleLabel(title)}</span>
      </span>
    </Link>
  );
}

/**
 * One post: who, when, what they said (hidden behind a tap when it's a
 * spoiler), what it's about, and the ways to respond. `member` says whether
 * the viewer can reply, like and repost. Deleted and removed posts keep their
 * place in a thread as a short note.
 */
export function PostCard({
  post,
  member,
  repostedBy,
  focus = false,
  hideTitle,
  className,
}: {
  post: PostView;
  member: boolean;
  repostedBy?: { username: string | null; name: string | null };
  /** The post a thread page is about: larger text, full date. */
  focus?: boolean;
  /** Leave out the title card when it's the page's own title (a film's discussion, say). */
  hideTitle?: string;
  className?: string;
}) {
  const profile = post.author.username ? profilePath(post.author.username) : null;
  const when = new Date(post.createdAt);
  const preview = post.spoiler ? "(spoiler)" : post.body.slice(0, 200);

  return (
    <article className={cn("border-b border-border py-4", className)} aria-label={`Post by ${post.author.name || post.author.username}`}>
      {repostedBy && (
        <p className="mb-2 ml-12 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Repeat2 className="h-3.5 w-3.5" aria-hidden />
          {repostedBy.username ? (
            <Link href={profilePath(repostedBy.username)} className="hover:underline">
              {repostedBy.name || `@${repostedBy.username}`}
            </Link>
          ) : (
            "Someone"
          )}{" "}
          reposted
        </p>
      )}
      <div className="flex gap-3">
        {profile ? (
          <Link href={profile} className="shrink-0" tabIndex={-1} aria-hidden>
            <UserAvatar user={post.author} size="md" />
          </Link>
        ) : (
          <UserAvatar user={post.author} size="md" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {profile ? (
              <Link href={profile} className="truncate font-semibold hover:underline">
                {post.author.name || `@${post.author.username}`}
              </Link>
            ) : (
              <span className="font-semibold">{post.author.name || "Someone"}</span>
            )}
            {post.author.username && <span className="truncate text-muted-foreground">@{post.author.username}</span>}
            <span className="text-muted-foreground" aria-hidden>
              ·
            </span>
            <Link href={`/posts/${post.id}`} className="text-muted-foreground hover:underline">
              <time dateTime={post.createdAt} title={when.toUTCString()}>
                {focus ? when.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : timeAgo(when)}
              </time>
            </Link>
            {post.club && (
              <Link href={`/clubs/${post.club.slug}`} className="ml-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white/80 hover:bg-white/15">
                <UsersRound className="h-3 w-3" aria-hidden /> {post.club.name}
              </Link>
            )}
          </div>

          {post.replyTo && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Replying to{" "}
              {post.replyTo.id ? (
                <Link href={`/posts/${post.replyTo.id}`} className="text-primary hover:underline">
                  {post.replyTo.username ? `@${post.replyTo.username}` : "a post"}
                </Link>
              ) : (
                "a deleted post"
              )}
            </p>
          )}

          {post.gone ? (
            <p className="mt-2 text-sm italic text-muted-foreground">{post.gone === "deleted" ? "This post was deleted." : "This post isn't available."}</p>
          ) : (
            <div className="mt-1.5 space-y-3">
              {post.body && (
                <SpoilerReveal spoiler={post.spoiler}>
                  {/* A long post is cut in lists; the post's own page shows it all. */}
                  {focus ? <RichText text={post.body} className="text-lg leading-relaxed" /> : <ExpandableText text={post.body} className="text-[15px] leading-relaxed" />}
                </SpoilerReveal>
              )}
              {post.title && post.title.href !== hideTitle && <TitleAttachment title={post.title} />}
              {post.list && (
                <Link href={`/lists/${post.list.id}`} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-2 hover:bg-white/[0.06]">
                  <span className="flex shrink-0 -space-x-4">
                    {post.list.posters.slice(0, 3).map((p, i) => (
                      <span key={i} className="relative h-14 w-10 overflow-hidden rounded bg-secondary ring-2 ring-card">
                        {p && <Image src={getImageUrl(p, "w92")} alt="" fill sizes="40px" className="object-cover" />}
                      </span>
                    ))}
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="flex items-center gap-1.5 truncate font-medium">
                      <ListVideo className="h-4 w-4 shrink-0 text-primary" aria-hidden /> {post.list.title}
                    </span>
                    <span className="text-xs text-muted-foreground">{post.list.count === 1 ? "1 title" : `${post.list.count} titles`}</span>
                  </span>
                </Link>
              )}
              {post.quote && (
                <div className="rounded-xl border border-white/10 p-3">
                  {post.quote.gone ? (
                    <p className="text-sm italic text-muted-foreground">This post isn&apos;t available.</p>
                  ) : (
                    <Link href={`/posts/${post.quote.id}`} className="block space-y-2 hover:opacity-90">
                      <span className="flex items-center gap-2 text-sm">
                        <UserAvatar user={post.quote.author} size="xs" />
                        <span className="font-semibold">{post.quote.author.name || `@${post.quote.author.username}`}</span>
                        <span className="text-xs text-muted-foreground">{timeAgo(new Date(post.quote.createdAt))}</span>
                      </span>
                      {post.quote.spoiler ? (
                        <span className="block text-sm text-amber-300">Spoilers. Open the post to read it.</span>
                      ) : (
                        <span className="line-clamp-4 block whitespace-pre-line break-words text-sm text-white/85">{post.quote.body}</span>
                      )}
                      {post.quote.title && (
                        <span className="block text-xs text-muted-foreground">
                          About {post.quote.title.name} ({titleLabel(post.quote.title)})
                        </span>
                      )}
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {!post.gone && (
            <PostActions
              member={member}
              post={{ id: post.id, author: post.author, preview, counts: post.counts, liked: post.liked, reposted: post.reposted, mine: post.mine, removable: post.removable }}
            />
          )}
        </div>
      </div>
    </article>
  );
}
