// Show tracking: "Completed" counts the whole show as watched (every aired
// episode, so it reaches statistics and history), and taking it off undoes
// only what it marked.
import { BASE, call, check, db, finish, page, person, uid } from "./lib.mjs";

const run = uid();
const SHOW = "1399"; // Game of Thrones: 8 seasons, all aired
const status = (c, value) => call(c, `/api/user/show/${SHOW}/status`, "POST", { status: value });

const ada = await person("ada", run);

// One episode ticked by hand first: completing must keep its own date.
const ticked = await call(ada, `/api/user/show/${SHOW}/season/1/episode/1`, "POST", { watched: true });
check("setup", "an episode ticked by hand", ticked.status === 200, `${ticked.status} ${ticked.text?.slice(0, 200)}`);
const show = await db.tVShow.findFirst({ where: { externalId: SHOW, externalSource: "tmdb" } });
const where = { userId: ada.user.id, showId: show.id };
const firstWatch = (await db.watchHistory.findFirst({ where }))?.watchedAt;

// ── Completing ──
const done = await status(ada, "COMPLETED");
check("complete", "marked completed", done.status === 200 && done.data?.status === "COMPLETED", done.text?.slice(0, 200));
const userShow = await db.userShow.findUnique({ where: { userId_showId: { userId: ada.user.id, showId: show.id } } });
// Counted here rather than in SQL: through Turso the server stores dates as
// text, which this script's own SQLite client can't compare with a date.
const aired = (await db.episode.findMany({ where: { showId: show.id, seasonNumber: { gt: 0 } }, select: { airDate: true } })).filter(
  (e) => e.airDate && e.airDate <= new Date()
).length;
const watched = await db.episodeProgress.findMany({ where: { ...where, watched: true }, include: { episode: true } });
check("complete", "every aired episode is watched", aired > 60 && watched.length === aired, `${watched.length} of ${aired}`);
check("complete", "in the history too, which statistics read", (await db.watchHistory.count({ where })) === aired);
check("complete", "no specials", watched.every((p) => p.episode.seasonNumber > 0));
const marked = watched.filter((p) => p.watchedAt?.getTime() === userShow.completedAt?.getTime());
check("complete", "they count as watched when it was completed", marked.length === aired - 1);
check(
  "complete",
  "the episode ticked by hand keeps its date",
  (await db.watchHistory.findFirst({ where: { ...where, episode: { seasonNumber: 1, episodeNumber: 1 } } }))?.watchedAt.getTime() === firstWatch?.getTime()
);
const tracking = await call(ada, "/api/user/tracking");
check("complete", "the page's ticks reload with them", tracking.data?.episodes?.[`tv:${SHOW}`]?.length === aired);
check("complete", "under My List's Watched tab", (await page(ada, "/watchlist?tab=watched")).text.includes("Game of Thrones"));

const again = await status(ada, "COMPLETED");
const after = await db.userShow.findUnique({ where: { userId_showId: { userId: ada.user.id, showId: show.id } } });
check("complete", "completing again changes nothing", again.status === 200 && after.completedAt.getTime() === userShow.completedAt.getTime());

// ── Taking it off ──
const cleared = await status(ada, null);
check("undo", "status cleared", cleared.status === 200 && cleared.data?.status === null);
const left = await db.episodeProgress.findMany({ where: { ...where, watched: true }, include: { episode: true } });
check(
  "undo",
  "only the episode ticked by hand stays",
  left.length === 1 && left[0].episode.seasonNumber === 1 && left[0].episode.episodeNumber === 1,
  `${left.length} left`
);
check("undo", "and its history", (await db.watchHistory.count({ where })) === 1);

// Moving on from completed to another status undoes it the same way.
await status(ada, "COMPLETED");
await status(ada, "WATCHING");
check("undo", "watching again after completing", (await db.episodeProgress.count({ where: { ...where, watched: true } })) === 1);

// ── Continue Watching (shown on Discover, loaded by the browser) ──
// Ada ended up watching again with only S1E1 ticked, so S1E2 is next.
const resume = await call(ada, "/api/user/continue-watching");
check("continue", "the show in progress, at its next episode", resume.status === 200 && resume.data?.items?.some((i) => i.externalId === SHOW && i.season === 1 && i.episode === 2), JSON.stringify(resume.data?.items?.[0]));

// ── Browsing: Movies and TV Shows scroll on, each next page from /api/browse ──
const browse = async (query) => {
  const res = await fetch(`${BASE}/api/browse?${query}`);
  return { status: res.status, data: await res.json().catch(() => null) };
};
const films2 = await browse("kind=movie&page=2");
check("browse", "the next page of films", films2.status === 200 && films2.data?.items?.length > 0 && films2.data.totalPages > 1, String(films2.status));
const drama2 = await browse("kind=tv&page=2&genre=18");
check("browse", "and of one genre's series", drama2.status === 200 && drama2.data?.items?.length > 0, String(drama2.status));
check("browse", "nonsense is refused", (await browse("kind=book&page=2")).status === 400 && (await browse("kind=movie&page=0")).status === 400);
check("browse", "no page numbers on Movies", !(await page(ada, "/movies")).text.includes("Page 1 of"));

await finish("tracking");
