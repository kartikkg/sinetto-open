import { prisma } from "@/lib/db/client";

/**
 * Sign-ins that have been signed out (see EndedSession in the schema). Checked
 * on every session read, so they're kept in memory: loaded from the database
 * once, and added to as people sign out. Ids older than a session can live
 * are pruned on load.
 */

/** Auth.js's default session lifetime, plus a day. */
const KEEP_MS = 31 * 86_400_000;

let ended: Promise<Set<string>> | null = null;

function load(): Promise<Set<string>> {
  ended ??= (async () => {
    const cutoff = new Date(Date.now() - KEEP_MS);
    await prisma.endedSession.deleteMany({ where: { endedAt: { lt: cutoff } } }).catch(() => {});
    const rows = await prisma.endedSession.findMany({ select: { sid: true } });
    return new Set(rows.map((r) => r.sid));
  })().catch((err) => {
    console.error("[auth] Couldn't load ended sessions", err);
    ended = null;
    return new Set<string>();
  });
  return ended;
}

export async function endSession(sid: string): Promise<void> {
  (await load()).add(sid);
  await prisma.endedSession.upsert({ where: { sid }, create: { sid }, update: {} }).catch((err) => {
    console.error("[auth] Couldn't record a sign-out", err);
  });
}

export async function sessionEnded(sid: string): Promise<boolean> {
  return (await load()).has(sid);
}
