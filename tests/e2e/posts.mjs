// Posts: writing, replying, quoting, liking, reposting, mentions and tags,
// spoilers, blocks, deleting, reports and rate limits.
import { call, check, db, finish, moderator, page, person, uid, Client } from "./lib.mjs";

const run = uid();
const guest = new Client("guest");
const leo = await person("leo", run);
const noah = await person("noah", run);
const diego = await person("diego", run);
const nameless = await person("nameless", run, { username: false });
const mod = await moderator();

// ── Who can post ──
check("post", "guests can't post", (await call(guest, "/api/posts", "POST", { body: "hi" })).status === 401);
check("post", "a username is needed", (await call(nameless, "/api/posts", "POST", { body: "hi" })).data?.code === "NO_USERNAME");
check("post", "empty posts are refused", (await call(leo, "/api/posts", "POST", { body: "   " })).status === 400);
check("post", "too long is refused", (await call(leo, "/api/posts", "POST", { body: "x".repeat(1001) })).status === 400);
check("post", "an episode needs its series and season", (await call(leo, "/api/posts", "POST", { body: "ep", title: { kind: "movie", id: "949" }, episode: 3 })).status === 400);
check("post", "can't post in a club you're not in", (await call(leo, "/api/posts", "POST", { body: "hi", clubId: "nope" })).status === 403);

// ── A post with a film, a tag and a mention ──
const tag = `heat${run}`;
const created = await call(leo, "/api/posts", "POST", { body: `Rewatched Heat with @${noah.user.username}, still the best diner scene ever #${tag}`, title: { kind: "movie", id: "949" } });
const post = created.data?.post;
check("post", "posts with a film attached", created.status === 201 && post?.title?.name === "Heat" && post?.title?.href === "/movies/949", JSON.stringify(created.data).slice(0, 200));
check("post", "#tag recorded", !!(await db.postTag.findUnique({ where: { postId_tag: { postId: post.id, tag } } })));
check("post", "@mention recorded", !!(await db.postMention.findUnique({ where: { postId_userId: { postId: post.id, userId: noah.user.id } } })));
check("post", "the mentioned person is told", !!(await db.notification.findFirst({ where: { userId: noah.user.id, type: "MENTION", linkUrl: `/posts/${post.id}` } })));
const suggest = await call(leo, `/api/users/suggest?q=${noah.user.username}`);
check("post", "mention suggestions", suggest.data?.users?.some((u) => u.username === noah.user.username), JSON.stringify(suggest.data).slice(0, 200));

// ── Reply, like, repost, quote ──
const reply = await call(noah, "/api/posts", "POST", { body: "The coffee shop scene! Agreed.", parentId: post.id });
check("thread", "reply posted", reply.status === 201 && reply.data?.post?.replyTo?.id === post.id);
const replyRow = await db.post.findUnique({ where: { id: reply.data.post.id } });
check("thread", "reply belongs to the thread", replyRow.rootId === post.id && replyRow.parentId === post.id && replyRow.isReply);
check("thread", "the author is told about the reply", !!(await db.notification.findFirst({ where: { userId: leo.user.id, type: "COMMENT", linkUrl: `/posts/${reply.data.post.id}` } })));
const deep = await call(diego, "/api/posts", "POST", { body: "Replying to the reply", parentId: reply.data.post.id });
check("thread", "replies to replies keep the thread's root", (await db.post.findUnique({ where: { id: deep.data.post.id } })).rootId === post.id);

check("like", "like", (await call(noah, `/api/posts/${post.id}/like`, "POST")).data?.likes === 1);
check("like", "liking twice counts once", (await call(noah, `/api/posts/${post.id}/like`, "POST")).data?.likes === 1);
check("like", "the author is told once", (await db.notification.count({ where: { userId: leo.user.id, type: "LIKE", actorId: noah.user.id, linkUrl: `/posts/${post.id}` } })) === 1);
check("like", "who liked it", (await call(guest, `/api/posts/${post.id}/like`)).data?.users?.some((u) => u.username === noah.user.username));
check("like", "unlike", (await call(noah, `/api/posts/${post.id}/like`, "DELETE")).data?.likes === 0);
await call(noah, `/api/posts/${post.id}/like`, "POST");

check("repost", "repost", (await call(noah, `/api/posts/${post.id}/repost`, "POST")).data?.reposts === 1);
check("repost", "can't repost your own", (await call(leo, `/api/posts/${post.id}/repost`, "POST")).status === 400);
const quote = await call(diego, "/api/posts", "POST", { body: "Hot take: Collateral is better than this", quoteOfId: post.id });
check("repost", "quote", quote.status === 201 && quote.data?.post?.quote?.id === post.id && quote.data?.post?.quote?.body.includes("diner scene"));
check("repost", "the quoted author is told", !!(await db.notification.findFirst({ where: { userId: leo.user.id, type: "MENTION", actorId: diego.user.id, title: { contains: "quoted" } } })));

