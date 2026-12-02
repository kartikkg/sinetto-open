// Brings a Turso database's tables in line with prisma/schema.prisma: the
// Turso equivalent of `prisma db push`, which can't reach Turso itself.
//
//   npm run db:turso                         show the changes and apply them
//   npm run db:turso -- --dry-run            only show them
//   npm run db:turso -- --accept-data-loss   apply changes that drop data
//   node scripts/turso-push.mjs --on-deploy  what Vercel's build runs (vercel.json)
//
// Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from the environment or
// .env.vercel. Not .env.local: there they'd point the local dev server at Turso too.
//
// --on-deploy keeps the tables in step with each production deploy, so a new
// site needs no setup by hand. It does nothing for preview deploys (they share
// the production database, and a branch must not change it) or without Turso.
// Changes that could delete data still stop the deploy, as below.
//
// How: the database's current structure is copied into an empty SQLite file,
// Prisma writes the SQL that turns that into the schema, and the SQL is run
// on Turso.
import { createClient } from "@libsql/client";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const args = new Set(process.argv.slice(2));
const url = process.env.TURSO_DATABASE_URL;
if (args.has("--on-deploy")) {
  if (!url) {
    console.log("Turso tables: no TURSO_DATABASE_URL, so there's nothing to set up.");
    process.exit(0);
  }
  if (process.env.VERCEL_ENV !== "production") {
    console.log(`Turso tables: left alone for a ${process.env.VERCEL_ENV ?? "non-Vercel"} build; production deploys update them.`);
    process.exit(0);
  }
}
if (!url) {
  console.error("Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (in .env.vercel or the environment) first.");
  process.exit(1);
}
const turso = createClient({ url: url.replace(/^libsql:\/\//, "https://"), authToken: process.env.TURSO_AUTH_TOKEN });

const { rows } = await turso.execute(
  `SELECT sql FROM sqlite_master
   WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE 'libsql\\_%' ESCAPE '\\' AND name NOT LIKE '\\_litestream%' ESCAPE '\\'
   ORDER BY type = 'table' DESC`
);

const dir = mkdtempSync(path.join(tmpdir(), "turso-push-"));
let sql;
try {
  const copy = path.join(dir, "current.db");
  const db = new DatabaseSync(copy);
  for (const row of rows) db.exec(String(row.sql));
  db.close();

  const prisma = path.join(import.meta.dirname, "..", "node_modules", "prisma", "build", "index.js");
  sql = execFileSync(
    process.execPath,
    [prisma, "migrate", "diff", "--from-url", `file:${copy.replaceAll("\\", "/")}`, "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { cwd: path.join(import.meta.dirname, ".."), encoding: "utf8" }
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (!/^\s*(CREATE|ALTER|DROP|INSERT|PRAGMA)/im.test(sql)) {
  console.log(`Turso is up to date with the schema (${rows.length} tables and indexes).`);
  process.exit(0);
}

console.log(sql);
if (args.has("--dry-run")) process.exit(0);
// `migrate diff` doesn't warn about data loss the way `db push` does, so look
// for it in the SQL: dropped tables or columns, and SQLite's table rebuilds
// (which copy over only the columns the schema still has).
if (/\bDROP\s+(TABLE|COLUMN)\b|RedefineTables/i.test(sql) && !args.has("--accept-data-loss")) {
  console.error("These changes drop or rebuild tables, which can delete data. Nothing was changed.");
  console.error("Check the SQL above, then run again with --accept-data-loss to apply it.");
  process.exit(1);
}

await turso.executeMultiple(sql);
console.log("Applied.");
