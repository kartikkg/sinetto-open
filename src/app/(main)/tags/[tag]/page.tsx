import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hash } from "lucide-react";
import { loadTagPosts } from "@/lib/community/posts";
import { normalizeTag } from "@/lib/community/text";
import { getViewer } from "@/lib/social/viewer";
import { PostCard } from "@/components/community/post-card";
import { EmptyState } from "@/components/social/cards";
import { Button } from "@/components/ui/button";

type Props = { params: Promise<{ tag: string }>; searchParams: Promise<{ cursor?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tag = normalizeTag((await params).tag);
  return { title: tag ? `#${tag}` : "Tag", description: tag ? `Posts tagged #${tag} on ${APP_NAME}.` : undefined };
}

/** Every post with a #tag, newest first. */
export default async function TagPage({ params, searchParams }: Props) {
  const tag = normalizeTag((await params).tag);
  if (!tag) notFound();
  const [viewer, { cursor }] = await Promise.all([getViewer(), searchParams]);
  const { posts, next } = await loadTagPosts(viewer, tag, cursor);
  const member = !!viewer?.username && !viewer.suspended;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="mb-4 flex items-center gap-2 text-3xl font-bold">
        <Hash className="h-7 w-7 text-primary" aria-hidden />
        {tag}
      </h1>
      {posts.length === 0 ? (
        <EmptyState icon={Hash} title="No posts with this tag yet" body={`Add #${tag} to a post and it'll show up here.`} />
      ) : (
        <>
          <ul className="stagger">
            {posts.map((p) => (
              <li key={p.id}>
                <PostCard post={p} member={member} />
              </li>
            ))}
          </ul>
          {next && (
            <div className="mt-6 text-center">
              <Button variant="outline" asChild>
                <Link href={`/tags/${encodeURIComponent(tag)}?cursor=${next}`}>Older</Link>
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
