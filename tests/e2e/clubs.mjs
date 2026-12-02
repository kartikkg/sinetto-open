// Clubs (joining, posting, the week's pick, roles, bans, moderation, handing
// on, deleting), challenges and badges.
import { call, check, db, finish, page, person, today, uid, Client } from "./lib.mjs";

const run = uid();
const year = new Date().getUTCFullYear();
const guest = new Client("guest");
const ann = await person("ann", run);
const bo = await person("bo", run);
const cy = await person("cy", run);
const dee = await person("dee", run);
const eve = await person("eve", run);
const nameless = await person("nameless", run, { username: false });
const roleOf = async (slug, c) => (await db.clubMember.findFirst({ where: { club: { slug }, userId: c.user.id } }))?.role ?? null;
// Films for the challenge and badge checks (TMDB ids).
const FILMS = ["13", "680", "949", "550", "155", "27205", "238", "278", "424", "603", "122", "120"];

// ── Starting a club ──
check("create", "guests can't start one", (await call(guest, "/api/clubs", "POST", { name: "Nope club" })).status === 401);
check("create", "a username is needed", (await call(nameless, "/api/clubs", "POST", { name: "Nope club" })).data?.code === "NO_USERNAME");
check("create", "too short a name", (await call(ann, "/api/clubs", "POST", { name: "ab" })).status === 400);
check("create", "too long a description", (await call(ann, "/api/clubs", "POST", { name: "Fine name", description: "x".repeat(501) })).status === 400);
const name = `Midnight Horror ${run}`;
const made = await call(ann, "/api/clubs", "POST", { name, topic: "Horror", description: "Slashers, folk horror and the odd giallo." });
const slug = made.data?.slug;
check("create", "started", made.status === 201 && slug === `midnight-horror-${run}`, JSON.stringify(made.data));
check("create", "the starter owns it", (await roleOf(slug, ann)) === "OWNER");
const twin = await call(ann, "/api/clubs", "POST", { name });
check("create", "the same name gets its own address", twin.status === 201 && twin.data.slug === `${slug}-2`);
await call(ann, `/api/clubs/${twin.data.slug}`, "DELETE");
const clubPage = await page(ann, `/clubs/${slug}`);
check("create", "its page", clubPage.status === 200 && clubPage.text.includes(name) && clubPage.text.includes("You run this club"));
check("create", "listed and searchable", (await page(guest, `/clubs?q=${run}`)).text.includes(name));
check("create", "an unknown club", (await page(guest, "/clubs/no-such-club-here")).status === 404);
check("create", "a junk address", (await page(guest, "/clubs/%3Cscript%3E")).status === 404);

// ── Joining and posting ──
check("join", "join", (await call(bo, `/api/clubs/${slug}/membership`, "POST")).data?.role === "MEMBER");
check("join", "the owner hears about it", !!(await db.notification.findFirst({ where: { userId: ann.user.id, type: "CLUB", actorId: bo.user.id } })));
const clubId = (await db.club.findUnique({ where: { slug } })).id;
check("join", "outsiders can't post in it", (await call(cy, "/api/posts", "POST", { body: "hi", clubId })).status === 403);
const boPost = await call(bo, "/api/posts", "POST", { body: `Hereditary is the scariest film of the century ${run}`, clubId });
check("join", "members can", boPost.status === 201 && boPost.data.post.club?.slug === slug);
check("join", "the club's posts", (await page(guest, `/clubs/${slug}`)).text.includes(`scariest film of the century ${run}`));
check("join", "members see club posts on their timeline", (await page(ann, "/feed?tab=following")).text.includes(`scariest film of the century ${run}`));
const reply = await call(ann, "/api/posts", "POST", { body: "Agreed", parentId: boPost.data.post.id });
check("join", "replies stay in the club", (await db.post.findUnique({ where: { id: reply.data.post.id } })).clubId === clubId);

