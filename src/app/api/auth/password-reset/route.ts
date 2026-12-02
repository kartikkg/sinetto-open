import { APP_NAME } from "@/lib/brand";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { createResetToken } from "@/lib/auth/password-reset";
import { emailSchema } from "@/lib/auth/schemas";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";
import { errorResponse, readJson } from "@/lib/api/http";
import { emailAvailable, escapeHtml, sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/site-url";

const bodySchema = z.object({ email: emailSchema });

const PER_IP = { limit: 5, windowMs: 15 * 60 * 1000 };
const SHARED = { limit: 60, windowMs: 15 * 60 * 1000 };
const PER_EMAIL = { limit: 3, windowMs: 60 * 60 * 1000 };

/**
 * Starts a password reset: emails a one-hour link if the address has an
 * account. The response is the same either way, and the email is sent after
 * responding, so neither the answer nor its timing reveals who has an account.
 * Also how someone who signed up with Google sets a password.
 */
export async function POST(req: NextRequest) {
  if (!emailAvailable()) {
    return NextResponse.json({ error: "Password reset isn't available right now. Please try again later." }, { status: 503 });
  }

  const ip = clientIp(req.headers);
  const rule = ip === "shared" ? SHARED : PER_IP;
  if (!rateLimit(`reset-ip:${ip}`, rule.limit, rule.windowMs).ok) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
    const { email } = parsed.data;

    // Per address, quietly: a flood of emails to one inbox stops without saying so.
    if (rateLimit(`reset-email:${email}`, PER_EMAIL.limit, PER_EMAIL.windowMs).ok) {
      after(async () => {
        try {
          const user = await prisma.user.findUnique({ where: { email }, select: { name: true } });
          if (!user) return;
          const link = `${SITE_URL}/auth/reset-password?token=${await createResetToken(email)}`;
          const greeting = user.name ? `Hi ${user.name},` : "Hi,";
          await sendEmail({
            to: email,
            subject: `Reset your ${APP_NAME} password`,
            text: `${greeting}\n\nUse this link to choose a new ${APP_NAME} password. It works once, for the next hour:\n\n${link}\n\nIf you didn't ask for this, you can ignore this email; your password hasn't changed.`,
            html: `<p>${escapeHtml(greeting)}</p><p>Use this link to choose a new ${APP_NAME} password. It works once, for the next hour:</p><p><a href="${escapeHtml(link)}">Reset your password</a></p><p>If you didn't ask for this, you can ignore this email; your password hasn't changed.</p>`,
          });
        } catch (err) {
          console.error("Sending a password reset email failed", err);
        }
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return errorResponse(err, "Password reset request");
  }
}
