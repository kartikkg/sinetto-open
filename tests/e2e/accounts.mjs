// Deleting an account: its clubs carry on under someone else. And the data
// export includes the community parts.
import { call, check, db, finish, person, uid, PASSWORD } from "./lib.mjs";

const run = uid();
const year = new Date().getUTCFullYear();
const del = (c) => call(c, "/api/user/account", "DELETE", { confirmEmail: c.email, password: PASSWORD });
const owner = await person("owner", run);
const early = await person("early", run);
const mod = await person("mod", run);
const solo = await person("solo", run);
const exporter = await person("exp", run);

// ── Handing a club on ──
const club = (await call(owner, "/api/clubs", "POST", { name: `Handover ${run}` })).data.slug;
await call(early, `/api/clubs/${club}/membership`, "POST");
await call(mod, `/api/clubs/${club}/membership`, "POST");
await call(owner, `/api/clubs/${club}/members/${mod.user.id}`, "PATCH", { role: "MOD" });
check("handover", "the owner deletes their account", (await del(owner)).status === 200);
const roles = Object.fromEntries((await db.clubMember.findMany({ where: { club: { slug: club } } })).map((m) => [m.userId, m.role]));
check("handover", "the club passes to its moderator, not the earliest member", roles[mod.user.id] === "OWNER" && roles[early.user.id] === "MEMBER", JSON.stringify(roles));
check("handover", "the club lives on", !!(await db.club.findUnique({ where: { slug: club } })));
const lonely = (await call(solo, "/api/clubs", "POST", { name: `Lonely ${run}` })).data.slug;
await del(solo);
check("handover", "a club with nobody else in it closes", !(await db.club.findUnique({ where: { slug: lonely } })));

// ── Export ──
await call(exporter, "/api/posts", "POST", { body: `export me ${run}`, title: { kind: "movie", id: "13" } });
await call(exporter, "/api/reactions", "PUT", { target: { kind: "episode", id: "1399", season: 1, episode: 2 }, reaction: "cried" });
await call(exporter, `/api/clubs/${club}/membership`, "POST");
await call(exporter, `/api/challenges/films-${year}`, "POST");
const exp = await call(exporter, "/api/user/export");
const data = exp.data;
check("export", "downloads", exp.status === 200 && !!data);
check("export", "posts", data?.posts?.some((p) => p.text === `export me ${run}` && p.about?.tmdbId === "13"), JSON.stringify(data?.posts?.[0]));
check("export", "reactions", data?.reactions?.some((r) => r.reaction === "cried" && r.episode === 2));
check("export", "clubs", data?.clubs?.some((c) => c.club === club && c.role === "MEMBER"));
check("export", "challenges", data?.challenges?.some((c) => c.challenge === `films-${year}`));
check("export", "badges", Array.isArray(data?.badges));
check("export", "no password or email of anyone else", !JSON.stringify(data).includes("passwordHash") && !JSON.stringify(data).includes(`owner-${run}`));

await finish("accounts");
