import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Password hashing.
 *
 * bcryptjs is pure JavaScript and runs on the event loop, so a burst of
 * sign-ups stalled every other request on the server (measured: 20 concurrent
 * sign-ups made an unrelated endpoint 274x slower). scrypt from node:crypto
 * runs on libuv's threadpool instead, leaving the event loop free.
 *
 * Stored format: scrypt$N$r$p$<salt base64>$<hash base64>
 * Legacy bcrypt hashes ($2a$/$2b$) still verify, and are upgraded on login.
 */
const N = 32768; // 2^15
const R = 8;
const P = 1;
const KEY_LEN = 64;
const MAXMEM = 64 * 1024 * 1024; // N*r*128 ≈ 33 MB

function derive(password: string, salt: Buffer, opts: ScryptOptions, keyLen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, keyLen, opts, (err, key) => (err ? reject(err) : resolve(key)))
  );
}

/**
 * Caps simultaneous hashes. The threadpool is small (4 by default) and shared
 * with filesystem and DNS work, so a flood of hashes is turned away quickly
 * rather than queueing until everything else backs up behind it.
 */
const MAX_CONCURRENT = 4;
const MAX_QUEUED = 16;
let active = 0;
const waiting: Array<() => void> = [];

export class HashingBusyError extends Error {
  constructor() {
    super("Too many password operations in progress");
    this.name = "HashingBusyError";
  }
}

async function withHashSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    if (waiting.length >= MAX_QUEUED) throw new HashingBusyError();
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

export async function hashPassword(password: string): Promise<string> {
  return withHashSlot(async () => {
    const salt = randomBytes(16);
    const key = await derive(password, salt, { N, r: R, p: P, maxmem: MAXMEM }, KEY_LEN);
    return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
  });
}

export interface VerifyResult {
  valid: boolean;
  /** True when the stored hash uses an older scheme and should be replaced. */
  needsRehash: boolean;
}

export async function verifyPassword(password: string, stored: string): Promise<VerifyResult> {
  if (stored.startsWith("$2")) {
    const valid = await bcrypt.compare(password, stored);
    return { valid, needsRehash: valid };
  }

  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return { valid: false, needsRehash: false };

  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");

  return withHashSlot(async () => {
    const actual = await derive(
      password,
      Buffer.from(saltB64, "base64"),
      { N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM },
      expected.length
    );
    const valid = actual.length === expected.length && timingSafeEqual(actual, expected);
    return { valid, needsRehash: valid && (Number(n) !== N || Number(r) !== R || Number(p) !== P) };
  });
}

let dummyHash: Promise<string> | null = null;

/**
 * Spends the same time as a real check. Without it, an unknown email returned
 * in ~50 ms while a wrong password on a real account took seconds — enough to
 * tell which emails are registered.
 */
export async function burnVerification(password: string): Promise<void> {
  dummyHash ??= hashPassword("sinetto-timing-equaliser");
  await verifyPassword(password, await dummyHash);
}
