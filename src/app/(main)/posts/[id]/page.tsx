import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { loadPostView, loadThread } from "@/lib/community/posts";
import { getViewer } from "@/lib/social/viewer";
import { Composer } from "@/components/community/composer";
import { PostCard } from "@/components/community/post-card";
import { Button } from "@/components/ui/button";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await loadPostView(null, (await params).id);
  if (!post || post.gone) return { title: "Post" };
  const who = post.author.name || `@${post.author.username}`;
  const text = post.spoiler ? "(Spoilers)" : post.body.slice(0, 160);
  return { title: `${who} on ${APP_NAME}`, description: text, openGraph: { title: `${who} on ${APP_NAME}`, description: text } };
}

/** A post, the posts it replies to, and the replies to it. */
export default async function PostPage({ params }: Props) {
  const viewer = await getViewer();
  const thread = await loadThread(viewer, (await params).id);
  if (!thread) notFound();
  const member = !!viewer?.username && !viewer.suspended;
  const { ancestors, post, replies } = thread;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>

      {ancestors.length > 0 && (
        <ol aria-label="Earlier in the thread" className="border-l-2 border-white/10 pl-3">
          {ancestors.map((a) => (
            <li key={a.id}>
              <PostCard post={a} member={member} className="border-0 py-3 opacity-90" />
            </li>
          ))}
        </ol>
      )}

      <PostCard post={post} member={member} focus />

      {!post.gone &&
        (member ? (
          <div className="border-b border-border py-4">
            <Composer compact allowTitle={false} parentId={post.id} placeholder={`Reply to ${post.author.name || `@${post.author.username}`}`} submitLabel="Reply" />
          </div>
        ) : (
          <div className="border-b border-border py-4 text-sm text-muted-foreground">
            {viewer ? (
              <>
                <Link href={`/join?next=/posts/${post.id}`} className="text-primary hover:underline">
                  Choose a username
                </Link>{" "}
                to reply.
              </>
            ) : (
              <span className="flex flex-wrap items-center gap-3">
                Join the conversation.
                <Button asChild size="sm">
                  <Link href={`/auth/signin?callbackUrl=/posts/${post.id}`}>Sign in to reply</Link>
                </Button>
              </span>
            )}
          </div>
        ))}

      <section aria-label="Replies">
        {replies.length === 0 ? (
          !post.gone && <p className="py-8 text-center text-sm text-muted-foreground">No replies yet.</p>
        ) : (
          <ul className="stagger">
            {replies.map((r) => (
              <li key={r.id}>
                <PostCard post={r} member={member} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
