import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveEpisodes } from "@/lib/db/ensure-content";
import { setEpisodesWatched } from "@/lib/db/episode-progress";
import * as activity from "@/lib/social/activity";
import {
  errorResponse,
  parseEpisodeNumber,
  parseSeasonNumber,
  parseTmdbId,
  readJson,
} from "@/lib/api/http";
import { z } from "zod";

const bodySchema = z.object({ watched: z.boolean() });

type Ctx = { params: Promise<{ id: string; season: string; episode: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const raw = await params;
    const showId = parseTmdbId(raw.id);
    const season = parseSeasonNumber(raw.season);
    const episode = parseEpisodeNumber(raw.episode);

    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const { watched } = parsed.data;

    const { show, episodes } = await resolveEpisodes(showId, [{ season, episode }]);
    await setEpisodesWatched(session.user.id, show.id, episodes, watched);
    await activity.episodesWatched(session.user.id, show.id, episodes, watched);

    return NextResponse.json({ success: true, watched });
  } catch (err) {
    return errorResponse(err, "Episode tracking");
  }
}
