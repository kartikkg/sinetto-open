import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { overLimit } from "@/lib/social/limits";
import { REPORT_REASONS, REPORT_TARGETS, reportedContent, type ReportReason } from "@/lib/social/moderation";
import { requireUser } from "@/lib/social/viewer";

const bodySchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1).max(40),
  reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]]),
  details: z.string().trim().max(1000).optional(),
});

/**
 * Reports a profile, list, review or comment to the moderators. Reporting the
 * same thing again updates the earlier report rather than piling up.
 */
export async function POST(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  const limited = overLimit(viewer.id, "report");
  if (limited) return limited;

  try {
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Choose a reason" }, { status: 400 });
    const { targetType, targetId, reason, details } = parsed.data;

    const content = await reportedContent(targetType, targetId);
    if (!content) return NextResponse.json({ error: "That's no longer there" }, { status: 404 });
    if (content.authorId === viewer.id) return NextResponse.json({ error: "You can't report yourself" }, { status: 400 });

    await prisma.report.upsert({
      where: { reporterId_targetType_targetId: { reporterId: viewer.id, targetType, targetId } },
      create: { reporterId: viewer.id, targetType, targetId, reason, details: details || null },
      update: { reason, details: details || null, status: "OPEN", resolvedAt: null },
    });
    return NextResponse.json({ reported: true }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "Report");
  }
}