// ── The week's pick ──
check("pick", "members can't pick", (await call(bo, `/api/clubs/${slug}/pick`, "PUT", { title: { kind: "movie", id: "694" } })).status === 403);
const pick = await call(ann, `/api/clubs/${slug}/pick`, "PUT", { title: { kind: "movie", id: "694" }, note: "Friday night, lights off." });
check("pick", "the owner picks", pick.status === 200 && /^\d{4}-\d{2}-\d{2}$/.test(pick.data.weekOf));
check("pick", "it's a Monday", new Date(`${pick.data.weekOf}T00:00:00Z`).getUTCDay() === 1);
check("pick", "members hear about it", !!(await db.notification.findFirst({ where: { userId: bo.user.id, type: "CLUB", linkUrl: `/clubs/${slug}#pick-${pick.data.weekOf}` } })));
const withPick = (await page(guest, `/clubs/${slug}`)).text;
check("pick", "on the club's page", withPick.includes("The Shining") && withPick.includes("Friday night, lights off."));
await call(ann, `/api/clubs/${slug}/pick`, "PUT", { title: { kind: "movie", id: "539" } });
check("pick", "changing it doesn't tell everyone twice", (await db.notification.count({ where: { userId: bo.user.id, type: "CLUB", linkUrl: `/clubs/${slug}#pick-${pick.data.weekOf}` } })) === 1);
check("pick", "one pick a week", (await db.clubPick.count({ where: { clubId } })) === 1);

// ── Running it ──
check("roles", "members can't make moderators", (await call(bo, `/api/clubs/${slug}/members/${cy.user.id}`, "PATCH", { role: "MOD" })).status === 403);
check("roles", "make a moderator", (await call(ann, `/api/clubs/${slug}/members/${bo.user.id}`, "PATCH", { role: "MOD" })).status === 200 && (await roleOf(slug, bo)) === "MOD");
check("roles", "who hears about it", !!(await db.notification.findFirst({ where: { userId: bo.user.id, type: "CLUB", title: { contains: "moderator" } } })));
check("roles", "moderators pick too", (await call(bo, `/api/clubs/${slug}/pick`, "PUT", { title: { kind: "movie", id: "694" } })).status === 200);
check("roles", "moderators can't ban the owner", (await call(bo, `/api/clubs/${slug}/members/${ann.user.id}`, "PATCH", { role: "BANNED" })).status === 403);
check("roles", "no changing your own role", (await call(ann, `/api/clubs/${slug}/members/${ann.user.id}`, "PATCH", { role: "MEMBER" })).status === 400);
check("roles", "an unknown role", (await call(ann, `/api/clubs/${slug}/members/${bo.user.id}`, "PATCH", { role: "KING" })).status === 400);
await call(cy, `/api/clubs/${slug}/membership`, "POST");
await call(dee, `/api/clubs/${slug}/membership`, "POST");
check("roles", "a moderator bans a member", (await call(bo, `/api/clubs/${slug}/members/${cy.user.id}`, "PATCH", { role: "BANNED" })).status === 200 && (await roleOf(slug, cy)) === "BANNED");
check("roles", "the banned can't post", (await call(cy, "/api/posts", "POST", { body: "let me in", clubId })).status === 403);
check("roles", "or rejoin", (await call(cy, `/api/clubs/${slug}/membership`, "POST")).status === 403);
check("roles", "leaving doesn't lift a ban", (await call(cy, `/api/clubs/${slug}/membership`, "DELETE")).status === 200 && (await roleOf(slug, cy)) === "BANNED");
check("roles", "the banned aren't counted", (await page(guest, `/clubs/${slug}`)).text.includes("3 members"));
const membersForGuest = (await page(guest, `/clubs/${slug}?tab=members`)).text;
check("roles", "or listed for everyone", !membersForGuest.includes(`@cy_${run}`) && membersForGuest.includes(`@dee_${run}`));
check("roles", "those running it see the ban", (await page(ann, `/clubs/${slug}?tab=members`)).text.includes("Banned"));
check("roles", "the banned timeline skips the club", !(await page(cy, "/feed?tab=following")).text.includes(`scariest film of the century ${run}`));

