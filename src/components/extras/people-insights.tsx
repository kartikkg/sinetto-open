import Image from "next/image";
import Link from "next/link";
import { Clapperboard, UserRound } from "lucide-react";
import { getPeopleInsights, type PersonStat } from "@/lib/credits";
import { getImageUrl } from "@/lib/tmdb-images";

function PeopleCard({ title, people, unit, empty }: { title: string; people: PersonStat[]; unit: [string, string]; empty: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="stagger grid grid-cols-3 gap-4 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
          {people.map((p, i) => (
            <li key={p.id} className="min-w-0">
              <Link href={`/people/${p.id}`} className="group block text-center">
                <span className="relative mx-auto block aspect-square w-full max-w-[88px] overflow-hidden rounded-full bg-secondary ring-2 ring-transparent transition group-hover:ring-primary">
                  {p.profilePath ? (
                    <Image src={getImageUrl(p.profilePath, "w185")} alt={p.name} fill sizes="88px" className="object-cover" />
                  ) : (
                    <UserRound className="absolute inset-0 m-auto h-8 w-8 text-muted-foreground" aria-hidden />
                  )}
                  {i === 0 && <span className="absolute bottom-0 right-0 rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">#1</span>}
                </span>
                <span className="mt-2 block truncate text-xs font-medium group-hover:text-primary">{p.name}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {p.count} {p.count === 1 ? unit[0] : unit[1]}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Directors and actors. Streams in after the rest of the stats: older titles may need their credits fetched first. */
export async function PeopleInsights({ userId }: { userId: string }) {
  const data = await getPeopleInsights(userId);
  return (
    <div className="mt-4 space-y-2">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <PeopleCard title="Directors you watch most" people={data.directors} unit={["film", "films"]} empty="Watch a few films to see your directors." />
        <PeopleCard title="Actors you see most" people={data.actors} unit={["title", "titles"]} empty="Watch a few titles to see who keeps turning up." />
      </div>
      {data.pending > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clapperboard className="h-3.5 w-3.5" aria-hidden /> Still gathering cast and crew for {data.pending} {data.pending === 1 ? "title" : "titles"}. Check back soon.
        </p>
      )}
    </div>
  );
}

export function PeopleInsightsSkeleton() {
  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-4 h-4 w-48 animate-pulse rounded bg-white/10" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }, (_, j) => (
              <div key={j} className="mx-auto aspect-square w-full max-w-[88px] animate-pulse rounded-full bg-white/10" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
