import Link from "next/link";
import { Search, UsersRound } from "lucide-react";
import { clubsOf, listClubs, newestClubs } from "@/lib/community/clubs";
import { getViewer } from "@/lib/social/viewer";
import { ClubCard } from "@/components/community/club-card";
import { NewClubButton } from "@/components/community/club-controls";
import { EmptyState } from "@/components/social/cards";

export const metadata = { title: "Clubs", description: "Communities for every kind of film lover: horror, Kurosawa, anime, A24 and more." };

export default async function ClubsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [viewer, { q }] = await Promise.all([getViewer(), searchParams]);
  const term = q?.trim().slice(0, 60) || null;
  const [mine, found, fresh] = await Promise.all([
    viewer && !term ? clubsOf(viewer.id, 12) : Promise.resolve([]),
    listClubs(term, 30),
    term ? Promise.resolve([]) : newestClubs(6),
  ]);
  const member = !!viewer?.username && !viewer.suspended;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <UsersRound className="h-6 w-6 text-primary" aria-hidden /> Clubs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Find your people: a club for every genre, director and obsession, each with a film of the week.</p>
        </div>
        <NewClubButton member={member} />
      </div>

      <form action="/clubs" className="mb-8 flex max-w-md items-center gap-2 rounded-xl border border-border bg-card px-3" role="search">
        <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
        <label htmlFor="club-search" className="sr-only">
          Search clubs
        </label>
        <input id="club-search" name="q" defaultValue={term ?? ""} placeholder="Search clubs" className="h-10 flex-1 bg-transparent text-sm focus:outline-none" />
      </form>

      {mine.length > 0 && (
        <section className="mb-10" aria-labelledby="mine">
          <h2 id="mine" className="mb-3 text-lg font-semibold">
            Your clubs
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((c) => (
              <ClubCard key={c.slug} club={c} compact />
            ))}
          </div>
        </section>
      )}

      <section className="mb-10" aria-labelledby="found">
        <h2 id="found" className="mb-3 text-lg font-semibold">
          {term ? `Clubs matching “${term}”` : "Popular clubs"}
        </h2>
        {found.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title={term ? "No clubs match that" : "No clubs yet"}
            body={term ? "Try another word, or start the club yourself." : "Start the first one: pick a theme and invite people who love it."}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {found.map((c) => (
              <ClubCard key={c.slug} club={c} />
            ))}
          </div>
        )}
        {term && (
          <p className="mt-4 text-sm">
            <Link href="/clubs" className="text-primary hover:underline">
              See all clubs
            </Link>
          </p>
        )}
      </section>

      {fresh.length > 0 && (
        <section aria-labelledby="fresh">
          <h2 id="fresh" className="mb-3 text-lg font-semibold">
            Just started
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fresh.map((c) => (
              <ClubCard key={c.slug} club={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
