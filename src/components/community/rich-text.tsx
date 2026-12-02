import { Fragment } from "react";
import Link from "next/link";
import { tokenize } from "@/lib/community/text";
import { profilePath } from "@/lib/social/usernames";
import { cn } from "@/lib/utils";

/** "example.com/path…" for a link's text; the full address stays in the href. */
function shortUrl(href: string) {
  const plain = href.replace(/^https?:\/\/(www\.)?/, "");
  return plain.length > 40 ? `${plain.slice(0, 39)}…` : plain;
}

/**
 * A post's words, with @mentions, #tags and links made into links. Built as
 * elements, never as HTML, so nothing anyone writes can inject markup.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn("whitespace-pre-line break-words", className)}>
      {tokenize(text).map((t, i) =>
        t.type === "text" ? (
          <Fragment key={i}>{t.value}</Fragment>
        ) : t.type === "mention" ? (
          <Link key={i} href={profilePath(t.username)} className="font-medium text-primary hover:underline">
            {t.value}
          </Link>
        ) : t.type === "tag" ? (
          <Link key={i} href={`/tags/${encodeURIComponent(t.tag)}`} className="text-primary hover:underline">
            {t.value}
          </Link>
        ) : (
          <a key={i} href={t.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="break-all text-primary underline-offset-2 hover:underline">
            {shortUrl(t.href)}
          </a>
        )
      )}
    </p>
  );
}
