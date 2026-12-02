import { DiscussionPage } from "@/components/community/discussion-page";

export const metadata = { title: "Discussion" };

export default async function ShowDiscussion({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string; season?: string; episode?: string }>;
}) {
  const [{ id }, { cursor, season, episode }] = await Promise.all([params, searchParams]);
  // ?season=1&episode=3 narrows it to one episode.
  const ep = season && episode && /^\d{1,4}$/.test(season) && /^[1-9]\d{0,4}$/.test(episode) ? { season: Number(season), episode: Number(episode) } : undefined;
  return <DiscussionPage kind="tv" rawId={id} cursor={cursor} episode={ep} />;
}
