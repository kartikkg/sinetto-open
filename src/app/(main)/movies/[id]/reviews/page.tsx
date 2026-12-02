import { APP_NAME } from "@/lib/brand";
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getEntertainmentProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/errors";
import { formatYear } from "@/lib/utils";
import { TitleReviewsPage } from "@/components/social/title-reviews";
import { HomeUnavailable } from "@/components/home/home-unavailable";
import { RetryButton } from "@/components/ui/retry-button";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sort?: string; page?: string }>;
}

const getMovie = cache((id: string) => getEntertainmentProvider().getMovie(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const movie = await getMovie(id);
    const title = `Reviews of ${movie.title}`;
    return { title, description: `What people on ${APP_NAME} thought of ${movie.title}.` };
  } catch {
    return { title: "Reviews", robots: { index: false } };
  }
}

export default async function MovieReviewsPage({ params, searchParams }: Props) {
  const [{ id }, { sort, page }] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  let movie;
  try {
    movie = await getMovie(id);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    return <HomeUnavailable action={<RetryButton />} />;
  }

  return (
    <TitleReviewsPage
      title={{ kind: "movie", externalId: id, name: movie.title, posterPath: movie.posterPath, year: formatYear(movie.releaseDate) || undefined }}
      sort={sort}
      page={page}
    />
  );
}