// ── Where posts show up ──
const threadHtml = (await page(guest, `/posts/${post.id}`)).text;
check("pages", "thread page shows the post and replies", threadHtml.includes("diner scene") && threadHtml.includes("The coffee shop scene!"));
check("pages", "guests are asked to sign in to reply", threadHtml.includes("Sign in to reply"));
check("pages", "tag page", (await page(guest, `/tags/${tag}`)).text.includes("diner scene"));
check("pages", "tag links in the post", threadHtml.includes(`href="/tags/${tag}"`));
check("pages", "mention links in the post", threadHtml.includes(`href="/u/${noah.user.username}"`));
check("pages", "profile posts tab", (await page(guest, `/u/${leo.user.username}`)).text.includes("diner scene"));
check("pages", "film discussion page", (await page(guest, "/movies/949/discussion")).text.includes("diner scene"));
check("pages", "film page discussion section", (await page(guest, "/movies/949")).text.includes('id="discussion"'));
const everyone = (await page(leo, "/feed?tab=everyone")).text;
check("pages", "feed: everyone's timeline", everyone.includes("diner scene") && everyone.includes("Hot take: Collateral"));
await call(leo, `/api/users/${noah.user.username}/follow`, "POST");
const following = (await page(leo, "/feed?tab=following")).text;
check("pages", "feed: following shows your own posts", following.includes("diner scene"));
check("pages", "feed: composer", following.includes("What are you watching?"));
check("pages", "guests can read the feed", (await page(guest, "/feed?tab=everyone")).text.includes("diner scene"));
// There's no home page: "/" opens Discover, signed in or out.
for (const who of [guest, leo]) {
  const root = await who.req("/", { headers: { Accept: "text/html" } });
  check("pages", `the app opens on Discover (${who === guest ? "signed out" : "signed in"})`, [307, 308].includes(root.status) && (root.headers.get("location") ?? "").endsWith("/discover"), `${root.status} ${root.headers?.get("location")}`);
}

// ── Spoilers and escaping ──
const spoil = await call(leo, "/api/posts", "POST", { body: `The twist is that Tyler is the narrator ${run}`, spoiler: true, title: { kind: "movie", id: "550" } });
const spoilHtml = (await page(guest, `/posts/${spoil.data.post.id}`)).text;
check("safety", "spoilers aren't in the page until revealed", spoilHtml.includes("Show the post") && !spoilHtml.includes(`Tyler is the narrator ${run}`));
const xss = await call(leo, "/api/posts", "POST", { body: `<img src=x onerror=alert(1)> <script>alert(1)</script> ${run}` });
const xssHtml = (await guest.req(`/posts/${xss.data.post.id}`, { headers: { Accept: "text/html" } })).text;
check("safety", "markup is shown as text, never run", xssHtml.includes("&lt;img src=x onerror=alert(1)&gt;") && !xssHtml.includes("<img src=x onerror"));

// ── Blocks ──
await call(diego, `/api/users/${leo.user.username}/block`, "POST");
check("block", "blocked people's posts disappear", (await call(diego, `/api/posts/${post.id}`)).status === 404);
check("block", "and from the timeline", !(await page(diego, "/feed?tab=everyone")).text.includes("diner scene"));
check("block", "can't reply across a block", (await call(diego, "/api/posts", "POST", { body: "x", parentId: post.id })).status === 404);
const mentionBlocked = await call(leo, "/api/posts", "POST", { body: `hey @${diego.user.username} ${run}` });
check("block", "mentioning someone who blocked you tells them nothing", !(await db.notification.findFirst({ where: { userId: diego.user.id, linkUrl: `/posts/${mentionBlocked.data.post.id}` } })));
await call(diego, `/api/users/${leo.user.username}/block`, "DELETE");

// ── Deleting ──
check("delete", "can't delete someone else's post", (await call(noah, `/api/posts/${post.id}`, "DELETE")).status === 403);
check("delete", "the author deletes it", (await call(leo, `/api/posts/${post.id}`, "DELETE")).data?.result === "deleted");
const afterDelete = (await page(guest, `/posts/${post.id}`)).text;
check("delete", "a post with replies stays as a placeholder", afterDelete.includes("This post was deleted.") && afterDelete.includes("The coffee shop scene!") && !afterDelete.includes("diner scene"));
check("delete", "its tags go with it", !(await page(guest, `/tags/${tag}`)).text.includes("diner scene"));
check("delete", "the quote says it's gone", (await call(guest, `/api/posts/${quote.data.post.id}`)).data?.post?.quote?.gone === true);
const lonely = await call(leo, "/api/posts", "POST", { body: `delete me ${run}` });
await call(leo, `/api/posts/${lonely.data.post.id}`, "DELETE");
check("delete", "without replies it's gone completely", !(await db.post.findUnique({ where: { id: lonely.data.post.id } })));

// ── Reports and moderators ──
const bad = await call(noah, "/api/posts", "POST", { body: `buy cheap followers ${run}` });
check("moderation", "report a post", (await call(leo, "/api/reports", "POST", { targetType: "POST", targetId: bad.data.post.id, reason: "SPAM" })).status === 201);
check("moderation", "moderators see the report", (await page(mod, "/admin")).text.includes(`buy cheap followers ${run}`));
check("moderation", "a moderator takes it down", (await call(mod, `/api/posts/${bad.data.post.id}`, "DELETE")).data?.result === "removed");
check("moderation", "then nobody sees it", (await call(guest, `/api/posts/${bad.data.post.id}`)).status === 404);

// ── Rate limit ──
const spammer = await person("spam", run);
let limited = 0;
for (let i = 0; i < 42 && !limited; i++) {
  const r = await call(spammer, "/api/posts", "POST", { body: `post ${i} ${run}` });
  if (r.status === 429) limited = i + 1;
}
check("limits", "posting is rate-limited", limited > 30, `limited at ${limited}`);

await finish("posts");
