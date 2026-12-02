import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";

const IDENTIFIER_PREFIX = "password-reset:";
const VALID_FOR_MS = 60 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Creates a one-hour password reset token for `email`, replacing any earlier
 * one. Only its SHA-256 is stored, so a leaked database can't be used to reset
 * passwords. Returns the token to put in the emailed link.
 */
export async function createResetToken(email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const identifier = `${IDENTIFIER_PREFIX}${email}`;
  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: { identifier, token: hash(token), expires: new Date(Date.now() + VALID_FOR_MS) },
    }),
  ]);
  return token;
}

/** The email a valid, unexpired token was issued for, or null. Doesn't use it up. */
export async function checkResetToken(token: string): Promise<string | null> {
  const row = await prisma.verificationToken.findUnique({ where: { token: hash(token) } });
  if (!row || !row.identifier.startsWith(IDENTIFIER_PREFIX)) return null;
  if (row.expires.getTime() < Date.now()) return null;
  return row.identifier.slice(IDENTIFIER_PREFIX.length);
}

/** Removes every reset token for `email` (after a reset, or when the account is deleted). */
export function clearResetTokens(email: string) {
  return prisma.verificationToken.deleteMany({ where: { identifier: `${IDENTIFIER_PREFIX}${email}` } });
}
