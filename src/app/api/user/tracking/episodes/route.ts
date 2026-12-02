import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveEpisodes } from "@/lib/db/ensure-content";
import { setEpisodesWatched } from "@/lib/db/episode-progress";
import * as activity from "@/lib/social/activity";
import { errorResponse, readJson } from "@/lib/api/http";
import { z } from "zod";

const bodySchema = z.object({
  showId: z.string().regex(/^[1-9]\d{0,9}$/, "Invalid show id"),
  watched: z.boolean(),
  episodes: z
    .array(
      z.object({
        season: z.number().int().min(0).max(9999),
        episode: z.number().int().min(1).max(99999),
      })
    )
    .min(1)
    .max(500),
});

/**
 * Bulk episode marking — backs "catch me up to here" and whole-season toggles.
 *
 * Every requested episode is resolved first; if any doesn't exist the request
 * fails with the list of offenders and nothing is written. Only then are all
 * rows written in one transaction.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body", details: parsed.error.flatten() }, { status: 400 });
    }

    const { showId, watched, episodes: wanted } = parsed.data;
    const { show, episodes } = await resolveEpisodes(showId, wanted);
    await setEpisodesWatched(session.user.id, show.id, episodes, watched);
    await activity.episodesWatched(session.user.id, show.id, episodes, watched);

    return NextResponse.json({ success: true, count: episodes.length });
  } catch (err) {
    return errorResponse(err, "Bulk episode tracking");
  }
}
