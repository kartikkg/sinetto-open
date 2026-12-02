import { ImageResponse } from "next/og";
import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/api/rate-limit";
import { interOptions, posterData } from "@/lib/og-assets";
import { DEFAULT_SHARE_THEME, shareTheme } from "@/lib/share-themes";
import { requireUser } from "@/lib/social/viewer";
import { yearIn } from "@/lib/time-zone";
import { getViewerTimeZone } from "@/lib/viewer-time-zone";
import { getWrapped } from "@/lib/wrapped";

/**
 * The Wrapped share card: a 1080×1350 PNG of someone's year, to post as an
 * image, in any of the share themes. Only ever the signed-in person's own year.
 */

const WIDTH = 1080;
const HEIGHT = 1350;

function hoursLabel(minutes: number): { value: string; unit: string } {
  if (minutes < 60) return { value: String(minutes), unit: minutes === 1 ? "minute" : "minutes" };
  const h = Math.round(minutes / 60);
  return { value: h.toLocaleString("en-US"), unit: h === 1 ? "hour" : "hours" };
}

export async function GET(req: NextRequest) {
  const { viewer, error } = await requireUser();
  if (error) return error;

  const params = req.nextUrl.searchParams;
  const theme = params.get("theme") ? shareTheme(params.get("theme")) : DEFAULT_SHARE_THEME;
  if (!theme) return NextResponse.json({ error: "No such theme" }, { status: 400 });

  const timeZone = await getViewerTimeZone();
  const current = yearIn(Date.now(), timeZone);
  const raw = params.get("year");
  if (raw !== null && (!/^\d{4}$/.test(raw) || Number(raw) < 1990 || Number(raw) > current)) {
    return NextResponse.json({ error: "No such year" }, { status: 400 });
  }
  if (!rateLimit(`share-card:${viewer.id}`, 30, 10 * 60_000).ok) {
    return NextResponse.json({ error: "That's a lot of cards. Try again in a few minutes." }, { status: 429 });
  }

  const year = raw ? Number(raw) : current;
  const data = await getWrapped(viewer.id, year, timeZone);
  if (!data) return NextResponse.json({ error: `Nothing logged in ${year}` }, { status: 404 });

  const titles = [...data.topShows.slice(0, 3), ...data.films.slice(0, 4)].slice(0, 4);
  const [fontOptions, posters] = await Promise.all([interOptions(), Promise.all(titles.map((t) => posterData(t.posterPath)))]);
  const time = hoursLabel(data.minutes);
  const stats = [
    { label: "Episodes", value: data.episodes.toLocaleString("en-US") },
    { label: "Films", value: data.movies.toLocaleString("en-US") },
    { label: "Top genre", value: data.topGenres[0]?.name ?? "—" },
  ];
  const site = (process.env.AUTH_URL ? new URL(process.env.AUTH_URL).host : req.nextUrl.host).replace(/^www\./, "");

  return new ImageResponse(
    (
      <div
        style={{
          width: WIDTH,
          height: HEIGHT,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          backgroundImage: theme.background,
          color: theme.text,
          fontFamily: "Inter",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, fontWeight: 700, letterSpacing: 5, color: theme.muted }}>
            <span>SINETTO WRAPPED</span>
            <span>{data.partial ? `${year} SO FAR` : year}</span>
          </div>
          <div style={{ display: "flex", marginTop: 56, fontSize: 30, fontWeight: 700, color: theme.muted }}>{year === current ? "This year I was" : `In ${year} I was`}</div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 92, fontWeight: 900, lineHeight: 1.02, letterSpacing: -2 }}>{data.personality.title}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <span style={{ fontSize: 176, fontWeight: 900, lineHeight: 0.9, letterSpacing: -6, color: theme.accent }}>{time.value}</span>
            <span style={{ marginLeft: 20, marginBottom: 14, fontSize: 48, fontWeight: 900 }}>{time.unit}</span>
          </div>
          <span style={{ marginTop: 12, fontSize: 30, fontWeight: 700, color: theme.muted }}>of films and series</span>
          <div style={{ display: "flex", marginTop: 44 }}>
            {stats.map((s) => (
              <div key={s.label} style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 16 }}>
                <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: 2, color: theme.muted }}>{s.label.toUpperCase()}</span>
                <span style={{ marginTop: 6, fontSize: 44, fontWeight: 900, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {titles.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: 2, color: theme.muted }}>ON REPEAT</span>
              <div style={{ display: "flex", marginTop: 16 }}>
                {titles.map((t, i) => (
                  <div key={i} style={{ display: "flex", flexDirection: "column", width: 206, marginRight: i < 3 ? 32 : 0 }}>
                    <div style={{ display: "flex", width: 206, height: 309, borderRadius: 14, overflow: "hidden", backgroundColor: theme.surface }}>
                      {posters[i] && (
                        // eslint-disable-next-line @next/next/no-img-element -- rendered to PNG, not a page
                        <img src={posters[i]!} width={206} height={309} alt="" style={{ objectFit: "cover" }} />
                      )}
                    </div>
                    <span style={{ marginTop: 10, fontSize: 22, fontWeight: 700, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{t.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 40, fontSize: 26, fontWeight: 700, color: theme.muted }}>
            <span style={{ fontSize: 40, fontWeight: 900, letterSpacing: -1, color: theme.text }}>SINETTO</span>
            <span>{site}</span>
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
      ...fontOptions,
      headers: { "Cache-Control": "private, no-store" },
    }
  );
}
