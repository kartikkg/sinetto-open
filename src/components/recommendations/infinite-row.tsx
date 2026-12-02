"use client";

import { NfRow } from "@/components/netflix/nf-row";
import { RowStatusCard } from "@/components/netflix/row-status-card";
import { useInfiniteFeed } from "@/lib/use-infinite-feed";
import type { CardSummary } from "@/lib/card-item";

/** Cards kept in the row before handing off to the full feed page. */
const ROW_LIMIT = 100;

export function InfiniteRecommendationRow({
  title,
  initialItems,
  initialCursor,
}: {
  title: string;
  initialItems: CardSummary[];
  initialCursor: string | null;
}) {
  const { items, loading, error, done, loadMore } = useInfiniteFeed(
    initialItems.map((item) => ({ item, tier: "recommended" as const })),
    initialCursor,
    { size: 20, maxItems: ROW_LIMIT }
  );

  let trailing: React.ReactNode = null;
  if (error) {
    trailing = <RowStatusCard kind="retry" onRetry={() => void loadMore()} />;
  } else if (loading) {
    trailing = <RowStatusCard kind="loading" label="Loading more recommendations" />;
  } else if (done && items.length >= ROW_LIMIT) {
    // A horizontal row isn't the place to browse hundreds of titles.
    trailing = <RowStatusCard kind="link" href="/for-you" label="Keep going on For You" />;
  }

  return (
    <NfRow
      title={title}
      items={items.map((f) => f.item)}
      viewAllHref="/for-you"
      viewAllLabel="See all"
      onNearEnd={done || error ? undefined : loadMore}
      trailing={trailing}
      animateFrom={initialItems.length}
    />
  );
}
