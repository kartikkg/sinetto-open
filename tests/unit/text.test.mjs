// How post text is read: @mentions, #tags and links. Run with `npm run test:unit`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mentionsIn, normalizeTag, tagsIn, tokenize } from "../../src/lib/community/text.ts";

test("a mention and a tag", () => {
  assert.deepEqual(
    tokenize("Loved @film_fan's take on #Parasite!").map((t) => t.type),
    ["text", "mention", "text", "tag", "text"]
  );
});

test("mentions are lower-case and listed once", () => {
  assert.deepEqual(mentionsIn("hi @Film_Fan and @film_fan and @a.b"), ["film_fan", "a.b"]);
});

test("an email address isn't a mention", () => {
  assert.deepEqual(mentionsIn("mail me@example.com"), []);
});

test("a full stop after a handle isn't part of it", () => {
  assert.deepEqual(mentionsIn("thanks @noah."), ["noah"]);
});

test("handles that are too short or too long", () => {
  assert.deepEqual(mentionsIn("@ab @" + "x".repeat(31)), []);
});

test("tags need a letter", () => {
  assert.deepEqual(tagsIn("#1 #2026 #horror #Mind_Bender"), ["horror", "mind_bender"]);
});

test("tags in other scripts, combining marks included", () => {
  assert.deepEqual(tagsIn("#सिनेमा #映画"), ["सिनेमा", "映画"]);
});

test("HTML entities and words aren't tags", () => {
  assert.deepEqual(tagsIn("&#39; and word#tag"), []);
});

test("links stop before trailing punctuation", () => {
  const urls = tokenize("see https://example.com/a?b=1. ok")
    .filter((t) => t.type === "url")
    .map((t) => t.href);
  assert.deepEqual(urls, ["https://example.com/a?b=1"]);
});

test("the text survives being split up", () => {
  const text = "a @b_c #d e https://x.io/y z";
  assert.equal(tokenize(text).map((t) => t.value).join(""), text);
});

test("normalizeTag", () => {
  assert.deepEqual([normalizeTag("Horror"), normalizeTag("%23Noir"), normalizeTag("123"), normalizeTag("a b")], ["horror", "noir", null, null]);
});
