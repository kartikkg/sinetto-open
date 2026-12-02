import { APP_NAME } from "@/lib/brand";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { addDaysToKey, todayKey } from "@/lib/time-zone";
import { getUpcomingFor } from "@/lib/upcoming";

/**
 * The private calendar feed: an iCalendar file of upcoming episodes of
 * the series someone watches and the films on their watchlist, at a secret
 * URL a calendar app subscribes to. Events are all-day, on the air or release
 * date, which are calendar dates, so no time zone is involved.
 */

export function newCalendarToken(): string {
  return randomBytes(24).toString("base64url");
}

/** RFC 5545 text: escape the separators and turn newlines into \n. */
function text(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines over 75 octets are folded with CRLF + a space. */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + (parts.length === 0 ? 75 : 74), bytes.length);
    // Don't split a multi-byte character: back off to a character boundary.
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
  }
  return parts.join("\r\n ");
}

const compactDate = (key: string) => key.replace(/-/g, "");
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

interface CalendarEvent {
  uid: string;
  date: string;
  summary: string;
  description?: string;
  url: string;
}

export function renderCalendar(events: CalendarEvent[], name = APP_NAME): string {
  const now = stamp();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${APP_NAME}//Calendar feed//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(name)}`,
    `X-WR-CALDESC:${text(`New episodes and releases you follow on ${APP_NAME}`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${compactDate(e.date)}`,
      `DTEND;VALUE=DATE:${compactDate(addDaysToKey(e.date, 1))}`,
      `SUMMARY:${text(e.summary)}`,
      ...(e.description ? [`DESCRIPTION:${text(e.description)}`] : []),
      `URL:${e.url}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** The feed for a token, or null when there's no such token. */
export async function calendarForToken(token: string, origin: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { calendarToken: token },
    select: { id: true },
  });
  if (!user) return null;

  // Calendar apps don't say where they are; a day early catches everywhere's today.
  const since = addDaysToKey(todayKey("UTC"), -1);
  const [episodes, films] = await Promise.all([
    getUpcomingFor(user.id, since, 60),
    prisma.watchlistItem.findMany({
      where: { userId: user.id, movie: { releaseDate: { gte: new Date(`${since}T00:00:00Z`) } } },
      select: { movie: { select: { externalId: true, title: true, releaseDate: true } } },
      take: 100,
    }),
  ]);

  const events: CalendarEvent[] = [
    ...episodes.map((e) => ({
      uid: `tv-${e.showExternalId}-s${e.seasonNumber}e${e.episodeNumber}@sinetto`,
      date: e.airDate,
      summary: `${e.showName} S${e.seasonNumber}E${e.episodeNumber}${e.episodeName ? ` · ${e.episodeName}` : ""}`,
      description: e.isSeasonPremiere ? "Season premiere" : undefined,
      url: `${origin}/shows/${e.showExternalId}`,
    })),
    ...films.flatMap((f) =>
      f.movie?.releaseDate
        ? [
            {
              uid: `movie-${f.movie.externalId}@sinetto`,
              // Stored as a calendar date at UTC midnight.
              date: f.movie.releaseDate.toISOString().slice(0, 10),
              summary: `${f.movie.title} comes out`,
              description: `On your ${APP_NAME} watchlist`,
              url: `${origin}/movies/${f.movie.externalId}`,
            },
          ]
        : []
    ),
  ];
  return renderCalendar(events.sort((a, b) => a.date.localeCompare(b.date)));
}
