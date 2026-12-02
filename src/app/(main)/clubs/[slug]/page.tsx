import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clapperboard, Crown, History, MessagesSquare, Shield, UsersRound } from "lucide-react";
import { loadClub, loadMembers, RUNS_CLUB, clubBySlug } from "@/lib/community/clubs";
import { loadClubPosts } from "@/lib/community/posts";
import { getViewer } from "@/lib/social/viewer";
import { getImageUrl } from "@/lib/tmdb-images";
import { Composer } from "@/components/community/composer";
import { PostCard } from "@/components/community/post-card";
import { ClubOwnerMenu, JoinClubButton, MemberMenu, PickEditor } from "@/components/community/club-controls";
import { SlidingTabs } from "@/components/motion/sliding-tabs";
import { EmptyState, UserRow } from "@/components/social/cards";
import { Button } from "@/components/ui/button";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string; cursor?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const club = await clubBySlug((await params).slug);
  if (!club) return { title: "Club", robots: { index: false } };
  return { title: `${club.name} · Club`, description: club.description || `A ${APP_NAME} club${club.topic ? ` about ${club.topic}` : ""}.` };
}

const TABS = [
  { key: "posts", label: "Posts", icon: MessagesSquare },
  { key: "members", label: "Members", icon: UsersRound },
  { key: "picks", label: "Past picks", icon: History },
] as const;
type Tab = (typeof TABS)[number]["key"];

const weekLabel = (day: string) => `Week of ${new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`;