// ── Moderating posts ──
const deePost = await call(dee, "/api/posts", "POST", { body: `off-topic spam ${run}`, clubId });
check("mod", "a moderator sees they can take it down", (await call(bo, `/api/posts/${deePost.data.post.id}`)).data?.post?.removable === true);
check("mod", "a member doesn't", (await call(eve, `/api/posts/${deePost.data.post.id}`)).data?.post?.removable === false);
check("mod", "a stranger can't delete it", (await call(eve, `/api/posts/${deePost.data.post.id}`, "DELETE")).status === 403);
check("mod", "a moderator takes it down", (await call(bo, `/api/posts/${deePost.data.post.id}`, "DELETE")).data?.result === "removed");
check("mod", "gone from the club", !(await page(guest, `/clubs/${slug}`)).text.includes(`off-topic spam ${run}`));
const outside = await call(dee, "/api/posts", "POST", { body: `not in the club ${run}` });
check("mod", "club moderators can't touch posts elsewhere", (await call(bo, `/api/posts/${outside.data.post.id}`, "DELETE")).status === 403);

// ── Handing it on, leaving, lifting bans ──
check("owner", "the owner can't just leave", (await call(ann, `/api/clubs/${slug}/membership`, "DELETE")).status === 400);
check("owner", "hand it on", (await call(ann, `/api/clubs/${slug}/members/${dee.user.id}`, "PATCH", { role: "OWNER" })).status === 200);
check("owner", "the new owner", (await roleOf(slug, dee)) === "OWNER" && (await roleOf(slug, ann)) === "MOD");
check("owner", "the old owner can't edit it now", (await call(ann, `/api/clubs/${slug}`, "PATCH", { name: "Taken over" })).status === 403);
const edited = await call(dee, `/api/clubs/${slug}`, "PATCH", { name: `${name} (renamed)`, topic: "Horror", description: "New words" });
check("owner", "the new owner edits it; the address stays", edited.status === 200 && edited.data.slug === slug);
check("owner", "lift a ban", (await call(dee, `/api/clubs/${slug}/members/${cy.user.id}`, "DELETE")).status === 200 && (await roleOf(slug, cy)) === null);
check("owner", "then they can join again", (await call(cy, `/api/clubs/${slug}/membership`, "POST")).data?.role === "MEMBER");
check("owner", "a moderator leaves", (await call(bo, `/api/clubs/${slug}/membership`, "DELETE")).status === 200 && (await roleOf(slug, bo)) === null);

// ── Reporting and deleting ──
check("delete", "report a club", (await call(eve, "/api/reports", "POST", { targetType: "CLUB", targetId: clubId, reason: "SPAM" })).status === 201);
check("delete", "only the owner deletes it", (await call(ann, `/api/clubs/${slug}`, "DELETE")).status === 403);
check("delete", "the owner deletes it", (await call(dee, `/api/clubs/${slug}`, "DELETE")).status === 200);
check("delete", "its page is gone", (await page(guest, `/clubs/${slug}`)).status === 404);
check("delete", "and its posts", (await db.post.count({ where: { clubId } })) === 0 && !(await db.post.findUnique({ where: { id: boPost.data.post.id } })));

// ── Challenges ──
const chPage = (await page(guest, "/challenges")).text;
// Guests only see challenges that are on or coming up, so October's is gone once it's over.
const octoberShown = chPage.includes("13 horror films this October");
check("challenge", "the challenges page", chPage.includes(`52 films in ${year}`) && octoberShown === !(today() > `${year}-10-31`));
check("challenge", "this year's are there", (await db.challenge.count({ where: { slug: { endsWith: `-${year}` } } })) >= 6);
check("challenge", "guests can't join", (await call(guest, `/api/challenges/films-${year}`, "POST")).status === 401);
check("challenge", "an unknown challenge", (await call(eve, "/api/challenges/nope-nope", "POST")).status === 404);
check("challenge", "a junk slug", (await call(eve, "/api/challenges/..%2F..", "POST")).status === 404);

