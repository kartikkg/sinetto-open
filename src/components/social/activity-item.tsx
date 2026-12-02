import Link from "next/link";
import Image from "next/image";
import { getImageUrl } from "@/lib/tmdb-images";
import type { FeedActivity } from "@/lib/social/feed";
import { coverPosters } from "@/lib/social/lists";
import { plural, starText, timeAgo } from "@/lib/social/format";
import { profilePath } from "@/lib/social/usernames";
import { PersonLink, PosterStack } from "./cards";
import { UserAvatar } from "./user-avatar";

function titleOf(a: { movie: FeedActivity["movie"]; show: FeedActivity["show"] }) {
  if (a.movie) return { href: `/movies/${a.movie.externalId}`, name: a.movie.title, poster: a.movie.posterPath };
  if (a.show) return { href: `/shows/${a.show.externalId}`, name: a.show.name, poster: a.show.posterPath };
  return null;
}

function TitleLink({ title }: { title: NonNullable<ReturnType<typeof titleOf>> }) {
  return (
    <Link href={title.href} className="font-semibold text-white hover:underline">
      {title.name}
    </Link>
  );
}

/** One line of someone's activity: who did what, with the poster or list cover beside it. */
export function ActivityItem({ activity }: { activity: FeedActivity }) {
  const a = activity;
  const data = a.data ? (JSON.parse(a.data) as { count?: number; season?: number; episode?: number; value?: number }) : {};
  const title = titleOf(a);
  let text: React.ReactNode = null;
  let side: React.ReactNode = title?.poster ? (
    // The same link is in the sentence beside it; this copy is for the eye and the pointer only.
    <Link href={title.href} tabIndex={-1} aria-hidden className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded bg-secondary">
      <Image src={getImageUrl(title.poster, "w185")} alt="" fill sizes="48px" className="object-cover" />
    </Link>
  ) : null;
  let quote: React.ReactNode = null;

  switch (a.type) {
    case "WATCHED_MOVIE":
      if (title) text = <>watched <TitleLink title={title} /></>;
      break;
    case "WATCHED_EPISODES":
      if (title) {
        text = (
          <>
            watched {plural(data.count ?? 1, "episode")} of <TitleLink title={title} />
            {data.season !== undefined && <span className="text-muted-foreground"> · up to S{data.season}:E{data.episode}</span>}
          </>
        );
      }
      break;
    case "RATED":
      if (title && data.value) {
        text = (
          <>
            rated <TitleLink title={title} /> <span className="text-amber-400" aria-label={`${data.value / 2} stars`}>{starText(data.value)}</span>
          </>
        );
      }
      break;
    case "REVIEWED":
    case "LIKED_REVIEW": {
      const review = a.review;
      const reviewed = review ? titleOf(review) : null;
      if (review && reviewed) {
        side = reviewed.poster ? (
          <Link href={reviewed.href} tabIndex={-1} aria-hidden className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded bg-secondary">
            <Image src={getImageUrl(reviewed.poster, "w185")} alt="" fill sizes="48px" className="object-cover" />
          </Link>
        ) : null;
        text =
          a.type === "REVIEWED" ? (
            <>
              reviewed <TitleLink title={reviewed} />
            </>
          ) : (
            <>
              liked <PersonLink user={review.user} />
              &apos;s review of <TitleLink title={reviewed} />
            </>
          );
        quote = (
          <Link href={`/reviews/${review.id}`} className="mt-2 block rounded-lg border border-border bg-black/20 px-3 py-2 text-sm text-white/80 hover:text-white">
            {review.containsSpoilers ? (
              <span className="text-amber-300">Contains spoilers · Read the review</span>
            ) : (
              <span className="line-clamp-3 whitespace-pre-line break-words">{review.content}</span>
            )}
          </Link>
        );
      }
      break;
    }
    case "CREATED_LIST":
    case "ADDED_TO_LIST":
    case "LIKED_LIST": {
      const list = a.list;
      if (list) {
        const listLink = (
          <Link href={`/lists/${list.id}`} className="font-semibold text-white hover:underline">
            {list.title}
          </Link>
        );
        text =
          a.type === "CREATED_LIST" ? (
            <>made a list: {listLink}</>
          ) : a.type === "ADDED_TO_LIST" ? (
            <>
              added {title ? <TitleLink title={title} /> : "a title"}
              {(data.count ?? 1) > 1 && ` and ${plural((data.count ?? 1) - 1, "other")}`} to {listLink}
            </>
          ) : (
            <>
              liked <PersonLink user={list.owner} />&apos;s list {listLink}
            </>
          );
        side = (
          <Link href={`/lists/${list.id}`} tabIndex={-1} aria-hidden className="group w-28 shrink-0 sm:w-36">
            <PosterStack posters={coverPosters(list.items)} />
          </Link>
        );
      }
      break;
    }
    case "FOLLOWED":
      if (a.targetUser?.username) {
        text = (
          <>
            started following <PersonLink user={a.targetUser} />
          </>
        );
        side = (
          <Link href={profilePath(a.targetUser.username)}>
            <UserAvatar user={a.targetUser} size="md" />
          </Link>
        );
      }
      break;
  }

  // The thing it was about is gone (a deleted list or title): nothing to show.
  if (!text) return null;

  return (
    <li className="flex gap-3 border-b border-border py-4 last:border-0">
      <UserAvatar user={a.actor} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-relaxed text-white/80">
          <PersonLink user={a.actor} /> {text}
        </p>
        {quote}
        <p className="mt-1 text-xs text-muted-foreground">{timeAgo(a.createdAt)}</p>
      </div>
      {side}
    </li>
  );
}
