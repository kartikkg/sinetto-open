/**
 * The words in a post that do something: @mentions, #tags and web links.
 * Shared by the server (to notify and index) and the page (to link them), so
 * both always agree on what counts. Nothing here touches the database.
 */

export type Token =
  | { type: "text"; value: string }
  | { type: "mention"; username: string; value: string }
  | { type: "tag"; tag: string; value: string }
  | { type: "url"; href: string; value: string };

/** How long a #tag can be; longer ones stay plain text. */
export const TAG_MAX = 40;

// A link; an @handle (3–30 characters, as usernames are: letters, digits, _
// and inner full stops) not inside a word or an email address; or a #tag with
// at least one letter, not inside a word or an HTML entity. Tags allow
// combining marks (\p{M}), which Indian scripts write vowels with.
const TOKEN =
  /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])|(^|[^\p{L}\p{M}\p{N}_@.])@([a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_])(?![\p{L}\p{M}\p{N}_])|(^|[^\p{L}\p{M}\p{N}_&#])#([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/giu;

export function tokenize(body: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  const push = (value: string) => value && tokens.push({ type: "text", value });
  for (const m of body.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (m[1]) {
      push(body.slice(last, start));
      tokens.push({ type: "url", href: m[1], value: m[1] });
      last = start + m[1].length;
    } else if (m[3]) {
      const lead = m[2] ?? "";
      const username = m[3].toLowerCase();
      if (username.includes("..")) continue;
      push(body.slice(last, start + lead.length));
      tokens.push({ type: "mention", username, value: `@${m[3]}` });
      last = start + lead.length + 1 + m[3].length;
    } else if (m[5]) {
      const lead = m[4] ?? "";
      if (m[5].length > TAG_MAX) continue;
      push(body.slice(last, start + lead.length));
      tokens.push({ type: "tag", tag: m[5].toLowerCase(), value: `#${m[5]}` });
      last = start + lead.length + 1 + m[5].length;
    }
  }
  push(body.slice(last));
  return tokens;
}

/** Everyone @mentioned, once each, in order (at most `max`). */
export function mentionsIn(body: string, max = 10): string[] {
  const names = tokenize(body).flatMap((t) => (t.type === "mention" ? [t.username] : []));
  return [...new Set(names)].slice(0, max);
}

/** Every #tag, lower-case and without the #, once each (at most `max`). */
export function tagsIn(body: string, max = 10): string[] {
  const tags = tokenize(body).flatMap((t) => (t.type === "tag" ? [t.tag] : []));
  return [...new Set(tags)].slice(0, max);
}

/** A tag from a URL segment, or null when it isn't one. */
export function normalizeTag(raw: string): string | null {
  const tag = decodeURIComponent(raw).replace(/^#/, "").toLowerCase();
  return /^[\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*$/u.test(tag) && tag.length <= TAG_MAX ? tag : null;
}
