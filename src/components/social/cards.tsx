import Link from "next/link";
import Image from "next/image";
import { Film, Heart, Lock, MessageCircle, Users } from "lucide-react";
import { getImageUrl } from "@/lib/tmdb-images";
import { plural, starText, timeAgo } from "@/lib/social/format";
import { profilePath } from "@/lib/social/usernames";
import { cn } from "@/lib/utils";
import { UserAvatar } from "./user-avatar";

type Person = { name: string | null; username: string | null; image?: string | null };

export function PersonLink({ user, className }: { user: Person; className?: string }) {
  if (!user.username) return <span className={className}>{user.name ?? "Someone"}</span>;
  return (
    <Link href={profilePath(user.username)} className={cn("font-semibold text-white hover:underline", className)}>
      {user.name || `@${user.username}`}
    </Link>
  );
}

/** Up to four posters in a fanned row, the way list covers look everywhere. */
export function PosterStack({ posters, className }: { posters: string[]; className?: string }) {
  const slots = [0, 1, 2, 3];
  return (
    <div className={cn("poster-fan relative flex aspect-[16/9] w-full items-center overflow-hidden rounded bg-secondary px-2", className)}>
      {posters.length === 0 ? (
        <Film className="mx-auto h-8 w-8 text-muted-foreground" />
      ) : (
        slots.map((i) => (
          <div
            key={i}
            className="relative aspect-[2/3] h-[88%] shrink-0 overflow-hidden rounded-sm bg-black/40 shadow-[4px_0_12px_rgba(0,0,0,0.6)]"
            style={{ marginLeft: i === 0 ? 0 : "-9%", zIndex: 4 - i, ["--i" as string]: i }}
          >
            {posters[i] && <Image src={getImageUrl(posters[i], "w185")} alt="" fill sizes="120px" className="object-cover" />}
          </div>
        ))
      )}
    </div>
  );
}

export interface ListCardData {
  id: string;
  title: string;
  visibility: string;
  posters: string[];
  itemCount: number;
  likeCount?: number;
  owner: Person;
  updatedAt?: Date;
}

export function ListCard({ list, showOwner = true }: { list: ListCardData; showOwner?: boolean }) {
  return (
    <div className="group relative">
      <Link href={`/lists/${list.id}`} className="block">
        <PosterStack posters={list.posters} className="transition-transform duration-300 can-hover:group-hover:scale-[1.02]" />
        <p className="mt-2 flex items-center gap-1.5 truncate text-sm font-semibold text-white">
          {list.visibility === "PRIVATE" && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Private" />}
          <span className="truncate">{list.title}</span>
        </p>
      </Link>
      <p className="mt-0.5 flex items-center gap-2 truncate text-xs text-muted-foreground">
        {showOwner && <PersonLink user={list.owner} className="font-normal text-white/80" />}
        <span>{plural(list.itemCount, "title")}</span>
        {!!list.likeCount && (
          <span className="flex items-center gap-0.5">
            <Heart className="h-3 w-3" /> {list.likeCount}
          </span>
        )}
      </p>
    </div>
  );
}

export interface ReviewCardData {
  id: string;
  content: string;
  containsSpoilers: boolean;
  createdAt: Date;
  rating: number | null;
  likeCount: number;
  commentCount: number;
  author: Person;
  title?: { href: string; name: string; posterPath: string | null; year?: string };
}

/** Server-rendered summary; spoilers are covered and the full review is one tap away. */
export function ReviewCard({ review, action }: { review: ReviewCardData; action?: React.ReactNode }) {
  const excerpt = review.content.length > 420 ? `${review.content.slice(0, 417)}…` : review.content;
  return (
    <article className="flex gap-4 rounded-xl border border-border bg-card p-4">
      {review.title && (
        <Link href={review.title.href} className="relative hidden aspect-[2/3] w-16 shrink-0 overflow-hidden rounded bg-secondary sm:block">
          {review.title.posterPath && <Image src={getImageUrl(review.title.posterPath, "w185")} alt={review.title.name} fill sizes="64px" className="object-cover" />}
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <UserAvatar user={review.author} size="xs" />
          <PersonLink user={review.author} />
          {review.title && (
            <>
              <span className="text-muted-foreground">on</span>
              <Link href={review.title.href} className="font-medium text-white hover:underline">
                {review.title.name}
              </Link>
              {review.title.year && <span className="text-muted-foreground">{review.title.year}</span>}
            </>
          )}
          {review.rating && <span className="text-amber-400" aria-label={`${review.rating / 2} stars`}>{starText(review.rating)}</span>}
        </div>
        <Link href={`/reviews/${review.id}`} className="mt-2 block text-sm leading-relaxed text-white/85 hover:text-white">
          {review.containsSpoilers ? (
            <span className="text-amber-300">Contains spoilers · Read the review</span>
          ) : (
            <span className="whitespace-pre-line break-words">{excerpt}</span>
          )}
        </Link>
        <p className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
          <span>{timeAgo(review.createdAt)}</span>
          {/* The like button carries its own count, so don't print it twice. */}
          {!action && (
            <span className="flex items-center gap-1">
              <Heart className="h-3 w-3" /> {review.likeCount}
            </span>
          )}
          <span className="flex items-center gap-1">
            <MessageCircle className="h-3 w-3" /> {review.commentCount}
          </span>
          {action && <span className="ml-auto">{action}</span>}
        </p>
      </div>
    </article>
  );
}

export function UserRow({ user, followers, action }: { user: Person & { bio?: string | null }; followers?: number; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
      <UserAvatar user={user} size="md" />
      <div className="min-w-0 flex-1">
        <PersonLink user={user} className="block truncate" />
        <p className="truncate text-xs text-muted-foreground">
          {user.username && `@${user.username}`}
          {followers !== undefined && (
            <span className="ml-2 inline-flex items-center gap-1">
              <Users className="h-3 w-3" /> {followers}
            </span>
          )}
        </p>
        {user.bio && <p className="mt-0.5 truncate text-xs text-white/70">{user.bio}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, children }: { icon: typeof Film; title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <Icon className="float-y mx-auto h-10 w-10 text-muted-foreground" />
      <p className="mt-3 font-semibold">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{body}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
