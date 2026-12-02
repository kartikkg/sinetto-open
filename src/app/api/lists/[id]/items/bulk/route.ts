import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { errorResponse, isUniqueViolation, readJson } from "@/lib/api/http";
import { requireUser } from "@/lib/social/viewer";
import * as activity from "@/lib/social/activity";
import { listForAction } from "@/lib/social/list-route";
import { endPosition, MAX_LIST_ITEMS, resolveTitle } from "@/lib/social/lists";
import { inBatches, matchTitle, parseTitleLine } from "@/lib/title-match";

type Ctx = { params: Promise<{ id: string }> };

const MAX_LINES = 50;
const bodySchema = z.object({ text: z.string().max(10_000) });

/**
 * Adds many titles at once from pasted text, one per line (owners and
 * collaborators). Says what it added and which lines it couldn't place, so
 * nothing is silently dropped.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    const { found, error: denied } = await listForAction((await params).id, viewer, "edit");
    if (denied) return denied;
    const { list } = found;

    const parsed = bodySchema.safeParse(await readJson(req));
    if (!parsed.success) return NextResponse.json({ error: "Paste up to 10,000 characters" }, { status: 400 });
    const lines = parsed.data.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return NextResponse.json({ error: "Paste at least one title" }, { status: 400 });
    if (lines.length > MAX_LINES) return NextResponse.json({ error: `Paste up to ${MAX_LINES} titles at a time` }, { status: 400 });

    const room = MAX_LIST_ITEMS - (await prisma.listItem.count({ where: { listId: list.id } }));
    const matches = await inBatches(lines, 4, async (line) => {
      const query = parseTitleLine(line);
      return { line, match: query ? await matchTitle(query).catch(() => null) : null };
    });

    const added: string[] = [];
    const skipped: Array<{ line: string; reason: string }> = [];
    for (const { line, match } of matches) {
      if (!match) {
        skipped.push({ line, reason: "No match found" });
        continue;
      }
      if (added.length >= room) {
        skipped.push({ line, reason: "The list is full" });
        continue;
      }
      try {
        const titleIds = await resolveTitle({ kind: match.kind, id: match.id });
        await prisma.listItem.create({ data: { listId: list.id, ...titleIds, position: await endPosition(list.id), addedById: viewer.id } });
        added.push(match.year ? `${match.name} (${match.year})` : match.name);
      } catch (err) {
        skipped.push({ line, reason: isUniqueViolation(err) ? "Already on the list" : "Couldn't add it" });
      }
    }

    if (added.length > 0) {
      await prisma.list.update({ where: { id: list.id }, data: { updatedAt: new Date() } });
      if (list.visibility === "PUBLIC" && viewer.username) {
        const first = matches.find((m) => m.match)?.match;
        if (first) await activity.addedToList(viewer.id, list.id, await resolveTitle({ kind: first.kind, id: first.id }));
      }
    }
    return NextResponse.json({ added, skipped });
  } catch (err) {
    return errorResponse(err, "Bulk add to list");
  }
}
