import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ProviderError } from "@/lib/providers/errors";

/** An error that already knows the HTTP status it should produce. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
export const notFound = (message: string, details?: unknown) => new HttpError(404, message, details);

/**
 * TMDB ids are positive integers. The check has to be strict: TMDB itself reads
 * just the leading digits of "1.5", "1e9" or "1' OR '1'='1" and returns title #1,
 * so anything looser lets junk strings become duplicate records.
 */
export function parseTmdbId(raw: string | null | undefined): string {
  if (!raw || !/^[1-9]\d{0,9}$/.test(raw)) throw badRequest("Invalid id");
  return raw;
}

/** Season 0 is valid — TMDB uses it for specials. */
export function parseSeasonNumber(raw: string | null | undefined): number {
  if (!raw || !/^\d{1,4}$/.test(raw)) throw badRequest("Invalid season number");
  return Number(raw);
}

export function parseEpisodeNumber(raw: string | null | undefined): number {
  if (!raw || !/^[1-9]\d{0,4}$/.test(raw)) throw badRequest("Invalid episode number");
  return Number(raw);
}

/** Parses a JSON body, turning malformed or empty input into a 400. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("Request body must be valid JSON");
  }
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Maps anything thrown inside a route to a response. Known failures get their
 * real status; an upstream 404 means the title doesn't exist; everything else
 * is logged and hidden behind a generic 500.
 */
export function errorResponse(err: unknown, context: string): NextResponse {
  if (err instanceof HttpError) {
    return NextResponse.json(
      { error: err.message, ...(err.details ? { details: err.details } : {}) },
      { status: err.status }
    );
  }
  if (err instanceof ProviderError) {
    if (err.status === 404) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ error: "Upstream service unavailable" }, { status: 502 });
  }
  console.error(`${context}:`, err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
