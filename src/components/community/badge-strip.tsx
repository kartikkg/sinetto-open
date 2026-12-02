import type { BadgeInfo } from "@/lib/community/badges";

/** Someone's badges, as small chips (the description is the tooltip and the accessible name). */
export function BadgeStrip({ badges, max = 12 }: { badges: BadgeInfo[]; max?: number }) {
  if (badges.length === 0) return null;
  const shown = badges.slice(0, max);
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Badges">
      {shown.map((b) => (
        <li
          key={b.key}
          title={b.description}
          aria-label={`${b.title}: ${b.description}`}
          className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs"
        >
          <span aria-hidden>{b.emoji}</span>
          <span className="font-medium">{b.title}</span>
        </li>
      ))}
      {badges.length > max && <li className="px-1 py-1 text-xs text-muted-foreground">+{badges.length - max} more</li>}
    </ul>
  );
}
