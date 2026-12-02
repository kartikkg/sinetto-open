import { BrowsePage, browseMetadata, type BrowseSearchParams } from "@/components/browse/browse-page";

interface Props {
  searchParams: Promise<BrowseSearchParams>;
}

export function generateMetadata({ searchParams }: Props) {
  return browseMetadata("movie", searchParams);
}

export default function MoviesPage({ searchParams }: Props) {
  return <BrowsePage kind="movie" searchParams={searchParams} />;
}
