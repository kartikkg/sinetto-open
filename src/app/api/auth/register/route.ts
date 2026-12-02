import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { HashingBusyError, hashPassword } from "@/lib/auth/password";
import { clientIp, rateLimit } from "@/lib/api/rate-limit";
import { errorResponse, isUniqueViolation, readJson } from "@/lib/api/http";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(100),
});

/** Per known IP; when every caller shares one bucket the cap is higher. */
const PER_IP = { limit: 10, windowMs: 10 * 60 * 1000 };
const SHARED = { limit: 100, windowMs: 10 * 60 * 1000 };

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const rule = ip === "shared" ? SHARED : PER_IP;
  const limited = rateLimit(`register:${ip}`, rule.limit, rule.windowMs);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  try {
    const parsed = registerSchema.safeParse(await readJson(req));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    }
    const { name, email, password } = parsed.data;

    // Cheap check first, so a duplicate doesn't spend a password hash.
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        accounts: {
          create: {
            type: "credentials",
            provider: "credentials",
            providerAccountId: email,
            access_token: passwordHash,
          },
        },
        onboardingData: { create: { completed: false } },
      },
    });

    return NextResponse.json({ success: true, userId: user.id }, { status: 201 });
  } catch (err) {
    // Two sign-ups racing for one email: the loser hits the unique index.
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "Email already registered" }, { status: 409 });
    }
    if (err instanceof HashingBusyError) {
      return NextResponse.json(
        { error: "Sign-ups are busy right now. Please try again in a moment." },
        { status: 503, headers: { "Retry-After": "2" } }
      );
    }
    return errorResponse(err, "Registration");
  }
}
