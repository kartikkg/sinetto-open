import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/api/rate-limit";

const MINUTE = 60_000;

/** Per person, generous for real use and tight enough to stop spam bursts. */
const LIMITS = {
  follow: { limit: 120, windowMs: 60 * MINUTE },
  like: { limit: 300, windowMs: 10 * MINUTE },
  comment: { limit: 30, windowMs: 10 * MINUTE },
  review: { limit: 30, windowMs: 10 * MINUTE },
  list: { limit: 40, windowMs: 60 * MINUTE },
  listItem: { limit: 400, windowMs: 10 * MINUTE },
  invite: { limit: 60, windowMs: 60 * MINUTE },
  report: { limit: 30, windowMs: 60 * MINUTE },
  profile: { limit: 30, windowMs: 60 * MINUTE },
  message: { limit: 60, windowMs: 10 * MINUTE },
  conversation: { limit: 30, windowMs: 60 * MINUTE },
  post: { limit: 40, windowMs: 10 * MINUTE },
  reaction: { limit: 200, windowMs: 10 * MINUTE },
  log: { limit: 60, windowMs: 10 * MINUTE },
  club: { limit: 5, windowMs: 24 * 60 * MINUTE },
} as const;

export type SocialAction = keyof typeof LIMITS;

/** A 429 response when the person is over the limit for `action`, otherwise null. */
export function overLimit(userId: string, action: SocialAction): NextResponse | null {
  const { limit, windowMs } = LIMITS[action];
  const result = rateLimit(`social:${action}:${userId}`, limit, windowMs);
  if (result.ok) return null;
  return NextResponse.json(
    { error: "You're doing that a lot. Please wait a bit and try again." },
    { status: 429, headers: { "Retry-After": String(result.retryAfter) } }
  );
}
