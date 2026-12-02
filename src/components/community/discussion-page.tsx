import { SetAmbient } from "@/components/ambient/ambient-stage";
import { ambientArt } from "@/components/ambient/ambient-light";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessagesSquare } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { parseTmdbId } from "@/lib/api/http";
import { loadTitlePosts } from "@/lib/community/posts";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { getViewer } from "@/lib/social/viewer";
import { getImageUrl } from "@/lib/tmdb-images";
import { EmptyState } from "@/components/social/cards";
import { Button } from "@/components/ui/button";
import { Composer } from "./composer";
import { PostCard } from "./post-card";

/** Everything said about a film, a series or one episode of it, newest first, with a box to join in. */
export async function DiscussionPage({
  kind,
  rawId,
  cursor,
  episode: ep,
}: {
  kind: "movie" | "tv";
  rawId: string;
  cursor?: string;
  /** A series' episode, for its own discussion. */
  episode?: { season: number; episode: number };
}) {
  let id: string;
  try {
    id = parseTmdbId(rawId);
  } catch {
    notFound();
  }
  const provider = getEntertainmentProvider();
  const info = await (kind === "movie" ? provider.getMovie(id) : provider.getShow(id))
    .then((d) => ("title" in d ? { name: d.title, posterPath: d.posterPath, year: d.releaseDate?.slice(0, 4) } : { name: d.name, posterPath: d.posterPath, year: d.firstAirDate?.slice(0, 4) }))
    .catch((err) => {
      if (err instanceof ProviderError && err.status === 404) notFound();
      throw err;
    });

  const viewer = await getViewer();
  const stored =
    kind === "movie"
      ? await prisma.movie.findFirst({ where: { externalId: id, externalSource: "tmdb" }, select: { id: true } })
      : await prisma.tVShow.findFirst({ where: { externalId: id, externalSource: "tmdb" }, select: { id: true } });
  const { posts, next } = stored
    ? await loadTitlePosts(viewer, kind === "movie" ? { movieId: stored.id } : { showId: stored.id, season: ep?.season, episode: ep?.episode }, cursor)
    : { posts: [], next: null };
  const member = !!viewer?.username && !viewer.suspended;
  const base = `${kind === "movie" ? "/movies" : "/shows"}/${id}${ep ? `/season/${ep.season}/episode/${ep.episode}` : ""}`;
  const here = `${kind === "movie" ? "/movies" : "/shows"}/${id}/discussion${ep ? `?season=${ep.season}&episode=${ep.episode}` : ""}`;
  const code = ep ? `S${ep.season}:E${ep.episode}` : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <SetAmbient src={ambientArt(null, info.posterPath)} />
      <Link href={base} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> {info.name}
        {code ? ` ${code}` : ""}
      </Link>
      <div className="mb-6 flex items-center gap-4">
        <span className="relative h-24 w-16 shrink-0 overflow-hidden rounded bg-secondary">
          {info.posterPath && <Image src={getImageUrl(info.posterPath, "w185")} alt="" fill sizes="64px" className="object-cover" />}
        </span>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <MessagesSquare className="h-6 w-6 text-primary" aria-hidden /> Discussion
          </h1>
          <p className="text-muted-foreground">
            {info.name}
            {code ? ` · ${code}` : info.year ? ` (${info.year})` : ""}
          </p>
        </div>
      </div>

      {member && (
        <Composer
          fixedTitle={{ kind, id, name: info.name, posterPath: info.posterPath, year: info.year, season: ep?.season, episode: ep?.episode }}
          placeholder={`What did you think of ${code ? "this episode" : info.name}?`}
        />
      )}

      {posts.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="No posts yet" body={`Start the conversation about ${info.name}.`} />
      ) : (
        <>
          <ul className="mt-4">
            {posts.map((p) => (
              <li key={p.id}>
                <PostCard post={p} member={member} hideTitle={base} />
              </li>
            ))}
          </ul>
          {next && (
            <div className="mt-6 text-center">
              <Button variant="outline" asChild>
                <Link href={`${here}${here.includes("?") ? "&" : "?"}cursor=${next}`}>Older</Link>
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
