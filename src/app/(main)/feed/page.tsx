import { APP_NAME } from "@/lib/brand";
import { SocialHome } from "@/components/community/social-home";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Feed", description: `What people on ${APP_NAME} are saying and watching.` };

/** The community timeline at its own address (the signed-in home shows the same). Guests can read along. */
export default async function FeedPage({ searchParams }: { searchParams: Promise<{ tab?: string; cursor?: string }> }) {
  const [viewer, { tab, cursor }] = await Promise.all([getViewer(), searchParams]);
  return <SocialHome viewer={viewer} tab={tab} cursor={cursor} basePath="/feed" />;
}
