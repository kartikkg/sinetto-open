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

const getShow = cache((id: string) => getEntertainmentProvider().getShow(id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const show = await getShow(id);
    return { title: `Reviews of ${show.name}`, description: `What people on ${APP_NAME} thought of ${show.name}.` };
  } catch {
    return { title: "Reviews", robots: { index: false } };
  }
}

export default async function ShowReviewsPage({ params, searchParams }: Props) {
  const [{ id }, { sort, page }] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();

  let show;
  try {
    show = await getShow(id);
  } catch (err) {
    if (err instanceof ProviderError && err.status === 404) notFound();
    return <HomeUnavailable action={<RetryButton />} />;
  }

  return (
    <TitleReviewsPage
      title={{ kind: "tv", externalId: id, name: show.name, posterPath: show.posterPath, year: formatYear(show.firstAirDate) || undefined }}
      sort={sort}
      page={page}
    />
  );
}
