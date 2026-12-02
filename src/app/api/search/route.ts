import { NextRequest, NextResponse } from "next/server";
import { getEntertainmentProvider } from "@/lib/providers";
import { z } from "zod";
import { formatYear } from "@/lib/utils";

const querySchema = z.object({
  q: z.string().min(1).max(200),
  limit: z.coerce.number().min(1).max(20).default(8),
});

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const parsed = querySchema.safeParse({
    q: searchParams.get("q"),
    // get() returns null for a missing param; coercing null gives 0, which
    // failed min(1) and turned every limit-less call into a 400.
    limit: searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid query" }, { status: 400 });
  }

  const { q, limit } = parsed.data;

  try {
    const provider = getEntertainmentProvider();
    const data = await provider.search(q);

    const results = [
      ...data.movies.slice(0, Math.ceil(limit * 0.5)).map((m) => ({
        id: m.id,
        mediaType: "movie" as const,
        title: m.title,
        subtitle: formatYear(m.releaseDate) || "Movie",
        posterPath: m.posterPath,
        year: formatYear(m.releaseDate) || undefined,
      })),
      ...data.shows.slice(0, Math.ceil(limit * 0.35)).map((s) => ({
        id: s.id,
        mediaType: "tv" as const,
        title: s.name,
        subtitle: formatYear(s.firstAirDate) ? `TV Show · ${formatYear(s.firstAirDate)}` : "TV Show",
        posterPath: s.posterPath,
        year: formatYear(s.firstAirDate) || undefined,
      })),
      ...data.people.slice(0, Math.ceil(limit * 0.15)).map((p) => ({
        id: p.id,
        mediaType: "person" as const,
        title: p.name,
        subtitle: p.knownForDepartment || "Person",
        posterPath: p.profilePath,
      })),
    ].slice(0, limit);

    return NextResponse.json({ results }, {
      headers: {
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (err) {
    console.error("Search error:", err);
    return NextResponse.json({ error: "Search failed", results: [] }, { status: 502 });
  }
}
