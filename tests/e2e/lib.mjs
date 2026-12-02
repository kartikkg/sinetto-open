// End-to-end test harness: talks to a running Sinetto over HTTP, like a browser
// would, and reads its database directly to check what was stored.
//
//   E2E_BASE_URL          the server (default http://localhost:3000)
//   E2E_DATABASE_URL      its database (default: DATABASE_URL, resolved like Prisma does, from prisma/)
//   E2E_MODERATOR_EMAIL   an address in the server's ADMIN_EMAILS (default moderator@e2e.sinetto.test)
//
// The server must run with TRUST_PROXY_HEADERS=1 (each test client has its own
// address, so rate limits don't pool) and EMAIL_LOG_ONLY=1.
import path from "node:path";
import prismaClient from "@prisma/client";

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const PASSWORD = "E2e-test-password-1";
export const TIMEOUT = 240_000;

const root = path.resolve(import.meta.dirname, "../..");
function databaseUrl() {
  const url = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? "file:./dev.db";
  const file = url.replace(/^file:/, "");
  return `file:${path.isAbsolute(file) ? file : path.resolve(root, "prisma", file)}`;
}
export const db = new prismaClient.PrismaClient({ datasourceUrl: databaseUrl() });

const randomIp = () => `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${1 + ((Math.random() * 253) | 0)}`;

/** One browser: its own cookies, and its own address (sent as x-forwarded-for). */
export class Client {
  constructor(name = "anon") {
    this.name = name;
    this.ip = randomIp();
    this.cookies = new Map();
  }
  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  absorb(res) {
    for (const raw of res.headers.getSetCookie?.() ?? []) {
      const [pair] = raw.split(";");
      const i = pair.indexOf("=");
      const k = pair.slice(0, i).trim();
      const v = pair.slice(i + 1).trim();
      if (v === "" || /expires=Thu, 01 Jan 1970/i.test(raw)) this.cookies.delete(k);
      else this.cookies.set(k, v);
    }
  }
  async req(p, { method = "GET", body, json, headers = {}, redirect = "manual", timeout = TIMEOUT } = {}) {
    const h = { "x-forwarded-for": this.ip, ...headers };
    if (this.cookies.size) h.cookie = this.cookieHeader();
    let payload = body;
    if (json !== undefined) {
      h["content-type"] = "application/json";
      payload = JSON.stringify(json);
    }
    try {
      const res = await fetch(BASE + p, { method, headers: h, body: payload, redirect, signal: AbortSignal.timeout(timeout) });
      this.absorb(res);
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {}
      return { status: res.status, text, data, headers: res.headers };
    } catch (err) {
      return { status: 0, error: err.name === "TimeoutError" ? "timeout" : err.message };
    }
  }
  register(email, password = PASSWORD, name = "E2E User") {
    return this.req("/api/auth/register", { method: "POST", json: { name, email, password } });
  }
  async signIn(email, password = PASSWORD) {
    const csrf = await this.req("/api/auth/csrf");
    const form = new URLSearchParams({ email, password, csrfToken: csrf.data?.csrfToken, redirect: "false", json: "true" });
    await this.req("/api/auth/callback/credentials", { method: "POST", body: form.toString(), headers: { "content-type": "application/x-www-form-urlencoded" } });
    return (await this.req("/api/auth/session")).data?.user ?? null;
  }
}

// ── Checks ──

export const findings = [];
export function check(area, name, ok, detail = "") {
  console.log(`  [${ok ? "PASS" : "FAIL"}] ${area}: ${name}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) findings.push({ area, name, detail });
  return ok;
}
/** Ends a suite: closes the database and fails the process if any check failed. */
export async function finish(suite) {
  await db.$disconnect();
  console.log(findings.length ? `\n${suite}: ${findings.length} failed` : `\n${suite}: all passed`);
  process.exitCode = findings.length ? 1 : 0;
}

// ── Helpers ──

export const uid = () => Math.random().toString(36).slice(2, 9);
export const call = (c, p, method = "GET", json) => c.req(p, { method, json });
/** A page's HTML without scripts or React's text markers, for text checks. */
export const html = (t) => (t ?? "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, "");
export async function page(c, p) {
  const r = await c.req(p, { headers: { Accept: "text/html" } });
  return { status: r.status, text: html(r.text) };
}
export const today = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

/** A new account, signed in, with the username `<label>_<run>` unless `username` is false. */
export async function person(label, run, { username = true } = {}) {
  const c = new Client(label);
  c.email = `${label}-${run}@e2e.sinetto.test`;
  const reg = await c.register(c.email);
  if (reg.status !== 201) throw new Error(`Couldn't register ${c.email}: ${reg.status} ${reg.text?.slice(0, 200)}`);
  if (!(await c.signIn(c.email))) throw new Error(`Couldn't sign in ${c.email}`);
  if (username) {
    const set = await c.req("/api/user/profile", { method: "PATCH", json: { username: `${label}_${run}` } });
    if (set.status !== 200) throw new Error(`Couldn't set a username for ${c.email}: ${set.status}`);
  }
  c.user = await db.user.findUnique({ where: { email: c.email }, select: { id: true, username: true } });
  return c;
}

/** The moderator (an address in the server's ADMIN_EMAILS), created the first time. */
export async function moderator() {
  const c = new Client("moderator");
  c.email = process.env.E2E_MODERATOR_EMAIL ?? "moderator@e2e.sinetto.test";
  await c.register(c.email);
  if (!(await c.signIn(c.email))) throw new Error(`Couldn't sign in the moderator (${c.email}); is it registered with another password?`);
  return c;
}
