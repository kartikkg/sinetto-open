import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, readJson } from "@/lib/api/http";
import { removeContent, reportedContent, type ReportTarget } from "@/lib/social/moderation";
import { getViewer } from "@/lib/social/viewer";

type Ctx = { params: Promise<{ id: string }> };

const bodySchema = z.object({ action: z.enum(["DISMISS", "REMOVE", "SUSPEND"]) });

/**
 * A moderator's decision on a report. REMOVE deletes the reported list,
 * review or comment; SUSPEND suspends its author (or the reported user). Every
 * open report about the same thing is closed with it.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const report = await prisma.report.findUnique({ where: { id: (await params).id } });
    if (!report) return NextResponse.json({ error: "Report not found" }, { status: 404 });
    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    const { action } = parsed.data;
    const type = report.targetType as ReportTarget;

    if (action !== "DISMISS") {
      const content = await reportedContent(type, report.targetId);
      if (content) {
        if (action === "REMOVE") {
          if (type === "USER") return NextResponse.json({ error: "Suspend a user instead" }, { status: 400 });
          await removeContent(type, report.targetId);
        } else {
          if (content.authorId === viewer.id) return NextResponse.json({ error: "You can't suspend yourself" }, { status: 400 });
          await prisma.user.update({ where: { id: content.authorId }, data: { suspendedAt: new Date() } });
        }
      }
    }

    const closed = await prisma.report.updateMany({
      where: { targetType: report.targetType, targetId: report.targetId, status: "OPEN" },
      data: { status: action === "DISMISS" ? "DISMISSED" : "ACTIONED", resolvedAt: new Date() },
    });
    return NextResponse.json({ closed: closed.count });
  } catch (err) {
    return errorResponse(err, "Moderate report");
  }
}
