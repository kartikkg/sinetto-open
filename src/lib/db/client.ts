import { createClient as createLibsqlClient } from "@libsql/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

/**
 * Turso (hosted SQLite), for hosts without a lasting disk such as Vercel.
 * When TURSO_DATABASE_URL is set, queries go to it through libSQL, and
 * DATABASE_URL only matters to the Prisma CLI. libsql:// addresses are sent
 * over HTTPS: a request per query suits serverless functions, which may be
 * frozen between requests, better than a long-lived WebSocket.
 */
function tursoAdapter(): PrismaLibSQL | undefined {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return undefined;
  return new PrismaLibSQL(createLibsqlClient({ url: url.replace(/^libsql:\/\//, "https://"), authToken: process.env.TURSO_AUTH_TOKEN }));
}

/**
 * Connection settings for SQLite, each added only when DATABASE_URL doesn't
 * set it already.
 *
 * - connection_limit=1: SQLite allows one writer at a time. With Prisma's
 *   default pool, concurrent writes each hold a connection while waiting for
 *   that lock, which stalls every other query. In the 500-user test, 30
 *   people marking seasons at once made 44 of 480 writes fail (P1008) and
 *   page loads take 46 s at p95. With one connection, queries queue in order
 *   instead: no failures, p95 4 s, and no loss in read throughput, since the
 *   Node process, not the database, is the bottleneck.
 * - pool_timeout: how long a query may wait its turn (Prisma's default is 10 s).
 * - socket_timeout: how long to wait for the lock when another process (a
 *   migration, a script) is writing (Prisma's default is 5 s).
 */
const SQLITE_PARAMS = { connection_limit: "1", pool_timeout: "20", socket_timeout: "20" };

function isSqlite(url: string | undefined): url is string {
  return !!url?.startsWith("file:");
}

function datasourceUrl(): string | undefined {
  const url = process.env.DATABASE_URL;
  if (!isSqlite(url)) return undefined;
  const missing = Object.entries(SQLITE_PARAMS).filter(([key]) => !new RegExp(`[?&]${key}=`).test(url));
  if (missing.length === 0) return undefined;
  const query = missing.map(([key, value]) => `${key}=${value}`).join("&");
  return `${url}${url.includes("?") ? "&" : "?"}${query}`;
}

function createClient(): PrismaClient {
  const adapter = tursoAdapter();
  const client = new PrismaClient<Prisma.PrismaClientOptions, "error">({
    ...(adapter ? { adapter } : { datasourceUrl: datasourceUrl() }),
    // An interactive transaction waits for the one connection like any query
    // does (pool_timeout above); Prisma's own 2 s made them fail under load.
    transactionOptions: { maxWait: 20_000, timeout: 20_000 },
    log: [
      ...(process.env.NODE_ENV === "development" ? (["query", "warn"] as const) : []),
      { emit: "event", level: "error" },
    ],
  });

  // Prisma logs every failed query, even ones the caller expects and handles.
  // Unique-constraint failures are how concurrent requests racing to create
  // the same show or season find out someone else won (ensure-content.ts
  // re-reads the row), so under load they'd bury real errors. Any that
  // aren't handled still reach the route's own error logging.
  client.$on("error", (e) => {
    if (!e.message.includes("Unique constraint failed")) console.error("prisma:error", e.message);
  });

  // WAL makes commits cheaper, and lets other processes (a backup, a script)
  // read while the app writes, and the reverse. It's stored in the database
  // file, so after the first successful run this is a no-op. Back up with
  // SQLite's backup command, not by copying the .db file: recent writes may
  // still be in the -wal file beside it.
  if (!adapter && isSqlite(process.env.DATABASE_URL)) {
    client.$queryRawUnsafe("PRAGMA journal_mode = WAL").catch((err) => {
      console.error("[db] Could not switch SQLite to WAL mode", err);
    });
  }

  return client;
}

export const prisma = globalForPrisma.prisma || createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
