import { NextRequest, NextResponse } from "next/server";
import { loadBrowsePage, MAX_PAGE, type BrowseKind } from "@/lib/browse";

/**
 * The next page of a Movies or TV Shows grid, for its endless scroll:
 * ?kind=movie|tv&page=2[&genre=28]. The same for everyone, so it's cached
 * at the edge for an hour; TMDB's popular lists change about daily.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const kind = params.get("kind");
  const page = params.get("page") ?? "";
  const genre = params.get("genre");
  if ((kind !== "movie" && kind !== "tv") || !/^[1-9]\d{0,2}$/.test(page) || Number(page) > MAX_PAGE || (genre !== null && !/^[1-9]\d{0,5}$/.test(genre))) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const batch = await loadBrowsePage(kind as BrowseKind, genre ? Number(genre) : undefined, Number(page));
    return NextResponse.json(batch, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch {
    return NextResponse.json({ error: "Couldn't load titles right now" }, { status: 502 });
  }
}
