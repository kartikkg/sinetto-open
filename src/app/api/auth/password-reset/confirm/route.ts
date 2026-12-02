import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { checkResetToken, clearResetTokens } from "@/lib/auth/password-reset";
import { HashingBusyError, hashPassword } from "@/lib/auth/password";
import { newPasswordSchema } from "@/lib/auth/schemas";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";
import { errorResponse, readJson } from "@/lib/api/http";

const bodySchema = z.object({ token: z.string().min(20).max(200), password: newPasswordSchema });

const PER_IP = { limit: 10, windowMs: 15 * 60 * 1000 };
const SHARED = { limit: 100, windowMs: 15 * 60 * 1000 };

const EXPIRED = "This reset link has expired or has already been used. Request a new one.";

/**
 * Finishes a password reset: sets the new password (creating a password
 * sign-in for accounts that only used Google) and uses up the link. The link
 * proves the person controls the email address, so it's marked verified.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const rule = ip === "shared" ? SHARED : PER_IP;
  if (!rateLimit(`reset-confirm:${ip}`, rule.limit, rule.windowMs).ok) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) {
      const passwordIssue = parsed.error.issues.find((i) => i.path[0] === "password");
      return NextResponse.json({ error: passwordIssue?.message ?? EXPIRED }, { status: 400 });
    }
    const { token, password } = parsed.data;

    const email = await checkResetToken(token);
    const user = email ? await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } }) : null;
    if (!email || !user) return NextResponse.json({ error: EXPIRED }, { status: 400 });

    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.account.deleteMany({ where: { userId: user.id, provider: "credentials" } }),
      prisma.account.create({
        data: { userId: user.id, type: "credentials", provider: "credentials", providerAccountId: email, access_token: passwordHash },
      }),
      ...(user.emailVerified ? [] : [prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } })]),
      clearResetTokens(email),
    ]);

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof HashingBusyError) {
      return NextResponse.json({ error: "We're busy right now. Please try again in a moment." }, { status: 503 });
    }
    return errorResponse(err, "Password reset");
  }
}
