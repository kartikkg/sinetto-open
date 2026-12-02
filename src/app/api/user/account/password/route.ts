import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { HashingBusyError, hashPassword, verifyPassword } from "@/lib/auth/password";
import { newPasswordSchema } from "@/lib/auth/schemas";
import { errorResponse, readJson } from "@/lib/api/http";
import { passwordAttemptAllowed } from "@/lib/auth/account-guard";

const bodySchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: newPasswordSchema,
});

/**
 * Changes the signed-in user's password, given the current one. Accounts
 * without a password (Google only) set one through "Forgot password", which
 * proves they control the email address.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) {
      const issue = parsed.error.issues.find((i) => i.path[0] === "newPassword");
      return NextResponse.json({ error: issue?.message ?? "Enter your current and new password" }, { status: 400 });
    }
    const { currentPassword, newPassword } = parsed.data;

    const account = await prisma.account.findFirst({ where: { userId, provider: "credentials" } });
    if (!account?.access_token) {
      return NextResponse.json({ error: "Your account doesn't have a password yet. Use “Forgot password” to set one." }, { status: 400 });
    }

    if (!passwordAttemptAllowed(userId)) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
    }
    if (!(await verifyPassword(currentPassword, account.access_token)).valid) {
      return NextResponse.json({ error: "Your current password isn't right." }, { status: 403 });
    }

    await prisma.account.update({ where: { id: account.id }, data: { access_token: await hashPassword(newPassword) } });
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof HashingBusyError) {
      return NextResponse.json({ error: "We're busy right now. Please try again in a moment." }, { status: 503 });
    }
    return errorResponse(err, "Password change");
  }
}