export default async function ClubPage({ params, searchParams }: Props) {
  const [{ slug }, { tab: rawTab, cursor }, viewer] = await Promise.all([params, searchParams, getViewer()]);
  const data = await loadClub(slug, viewer?.id ?? null);
  if (!data) notFound();
  const { club, role, current, past } = data;
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : "posts";
  const runs = !!role && RUNS_CLUB.includes(role);
  const member = !!viewer?.username && !viewer.suspended;
  const inClub = role === "OWNER" || role === "MOD" || role === "MEMBER";
  const base = `/clubs/${club.slug}`;
  const tabHref = (key: Tab) => (key === "posts" ? base : `${base}?tab=${key}`);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <Link href="/clubs" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Clubs
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{club.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {club.topic && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">{club.topic}</span>}
            <span>{data.members === 1 ? "1 member" : `${data.members.toLocaleString("en")} members`}</span>
            <span>{data.posts === 1 ? "1 post" : `${data.posts.toLocaleString("en")} posts`}</span>
          </p>
          {club.description && <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-white/85">{club.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          {viewer ? (
            member ? (
              <JoinClubButton slug={club.slug} name={club.name} role={role} />
            ) : (
              !viewer.suspended && (
                <Button asChild>
                  <Link href={`/join?next=${encodeURIComponent(base)}`}>Join club</Link>
                </Button>
              )
            )
          ) : (
            <Button asChild>
              <Link href={`/auth/signin?callbackUrl=${encodeURIComponent(base)}`}>Sign in to join</Link>
            </Button>
          )}
          {(role === "OWNER" || viewer?.isAdmin) && (
            <ClubOwnerMenu slug={club.slug} details={{ name: club.name, topic: club.topic, description: club.description }} canEdit={role === "OWNER" || !!viewer?.isAdmin} />
          )}
        </div>
      </header>

      {/* This week's pick */}
      <section id={current ? `pick-${current.weekOf}` : "pick"} className="mt-6 scroll-mt-24 rounded-2xl border border-primary/25 bg-primary/[0.05] p-4" aria-labelledby="pick-heading">
        <h2 id="pick-heading" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
          <Clapperboard className="h-4 w-4" /> This week&apos;s pick
        </h2>
        {current ? (
          <div className="mt-3 flex gap-4">
            <Link href={current.title.href} className="relative h-28 w-[4.7rem] shrink-0 overflow-hidden rounded-lg bg-secondary">
              {current.title.posterPath && <Image src={getImageUrl(current.title.posterPath, "w185")} alt="" fill sizes="76px" className="object-cover" />}
            </Link>
            <div className="min-w-0">
              <Link href={current.title.href} className="text-lg font-semibold hover:text-primary">
                {current.title.name}
              </Link>
              {current.title.year && <span className="text-muted-foreground"> {current.title.year}</span>}
              {current.note && <p className="mt-1 text-sm text-white/85">{current.note}</p>}
              {current.pickedBy?.username && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Picked by{" "}
                  <Link href={`/u/${current.pickedBy.username}`} className="hover:underline">
                    {current.pickedBy.name || `@${current.pickedBy.username}`}
                  </Link>
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{runs ? "Choose a film or series for everyone to watch this week." : "Nothing picked yet this week."}</p>
        )}
        {runs && (
          <div className="mt-3">
            <PickEditor slug={club.slug} hasPick={!!current} />
          </div>
        )}
      </section>

      <SlidingTabs
        id="club"
        label="Club sections"
        variant="underline"
        className="mt-8"
        active={tab}
        items={TABS.map(({ key, label, icon: Icon }) => ({ key, href: tabHref(key), label, icon: <Icon className="h-4 w-4" /> }))}
      />

      <div className="mt-6">
        {tab === "posts" && <PostsTab />}
        {tab === "members" && <MembersTab />}
        {tab === "picks" && <PicksTab />}
      </div>
    </div>
  );

  async function PostsTab() {
    const { posts, next } = await loadClubPosts(viewer, club.id, cursor);
    return (
      <div className="space-y-4">
        {member && inClub ? (
          <Composer clubId={club.id} placeholder={`Say something to ${club.name}`} />
        ) : member && role !== "BANNED" ? (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Join the club to post here.</p>
        ) : null}
        {posts.length === 0 ? (
          <EmptyState icon={MessagesSquare} title="No posts yet" body={inClub ? "Get the conversation going." : undefined} />
        ) : (
          <>
            <ul>
              {posts.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} member={member} />
                </li>
              ))}
            </ul>
            {next && (
              <div className="text-center">
                <Button variant="outline" asChild>
                  <Link href={`${base}?cursor=${next}`}>Older posts</Link>
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  async function MembersTab() {
    const people = await loadMembers(club.id, runs);
    const badge = (r: string) =>
      r === "OWNER" ? (
        <span className="flex items-center gap-1 text-xs text-primary">
          <Crown className="h-3.5 w-3.5" /> Owner
        </span>
      ) : r === "MOD" ? (
        <span className="flex items-center gap-1 text-xs text-sky-300">
          <Shield className="h-3.5 w-3.5" /> Moderator
        </span>
      ) : r === "BANNED" ? (
        <span className="text-xs text-destructive">Banned</span>
      ) : null;
    return (
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.userId}>
            <UserRow
              user={p}
              action={
                <span className="flex items-center gap-2">
                  {badge(p.role)}
                  {runs && role && p.userId !== viewer?.id && <MemberMenu slug={club.slug} userId={p.userId} name={p.name || `@${p.username}`} role={p.role} mine={role} />}
                </span>
              }
            />
          </li>
        ))}
      </ul>
    );
  }

  function PicksTab() {
    if (past.length === 0) return <EmptyState icon={History} title="No earlier picks" body="Each week's pick is kept here." />;
    return (
      <ul className="grid gap-3 sm:grid-cols-2">
        {past.map((p) => (
          <li key={p.weekOf}>
            <Link href={p.title.href} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 hover:bg-white/[0.04]">
              <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded bg-secondary">
                {p.title.posterPath && <Image src={getImageUrl(p.title.posterPath, "w92")} alt="" fill sizes="44px" className="object-cover" />}
              </span>
              <span className="min-w-0 text-sm">
                <span className="block truncate font-medium">{p.title.name}</span>
                <span className="text-xs text-muted-foreground">{weekLabel(p.weekOf)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }
}