// Eve watches three films, then joins: they count.
for (const id of FILMS.slice(0, 3)) await call(eve, `/api/user/movie/${id}/status`, "POST", { status: "COMPLETED" });
check("challenge", "join", (await call(eve, `/api/challenges/films-${year}`, "POST")).status === 200);
const evePage = (await page(eve, "/challenges")).text;
check("challenge", "what was watched before joining counts", evePage.includes("3 of 52"), evePage.match(/\d+ of 52/)?.[0]);
// October's challenge is either coming up, running, or (late in the year) over.
const october = await call(eve, `/api/challenges/horror-october-${year}`, "POST");
check("challenge", "a challenge that isn't over can be joined", today() > `${year}-10-31` ? october.status === 400 : october.status === 200);
await call(eve, `/api/user/movie/${FILMS[3]}/status`, "POST", { status: "COMPLETED" });
const afterWatch = (await page(eve, "/challenges")).text;
check("challenge", "a film watched after joining counts too", afterWatch.includes("4 of 52"), afterWatch.match(/\d+ of 52/)?.[0]);

// Finishing one: a small challenge made just for this test.
const small = await db.challenge.create({ data: { slug: `test-${run}`, title: `Test sprint ${run}`, description: "Two films", kind: "FILMS", target: 2, startsOn: `${year}-01-01`, endsOn: `${year}-12-31` } });
check("finish", "join a challenge you've already done", (await call(eve, `/api/challenges/${small.slug}`, "POST")).status === 200);
const entry = await db.challengeEntry.findUnique({ where: { challengeId_userId: { challengeId: small.id, userId: eve.user.id } } });
check("finish", "it's finished", !!entry?.completedAt);
check("finish", "with a badge", !!(await db.badge.findUnique({ where: { userId_key: { userId: eve.user.id, key: `challenge:${small.slug}` } } })));
check("finish", "and a notification", !!(await db.notification.findFirst({ where: { userId: eve.user.id, type: "BADGE", title: { contains: `Test sprint ${run}` } } })));
check("finish", "a finished challenge can't be left", (await call(eve, `/api/challenges/${small.slug}`, "DELETE")).status === 200 && !!(await db.challengeEntry.findUnique({ where: { challengeId_userId: { challengeId: small.id, userId: eve.user.id } } })));
await call(eve, `/api/challenges/episodes-${year}`, "POST");
check("finish", "an unfinished one can", (await call(eve, `/api/challenges/episodes-${year}`, "DELETE")).status === 200 && !(await db.challengeEntry.findFirst({ where: { userId: eve.user.id, challenge: { slug: `episodes-${year}` } } })));

// ── Milestone badges ──
for (const id of FILMS.slice(4, 12)) await call(eve, `/api/user/movie/${id}/status`, "POST", { status: "COMPLETED" });
await call(eve, "/api/posts", "POST", { body: `first! ${run}` });
const profile = (await page(eve, `/u/eve_${run}`)).text;
check("badges", "10 films earns a badge", !!(await db.badge.findUnique({ where: { userId_key: { userId: eve.user.id, key: "films-10" } } })));
check("badges", "a first post earns one", !!(await db.badge.findUnique({ where: { userId_key: { userId: eve.user.id, key: "first-post" } } })));
check("badges", "on the profile", profile.includes('aria-label="Badges"') && profile.includes("10 films") && profile.includes(`Test sprint ${run}`));
check("badges", "others see them", (await page(guest, `/u/eve_${run}`)).text.includes("10 films"));
await call(eve, "/api/user/profile", "PATCH", { activityPublic: false });
check("badges", "not when activity is private", !(await page(guest, `/u/eve_${run}`)).text.includes('aria-label="Badges"'));
check("badges", "badges aren't awarded twice", (await db.badge.count({ where: { userId: eve.user.id, key: "films-10" } })) === 1);

// ── The feed and navigation ──
const feed = (await page(eve, "/feed")).text;
check("feed", "your challenges beside the timeline", feed.includes("Your challenges") && feed.includes(`52 films in ${year}`));
check("feed", "clubs beside the timeline", /Find a club|Your clubs|Start a club/.test(feed));
check("feed", "Clubs in the navigation", feed.includes('href="/clubs"'));

await db.challenge.delete({ where: { id: small.id } });
await finish("clubs");
