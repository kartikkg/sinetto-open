import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Lock, Users } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { PUBLIC_USER_SELECT, canSeeActivity, profileVisibility } from "@/lib/social/access";
import { starText } from "@/lib/social/format";
import { getViewer } from "@/lib/social/viewer";
import { tasteMatch } from "@/lib/taste-match";
import { getImageUrl } from "@/lib/tmdb-images";
import { EmptyState, UserRow } from "@/components/social/cards";
import { UserAvatar } from "@/components/social/user-avatar";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Taste match" };

interface Props {
  searchParams: Promise<{ with?: string }>;
}

export default async function ComparePage({ searchParams }: Props) {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/signin?callbackUrl=/statistics/compare");
  const { with: rawWith } = await searchParams;

  const back = (
    <Link href="/statistics" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
      <ArrowLeft className="h-4 w-4" /> Statistics
    </Link>
  );

  const other = rawWith ? await prisma.user.findUnique({ where: { username: rawWith.toLowerCase() }, select: PUBLIC_USER_SELECT }) : null;
  const visible = other && other.id !== viewer.id && (await profileVisibility(viewer, other)) === "visible";

  if (!visible) {
    const people = await prisma.follow.findMany({
      where: { followerId: viewer.id, following: { suspendedAt: null, username: { not: null } } },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: { following: { select: { id: true, name: true, username: true, image: true, bio: true, activityPublic: true } } },
    });
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {back}
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Users className="h-7 w-7 text-primary" /> Taste match
        </h1>
        <p className="mt-2 text-muted-foreground">Pick someone you follow.</p>
        {people.length === 0 ? (
          <div className="mt-6">
            <EmptyState icon={Users} title="You're not following anyone yet" body="Follow people from the feed or search, then come back to compare.">
              <Button asChild variant="outline">
                <Link href="/feed?tab=everyone">Find people</Link>
              </Button>
            </EmptyState>
          </div>
        ) : (
          <div className="stagger mt-6 grid gap-3 sm:grid-cols-2">
            {people.map(({ following: p }) => (
              <UserRow
                key={p.id}
                user={p}
                action={
                  p.activityPublic ? (
                    <Button size="sm" asChild>
                      <Link href={`/statistics/compare?with=${p.username}`}>Compare</Link>
                    </Button>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground" title="They keep what they watch private">
                      <Lock className="h-3.5 w-3.5" /> Private
                    </span>
                  )
                }
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!canSeeActivity(viewer, other)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        {back}
        <EmptyState icon={Lock} title={`@${other.username} keeps what they watch private`} body="Taste match only works with people who share their watching." />
      </div>
    );
  }

  const match = await tasteMatch(viewer.id, other.id);
  const me = await prisma.user.findUnique({ where: { id: viewer.id }, select: { name: true, username: true, image: true } });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      {back}
      <header className="rise-in flex flex-col items-center text-center">
        <div className="flex items-center">
          <UserAvatar user={me ?? { name: viewer.name, username: viewer.username }} size="lg" className="ring-4 ring-background" />
          <UserAvatar user={other} size="lg" className="-ml-4 ring-4 ring-background" />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          You and{" "}
          <Link href={`/u/${other.username}`} className="font-semibold text-white hover:underline">
            @{other.username}
          </Link>
        </p>
        {match.score === null ? (
          <p className="mt-2 text-2xl font-bold">Not enough in common yet</p>
        ) : (
          <>
            <p className="mt-1 text-6xl font-extrabold tabular-nums text-primary">{match.score}%</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {match.basis === "ratings" ? `taste match, from ${match.sharedRatings} titles you've both rated` : "match, from what you've both watched. Rate more to sharpen it."}
            </p>
          </>
        )}
        <p className="mt-4 text-sm">
          <strong>{match.filmCount}</strong> films and <strong>{match.seriesCount}</strong> series in common
        </p>
      </header>

      {match.films.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">You&apos;ve both watched</h2>
          <ul className="stagger grid grid-cols-3 gap-3 sm:grid-cols-6">
            {match.films.map((f) => (
              <li key={f.id}>
                <Link href={`/movies/${f.id}`} className="relative block aspect-[2/3] overflow-hidden rounded bg-secondary" title={f.name}>
                  {f.posterPath && <Image src={getImageUrl(f.posterPath, "w185")} alt={f.name} fill sizes="120px" className="object-cover" />}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(match.closest.length > 0 || match.furthest.length > 0) && (
        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          {[
            { title: "Where you agree", rows: match.closest },
            { title: "Where you don't", rows: match.furthest },
          ]
            .filter((s) => s.rows.length > 0)
            .map((s) => (
              <div key={s.title} className="rounded-2xl border border-border bg-card p-5">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{s.title}</h3>
                <ul className="space-y-2 text-sm">
                  {s.rows.map((r) => (
                    <li key={`${r.kind}${r.id}`} className="flex items-center justify-between gap-3">
                      <Link href={r.kind === "movie" ? `/movies/${r.id}` : `/shows/${r.id}`} className="truncate hover:underline">
                        {r.name}
                      </Link>
                      <span className="shrink-0 text-xs text-amber-400">
                        {starText(r.mine)} <span className="text-muted-foreground">vs</span> {starText(r.theirs)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
