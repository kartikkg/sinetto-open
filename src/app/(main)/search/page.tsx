import { APP_NAME } from "@/lib/brand";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { getEntertainmentProvider } from "@/lib/providers";
import { getProfileUrl } from "@/lib/tmdb-images";
import { cn } from "@/lib/utils";
import { coverPosters } from "@/lib/social/lists";
import { searchLists, searchMembers } from "@/lib/social/search";
import { getViewer } from "@/lib/social/viewer";
import { MediaCard, MediaCardSkeleton } from "@/components/cards/media-card";
import { ListCard, UserRow } from "@/components/social/cards";
import { FollowButton } from "@/components/social/social-buttons";

interface Props {
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ searchParams }: Props) {
  const { q } = await searchParams;
  return { title: q ? `Search: ${q}` : "Search" };
}

const TITLE_GRID = "grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function NoResults({ query }: { query: string }) {
  return (
    <div className="py-20 text-center">
      <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
      <h2 className="text-xl font-semibold">No results for &ldquo;{query}&rdquo;</h2>
      <p className="mt-2 text-muted-foreground">Try a different search term, or @ a member&apos;s handle.</p>
    </div>
  );
}

/**
 * Films, series and the people who made them. Streamed on its own, because
 * TMDB is a network call away while the community search is local.
 */
async function TitleResults({ query, community }: { query: string; community: number }) {
  let results;
  try {
    results = await getEntertainmentProvider().search(query);
  } catch {
    return <p className="py-10 text-center text-sm text-muted-foreground">Film and series search is unavailable right now. Please try again.</p>;
  }

  if (results.movies.length === 0 && results.shows.length === 0 && results.people.length === 0) {
    return community === 0 ? <NoResults query={query} /> : null;
  }

  return (
    <div className="space-y-10">
      {results.movies.length > 0 && (
        <Section title={`Movies (${results.movies.length})`}>
          <div className={cn("stagger", TITLE_GRID)}>
            {results.movies.map((movie) => (
              <MediaCard key={movie.id} id={movie.id} title={movie.title} posterPath={movie.posterPath} releaseDate={movie.releaseDate} rating={movie.voteAverage} mediaType="movie" />
            ))}
          </div>
        </Section>
      )}

      {results.shows.length > 0 && (
        <Section title={`TV Shows (${results.shows.length})`}>
          <div className={cn("stagger", TITLE_GRID)}>
            {results.shows.map((show) => (
              <MediaCard key={show.id} id={show.id} title={show.name} posterPath={show.posterPath} releaseDate={show.firstAirDate} rating={show.voteAverage} mediaType="tv" />
            ))}
          </div>
        </Section>
      )}

      {/* Cast and crew were searched all along but never shown, so an actor's
          name could return a page with nothing on it. */}
      {results.people.length > 0 && (
        <Section title={`Cast & crew (${results.people.length})`}>
          <div className="stagger grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {results.people.map((person) => (
              <Link key={person.id} href={`/people/${person.id}`} className="group text-center">
                <div className="mx-auto aspect-square w-full overflow-hidden rounded-full bg-secondary">
                  {person.profilePath ? (
                    <Image
                      src={getProfileUrl(person.profilePath)}
                      alt={person.name}
                      width={128}
                      height={128}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-muted-foreground">{person.name.charAt(0)}</div>
                  )}
                </div>
                <p className="mt-2 text-xs font-medium leading-tight transition-colors group-hover:text-primary">{person.name}</p>
                <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{person.knownForDepartment}</p>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

export default async function SearchPage({ searchParams }: Props) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  // "@handle" is a search for a person here, the same as in the search box.
  const membersOnly = query.startsWith("@");

  const viewer = query ? await getViewer() : null;
  const [members, lists] = query
    ? await Promise.all([searchMembers(viewer, query), membersOnly ? Promise.resolve([]) : searchLists(viewer, query)])
    : [[], []];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-2xl font-bold">{query ? `Results for "${query}"` : "Search"}</h1>

      {!query ? (
        <div className="py-20 text-center">
          <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <p className="text-muted-foreground">Search for films, series, cast and crew, or people on {APP_NAME} using the search bar above.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-10">
          {members.length > 0 && (
            <Section title={`Members (${members.length})`}>
              <div className="stagger grid gap-3 sm:grid-cols-2">
                {members.map((m) => (
                  <UserRow
                    key={m.id}
                    user={m}
                    followers={m._count.followers}
                    action={viewer && viewer.id !== m.id && m.username ? <FollowButton size="sm" username={m.username} following={m.viewerFollows} /> : null}
                  />
                ))}
              </div>
            </Section>
          )}

          {lists.length > 0 && (
            <Section title={`Lists (${lists.length})`}>
              <div className="stagger grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {lists.map((l) => (
                  <ListCard
                    key={l.id}
                    list={{ id: l.id, title: l.title, visibility: l.visibility, posters: coverPosters(l.items), itemCount: l._count.items, likeCount: l._count.likes, owner: l.owner }}
                  />
                ))}
              </div>
            </Section>
          )}

          {membersOnly ? (
            members.length === 0 && <NoResults query={query} />
          ) : (
            <Suspense
              fallback={
                <div className={TITLE_GRID}>
                  {Array.from({ length: 12 }).map((_, i) => (
                    <MediaCardSkeleton key={i} />
                  ))}
                </div>
              }
            >
              <TitleResults query={query} community={members.length + lists.length} />
            </Suspense>
          )}
        </div>
      )}
    </div>
  );
}
