import { NfCard } from "@/components/netflix/nf-card";
import { toCardSummary, type CardSummary } from "@/lib/card-item";

export function NfGrid({ items }: { items: CardSummary[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((item) => (
        <NfCard
          key={`${item.mediaType}-${item.id}`}
          // When rendered on the server, only these fields reach the page.
          item={toCardSummary(item)}
          className="w-full"
          layout="grid"
        />
      ))}
    </div>
  );
}
