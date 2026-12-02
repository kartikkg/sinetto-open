import { NextRequest, NextResponse } from "next/server";
import { getEntertainmentProvider } from "@/lib/providers";
import { toCardItem, type CardItem } from "@/lib/card-item";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";

const MAX_KEYS = 24;
const CONCURRENCY = 4;
const KEY_PATTERN = /^(movie|tv):([1-9]\d{0,9})$/;

/** Per known IP; when every caller shares one bucket the cap is higher. */
const PER_IP = { limit: 20, windowMs: 60_000 };
const SHARED = { limit: 120, windowMs: 60_000 };

/**
 * Resolves tracked media keys to renderable titles. Signed-out users keep their
 * list on-device as bare ids, so the client needs a way to turn those back into
 * real titles without a database row.
 *
 * This is public, and each key costs an upstream TMDB call, so it is bounded
 * three ways: keys per request, upstream calls in flight, and requests per
 * client. Without that, one anonymous request fanned out to 40 TMDB calls.
 */
export async function GET(req: NextRequest) {
  const ip = clientIp(req.headers);
  const rule = ip === "shared" ? SHARED : PER_IP;
  const limited = rateLimit(`resolve:${ip}`, rule.limit, rule.windowMs);
  if (!limited.ok) {
    return NextResponse.json(
      { items: [], error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const raw = new URL(req.url).searchParams.get("keys") ?? "";
  if (raw.length > 1000) return NextResponse.json({ error: "Too many keys" }, { status: 400 });

  const keys = [...new Set(raw.split(",").map((k) => k.trim()))]
    .filter((k) => KEY_PATTERN.test(k))
    .slice(0, MAX_KEYS);
  if (keys.length === 0) return NextResponse.json({ items: [] });

  const provider = getEntertainmentProvider();
  const results: Array<CardItem | null> = new Array(keys.length).fill(null);
  let next = 0;

  async function worker() {
    while (next < keys.length) {
      const i = next++;
      const [, kind, id] = KEY_PATTERN.exec(keys[i])!;
      try {
        results[i] =
          kind === "movie"
            ? toCardItem({ ...(await provider.getMovie(id)), mediaType: "movie" })
            : toCardItem({ ...(await provider.getShow(id)), mediaType: "tv" });
      } catch {
        results[i] = null;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, keys.length) }, worker));
  return NextResponse.json({ items: results.filter((r): r is CardItem => r !== null) });
}
