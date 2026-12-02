import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { clearResetTokens } from "@/lib/auth/password-reset";
import { HashingBusyError, verifyPassword } from "@/lib/auth/password";
import { nameSchema } from "@/lib/auth/schemas";
import { passwordAttemptAllowed } from "@/lib/auth/account-guard";
import { errorResponse, readJson } from "@/lib/api/http";
import { handOnClubsOf } from "@/lib/community/clubs";

const updateSchema = z.object({ name: nameSchema });

/** Changes the signed-in user's display name. */
export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = updateSchema.safeParse(await readJson(req));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid name" }, { status: 400 });
    }
    const user = await prisma.user.update({
      where: { id: session.user.id },
      data: { name: parsed.data.name },
      select: { name: true },
    });
    return NextResponse.json(user);
  } catch (err) {
    return errorResponse(err, "Account update");
  }
}

const deleteSchema = z.object({
  /** Required when the account has a password. */
  password: z.string().max(100).optional(),
  /** The account's email, typed to confirm. */
  confirmEmail: z.string().trim().toLowerCase().max(254),
});

/**
 * Permanently deletes the signed-in user's account and everything tied to it
 * (tracking, history, ratings, favourites, notifications, sign-in methods).
 * Titles themselves are shared by everyone and stay. The person must type
 * their email, and give their password if the account has one.
 */
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  try {
    const parsed = deleteSchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const { password, confirmEmail } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, accounts: { where: { provider: "credentials" }, select: { access_token: true } } },
    });
    if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    if (confirmEmail !== user.email) {
      return NextResponse.json({ error: "The email you typed doesn't match your account." }, { status: 400 });
    }

    const hash = user.accounts[0]?.access_token;
    if (hash) {
      if (!passwordAttemptAllowed(userId)) {
        return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
      }
      if (!password || !(await verifyPassword(password, hash)).valid) {
        return NextResponse.json({ error: "That password isn't right." }, { status: 403 });
      }
    }

    // Clubs it runs carry on under someone else.
    await handOnClubsOf(userId);
    await prisma.$transaction([clearResetTokens(user.email), prisma.user.delete({ where: { id: userId } })]);
    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof HashingBusyError) {
      return NextResponse.json({ error: "We're busy right now. Please try again in a moment." }, { status: 503 });
    }
    return errorResponse(err, "Account deletion");
  }
}
