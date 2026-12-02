import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { errorResponse } from "@/lib/api/http";
import { newCalendarToken } from "@/lib/calendar-feed";
import { requireUser } from "@/lib/social/viewer";

/**
 * Creates the calendar feed link, or replaces it with a new one. A new
 * link stops the old one working, for when it's been shared by mistake.
 */
export async function POST() {
  const { viewer, error } = await requireUser();
  if (error) return error;
  try {
    const token = newCalendarToken();
    await prisma.user.update({ where: { id: viewer.id }, data: { calendarToken: token } });
    return NextResponse.json({ path: `/api/calendar/${token}.ics` });
  } catch (err) {
    return errorResponse(err, "Calendar link");
  }
}

/** Turns the calendar feed off. */
export async function DELETE() {
  const { viewer, error } = await requireUser();
  if (error) return error;
  await prisma.user.update({ where: { id: viewer.id }, data: { calendarToken: null } });
  return NextResponse.json({ path: null });
}
