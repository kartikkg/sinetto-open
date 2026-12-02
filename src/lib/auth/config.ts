import { PrismaAdapter } from "@auth/prisma-adapter";
import { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { burnVerification, HashingBusyError, hashPassword, verifyPassword } from "@/lib/auth/password";
import { clientIp, peekLimit, rateLimit, resetLimit } from "@/lib/api/rate-limit";
import { edgeAuthConfig } from "./edge-config";
import { endSession, sessionEnded } from "./ended-sessions";
import { googleEnabled } from "./google";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(100),
});

/** Surfaced to the sign-in form as `code: "rate_limited"`. */
class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

const FAILED_LOGINS_ALLOWED = 8;
const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGINS_PER_IP_PER_MINUTE = 30;

export const authConfig: NextAuthConfig = {
  ...edgeAuthConfig,
  adapter: PrismaAdapter(prisma),
  callbacks: {
    ...edgeAuthConfig.callbacks,
    /**
     * A signed-out sign-in stays out. Session cookies are renewed by requests
     * already in flight when someone signs out (a page prefetch, a session
     * check), and one arriving afterwards used to sign them straight back in.
     * Returning null ends the session and clears the cookie.
     */
    async jwt(params) {
      const token = await edgeAuthConfig.callbacks.jwt(params);
      if (typeof token?.sid === "string" && (await sessionEnded(token.sid))) return null;
      return token;
    },
  },
  logger: {
    // A mistyped password is an everyday outcome, not a server error; logging
    // each one would bury real problems. Everything else is logged as before.
    error(error) {
      // Class names are minified in production builds; Auth.js's `type` isn't.
      const type = (error as { type?: string }).type ?? error.name;
      if (type === "CredentialsSignin") return; // includes RateLimitedSignin
      console.error(`[auth][error] ${type}: ${error.message}`, (error as { cause?: unknown }).cause ?? "");
    },
  },
  events: {
    async signOut(message) {
      const sid = "token" in message ? message.token?.sid : undefined;
      if (typeof sid === "string") await endSession(sid);
    },
    /**
     * Google has verified the address, so signing in with it links to an
     * existing account with that email. That account's password was set
     * before anyone proved they own the address (sign-up doesn't verify
     * email), so it could belong to someone who registered the address
     * first. It's removed; the owner can set a new one with "Forgot password".
     */
    async linkAccount({ user, account }) {
      if (account.provider !== "google" || !user.id) return;
      const existing = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerified: true } });
      if (!existing || existing.emailVerified) return;
      await prisma.$transaction([
        prisma.account.deleteMany({ where: { userId: user.id, provider: "credentials" } }),
        prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } }),
      ]);
    },
  },
  providers: [
    // Reads AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.
    ...(googleEnabled() ? [Google({ allowDangerousEmailAccountLinking: true, checks: ["pkce", "state"] })] : []),
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        const ip = clientIp(request.headers);
        // Per-IP limits only mean something when the IP is known (behind a proxy).
        if (ip !== "shared" && !rateLimit(`login-ip:${ip}`, LOGINS_PER_IP_PER_MINUTE, 60_000).ok) {
          throw new RateLimitedSignin();
        }

        // Lock an account after repeated failures, keyed by IP when known so an
        // attacker elsewhere can't lock the owner out.
        const failKey = `login-fail:${email}:${ip}`;
        if (!peekLimit(failKey, FAILED_LOGINS_ALLOWED, FAILED_LOGIN_WINDOW_MS).ok) {
          throw new RateLimitedSignin();
        }

        try {
          const user = await prisma.user.findUnique({ where: { email } });
          const account = user
            ? await prisma.account.findFirst({ where: { userId: user.id, provider: "credentials" } })
            : null;

          if (!user || !account?.access_token) {
            // Same cost as a real check, so response time doesn't reveal
            // whether the email is registered.
            await burnVerification(password);
            rateLimit(failKey, FAILED_LOGINS_ALLOWED, FAILED_LOGIN_WINDOW_MS);
            return null;
          }

          const { valid, needsRehash } = await verifyPassword(password, account.access_token);
          if (!valid) {
            rateLimit(failKey, FAILED_LOGINS_ALLOWED, FAILED_LOGIN_WINDOW_MS);
            return null;
          }

          resetLimit(failKey);

          if (needsRehash) {
            // Upgrade legacy bcrypt hashes the first time the password is seen.
            await prisma.account.update({
              where: { id: account.id },
              data: { access_token: await hashPassword(password) },
            });
          }

          return user;
        } catch (err) {
          if (err instanceof HashingBusyError) throw new RateLimitedSignin();
          throw err;
        }
      },
    }),
  ],
};
