// Reactions to films and episodes, episode pages, and episode discussions.
import { call, check, db, finish, page, person, uid, Client, PASSWORD } from "./lib.mjs";

const run = uid();
const react = (c, target, reaction) => call(c, "/api/reactions", "PUT", { target, reaction });
const FILM = { kind: "movie", id: "13" };
const EP = { kind: "episode", id: "1399", season: 1, episode: 1 };
const epQuery = "/api/reactions?kind=episode&id=1399&season=1&episode=1";

const guest = new Client("guest");
const ria = await person("ria", run);
const sam = await person("sam", run);
const bad = await person("bad", run);

// ── Reacting ──
const before = (await call(guest, "/api/reactions?kind=movie&id=13")).data;
check("react", "anyone can read the counts", before && typeof before.total === "number" && before.mine === null, JSON.stringify(before));
check("react", "guests can't react", (await react(guest, FILM, "loved")).status === 401);
check("react", "an unknown reaction", (await react(ria, FILM, "furious")).status === 400);
check("react", "an unknown kind of thing", (await react(ria, { kind: "book", id: "1" }, "loved")).status === 400);
check("react", "a bad id", (await call(guest, "/api/reactions?kind=movie&id=abc")).status === 400);
const loved = await react(ria, FILM, "loved");
check("react", "react", loved.status === 200 && loved.data.mine === "loved" && loved.data.counts.loved === (before.counts.loved ?? 0) + 1, JSON.stringify(loved.data));
const cried = await react(ria, FILM, "cried");
check("react", "change it", cried.data.mine === "cried" && (cried.data.counts.loved ?? 0) === (before.counts.loved ?? 0) && cried.data.total === before.total + 1);
const samSees = (await call(sam, "/api/reactions?kind=movie&id=13")).data;
check("react", "others see the count, not as theirs", samSees.counts.cried === (before.counts.cried ?? 0) + 1 && samSees.mine === null);
const cleared = await react(ria, FILM, null);
check("react", "take it back", cleared.data.mine === null && cleared.data.total === before.total);
check("react", "one row per person per thing", (await db.reaction.count({ where: { userId: ria.user.id } })) === 0);

// ── Episodes ──
const e1 = await react(ria, EP, "mindblown");
check("episode", "react to an episode", e1.status === 200 && e1.data.mine === "mindblown");
await react(sam, EP, "mindblown");
await react(bad, EP, "meh");
const e1Sum = (await call(guest, epQuery)).data;
check("episode", "episode counts", e1Sum.counts.mindblown >= 2 && e1Sum.counts.meh >= 1);
const e2Sum = (await call(guest, "/api/reactions?kind=episode&id=1399&season=1&episode=2")).data;
check("episode", "episodes are separate", (e2Sum.counts.mindblown ?? 0) < e1Sum.counts.mindblown, JSON.stringify(e2Sum));
const row = await db.reaction.findFirst({ where: { userId: ria.user.id } });
check("episode", "stored against the episode", row?.seasonNumber === 1 && row.episodeNumber === 1 && row.target.startsWith("episode:"));
await db.user.update({ where: { id: bad.user.id }, data: { suspendedAt: new Date() } });
const afterSuspend = (await call(guest, epQuery)).data;
check("episode", "a suspended account's reaction doesn't count", (afterSuspend.counts.meh ?? 0) === e1Sum.counts.meh - 1);
await db.user.update({ where: { id: bad.user.id }, data: { suspendedAt: null } });

// ── The episode page ──
const epPage = await page(guest, "/shows/1399/season/1/episode/1");
check("page", "episode page", epPage.status === 200 && epPage.text.includes("Winter Is Coming") && epPage.text.includes("Season 1, Episode 1"));
check("page", "its reactions", epPage.text.includes("How did it feel?") && epPage.text.includes('aria-label="Mind-blown'));
check("page", "next episode link", epPage.text.includes('href="/shows/1399/season/1/episode/2"'));
check("page", "no previous before the first", !epPage.text.includes("Previous"));
const last = await page(guest, "/shows/1399/season/1/episode/10");
check("page", "the last episode leads to the next season", last.status === 200 && last.text.includes('href="/shows/1399/season/2"') && last.text.includes("Previous"));
check("page", "an episode that doesn't exist", (await page(guest, "/shows/1399/season/1/episode/99")).status === 404);
check("page", "episode 0", (await page(guest, "/shows/1399/season/1/episode/0")).status === 404);
check("page", "a season that doesn't exist", (await page(guest, "/shows/1399/season/99/episode/1")).status === 404);
check("page", "junk", (await page(guest, "/shows/1399/season/1/episode/1x")).status === 404);

// ── Episode discussions ──
const post = await call(ria, "/api/posts", "POST", { body: `Ned! Why! ${run}`, title: { kind: "tv", id: "1399" }, season: 1, episode: 1 });
check("talk", "post about an episode", post.status === 201 && post.data.post.title.href === "/shows/1399/season/1/episode/1");
const epPage2 = await page(guest, "/shows/1399/season/1/episode/1");
check("talk", "the episode page has it", epPage2.text.includes(`Ned! Why! ${run}`));
check("talk", "behind the spoiler shield until the page knows", epPage2.text.includes('class="invisible"'));
check("talk", "its own discussion page", (await page(guest, "/shows/1399/discussion?season=1&episode=1")).text.includes(`Ned! Why! ${run}`));
check("talk", "not another episode's", !(await page(guest, "/shows/1399/discussion?season=1&episode=2")).text.includes(`Ned! Why! ${run}`));
check("talk", "the series discussion has it too", (await page(guest, "/shows/1399/discussion")).text.includes(`Ned! Why! ${run}`));
const season = await page(guest, "/shows/1399/season/1");
check("talk", "the season lists the talk per episode", /aria-label="\d+ posts? about episode 1"/.test(season.text));
check("talk", "and links each episode", season.text.includes('href="/shows/1399/season/1/episode/3"'));

// ── Films ──
const film = await page(ria, "/movies/13");
check("film", "the film page asks how it felt", film.text.includes("How did it feel?") && film.text.includes('aria-label="Loved it'));

// ── Account deletion removes reactions ──
await react(bad, FILM, "scared");
await call(bad, "/api/user/account", "DELETE", { confirmEmail: bad.email, password: PASSWORD });
check("delete", "an account's reactions go with it", (await db.reaction.count({ where: { userId: bad.user.id } })) === 0);

await finish("reactions");
