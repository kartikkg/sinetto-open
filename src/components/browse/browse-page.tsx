import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getEntertainmentProvider } from "@/lib/providers";
import { loadBrowsePage, type BrowseKind } from "@/lib/browse";
import { MediaCardSkeleton } from "@/components/cards/media-card";
import { GenreFilter } from "@/components/browse/genre-filter";
import { BROWSE_GRID } from "@/components/browse/grid-classes";
import { InfiniteBrowseGrid } from "@/components/browse/infinite-browse-grid";
import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import { RetryButton } from "@/components/ui/retry-button";

export type { BrowseKind } from "@/lib/browse";

export interface BrowseSearchParams {
  genre?: string;
}

const COPY = {
  movie: { title: "Movies", noun: "Movies", intro: "Discover the best movies from around the world", path: "/movies" },
  tv: { title: "TV Shows", noun: "Series", intro: "Track your favorite series from start to finish", path: "/shows" },
} as const;

/** Null when TMDB can't be reached, so pages degrade instead of failing. */
const loadGenres = cache(async (kind: BrowseKind) => {
  const tmdb = getEntertainmentProvider();
  return (kind === "movie" ? tmdb.getMovieGenres() : tmdb.getShowGenres()).catch(() => null);
});

/**
 * Reads ?genre=. Anything malformed, or naming a genre TMDB doesn't have, is
 * a 404 rather than a silent fallback to "all". If the genre list itself
 * can't be loaded, a well-formed genre id is trusted.
 */
async function resolveParams(kind: BrowseKind, params: BrowseSearchParams) {
  const genres = await loadGenres(kind);

  let genre: { id: number; name: string } | undefined;
  if (params.genre !== undefined) {
    if (!/^[1-9]\d{0,5}$/.test(params.genre)) notFound();
    const id = Number(params.genre);
    const known = genres?.find((g) => g.id === id);
    if (genres && !known) notFound();
    genre = known ?? { id, name: "" };
  }

  return { genres, genre };
}

function heading(kind: BrowseKind, genre?: { name: string }) {
  return genre?.name ? `${genre.name} ${COPY[kind].noun}` : COPY[kind].title;
}

export async function browseMetadata(kind: BrowseKind, searchParams: Promise<BrowseSearchParams>): Promise<Metadata> {
  const { genre } = await resolveParams(kind, await searchParams);
  return { title: heading(kind, genre) };
}

export async function BrowsePage({ kind, searchParams }: { kind: BrowseKind; searchParams: Promise<BrowseSearchParams> }) {
  const { genres, genre } = await resolveParams(kind, await searchParams);
  const copy = COPY[kind];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-2 text-3xl font-bold">{heading(kind, genre)}</h1>
      <p className="mb-6 text-muted-foreground">
        {genre?.name ? `The most popular ${genre.name.toLowerCase()} ${copy.noun.toLowerCase()} right now` : copy.intro}
      </p>

      {genres && <GenreFilter basePath={copy.path} genres={genres} active={genre?.id} />}

      {/* Keyed, so changing genre shows placeholders and starts the scroll over. */}
      <Suspense key={genre?.id ?? "all"} fallback={<GridSkeleton />}>
        <BrowseGrid kind={kind} genreId={genre?.id} />
      </Suspense>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className={BROWSE_GRID}>
      {Array.from({ length: 18 }, (_, i) => (
        <MediaCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** The first page, rendered on the server; the grid loads the rest as it's scrolled. */
async function BrowseGrid({ kind, genreId }: { kind: BrowseKind; genreId?: number }) {
  let first;
  try {
    first = await loadBrowsePage(kind, genreId, 1);
  } catch {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <p className="text-sm text-muted-foreground">Couldn&apos;t load titles right now.</p>
        <RetryButton />
      </div>
    );
  }

  if (first.items.length === 0) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-muted-foreground">Nothing in this genre yet.</p>
      </div>
    );
  }

  return (
    <>
      {/* Lit by the first title; hovering a card relights it. */}
      <SetAmbient src={ambientArt(null, first.items.find((i) => i.posterPath)?.posterPath ?? null)} />
      <InfiniteBrowseGrid kind={kind} genreId={genreId} initial={first} />
    </>
  );
}
