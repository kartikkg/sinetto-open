/**
 * In-memory sliding-window limiter.
 *
 * State lives in this process, so limits are per server instance — enough to
 * stop a single client hammering one box. A multi-instance deployment would
 * need a shared store (e.g. Redis) behind the same interface.
 */
const buckets = new Map<string, number[]>();
const MAX_KEYS = 50_000;

export interface LimitResult {
  ok: boolean;
  /** Seconds until the oldest hit in the window expires. */
  retryAfter: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): LimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);

  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { ok: false, retryAfter: Math.ceil((hits[0] + windowMs - now) / 1000) };
  }

  hits.push(now);
  buckets.set(key, hits);

  // Bound memory under attack: drop the oldest keys once the map grows large.
  if (buckets.size > MAX_KEYS) {
    const excess = buckets.size - MAX_KEYS;
    let i = 0;
    for (const k of buckets.keys()) {
      if (i++ >= excess) break;
      buckets.delete(k);
    }
  }

  return { ok: true, retryAfter: 0 };
}

/** Forgets a key, e.g. clearing failed-login attempts after a success. */
export function resetLimit(key: string) {
  buckets.delete(key);
}

/** Counts without recording a hit — for checking a lockout before doing work. */
export function peekLimit(key: string, limit: number, windowMs: number): LimitResult {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => t > now - windowMs);
  if (hits.length >= limit) {
    return { ok: false, retryAfter: Math.ceil((hits[0] + windowMs - now) / 1000) };
  }
  return { ok: true, retryAfter: 0 };
}

/**
 * The caller's IP, when it can be known.
 *
 * Next.js doesn't expose the socket address, so this relies on forwarding
 * headers — which a client can forge unless a proxy you control sets them.
 * They are only trusted when TRUST_PROXY_HEADERS=1, or on Vercel, which
 * replaces X-Forwarded-For with the visitor's address so it can't be forged;
 * otherwise every caller shares one bucket, which still caps total abuse.
 */
export function clientIp(headers: Headers): string {
  if (process.env.TRUST_PROXY_HEADERS !== "1" && process.env.VERCEL !== "1") return "shared";
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "shared";
}
