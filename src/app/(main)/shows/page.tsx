import { BrowsePage, browseMetadata, type BrowseSearchParams } from "@/components/browse/browse-page";

interface Props {
  searchParams: Promise<BrowseSearchParams>;
}

export function generateMetadata({ searchParams }: Props) {
  return browseMetadata("tv", searchParams);
}

export default function ShowsPage({ searchParams }: Props) {
  return <BrowsePage kind="tv" searchParams={searchParams} />;
}
