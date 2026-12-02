import { DiscussionPage } from "@/components/community/discussion-page";

export const metadata = { title: "Discussion" };

export default async function MovieDiscussion({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cursor?: string }> }) {
  const [{ id }, { cursor }] = await Promise.all([params, searchParams]);
  return <DiscussionPage kind="movie" rawId={id} cursor={cursor} />;
}
